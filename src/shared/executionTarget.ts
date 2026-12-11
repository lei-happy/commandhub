import type { ExecutionMode, SessionState } from './types'

export function modeUsesSession(mode: ExecutionMode): boolean {
  return mode === 'fill' || mode === 'run-session'
}

export function quickRunMode(
  state: SessionState | null | undefined
): 'run-session' | 'new-session' {
  return state === 'idle' ? 'run-session' : 'new-session'
}

export function cwdMismatchForSession(
  mode: ExecutionMode,
  expected: string | null,
  sessionCwd: string | null | undefined,
  pathsMatch: (left: string, right: string) => boolean
): boolean {
  if (!modeUsesSession(mode) || !expected || sessionCwd === undefined) {
    return false
  }
  if (sessionCwd === null) {
    return true
  }
  return !pathsMatch(sessionCwd, expected)
}

export function withDirectoryChange(
  cwd: string | null,
  line: string,
  quote: (value: string) => string
): string {
  if (!cwd) {
    return line
  }
  return `Set-Location -LiteralPath ${quote(cwd)}; ${line}`
}
