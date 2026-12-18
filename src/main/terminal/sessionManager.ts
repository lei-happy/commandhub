import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import * as pty from 'node-pty'
import { AppError } from '@shared/errors'
import { shellDisplayName } from '@shared/platform'
import { isBracketedPaste, ptyWriteChunks, sessionTabTitle } from '@shared/terminalInput'
import type { SessionInfo, SessionState, ShellKind } from '@shared/types'
import { getPlatform } from '../platform'
import { pullMarkers } from './markers'

interface LiveSession {
  id: string
  shell: ShellKind
  projectId: string | null
  projectName: string
  initialCwd: string
  cwd: string | null
  integration: boolean
  state: SessionState
  exitCode: number | null
  title: string
  startedAt: string
  pty: pty.IPty | null
  cleanupPath: string | null
  buffer: string
  pendingBytes: number
  paused: boolean
}

export class SessionManager extends EventEmitter {
  private readonly sessions = new Map<string, LiveSession>()

  constructor(private readonly userData: string) {
    super()
  }

  list(): SessionInfo[] {
    return [...this.sessions.values()].map((session) => this.snapshot(session))
  }

  get(id: string): SessionInfo {
    return this.snapshot(this.require(id))
  }

  create(input: {
    shell: ShellKind
    shellPath: string
    projectId: string | null
    projectName: string
    cwd: string
    cols: number
    rows: number
    noProfile: boolean
    shellLabel?: string
    title?: string
  }): SessionInfo {
    const id = randomUUID()
    const shellName = input.shellLabel ?? shellDisplayName(input.shell)
    const title = sessionTabTitle(input.title, `${shellName} · ${input.projectName}`)
    const session: LiveSession = {
      id,
      shell: input.shell,
      projectId: input.projectId,
      projectName: input.projectName,
      initialCwd: input.cwd,
      cwd: null,
      integration: false,
      state: 'starting',
      exitCode: null,
      title,
      startedAt: new Date().toISOString(),
      pty: null,
      cleanupPath: null,
      buffer: '',
      pendingBytes: 0,
      paused: false
    }
    try {
      const launch = getPlatform().launchSession({
        shell: input.shell,
        shellPath: input.shellPath,
        cwd: input.cwd,
        noProfile: input.noProfile,
        userData: this.userData
      })
      session.cleanupPath = launch.cleanupPath
      session.pty = pty.spawn(input.shellPath, launch.args, {
        name: 'xterm-256color',
        cols: input.cols,
        rows: input.rows,
        cwd: launch.cwd,
        env: { ...shellEnvironment(), ...launch.env },
        useConpty: launch.useConpty
      })
      session.pty.onData((data) => this.onData(session, data))
      session.pty.onExit(({ exitCode }) => {
        session.state = 'exited'
        session.exitCode = exitCode
        removeSessionFiles(session)
        if (!this.sessions.has(session.id)) {
          return
        }
        this.emit('status', this.snapshot(session))
        this.emit('exit', { sessionId: session.id, exitCode })
      })
    } catch {
      session.state = 'failed'
      removeSessionFiles(session)
    }
    this.sessions.set(id, session)
    this.emit('status', this.snapshot(session))
    return this.snapshot(session)
  }

  write(id: string, data: string): void {
    const session = this.require(id)
    if (!session.pty || session.state === 'exited' || session.state === 'failed') {
      throw new AppError('session_closed', '终端已经退出')
    }
    const ptyProcess = session.pty
    for (const chunk of ptyWriteChunks(data)) {
      ptyProcess.write(chunk)
    }
    if (data.includes('\r') && !isBracketedPaste(data)) {
      session.state = session.integration ? 'running' : 'unknown'
      this.emit('status', this.snapshot(session))
    }
  }

  resize(id: string, cols: number, rows: number): void {
    const session = this.require(id)
    session.pty?.resize(cols, rows)
  }

  ack(id: string, bytes: number): void {
    const session = this.sessions.get(id)
    if (!session) {
      return
    }
    session.pendingBytes = Math.max(0, session.pendingBytes - bytes)
    if (session.paused && session.pendingBytes < 256_000) {
      session.paused = false
      session.pty?.resume()
    }
  }

