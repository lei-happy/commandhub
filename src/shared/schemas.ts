import { z } from 'zod'

const shellKind = z.enum(['pwsh', 'powershell', 'zsh'])
const shellChoice = z.enum(['inherit', 'pwsh', 'powershell', 'zsh'])
const riskLevel = z.enum(['normal', 'caution', 'danger'])
const id = z.string().uuid()

export const projectInputSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).default(''),
  rootPath: z.string().max(1024).nullable(),
  defaultShell: shellKind,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  icon: z.string().max(8).default('')
})

export const projectIdSchema = z.object({ id })

export const commandInputSchema = z.object({
  id: id.optional(),
  projectId: id,
  categoryName: z.string().trim().max(40).default(''),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).default(''),
  body: z.string().min(1).max(100_000),
  shellType: shellChoice,
  cwdOverride: z.string().max(1024).nullable(),
  riskLevel,
  favorite: z.boolean(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12)
})

export const commandIdSchema = z.object({ id })

export const favoriteSchema = z.object({ id, favorite: z.boolean() })

export const searchQuerySchema = z.object({
  text: z.string().max(200).default(''),
  scope: z.enum(['all', 'project', 'favorites', 'recent', 'history']),
  projectId: id.nullable(),
  sort: z.enum(['relevance', 'updated', 'lastUsed', 'useCount', 'title']),
  includeArchived: z.boolean().default(false)
})

export const historyListSchema = z.object({
  text: z.string().max(200).default(''),
  projectId: id.nullable().optional(),
  source: z.enum(['psreadline', 'zsh_history', 'execution', 'all']).default('all')
})

export const historyImportSchema = z.object({
  path: z.string().min(1).max(1024),
  mode: z.enum(['all', 'skip-sensitive', 'redact'])
})

export const historyPathSchema = z.object({ path: z.string().min(1).max(1024) })

export const historyIdsSchema = z.object({ ids: z.array(id).min(1).max(5000) })

export const historyAssignSchema = z.object({
  ids: z.array(id).min(1).max(5000),
  projectId: id.nullable()
})

export const historySaveSchema = z.object({
  id,
  title: z.string().trim().min(1).max(120),
  projectId: id
})

export const terminalCreateSchema = z.object({
  projectId: id.nullable(),
  shell: shellKind.nullable(),
  cwd: z.string().max(1024).nullable(),
  cols: z.number().int().min(20).max(500),
  rows: z.number().int().min(5).max(200)
})

export const terminalIdSchema = z.object({ id: z.string().uuid() })

export const terminalResizeSchema = z.object({
  id: z.string().uuid(),
  cols: z.number().int().min(20).max(500),
  rows: z.number().int().min(5).max(200)
})

export const terminalInputSchema = z.object({
  id: z.string().uuid(),
  data: z.string().max(100_000)
})

export const prepareSchema = z.object({
  mode: z.enum(['fill', 'run-session', 'run-subprocess', 'new-session']),
  commandId: id.nullable(),
  body: z.string().max(100_000).nullable(),
  projectId: id.nullable(),
  sessionId: z.string().uuid().nullable(),
  cwdOverride: z.string().max(1024).nullable(),
  shell: shellChoice.nullable()
})

export const executeSchema = z.object({
  planId: z.string().uuid(),
  danger: z.boolean(),
  cwdMismatch: z.boolean(),
  manualIdle: z.boolean()
})

export const cancelSchema = z.object({
  runId: z.string().uuid().nullable(),
  sessionId: z.string().uuid().nullable()
})

export const settingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']),
  terminalTheme: z.enum(['dark', 'light']),
  noProfile: z.boolean(),
  preferredShell: z.enum(['auto', 'pwsh', 'powershell', 'zsh']),
  shellPath: z
    .string()
    .max(1024)
    .nullable()
    .default(null)
    .transform((value) => (value && value.trim().length > 0 ? value.trim() : null)),
  openAtLogin: z.boolean().default(false),
  skipRunHint: z.boolean().default(false),
  locale: z.enum(['system', 'zh-CN', 'en'])
})

export const terminalRenameSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(80)
})

export const pathSchema = z.object({ path: z.string().min(1).max(1024) })

export const jsonImportSchema = z.object({
  path: z.string().min(1).max(1024),
  mode: z.enum(['skip', 'copy', 'overwrite']),
  includeHistory: z.boolean(),
  includeRuns: z.boolean()
})

export const jsonExportSchema = z.object({
  path: z.string().min(1).max(1024),
  includeHistory: z.boolean(),
  includeRuns: z.boolean()
})

export const externalUrlSchema = z.object({
  url: z.string().url().max(2000)
})

export const emptySchema = z.object({}).strict()
