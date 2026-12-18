import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { JSON_IMPORT_LIMIT_BYTES, SCHEMA_VERSION } from '@shared/constants'
import { AppError } from '@shared/errors'
import { parseHistorySource, parseShellKind } from '@shared/platform'
import type { ImportMode, TransferPreview } from '@shared/types'
import type { AppDatabase } from '../db/connection'

const bundleSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  projects: z.array(z.record(z.string(), z.unknown())).max(10_000),
  categories: z.array(z.record(z.string(), z.unknown())).max(20_000),
  commands: z.array(z.record(z.string(), z.unknown())).max(50_000),
  tags: z.array(z.record(z.string(), z.unknown())).max(20_000),
  commandTags: z.array(z.record(z.string(), z.unknown())).max(100_000),
  history: z.array(z.record(z.string(), z.unknown())).max(50_000).optional(),
  executionRuns: z.array(z.record(z.string(), z.unknown())).max(50_000).optional()
})

type Bundle = z.infer<typeof bundleSchema>

function readBundle(filePath: string): Bundle {
  const stat = fs.statSync(filePath)
  if (!stat.isFile() || stat.size > JSON_IMPORT_LIMIT_BYTES) {
    throw new AppError('file_too_large', '导入文件无效或超过 20 MB')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown
  } catch {
    throw new AppError('invalid_file', '导入文件不是有效的 JSON')
  }
  const result = bundleSchema.safeParse(parsed)
  if (!result.success) {
    throw new AppError('invalid_file', '导入文件不符合 CommandHub 导出格式')
  }
  return result.data
}

function text(row: Record<string, unknown>, key: string, fallback = ''): string {
  const value = row[key]
  return typeof value === 'string' ? value : fallback
}

export function exportJson(
  db: AppDatabase,
  filePath: string,
  includeHistory: boolean,
  includeRuns: boolean
): void {
  const bundle: Bundle = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    projects: db.prepare('SELECT * FROM projects').all() as Bundle['projects'],
    categories: db.prepare('SELECT * FROM categories').all() as Bundle['categories'],
    commands: db.prepare('SELECT * FROM commands').all() as Bundle['commands'],
    tags: db.prepare('SELECT * FROM tags').all() as Bundle['tags'],
    commandTags: db.prepare('SELECT * FROM command_tags').all() as Bundle['commandTags']
  }
  if (includeHistory) {
    bundle.history = db.prepare('SELECT * FROM history_entries').all() as NonNullable<
      Bundle['history']
    >
  }
  if (includeRuns) {
    bundle.executionRuns = db.prepare('SELECT * FROM execution_runs').all() as NonNullable<
      Bundle['executionRuns']
    >
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(bundle, null, 2), 'utf8')
}

export function previewJson(filePath: string): TransferPreview {
  const bundle = readBundle(filePath)
  return {
    schemaVersion: bundle.schemaVersion,
    projects: bundle.projects.length,
    commands: bundle.commands.length,
    history: bundle.history?.length ?? 0,
    conflicts: 0,
    warnings: bundle.history ? ['文件包含历史记录，导入时需要单独确认'] : []
  }
}

