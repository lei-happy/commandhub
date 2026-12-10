import { randomUUID } from 'node:crypto'
import { AppError } from '@shared/errors'
import {
  detectCommandType,
  likePattern,
  normalizeText,
  rankMatch,
  tokenizeQuery
} from '@shared/search'
import type {
  CommandDetail,
  CommandInput,
  CommandSummary,
  CommandType,
  ProjectKind,
  RiskLevel,
  SearchQuery,
  ShellChoice
} from '@shared/types'
import type { AppDatabase } from '../db/connection'

interface CommandRow {
  id: string
  project_id: string
  project_name: string
  project_kind: ProjectKind
  category_id: string | null
  category_name: string | null
  title: string
  description: string
  body?: string
  command_type: CommandType
  shell_type: ShellChoice
  cwd_override: string | null
  risk_level: RiskLevel
  favorite: number
  is_sample: number
  use_count: number
  last_used_at: string | null
  title_norm: string
  meta_norm: string
  body_norm: string
  body_head?: string
  created_at: string
  updated_at: string
}

function commandPreview(body: string | undefined): string {
  const line =
    (body ?? '')
      .split(/\r?\n/)
      .map((item) => item.trim())
      .find((item) => item.length > 0) ?? ''
  if (line.length <= 80) {
    return line
  }
  return `${line.slice(0, 80)}…`
}

const SUMMARY_SQL = `
  SELECT
    c.id, c.project_id, c.category_id, c.title, c.description, c.command_type, c.shell_type,
    c.cwd_override, c.risk_level, c.favorite, c.is_sample, c.use_count, c.last_used_at,
    c.title_norm, c.meta_norm, c.body_norm, substr(c.body, 1, 240) AS body_head, c.created_at, c.updated_at,
    p.name AS project_name, p.kind AS project_kind,
    cat.name AS category_name
  FROM commands c
  JOIN projects p ON p.id = c.project_id
  LEFT JOIN categories cat ON cat.id = c.category_id
`

function tagMap(db: AppDatabase, ids: string[]): Map<string, string[]> {
  const map = new Map<string, string[]>()
  if (ids.length === 0) {
    return map
  }
  const rows = db
    .prepare(
      `SELECT ct.command_id AS commandId, t.name AS name
       FROM command_tags ct
       JOIN tags t ON t.id = ct.tag_id`
    )
    .all() as Array<{ commandId: string; name: string }>
  const idSet = new Set(ids)
  for (const row of rows) {
    if (!idSet.has(row.commandId)) {
      continue
    }
    const list = map.get(row.commandId) ?? []
    list.push(row.name)
    map.set(row.commandId, list)
  }
  return map
}

function toSummary(row: CommandRow, tags: string[], rank: number): CommandSummary {
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    projectKind: row.project_kind,
    categoryId: row.category_id,
    categoryName: row.category_name,
    title: row.title,
    description: row.description,
    commandType: row.command_type,
    shellType: row.shell_type,
    cwdOverride: row.cwd_override,
    riskLevel: row.risk_level,
    favorite: row.favorite === 1,
    isSample: row.is_sample === 1,
    useCount: row.use_count,
    lastUsedAt: row.last_used_at,
    updatedAt: row.updated_at,
    tags,
    rank,
    preview: commandPreview(row.body_head ?? row.body)
  }
}

function upsertCategory(db: AppDatabase, projectId: string, name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed) {
    return null
  }
  const existing = db
    .prepare('SELECT id FROM categories WHERE project_id = ? AND name = ?')
    .get(projectId, trimmed) as { id: string } | undefined
  if (existing) {
    return existing.id
  }
  const id = randomUUID()
  db.prepare('INSERT INTO categories (id, project_id, name, sort_order) VALUES (?, ?, ?, 0)').run(
    id,
    projectId,
    trimmed
  )
  return id
}

function replaceTags(db: AppDatabase, commandId: string, tags: string[]): void {
  db.prepare('DELETE FROM command_tags WHERE command_id = ?').run(commandId)
  const find = db.prepare('SELECT id FROM tags WHERE name = ?')
  const insert = db.prepare('INSERT INTO tags (id, name) VALUES (?, ?)')
  const link = db.prepare('INSERT OR IGNORE INTO command_tags (command_id, tag_id) VALUES (?, ?)')
  const unique = [...new Set(tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0))]
  for (const tag of unique) {
    const existing = find.get(tag) as { id: string } | undefined
    const tagId = existing?.id ?? randomUUID()
    if (!existing) {
      insert.run(tagId, tag)
    }
    link.run(commandId, tagId)
  }
  db.prepare(`DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM command_tags)`).run()
}

