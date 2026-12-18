import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { HISTORY_IMPORT_LIMIT_BYTES } from '@shared/constants'
import { AppError } from '@shared/errors'
import { getPlatform } from '../platform'
import { likePattern, normalizeText, tokenizeQuery } from '@shared/search'
import { findSecrets, redactSecrets } from '@shared/redact'
import type {
  HistoryEntry,
  HistoryPreview,
  HistorySource,
  SensitiveImportMode
} from '@shared/types'
import type { AppDatabase } from '../db/connection'
import { fingerprint } from '../fingerprint'
import { saveCommand } from './commandService'

interface HistoryRow {
  id: string
  source: HistorySource
  source_id: string | null
  body: string
  project_id: string | null
  project_name: string | null
  cwd: string | null
  occurred_at: string | null
  imported_at: string
  sensitive_flag: number
  collapsed_count: number
}

function mapHistory(row: HistoryRow): HistoryEntry {
  return {
    id: row.id,
    source: row.source,
    sourceId: row.source_id,
    body: row.body,
    projectId: row.project_id,
    projectName: row.project_name,
    cwd: row.cwd,
    occurredAt: row.occurred_at,
    importedAt: row.imported_at,
    sensitive: row.sensitive_flag === 1,
    collapsedCount: row.collapsed_count
  }
}

function readHistoryFile(filePath: string): string {
  const stat = fs.statSync(filePath)
  if (!stat.isFile()) {
    throw new AppError('invalid_file', '请选择历史文件')
  }
  if (stat.size > HISTORY_IMPORT_LIMIT_BYTES) {
    throw new AppError('file_too_large', '历史文件超过 50 MB，已拒绝导入')
  }
  return fs.readFileSync(filePath, 'utf8')
}

export function previewHistoryImport(filePath: string): HistoryPreview {
  let content: string
  try {
    content = readHistoryFile(filePath)
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }
    throw new AppError('invalid_file', '无法读取历史文件')
  }
  const parsed = getPlatform().parseHistory(content)
  const samples = parsed.commands.slice(0, 5).map((body) => {
    const secret = findSecrets(body).length > 0
    return { body: secret ? redactSecrets(body).text : body, sensitive: secret }
  })
  return {
    path: filePath,
    count: parsed.commands.length,
    sensitiveCount: parsed.commands.filter((body) => findSecrets(body).length > 0).length,
    warnings: parsed.warnings,
    samples
  }
}

export function importHistory(
  db: AppDatabase,
  filePath: string,
  mode: SensitiveImportMode
): { inserted: number; skipped: number } {
  const content = readHistoryFile(filePath)
  const parsed = getPlatform().parseHistory(content)
  const counts = new Map<string, { body: string; count: number; sensitive: boolean }>()
  for (const body of parsed.commands) {
    const sensitive = findSecrets(body).length > 0
    if (sensitive && mode === 'skip-sensitive') {
      continue
    }
    const stored = sensitive && mode === 'redact' ? redactSecrets(body).text : body
    const key = fingerprint(stored)
    const current = counts.get(key)
    if (current) {
      current.count += 1
    } else {
      counts.set(key, { body: stored, count: 1, sensitive })
    }
  }
  const now = new Date().toISOString()
  const source = getPlatform().historySource
  const find = db.prepare(
    `SELECT id FROM history_entries WHERE source = ? AND ifnull(source_id, '') = ? AND fingerprint = ?`
  )
  const insert = db.prepare(
    `INSERT INTO history_entries (
      id, source, source_id, fingerprint, body, project_id, cwd, occurred_at, imported_at, sensitive_flag, collapsed_count
    ) VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)`
  )
  const update = db.prepare(
    'UPDATE history_entries SET collapsed_count = ?, body = ?, sensitive_flag = ? WHERE id = ?'
  )
  let inserted = 0
  let skipped =
    parsed.commands.length - [...counts.values()].reduce((sum, item) => sum + item.count, 0)
  const write = db.transaction(() => {
    for (const [key, item] of counts) {
      const existing = find.get(source, filePath, key) as { id: string } | undefined
      if (existing) {
        update.run(item.count, item.body, item.sensitive ? 1 : 0, existing.id)
        skipped += item.count
        continue
      }
      insert.run(
        randomUUID(),
        source,
        filePath,
        key,
        item.body,
        now,
        item.sensitive ? 1 : 0,
        item.count
      )
      inserted += 1
      skipped += item.count - 1
    }
  })
  write()
  return { inserted, skipped }
}

