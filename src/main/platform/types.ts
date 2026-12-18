import type { ParsedHistory } from '@shared/historyFormat'
import type { ShellChoice, ShellDetection, ShellKind } from '@shared/types'

export interface SessionLaunch {
  args: string[]
  cwd: string
  env: Record<string, string>
  useConpty: boolean
  cleanupPath: string | null
}

export interface WrittenScript {
  path: string
  sourceLine: string
}

export interface SubprocessLaunch {
  args: string[]
  windowsHide: boolean
}

export interface SessionLaunchInput {
  shell: ShellKind
  shellPath: string
  cwd: string
  noProfile: boolean
  userData: string
}

export interface PlatformHost {
  id: 'win32' | 'darwin'
  supports(kind: ShellKind): boolean
  hostFallback(): ShellKind
  assertCommandShell(choice: ShellChoice): void
  detectShells(): ShellDetection
  resolveShell(
    choice: ShellChoice | 'auto',
    projectDefault: ShellKind,
    detected: ShellDetection,
    preferredPath: string | null
  ): { kind: ShellKind; path: string; label: string }
  launchSession(input: SessionLaunchInput): SessionLaunch
  writeScript(dir: string, body: string): WrittenScript
  prefixDirectory(cwd: string, line: string): string
  subprocessLaunch(scriptPath: string): SubprocessLaunch
  parseHistory(content: string): ParsedHistory
  historySource: 'psreadline' | 'zsh_history'
}