function norms(
  title: string,
  description: string,
  body: string,
  projectName: string,
  tags: string[]
): { titleNorm: string; metaNorm: string; bodyNorm: string; searchNorm: string } {
  const titleNorm = normalizeText(title)
  const metaNorm = normalizeText([description, projectName, ...tags].join('\n'))
  const bodyNorm = normalizeText(body)
  return {
    titleNorm,
    metaNorm,
    bodyNorm,
    searchNorm: [titleNorm, metaNorm, bodyNorm].join('\n')
  }
}

export function reindexProject(db: AppDatabase, projectId: string, projectName: string): void {
  const rows = db
    .prepare('SELECT id, title, description, body FROM commands WHERE project_id = ?')
    .all(projectId) as Array<{ id: string; title: string; description: string; body: string }>
  const tags = tagMap(
    db,
    rows.map((row) => row.id)
  )
  const update = db.prepare(
    'UPDATE commands SET title_norm = ?, meta_norm = ?, body_norm = ?, search_norm = ? WHERE id = ?'
  )
  const run = db.transaction(() => {
    for (const row of rows) {
      const next = norms(row.title, row.description, row.body, projectName, tags.get(row.id) ?? [])
      update.run(next.titleNorm, next.metaNorm, next.bodyNorm, next.searchNorm, row.id)
    }
  })
  run()
}

