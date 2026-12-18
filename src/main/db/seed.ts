import { randomUUID } from 'node:crypto'
import { GENERAL_PROJECT_ID } from '@shared/constants'
import { normalizeText } from '@shared/search'
import type { AppDatabase } from './connection'

const POWERSHELL_SAMPLES = [
  {
    title: '查看当前目录',
    body: 'Get-Location',
    description: '示例命令，不会自动执行。',
    tags: ['示例', '目录']
  },
  {
    title: '查看当前时间',
    body: 'Get-Date',
    description: '示例命令，不会自动执行。',
    tags: ['示例', '时间']
  },
  {
    title: '查看 Git 状态',
    body: 'git status',
    description: '示例命令，仅适用于 Git 仓库，不会自动执行。',
    tags: ['示例', 'git']
  }
] as const

const ZSH_SAMPLES = [
  {
    title: '查看当前目录',
    body: 'pwd',
    description: '示例命令，不会自动执行。',
    tags: ['示例', '目录']
  },
  {
    title: '查看当前时间',
    body: 'date',
    description: '示例命令，不会自动执行。',
    tags: ['示例', '时间']
  },
  {
    title: '查看 Git 状态',
    body: 'git status',
    description: '示例命令，仅适用于 Git 仓库，不会自动执行。',
    tags: ['示例', 'git']
  }
] as const

function samples(): typeof POWERSHELL_SAMPLES | typeof ZSH_SAMPLES {
  return process.platform === 'darwin' ? ZSH_SAMPLES : POWERSHELL_SAMPLES
}

export function seedIfEmpty(db: AppDatabase): void {
  const now = new Date().toISOString()
  const existingGeneral = db.prepare('SELECT id FROM projects WHERE id = ?').get(GENERAL_PROJECT_ID)
  if (!existingGeneral) {
    db.prepare(
      `INSERT INTO projects (
        id, name, description, root_path, default_shell, color, icon, kind, sort_order, archived_at, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, '#3d6fbd', '', 'general', -1, NULL, ?, ?)`
    ).run(
      GENERAL_PROJECT_ID,
      '通用命令',
      '不绑定工作目录的命令',
      process.platform === 'darwin' ? 'zsh' : 'pwsh',
      now,
      now
    )
  }

  const commandCount = db.prepare('SELECT COUNT(*) AS count FROM commands').get() as {
    count: number
  }
  if (commandCount.count > 0) {
    return
  }
  const insert = db.prepare(
    `INSERT INTO commands (
      id, project_id, category_id, title, description, body, command_type, shell_type, cwd_override,
      risk_level, favorite, is_sample, use_count, last_used_at, title_norm, meta_norm, body_norm, search_norm,
      created_at, updated_at
    ) VALUES (
      @id, @projectId, NULL, @title, @description, @body, 'single', 'inherit', NULL,
      'normal', 0, 1, 0, NULL, @titleNorm, @metaNorm, @bodyNorm, @searchNorm, @now, @now
    )`
  )
  const insertTag = db.prepare('INSERT INTO tags (id, name) VALUES (?, ?)')
  const findTag = db.prepare('SELECT id FROM tags WHERE name = ?')
  const link = db.prepare('INSERT INTO command_tags (command_id, tag_id) VALUES (?, ?)')
  const seed = db.transaction(() => {
    for (const sample of samples()) {
      const id = randomUUID()
      const titleNorm = normalizeText(sample.title)
      const metaNorm = normalizeText([sample.description, '通用命令', ...sample.tags].join('\n'))
      const bodyNorm = normalizeText(sample.body)
      insert.run({
        id,
        projectId: GENERAL_PROJECT_ID,
        title: sample.title,
        description: sample.description,
        body: sample.body,
        titleNorm,
        metaNorm,
        bodyNorm,
        searchNorm: [titleNorm, metaNorm, bodyNorm].join('\n'),
        now
      })
      for (const tag of sample.tags) {
        const found = findTag.get(tag) as { id: string } | undefined
        const tagId = found?.id ?? randomUUID()
        if (!found) {
          insertTag.run(tagId, tag)
        }
        link.run(id, tagId)
      }
    }
  })
  seed()
}
