import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { OUTPUT_LIMIT, PLAN_TTL_MS } from '@shared/constants'
import { AppError } from '@shared/errors'
import {
  cwdMismatchForSession,
  modeUsesSession,
  withDirectoryChange
} from '@shared/executionTarget'
import { detectCommandType } from '@shared/search'
import { assessRisk } from '@shared/risk'
import { findSecrets, redactSecrets } from '@shared/redact'
import type {
  ExecutionMode,
  ExecutionPlan,
  ExecutionResult,
  ExecutionStatus,
  ShellChoice
} from '@shared/types'
import type { AppDatabase } from '../db/connection'
import { quotePowerShell } from '../terminal/integration'
import type { SessionManager } from '../terminal/sessionManager'
import { detectShells, resolveShell } from '../terminal/shells'
import { assertExistingDirectory, samePath } from '../paths'
import { getCommand, recordUse } from '../services/commandService'
import { recordExecutionHistory } from '../services/historyService'
import { getProject } from '../services/projectService'
import { getSettings } from '../services/settingsService'

interface StoredPlan {
  plan: ExecutionPlan
  body: string
  commandId: string | null
  commandTitle: string | null
  shellPath: string
  intendedCwd: string | null
}

export class ExecutionService {
  private readonly plans = new Map<string, StoredPlan>()
  private readonly children = new Map<string, ChildProcessWithoutNullStreams>()
  private readonly pending = new Map<string, { runId: string; started: number }>()

  constructor(
    private readonly sessions: SessionManager,
    private readonly userData: string,
    private readonly database: () => AppDatabase
  ) {
    this.sessions.on(
      'command-end',
      (event: { sessionId: string; exitCode: number | null; success: boolean }) => {
        const pendingRun = this.pending.get(event.sessionId)
        if (!pendingRun) {
          return
        }
        this.pending.delete(event.sessionId)
        this.finishRun(
          pendingRun.runId,
          event.success ? 'succeeded' : 'failed',
          event.exitCode,
          pendingRun.started
        )
      }
    )
  }