export function searchCommands(
  db: AppDatabase,
  query: SearchQuery
): { items: CommandSummary[]; sortLabel: string } {
  const clauses: string[] = []
  const params: Array<string | number> = []
  if (!query.includeArchived) {
    clauses.push('p.archived_at IS NULL')
  }
  if (query.scope === 'project') {
    if (!query.projectId) {
      throw new AppError('invalid_input', '请先选择项目')
    }
    clauses.push('c.project_id = ?')
    params.push(query.projectId)
  }
  if (query.scope === 'favorites') {
    clauses.push('c.favorite = 1')
  }
  if (query.scope === 'recent') {
    clauses.push('c.last_used_at IS NOT NULL')
  }
  const tokens = tokenizeQuery(query.text)
  for (const token of tokens) {
    clauses.push(`c.search_norm LIKE ? ESCAPE '\\'`)
    params.push(likePattern(token))
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  const rows = db.prepare(`${SUMMARY_SQL} ${where}`).all(...params) as CommandRow[]
  const tags = tagMap(
    db,
    rows.map((row) => row.id)
  )
  const ranked = rows.map((row) => {
    const rank = rankMatch(row.title_norm, row.meta_norm, row.body_norm, tokens)
    return toSummary(row, tags.get(row.id) ?? [], rank)
  })
  const sort =
    tokens.length > 0 && query.sort === 'relevance'
      ? 'relevance'
      : query.sort === 'relevance'
        ? 'updated'
        : query.sort
  ranked.sort((left, right) => compareCommands(left, right, sort))
  return {
    items: ranked,
    sortLabel: sortText(sort, tokens.length > 0)
  }
}

function compareCommands(
  left: CommandSummary,
  right: CommandSummary,
  sort: SearchQuery['sort'] | 'updated'
): number {
  if (sort === 'relevance') {
    return (
      left.rank - right.rank ||
      Number(right.favorite) - Number(left.favorite) ||
      compareTime(right.lastUsedAt, left.lastUsedAt) ||
      right.useCount - left.useCount ||
      compareTime(right.updatedAt, left.updatedAt)
    )
  }
  if (sort === 'lastUsed') {
    return (
      compareTime(right.lastUsedAt, left.lastUsedAt) || compareTime(right.updatedAt, left.updatedAt)
    )
  }
  if (sort === 'useCount') {
    return right.useCount - left.useCount || compareTime(right.updatedAt, left.updatedAt)
  }
  if (sort === 'title') {
    return left.title.localeCompare(right.title, 'zh-CN')
  }
  return compareTime(right.updatedAt, left.updatedAt)
}

function compareTime(left: string | null, right: string | null): number {
  if (left === right) {
    return 0
  }
  if (left === null) {
    return 1
  }
  if (right === null) {
    return -1
  }
  return left < right ? -1 : 1
}

function sortText(sort: string, hasQuery: boolean): string {
  if (sort === 'relevance' && hasQuery) {
    return '相关度：精确标题、标题包含、标签或项目、命令正文，再参考收藏、最近使用和次数'
  }
  if (sort === 'lastUsed') {
    return '最近使用'
  }
  if (sort === 'useCount') {
    return '使用次数'
  }
  if (sort === 'title') {
    return '标题'
  }
  return '最近更新'
}

export function getCommand(db: AppDatabase, id: string): CommandDetail {
  const row = db.prepare(`${SUMMARY_SQL} WHERE c.id = ?`).get(id) as
    (CommandRow & { body?: string }) | undefined
  if (!row) {
    throw new AppError('not_found', '命令不存在')
  }
  const bodyRow = db.prepare('SELECT body, created_at FROM commands WHERE id = ?').get(id) as {
    body: string
    created_at: string
  }
  const tags = tagMap(db, [id]).get(id) ?? []
  return {
    ...toSummary(row, tags, 0),
    body: bodyRow.body,
    createdAt: bodyRow.created_at
  }
}

export function saveCommand(db: AppDatabase, input: CommandInput): CommandDetail {
  const project = db
    .prepare('SELECT name, archived_at FROM projects WHERE id = ?')
    .get(input.projectId) as { name: string; archived_at: string | null } | undefined
  if (!project) {
    throw new AppError('not_found', '项目不存在')
  }
  if (project.archived_at) {
    throw new AppError('archived', '项目已归档，不能保存命令')
  }
  const now = new Date().toISOString()
  const commandType = detectCommandType(input.body)
  const packed = norms(input.title, input.description, input.body, project.name, input.tags)
  const categoryId = upsertCategory(db, input.projectId, input.categoryName)
  const write = db.transaction(() => {
    if (input.id) {
      const existing = db
        .prepare('SELECT id, is_sample FROM commands WHERE id = ?')
        .get(input.id) as { id: string; is_sample: number } | undefined
      if (!existing) {
        throw new AppError('not_found', '命令不存在')
      }
      db.prepare(
        `UPDATE commands SET
          project_id = ?, category_id = ?, title = ?, description = ?, body = ?, command_type = ?,
          shell_type = ?, cwd_override = ?, risk_level = ?, favorite = ?, title_norm = ?, meta_norm = ?,
          body_norm = ?, search_norm = ?, updated_at = ?, is_sample = 0
         WHERE id = ?`
      ).run(
        input.projectId,
        categoryId,
        input.title,
        input.description,
        input.body,
        commandType,
        input.shellType,
        input.cwdOverride,
        input.riskLevel,
        input.favorite ? 1 : 0,
        packed.titleNorm,
        packed.metaNorm,
        packed.bodyNorm,
        packed.searchNorm,
        now,
        input.id
      )
      replaceTags(db, input.id, input.tags)
      return input.id
    }
    const id = randomUUID()
    db.prepare(
      `INSERT INTO commands (
        id, project_id, category_id, title, description, body, command_type, shell_type, cwd_override,
        risk_level, favorite, is_sample, use_count, last_used_at, title_norm, meta_norm, body_norm, search_norm,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.projectId,
      categoryId,
      input.title,
      input.description,
      input.body,
      commandType,
      input.shellType,
      input.cwdOverride,
      input.riskLevel,
      input.favorite ? 1 : 0,
      packed.titleNorm,
      packed.metaNorm,
      packed.bodyNorm,
      packed.searchNorm,
      now,
      now
    )
    replaceTags(db, id, input.tags)
    return id
  })
  return getCommand(db, write())
}

export function deleteCommand(db: AppDatabase, id: string): void {
  const result = db.prepare('DELETE FROM commands WHERE id = ?').run(id)
  if (result.changes === 0) {
    throw new AppError('not_found', '命令不存在')
  }
}

export function duplicateCommand(db: AppDatabase, id: string): CommandDetail {
  const current = getCommand(db, id)
  return saveCommand(db, {
    projectId: current.projectId,
    categoryName: current.categoryName ?? '',
    title: `${current.title} 副本`,
    description: current.description,
    body: current.body,
    shellType: current.shellType,
    cwdOverride: current.cwdOverride,
    riskLevel: current.riskLevel,
    favorite: false,
    tags: current.tags
  })
}

export function setFavorite(db: AppDatabase, id: string, favorite: boolean): CommandDetail {
  const result = db
    .prepare('UPDATE commands SET favorite = ?, updated_at = ? WHERE id = ?')
    .run(favorite ? 1 : 0, new Date().toISOString(), id)
  if (result.changes === 0) {
    throw new AppError('not_found', '命令不存在')
  }
  return getCommand(db, id)
}

export function recordUse(db: AppDatabase, id: string): void {
  db.prepare('UPDATE commands SET use_count = use_count + 1, last_used_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    id
  )
}