  close(id: string): void {
    const session = this.sessions.get(id)
    if (!session) {
      return
    }
    this.sessions.delete(id)
    try {
      session.pty?.kill()
    } catch {
      session.state = 'exited'
    }
    removeSessionFiles(session)
    this.emit('exit', { sessionId: id, exitCode: session.exitCode })
  }

  rename(id: string, title: string): SessionInfo {
    const session = this.require(id)
    session.title = sessionTabTitle(title, title.trim())
    const snapshot = this.snapshot(session)
    this.emit('status', snapshot)
    return snapshot
  }

  interrupt(id: string): void {
    const session = this.require(id)
    if (!session.pty || session.state === 'exited' || session.state === 'failed') {
      return
    }
    session.pty.write('\u0003')
  }

  async waitForIdle(id: string, timeoutMs: number): Promise<boolean> {
    const current = this.require(id)
    if (current.state === 'idle' && current.cwd) {
      return true
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        cleanup()
        resolve(false)
      }, timeoutMs)
      const onStatus = (info: SessionInfo): void => {
        if (info.id !== id) {
          return
        }
        if (info.state === 'idle' && info.cwd) {
          cleanup()
          resolve(true)
          return
        }
        if (info.state === 'failed' || info.state === 'exited') {
          cleanup()
          resolve(false)
        }
      }
      const cleanup = (): void => {
        clearTimeout(timer)
        this.off('status', onStatus)
      }
      this.on('status', onStatus)
    })
  }

  closeAll(): void {
    const live = [...this.sessions.values()]
    this.sessions.clear()
    for (const session of live) {
      const ptyProcess = session.pty
      session.pty = null
      try {
        ptyProcess?.kill()
      } catch {
        // 进程可能已经退出。
      }
      removeSessionFiles(session)
    }
  }

  private onData(session: LiveSession, data: string): void {
    if (!this.sessions.has(session.id) || !session.pty) {
      return
    }
    session.buffer += data
    const pulled = pullMarkers(session.buffer)
    session.buffer = pulled.remain
    for (const marker of pulled.markers) {
      this.applyMarker(session, marker)
    }
    if (pulled.visible.length > 0) {
      session.pendingBytes += pulled.visible.length
      this.emit('output', { sessionId: session.id, data: pulled.visible })
      if (!session.paused && session.pendingBytes > 1_000_000) {
        session.paused = true
        session.pty?.pause()
      }
    }
  }

  private applyMarker(
    session: LiveSession,
    marker: ReturnType<typeof pullMarkers>['markers'][number]
  ): void {
    switch (marker.kind) {
      case 'ready':
        session.integration = true
        break
      case 'failed':
        session.integration = false
        session.state = 'unknown'
        break
      case 'prompt-start':
        break
      case 'prompt-end':
        session.integration = true
        session.cwd = marker.cwd ?? session.cwd
        session.state = 'idle'
        break
      case 'command-end':
        this.emit('command-end', {
          sessionId: session.id,
          exitCode: marker.exitCode ?? null,
          success: marker.success === true
        })
        break
      default: {
        const neverMarker: never = marker.kind
        void neverMarker
      }
    }
    this.emit('status', this.snapshot(session))
  }

  private require(id: string): LiveSession {
    const session = this.sessions.get(id)
    if (!session) {
      throw new AppError('not_found', '终端不存在')
    }
    return session
  }

  private snapshot(session: LiveSession): SessionInfo {
    return {
      id: session.id,
      shell: session.shell,
      projectId: session.projectId,
      projectName: session.projectName,
      initialCwd: session.initialCwd,
      cwd: session.cwd,
      integration: session.integration,
      state: session.state,
      exitCode: session.exitCode,
      title: session.title,
      startedAt: session.startedAt
    }
  }
}

function removeSessionFiles(session: LiveSession): void {
  if (!session.cleanupPath) {
    return
  }
  const target = session.cleanupPath
  session.cleanupPath = null
  try {
    fs.rmSync(target, { recursive: true, force: true })
  } catch {
    // 退出中的进程可能还占着这个临时目录。
  }
}

function shellEnvironment(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key === 'ELECTRON_RUN_AS_NODE') {
      continue
    }
    env[key] = value
  }
  return env
}
