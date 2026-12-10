import { randomUUID } from 'node:crypto'
import { AppError } from '@shared/errors'
import type { Project, ShellKind } from '@shared/types'
import type { AppDatabase } from '../db/connection'
import { assertExistingDirectory } from '../paths'

interface ProjectRow {
  id: string
  name: string
  description: string
  root_path: string | null
  default_shell: ShellKind
  color: string
  icon: string
  kind: 'project' | 'general'
  sort_order: number
  archived_at: string | null
  created_at: string
  updated_at: string
}

export interface ProjectWrite {
  id?: string
  name: string
  description: string
  rootPath: string | null
  defaultShell: ShellKind
  color: string
  icon: string
}

function mapProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    rootPath: row.root_path,
    defaultShell: row.default_shell,
    color: row.color,
    icon: row.icon,
    kind: row.kind,
    sortOrder: row.sort_order,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function listProjects(db: AppDatabase, includeArchived: boolean): Project[] {
  const sql = includeArchived
    ? "SELECT * FROM projects ORDER BY kind = 'general' DESC, sort_order ASC, name COLLATE NOCASE ASC"
    : "SELECT * FROM projects WHERE archived_at IS NULL ORDER BY kind = 'general' DESC, sort_order ASC, name COLLATE NOCASE ASC"
  return (db.prepare(sql).all() as ProjectRow[]).map(mapProject)
}

export function getProject(db: AppDatabase, id: string): Project {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as ProjectRow | undefined
  if (!row) {
    throw new AppError('not_found', '项目不存在')
  }
  return mapProject(row)
}

export function createProject(db: AppDatabase, input: ProjectWrite): Project {
  if (!input.rootPath) {
    throw new AppError('missing_directory', '请选择项目工作目录')
  }
  assertExistingDirectory(input.rootPath)
  const now = new Date().toISOString()
  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS value FROM projects')
    .get() as {
    value: number
  }
  const id = randomUUID()
  db.prepare(
    `INSERT INTO projects (
      id, name, description, root_path, default_shell, color, icon, kind, sort_order, archived_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'project', ?, NULL, ?, ?)`
  ).run(
    id,
    input.name,
    input.description,
    input.rootPath,
    input.defaultShell,
    input.color,
    input.icon,
    maxOrder.value + 1,
    now,
    now
  )
  return getProject(db, id)
}

export function updateProject(db: AppDatabase, input: ProjectWrite & { id: string }): Project {
  const current = getProject(db, input.id)
  if (current.kind === 'general') {
    db.prepare(
      `UPDATE projects SET name = ?, description = ?, default_shell = ?, color = ?, icon = ?, updated_at = ? WHERE id = ?`
    ).run(
      input.name,
      input.description,
      input.defaultShell,
      input.color,
      input.icon,
      new Date().toISOString(),
      input.id
    )
  } else {
    if (!input.rootPath) {
      throw new AppError('missing_directory', '请选择项目工作目录')
    }
    assertExistingDirectory(input.rootPath)
    db.prepare(
      `UPDATE projects
       SET name = ?, description = ?, root_path = ?, default_shell = ?, color = ?, icon = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      input.name,
      input.description,
      input.rootPath,
      input.defaultShell,
      input.color,
      input.icon,
      new Date().toISOString(),
      input.id
    )
  }
  return getProject(db, input.id)
}

export function deleteProject(db: AppDatabase, id: string): void {
  const current = getProject(db, id)
  if (current.kind === 'general') {
    throw new AppError('protected', '通用命令不能删除')
  }
  const remove = db.transaction(() => {
    db.prepare('DELETE FROM commands WHERE project_id = ?').run(id)
    db.prepare('DELETE FROM projects WHERE id = ?').run(id)
  })
  remove()
}

export function archiveProject(db: AppDatabase, id: string, archived: boolean): Project {
  const current = getProject(db, id)
  if (current.kind === 'general') {
    throw new AppError('protected', '通用命令不能归档')
  }
  db.prepare('UPDATE projects SET archived_at = ?, updated_at = ? WHERE id = ?').run(
    archived ? new Date().toISOString() : null,
    new Date().toISOString(),
    id
  )
  return getProject(db, id)
}
