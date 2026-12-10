import { execFileSync } from 'node:child_process'
import { AppError } from '@shared/errors'
import type { ShellChoice, ShellDetection, ShellKind } from '@shared/types'

export function detectShells(): ShellDetection {
  return {
    pwsh: findExecutable('pwsh.exe'),
    powershell: findExecutable('powershell.exe')
  }
}

export function resolveShell(
  choice: ShellChoice | 'auto',
  projectDefault: ShellKind,
  detected: ShellDetection
): { kind: ShellKind; path: string } {
  const preferred: ShellKind | 'auto' =
    choice === 'inherit' ? projectDefault : choice === 'auto' ? 'auto' : choice
  if (preferred === 'pwsh' || preferred === 'auto') {
    if (detected.pwsh) {
      return { kind: 'pwsh', path: detected.pwsh }
    }
    if (preferred === 'pwsh') {
      throw new AppError(
        'shell_missing',
        '没有找到 PowerShell 7（pwsh.exe）。可以改用 Windows PowerShell 5.1。'
      )
    }
  }
  if (detected.powershell) {
    return { kind: 'powershell', path: detected.powershell }
  }
  throw new AppError('shell_missing', '没有找到可用的 PowerShell。')
}

function findExecutable(fileName: string): string | null {
  try {
    const output = execFileSync('where.exe', [fileName], { encoding: 'utf8', windowsHide: true })
    const line = output
      .split(/\r?\n/)
      .map((item) => item.trim())
      .find((item) => item.length > 0)
    return line ?? null
  } catch {
    return null
  }
}