export function listHistory(
  db: AppDatabase,
  text: string,
  projectId: string | null,
  source: HistorySource | 'all'
): HistoryEntry[] {
  const clauses: string[] = []
  const params: string[] = []
  if (source !== 'all') {
    clauses.push('h.source = ?')
    params.push(source)
  }
  if (projectId) {
    clauses.push('h.project_id = ?')
    params.push(projectId)
  }
  const tokens = tokenizeQuery(text)
  for (const token of tokens) {
    clauses.push(`lower(h.body) LIKE ? ESCAPE '\\'`)
    params.push(likePattern(token))
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  const rows = db
    .prepare(
      `SELECT h.id, h.source, h.source_id, h.body, h.project_id, p.name AS project_name, h.cwd,
              h.occurred_at, h.imported_at, h.sensitive_flag, h.collapsed_count
       FROM history_entries h
       LEFT JOIN projects p ON p.id = h.project_id
       ${where}
       ORDER BY h.imported_at DESC`
    )
    .all(...params) as HistoryRow[]
  const normalizedTokens = tokens
  return rows
    .filter((row) => {
      if (normalizedTokens.length === 0) {
        return true
      }
      const haystack = normalizeText(row.body)
      return normalizedTokens.every((token) => haystack.includes(token))
    })
    .map(mapHistory)
}

export function deleteHistory(db: AppDatabase, ids: string[]): number {
  const statement = db.prepare('DELETE FROM history_entries WHERE id = ?')
  const run = db.transaction(() => {
    let count = 0
    for (const id of ids) {
      count += statement.run(id).changes
    }
    return count
  })
  return run()
}

export function clearHistory(db: AppDatabase, source: HistorySource | 'all'): number {
  if (source === 'all') {
    return db.prepare('DELETE FROM history_entries').run().changes
  }
  return db.prepare('DELETE FROM history_entries WHERE source = ?').run(source).changes
}

export function assignHistoryProject(
  db: AppDatabase,
  ids: string[],
  projectId: string | null
): number {
  if (projectId) {
    const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId)
    if (!project) {
      throw new AppError('not_found', '项目不存在')
    }
  }
  const statement = db.prepare('UPDATE history_entries SET project_id = ? WHERE id = ?')
  const run = db.transaction(() => {
    let count = 0
    for (const id of ids) {
      count += statement.run(projectId, id).changes
    }
    return count
  })
  return run()
}

export function saveHistoryAsCommand(
  db: AppDatabase,
  id: string,
  title: string,
  projectId: string
): ReturnType<typeof saveCommand> {
  const row = db.prepare('SELECT body FROM history_entries WHERE id = ?').get(id) as
    { body: string } | undefined
  if (!row) {
    throw new AppError('not_found', '历史记录不存在')
  }
  return saveCommand(db, {
    projectId,
    categoryName: '',
    title,
    description: '由历史记录保存',
    body: row.body,
    shellType: 'inherit',
    cwdOverride: null,
    riskLevel: 'normal',
    favorite: false,
    tags: []
  })
}

export function recordExecutionHistory(
  db: AppDatabase,
  input: { body: string; projectId: string | null; cwd: string | null; sensitive: boolean }
): void {
  const now = new Date().toISOString()
  db.prepare(
    `INSERT INTO history_entries (
      id, source, source_id, fingerprint, body, project_id, cwd, occurred_at, imported_at, sensitive_flag, collapsed_count
    ) VALUES (?, 'execution', ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    randomUUID(),
    randomUUID(),
    fingerprint(input.body),
    input.body,
    input.projectId,
    input.cwd,
    now,
    now,
    input.sensitive ? 1 : 0
  )
}