export function importJson(
  db: AppDatabase,
  filePath: string,
  mode: ImportMode,
  includeHistory: boolean,
  includeRuns: boolean
): { projects: number; commands: number } {
  const bundle = readBundle(filePath)
  let projects = 0
  let commands = 0
  const idMap = new Map<string, string>()
  const mapId = (value: string): string => {
    if (mode !== 'copy') {
      return value
    }
    const existing = idMap.get(value)
    if (existing) {
      return existing
    }
    const next = randomUUID()
    idMap.set(value, next)
    return next
  }

  const run = db.transaction(() => {
    for (const row of bundle.projects) {
      const id = text(row, 'id')
      if (!id) {
        continue
      }
      const exists = db.prepare('SELECT id FROM projects WHERE id = ?').get(id)
      if (exists && mode === 'skip') {
        continue
      }
      const nextId = exists && mode === 'copy' ? mapId(id) : id
      const values = [
        nextId,
        text(row, 'name', '未命名项目'),
        text(row, 'description'),
        text(row, 'root_path') || null,
        parseShellKind(text(row, 'default_shell', 'pwsh'), 'pwsh'),
        /^#[0-9a-fA-F]{6}$/.test(text(row, 'color')) ? text(row, 'color') : '#3d6fbd',
        text(row, 'icon').slice(0, 8),
        text(row, 'kind') === 'general' ? 'general' : 'project',
        Number(row.sort_order ?? 0) || 0,
        text(row, 'archived_at') || null,
        text(row, 'created_at', new Date().toISOString()),
        text(row, 'updated_at', new Date().toISOString())
      ]
      if (exists && mode === 'overwrite') {
        db.prepare(
          `UPDATE projects SET name=?, description=?, root_path=?, default_shell=?, color=?, icon=?, kind=?, sort_order=?, archived_at=?, updated_at=? WHERE id=?`
        ).run(
          values[1],
          values[2],
          values[3],
          values[4],
          values[5],
          values[6],
          values[7],
          values[8],
          values[9],
          values[11],
          id
        )
      } else if (!exists || mode === 'copy') {
        db.prepare(
          `INSERT OR IGNORE INTO projects (
            id, name, description, root_path, default_shell, color, icon, kind, sort_order, archived_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(...values)
      }
      projects += 1
    }

    for (const row of bundle.commands) {
      const id = text(row, 'id')
      const projectId = mapId(text(row, 'project_id'))
      if (!id || !projectId) {
        continue
      }
      const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId)
      if (!project) {
        continue
      }
      const exists = db.prepare('SELECT id FROM commands WHERE id = ?').get(id)
      if (exists && mode === 'skip') {
        continue
      }
      const nextId = exists && mode === 'copy' ? mapId(id) : id
      const body = text(row, 'body')
      if (!body) {
        continue
      }
      const payload = [
        nextId,
        projectId,
        text(row, 'category_id') ? mapId(text(row, 'category_id')) : null,
        text(row, 'title', '未命名命令'),
        text(row, 'description'),
        body,
        text(row, 'command_type') === 'script' ? 'script' : 'single',
        ['inherit', 'pwsh', 'powershell', 'zsh'].includes(text(row, 'shell_type'))
          ? text(row, 'shell_type')
          : 'inherit',
        text(row, 'cwd_override') || null,
        ['normal', 'caution', 'danger'].includes(text(row, 'risk_level'))
          ? text(row, 'risk_level')
          : 'normal',
        Number(row.favorite) ? 1 : 0,
        Number(row.is_sample) ? 1 : 0,
        Number(row.use_count) || 0,
        text(row, 'last_used_at') || null,
        text(row, 'title_norm'),
        text(row, 'meta_norm'),
        text(row, 'body_norm'),
        text(row, 'search_norm'),
        text(row, 'created_at', new Date().toISOString()),
        text(row, 'updated_at', new Date().toISOString())
      ]
      if (exists && mode === 'overwrite') {
        db.prepare(
          `UPDATE commands SET project_id=?, title=?, description=?, body=?, command_type=?, shell_type=?, cwd_override=?, risk_level=?, favorite=?, title_norm=?, meta_norm=?, body_norm=?, search_norm=?, updated_at=? WHERE id=?`
        ).run(
          payload[1],
          payload[3],
          payload[4],
          payload[5],
          payload[6],
          payload[7],
          payload[8],
          payload[9],
          payload[10],
          payload[14],
          payload[15],
          payload[16],
          payload[17],
          payload[19],
          id
        )
      } else if (!exists || mode === 'copy') {
        db.prepare(
          `INSERT OR IGNORE INTO commands (
            id, project_id, category_id, title, description, body, command_type, shell_type, cwd_override, risk_level,
            favorite, is_sample, use_count, last_used_at, title_norm, meta_norm, body_norm, search_norm, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(...payload)
      }
      commands += 1
    }

    if (includeHistory && bundle.history) {
      for (const row of bundle.history) {
        const id = text(row, 'id') || randomUUID()
        db.prepare(
          `INSERT OR IGNORE INTO history_entries (
            id, source, source_id, fingerprint, body, project_id, cwd, occurred_at, imported_at, sensitive_flag, collapsed_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          mode === 'copy' ? randomUUID() : id,
          parseHistorySource(text(row, 'source')),
          text(row, 'source_id') || null,
          text(row, 'fingerprint', randomUUID()),
          text(row, 'body'),
          text(row, 'project_id') ? mapId(text(row, 'project_id')) : null,
          text(row, 'cwd') || null,
          text(row, 'occurred_at') || null,
          text(row, 'imported_at', new Date().toISOString()),
          Number(row.sensitive_flag) ? 1 : 0,
          Number(row.collapsed_count) || 1
        )
      }
    }

    if (includeRuns && bundle.executionRuns) {
      for (const row of bundle.executionRuns) {
        db.prepare(
          `INSERT OR IGNORE INTO execution_runs (
            id, command_id, project_id, session_id, redacted_snapshot, cwd, shell_type, requested_at, started_at, finished_at, status, exit_code, duration_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          mode === 'copy' ? randomUUID() : text(row, 'id', randomUUID()),
          text(row, 'command_id') || null,
          text(row, 'project_id') ? mapId(text(row, 'project_id')) : null,
          text(row, 'session_id') || null,
          text(row, 'redacted_snapshot'),
          text(row, 'cwd') || null,
          text(row, 'shell_type', 'pwsh'),
          text(row, 'requested_at', new Date().toISOString()),
          text(row, 'started_at') || null,
          text(row, 'finished_at') || null,
          text(row, 'status', 'unknown'),
          row.exit_code === null || row.exit_code === undefined ? null : Number(row.exit_code),
          row.duration_ms === null || row.duration_ms === undefined ? null : Number(row.duration_ms)
        )
      }
    }
  })
  run()
  return { projects, commands }
}
