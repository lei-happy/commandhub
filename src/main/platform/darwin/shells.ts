import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { AppError } from '@shared/errors'
import { shellMismatchMessage } from '@shared/platform'
import type { ShellChoice, ShellDetection, ShellKind } from '@shared/types'

const ZSH_PATH = '/bin/zsh'

let cached: ShellDetection | null = null

export function detectShells(): ShellDetection {
  if (cached) {
    return cached
  }
  cached = detectZsh()
  return cached
}

export function detectZsh(): ShellDetection {
  if (!fs.existsSync(ZSH_PATH)) {
    return { installs: [], pwsh: null, powershell: null, zsh: null }
  }
  let version: string
  try {
    const output = execFileSync(ZSH_PATH, ['--version'], {
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    version = /zsh\s+(\S+)/u.exec(output)?.[1] ?? ''
  } catch {
    version = ''
  }
  return {
    installs: [
      {
        kind: 'zsh',
        path: ZSH_PATH,
        version,
        edition: 'zsh',
        label: version ? `zsh ${version}` : 'zsh'
      }
    ],
    pwsh: null,
    powershell: null,
    zsh: ZSH_PATH
  }
}

export function resolveShell(
  choice: ShellChoice | 'auto',
  projectDefault: ShellKind,
  detected: ShellDetection,
  preferredPath: string | null = null
): { kind: ShellKind; path: string; label: string } {
  void projectDefault
  if (choice === 'pwsh' || choice === 'powershell') {
    throw new AppError('shell_mismatch', shellMismatchMessage(choice))
  }
  void preferredPath
  const install = detected.installs.find((item) => item.kind === 'zsh') ?? null
  if (!install) {
    throw new AppError('shell_missing', '没有找到 /bin/zsh。')
  }
  return { kind: 'zsh', path: install.path, label: install.label }
}