  prepare(input: {
    mode: ExecutionMode
    commandId: string | null
    body: string | null
    projectId: string | null
    sessionId: string | null
    cwdOverride: string | null
    shell: ShellChoice | null
  }): ExecutionPlan {
    const db = this.database()
    const command = input.commandId ? getCommand(db, input.commandId) : null
    const body = command?.body ?? input.body
    if (!body || body.trim().length === 0) {
      throw new AppError('empty_command', '没有可执行的命令')
    }
    const projectId = command?.projectId ?? input.projectId
    const project = projectId ? getProject(db, projectId) : null
    const commandType = detectCommandType(body)
    const shellChoice = input.shell ?? command?.shellType ?? 'inherit'
    const settings = getSettings(db)
    const resolved = resolveShell(
      shellChoice,
      project?.defaultShell ?? 'pwsh',
      detectShells(),
      settings.shellPath
    )
    const expected = input.cwdOverride || command?.cwdOverride || project?.rootPath || null
    if ((input.mode === 'run-subprocess' || input.mode === 'new-session') && expected) {
      assertExistingDirectory(expected)
    }
    const session =
      modeUsesSession(input.mode) && input.sessionId ? this.sessions.get(input.sessionId) : null
    const cwdMismatch = cwdMismatchForSession(
      input.mode,
      expected,
      session ? session.cwd : undefined,
      samePath
    )
    const risk = assessRisk(body, command?.riskLevel ?? 'normal')
    const now = Date.now()
    const plan: ExecutionPlan = {
      id: randomUUID(),
      mode: input.mode,
      body,
      commandType,
      commandId: command?.id ?? null,
      projectId: project?.id ?? null,
      projectName: project?.name ?? '未选择项目',
      sessionId: session?.id ?? null,
      sessionTitle: session?.title ?? null,
      cwd: expected,
      sessionCwd: session?.cwd ?? null,
      cwdMismatch,
      cwdKnown: session ? session.cwd !== null : expected !== null,
      shell: resolved.kind,
      shellLabel: resolved.label,
      riskLevel: risk.level,
      riskReasons: risk.reasons,
      sessionState: session?.state ?? null,
      note: planNote(input.mode, commandType),
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + PLAN_TTL_MS).toISOString()
    }
    this.plans.set(plan.id, {
      plan,
      body,
      commandId: command?.id ?? null,
      commandTitle: command?.title.trim() || null,
      shellPath: resolved.path,
      intendedCwd: expected
    })
    return plan
  }

  async execute(input: {
    planId: string
    danger: boolean
    cwdMismatch: boolean
    manualIdle: boolean
  }): Promise<ExecutionResult> {
    const stored = this.plans.get(input.planId)
    if (!stored) {
      throw new AppError('plan_missing', '执行计划不存在或已使用')
    }
    if (Date.parse(stored.plan.expiresAt) < Date.now()) {
      this.plans.delete(input.planId)
      throw new AppError('plan_expired', '执行计划已过期，请重新确认')
    }
    this.assertContext(stored)
    if (stored.plan.riskLevel !== 'normal' && !input.danger) {
      throw new AppError('needs_confirm', '这条命令需要额外确认')
    }
    if (stored.plan.cwdMismatch && !input.cwdMismatch) {
      throw new AppError('cwd_mismatch', '终端目录和命令目录不一致，需要确认后才能继续')
    }
    const result = await this.dispatch(stored, {
      manualIdle: input.manualIdle,
      changeDirectory: input.cwdMismatch && stored.plan.cwdMismatch
    })
    this.plans.delete(input.planId)
    return result
  }

  private dispatch(
    stored: StoredPlan,
    input: { manualIdle: boolean; changeDirectory: boolean }
  ): Promise<ExecutionResult> | ExecutionResult {
    switch (stored.plan.mode) {
      case 'fill':
        return this.fill(stored, input.manualIdle)
      case 'run-session':
        return this.runInSession(stored, input.changeDirectory)
      case 'run-subprocess':
        return this.runSubprocess(stored)
      case 'new-session':
        return this.runInNewSession(stored)
      default: {
        const neverMode: never = stored.plan.mode
        return neverMode
      }
    }
  }

  cancel(runId: string | null, sessionId: string | null): void {
    if (runId) {
      const child = this.children.get(runId)
      if (child) {
        child.kill()
      }
      this.finishRun(runId, 'cancelled', null, Date.now())
    }
    if (sessionId) {
      this.sessions.interrupt(sessionId)
    }
  }

  private fill(stored: StoredPlan, manualIdle: boolean): ExecutionResult {
    if (stored.plan.commandType === 'script') {
      throw new AppError('multiline_fill', '多行脚本不会逐行填入终端。请改用立即执行或新建终端。')
    }
    if (!stored.plan.sessionId) {
      throw new AppError('no_session', '请先选择一个终端')
    }
    const session = this.sessions.get(stored.plan.sessionId)
    if (session.state !== 'idle' && !manualIdle) {
      throw new AppError(
        'not_idle',
        '无法确认终端空闲。可以复制命令，或确认当前是本地空闲提示符后再填入。'
      )
    }
    if (!session.integration && !manualIdle) {
      throw new AppError('unknown_context', '终端状态未知，已拒绝自动填入。')
    }
    const line = stored.body.replace(/(?:\r?\n)+$/, '')
    this.sessions.write(stored.plan.sessionId, line)
    return {
      runId: null,
      status: 'unknown',
      exitCode: null,
      output: null,
      message: 'msgFilled'
    }
  }

  private async runInSession(
    stored: StoredPlan,
    changeDirectory: boolean
  ): Promise<ExecutionResult> {
    if (!stored.plan.sessionId) {
      throw new AppError('no_session', '请先选择一个终端')
    }
    let session = this.sessions.get(stored.plan.sessionId)
    if (session.state === 'starting') {
      await this.sessions.waitForIdle(session.id, 8_000)
      session = this.sessions.get(session.id)
    }
    if (session.state !== 'idle' || !session.integration) {
      throw new AppError(
        'not_idle',
        '终端还没有进入空闲，命令没有发送。请等提示符出现后再继续，或新建一个终端。'
      )
    }
    const invocation = this.invocationLine(stored.body)
    let line = invocation.line
    if (changeDirectory && stored.intendedCwd) {
      assertExistingDirectory(stored.intendedCwd)
      line = withDirectoryChange(stored.intendedCwd, line, quotePowerShell)
    }
    const run = this.startRun(stored, changeDirectory ? stored.intendedCwd : session.cwd, 'running')
    this.pending.set(session.id, run)
    this.sessions.write(session.id, `${line}\r`)
    this.applyCommandTitle(session.id, stored.commandTitle)
    return {
      runId: run.runId,
      status: 'running',
      exitCode: null,
      output: null,
      message: 'msgSent'
    }
  }

  private async runInNewSession(stored: StoredPlan): Promise<ExecutionResult> {
    const cwd = stored.intendedCwd ?? homeDirectory()
    assertExistingDirectory(cwd)
    const project = stored.plan.projectId
      ? getProject(this.database(), stored.plan.projectId)
      : null
    const created = this.sessions.create({
      shell: stored.plan.shell,
      shellPath: stored.shellPath,
      projectId: stored.plan.projectId,
      projectName: project?.name ?? stored.plan.projectName,
      cwd,
      cols: 120,
      rows: 30,
      noProfile: getSettings(this.database()).noProfile,
      shellLabel: stored.plan.shellLabel,
      title: stored.commandTitle ?? undefined
    })
    const idle = await this.sessions.waitForIdle(created.id, 12_000)
    const fresh = this.sessions.get(created.id)
    if (!idle || fresh.state !== 'idle' || !fresh.cwd || !samePath(fresh.cwd, cwd)) {
      return {
        runId: null,
        status: 'unknown',
        exitCode: null,
        output: null,
        message: 'msgWrongDir'
      }
    }
    const invocation = this.invocationLine(stored.body)
    const run = this.startRun(stored, fresh.cwd, 'running')
    this.pending.set(fresh.id, run)
    this.sessions.write(fresh.id, `${invocation.line}\r`)
    return {
      runId: run.runId,
      status: 'running',
      exitCode: null,
      output: null,
      message: 'msgSentNew'
    }
  }

  private runSubprocess(stored: StoredPlan): Promise<ExecutionResult> {
    const cwd = stored.intendedCwd ?? homeDirectory()
    assertExistingDirectory(cwd)
    const script = writeScript(path.join(this.userData, 'tmp'), stored.body)
    const run = this.startRun(stored, cwd, 'running')
    return new Promise((resolve) => {
      const child = spawn(stored.shellPath, ['-NoProfile', '-File', script], {
        cwd,
        windowsHide: true,
        env: process.env
      })
      this.children.set(run.runId, child)
      let output = ''
      const push = (chunk: Buffer): void => {
        if (output.length < OUTPUT_LIMIT) {
          output += chunk.toString('utf8')
        }
      }
      child.stdout.on('data', push)
      child.stderr.on('data', push)
      child.on('error', () => {
        this.children.delete(run.runId)
        this.finishRun(run.runId, 'failed', null, run.started)
        resolve({
          runId: run.runId,
          status: 'failed',
          exitCode: null,
          output,
          message: 'msgSubprocessFailed'
        })
      })
      child.on('close', (code) => {
        this.children.delete(run.runId)
        fs.rmSync(script, { force: true })
        const status: ExecutionStatus = code === 0 ? 'succeeded' : 'failed'
        this.finishRun(run.runId, status, code, run.started)
        resolve({
          runId: run.runId,
          status,
          exitCode: code,
          output: output.slice(0, OUTPUT_LIMIT),
          message: 'msgSubprocessDone'
        })
      })
    })
  }

  private assertContext(stored: StoredPlan): void {
    if (!stored.plan.sessionId) {
      return
    }
    const session = this.sessions.get(stored.plan.sessionId)
    if (session.state !== stored.plan.sessionState) {
      throw new AppError('context_changed', '终端状态已变化，请重新确认')
    }
    const before = stored.plan.sessionCwd
    const after = session.cwd
    if (before === null && after === null) {
      return
    }
    if (!before || !after || !samePath(before, after)) {
      throw new AppError('context_changed', '终端目录已变化，请重新确认')
    }
  }

  private applyCommandTitle(sessionId: string, title: string | null): void {
    if (!title) {
      return
    }
    this.sessions.rename(sessionId, title)
  }

  private invocationLine(body: string): { line: string } {
    if (detectCommandType(body) === 'single') {
      return { line: body.replace(/(?:\r?\n)+$/, '') }
    }
    const script = writeScript(path.join(this.userData, 'tmp'), body)
    return { line: `. ${quotePowerShell(script)}` }
  }

  private startRun(
    stored: StoredPlan,
    cwd: string | null,
    status: ExecutionStatus
  ): { runId: string; started: number } {
    const db = this.database()
    const runId = randomUUID()
    const now = new Date().toISOString()
    const redacted = redactSecrets(stored.body)
    db.prepare(
      `INSERT INTO execution_runs (
        id, command_id, project_id, session_id, redacted_snapshot, cwd, shell_type, requested_at, started_at, finished_at, status, exit_code, duration_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, NULL)`
    ).run(
      runId,
      stored.commandId,
      stored.plan.projectId,
      stored.plan.sessionId,
      redacted.text,
      cwd,
      stored.plan.shell,
      now,
      now,
      status
    )
    if (stored.commandId) {
      recordUse(db, stored.commandId)
    }
    recordExecutionHistory(db, {
      body: stored.body,
      projectId: stored.plan.projectId,
      cwd,
      sensitive: findSecrets(stored.body).length > 0 || redacted.redacted
    })
    return { runId, started: Date.now() }
  }

  private finishRun(
    runId: string,
    status: ExecutionStatus,
    exitCode: number | null,
    started: number
  ): void {
    this.database()
      .prepare(
        `UPDATE execution_runs
         SET status = ?, exit_code = ?, finished_at = ?, duration_ms = ?
         WHERE id = ? AND status IN ('running', 'requested', 'unknown')`
      )
      .run(status, exitCode, new Date().toISOString(), Date.now() - started, runId)
  }
}

function planNote(mode: ExecutionMode, commandType: 'single' | 'script'): string {
  if (mode === 'fill') {
    return '只把命令填进终端，不按回车。'
  }
  if (mode === 'new-session') {
    return '将新建终端，并在命令目录中执行。退出码只在会话标记返回后确认，不会把终端进程的退出码当成这条命令的结果。'
  }
  if (mode === 'run-subprocess') {
    return '在独立进程执行，能得到退出码，但环境变量和工作目录的变化不会回到当前终端。'
  }
  if (commandType === 'script') {
    return '多行脚本会写成临时文件，再在终端里用点源执行。变量会留在该会话，退出码只在集成标记返回后确认。'
  }
  return '在当前终端执行。退出码只在会话标记返回后确认，不会把终端进程的退出码当成这条命令的结果。'
}

function homeDirectory(): string {
  return process.env.USERPROFILE || process.env.HOME || process.cwd()
}

function writeScript(dir: string, body: string): string {
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${randomUUID()}.ps1`)
  fs.writeFileSync(
    file,
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(body, 'utf8')])
  )
  return file
}
