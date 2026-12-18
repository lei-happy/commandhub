import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { openDatabase } from '../../src/main/db/connection'
import { migrate, versionOneSql } from '../../src/main/db/migrate'
import { saveCommand, searchCommands } from '../../src/main/services/commandService'
import { createProject } from '../../src/main/services/projectService'
import { exportDatabase, restoreDatabase } from '../../src/main/services/backupService'

const dirs: string[] = []

function tempDb(): { dir: string; file: string; db: ReturnType<typeof openDatabase> } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'commandhub-test-'))
  dirs.push(dir)
  const file = path.join(dir, 'commandhub.db')
  return { dir, file, db: openDatabase(file) }
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('sqlite commands', () => {
  it('keeps projects apart and finds Chinese plus command text', () => {
    const { db } = tempDb()
    const alpha = createProject(db, {
      name: '项目甲',
      description: '',
      rootPath: process.cwd(),
      defaultShell: 'pwsh',
      color: '#2457c5',
      icon: ''
    })
    const beta = createProject(db, {
      name: '项目乙',
      description: '',
      rootPath: process.cwd(),
      defaultShell: 'powershell',
      color: '#b45309',
      icon: ''
    })
    saveCommand(db, {
      projectId: alpha.id,
      categoryName: '构建',
      title: '打包发布',
      description: '生成安装包',
      body: 'npm run dist:win',
      shellType: 'inherit',
      cwdOverride: null,
      riskLevel: 'normal',
      favorite: true,
      tags: ['打包']
    })
    saveCommand(db, {
      projectId: beta.id,
      categoryName: '',
      title: '查看容器日志',
      description: '',
      body: 'docker logs app',
      shellType: 'inherit',
      cwdOverride: 'D:\\路径 空格',
      riskLevel: 'normal',
      favorite: false,
      tags: ['docker']
    })
    const packed = searchCommands(db, {
      text: '打包',
      scope: 'all',
      projectId: null,
      sort: 'relevance',
      includeArchived: false
    })
    expect(packed.items.some((item) => item.title === '打包发布')).toBe(true)
    expect(packed.items.some((item) => item.title === '查看容器日志')).toBe(false)
    const docker = searchCommands(db, {
      text: 'docker',
      scope: 'project',
      projectId: beta.id,
      sort: 'relevance',
      includeArchived: false
    })
    expect(docker.items).toHaveLength(1)
    expect(docker.items[0]?.cwdOverride).toBe('D:\\路径 空格')
    expect(docker.items[0]?.preview).toBe('docker logs app')
    const reopened = openDatabase(path.join(path.dirname(db.name), 'commandhub.db'))
    expect(
      searchCommands(reopened, {
        text: '项目乙',
        scope: 'all',
        projectId: null,
        sort: 'relevance',
        includeArchived: false
      }).items[0]?.projectId
    ).toBe(beta.id)
    db.close()
    reopened.close()
  })

  it('searches ten thousand commands within the warm budget', () => {
    const { db } = tempDb()
    const project = createProject(db, {
      name: '性能',
      description: '',
      rootPath: process.cwd(),
      defaultShell: 'pwsh',
      color: '#2457c5',
      icon: ''
    })
    const insert = db.prepare(
      `INSERT INTO commands (
        id, project_id, category_id, title, description, body, command_type, shell_type, cwd_override, risk_level,
        favorite, is_sample, use_count, last_used_at, title_norm, meta_norm, body_norm, search_norm, created_at, updated_at
      ) VALUES (?, ?, NULL, ?, '', ?, 'single', 'inherit', NULL, 'normal', 0, 0, 0, NULL, ?, '', ?, ?, ?, ?)`
    )
    const now = new Date().toISOString()
    const write = db.transaction(() => {
      for (let index = 0; index < 10_000; index += 1) {
        const title = index === 777 ? '打包专用命令' : `命令 ${index}`
        const body = index === 777 ? 'npm run dist:win' : `Write-Output ${index}`
        const titleNorm = title.toLowerCase()
        const bodyNorm = body.toLowerCase()
        insert.run(
          `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
          project.id,
          title,
          body,
          titleNorm,
          bodyNorm,
          `${titleNorm}\n\n${bodyNorm}`,
          now,
          now
        )
      }
    })
    write()
    searchCommands(db, {
      text: '打包专用',
      scope: 'all',
      projectId: null,
      sort: 'relevance',
      includeArchived: false
    })
    const samples: number[] = []
    for (let index = 0; index < 20; index += 1) {
      const started = performance.now()
      const found = searchCommands(db, {
        text: '打包专用',
        scope: 'all',
        projectId: null,
        sort: 'relevance',
        includeArchived: false
      })
      samples.push(performance.now() - started)
      expect(found.items[0]?.title).toBe('打包专用命令')
    }
    samples.sort((left, right) => left - right)
    const p95 = samples[Math.floor(samples.length * 0.95) - 1] ?? samples[samples.length - 1]
    expect(p95).toBeLessThanOrEqual(200)
    db.close()
  })

  it('restores a consistent backup', async () => {
    const { db, file, dir } = tempDb()
    const project = createProject(db, {
      name: '备份项目',
      description: '说明',
      rootPath: process.cwd(),
      defaultShell: 'pwsh',
      color: '#2457c5',
      icon: ''
    })
    saveCommand(db, {
      projectId: project.id,
      categoryName: '',
      title: '保留下来的命令',
      description: '',
      body: 'Get-Date',
      shellType: 'inherit',
      cwdOverride: null,
      riskLevel: 'normal',
      favorite: false,
      tags: ['日期']
    })
    const backup = path.join(dir, 'backup.db')
    await exportDatabase(db, backup)
    saveCommand(db, {
      projectId: project.id,
      categoryName: '',
      title: '恢复后不应存在',
      description: '',
      body: 'Get-Location',
      shellType: 'inherit',
      cwdOverride: null,
      riskLevel: 'normal',
      favorite: false,
      tags: []
    })
    const restored = await restoreDatabase(db, file, backup)
    const titles = searchCommands(restored, {
      text: '',
      scope: 'project',
      projectId: project.id,
      sort: 'title',
      includeArchived: false
    }).items.map((item) => item.title)
    expect(titles).toContain('保留下来的命令')
    expect(titles).not.toContain('恢复后不应存在')
    restored.close()
  })

  it('upgrades a version 1 database and then accepts zsh', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'commandhub-test-'))
    dirs.push(dir)
    const db = new Database(path.join(dir, 'commandhub.db'))
    db.exec(versionOneSql())
    db.exec(
      'CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)'
    )
    const now = new Date().toISOString()
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (1, ?)').run(now)
    db.prepare(
      `INSERT INTO projects (
        id, name, description, root_path, default_shell, color, icon, kind, sort_order, archived_at, created_at, updated_at
      ) VALUES (?, '旧项目', '', NULL, 'pwsh', '#2457c5', '', 'project', 0, NULL, ?, ?)`
    ).run('11111111-1111-4111-8111-111111111111', now, now)
    migrate(db)
    const version = db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as {
      version: number
    }
    expect(version.version).toBe(2)
    const project = db
      .prepare('SELECT name, default_shell FROM projects WHERE id = ?')
      .get('11111111-1111-4111-8111-111111111111') as { name: string; default_shell: string }
    expect(project).toEqual({ name: '旧项目', default_shell: 'pwsh' })
    db.prepare(`UPDATE projects SET default_shell = 'zsh' WHERE id = ?`).run(
      '11111111-1111-4111-8111-111111111111'
    )
    db.prepare(
      `INSERT INTO history_entries (
        id, source, source_id, fingerprint, body, imported_at
      ) VALUES ('22222222-2222-4222-8222-222222222222', 'zsh_history', NULL, 'fp', 'pwd', ?)`
    ).run(now)
    const history = db.prepare('SELECT source, body FROM history_entries').get() as {
      source: string
      body: string
    }
    expect(history).toEqual({ source: 'zsh_history', body: 'pwd' })
    db.close()
  })
})
