import type { HistorySource, ShellKind } from './types'

export function shellSupported(platform: string, kind: ShellKind): boolean {
  switch (kind) {
    case 'pwsh':
    case 'powershell':
      return platform === 'win32'
    case 'zsh':
      return platform === 'darwin'
    default: {
      const neverKind: never = kind
      return neverKind
    }
  }
}

export function hostDefaultShell(platform: string): ShellKind {
  return platform === 'darwin' ? 'zsh' : 'pwsh'
}

export function shellDisplayName(kind: ShellKind): string {
  switch (kind) {
    case 'pwsh':
      return 'PowerShell 7'
    case 'powershell':
      return 'Windows PowerShell'
    case 'zsh':
      return 'zsh'
    default: {
      const neverKind: never = kind
      return neverKind
    }
  }
}

export function shellMismatchMessage(kind: ShellKind): string {
  switch (kind) {
    case 'zsh':
      return '这条命令是为 zsh 保存的，不能在 PowerShell 里执行。'
    case 'pwsh':
    case 'powershell':
      return '这条命令是为 PowerShell 保存的，不能在 zsh 里执行。'
    default: {
      const neverKind: never = kind
      return neverKind
    }
  }
}

export function parseShellKind(value: string, fallback: ShellKind): ShellKind {
  switch (value) {
    case 'pwsh':
    case 'powershell':
    case 'zsh':
      return value
    default:
      return fallback
  }
}

export function parseHistorySource(value: string): HistorySource {
  switch (value) {
    case 'psreadline':
    case 'zsh_history':
    case 'execution':
      return value
    default:
      return 'psreadline'
  }
}
