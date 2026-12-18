import { describe, expect, it } from 'vitest'
import { AppError } from '../../src/shared/errors'
import { finalizeShellDetection, resolveShell } from '../../src/main/platform/win32/shells'
import { resolveShell as resolveZsh } from '../../src/main/platform/darwin/shells'
import type { ShellInstall } from '../../src/shared/types'

const installs: ShellInstall[] = [
  {
    kind: 'pwsh',
    path: 'C:\\Program Files\\PowerShell\\7.4\\pwsh.exe',
    version: '7.4.6',
    edition: 'Core',
    label: 'PowerShell 7.4.6'
  },
  {
    kind: 'pwsh',
    path: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
    version: '7.6.11',
    edition: 'Core',
    label: 'PowerShell 7.6.11'
  },
  {
    kind: 'pwsh',
    path: 'C:\\Program Files\\PowerShell\\7-preview\\pwsh.exe',
    version: '7.5.0-preview.5',
    edition: 'Core',
    label: 'PowerShell 7.5.0-preview.5 预览版'
  },
  {
    kind: 'powershell',
    path: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    version: '5.1.26100.10068',
    edition: 'Desktop',
    label: 'Windows PowerShell 5.1.26100.10068'
  }
]

describe('shell detection', () => {
  it('puts the newest PowerShell 7 ahead of preview and Windows PowerShell', () => {
    const detected = finalizeShellDetection(installs)
    expect(detected.installs.map((item) => item.version)).toEqual([
      '7.6.11',
      '7.5.0-preview.5',
      '7.4.6',
      '5.1.26100.10068'
    ])
    expect(detected.pwsh).toMatch(/PowerShell\\7\\pwsh\.exe$/i)
    expect(detected.powershell).toMatch(/powershell\.exe$/i)
  })

  it('adds the folder name when two installs share a label', () => {
    const detected = finalizeShellDetection([
      installs[0],
      {
        ...installs[0],
        path: 'C:\\Tools\\pwsh\\pwsh.exe'
      }
    ])
    expect(detected.installs.map((item) => item.label)).toEqual([
      'PowerShell 7.4.6（7.4）',
      'PowerShell 7.4.6（pwsh）'
    ])
  })

  it('uses the selected install for the same family', () => {
    const detected = finalizeShellDetection(installs)
    const resolved = resolveShell('inherit', 'pwsh', detected, installs[0].path)
    expect(resolved.path).toBe(installs[0].path)
    expect(resolved.label).toBe('PowerShell 7.4.6')
  })

  it('keeps an explicit PowerShell 7 command off Windows PowerShell', () => {
    const detected = finalizeShellDetection(installs)
    const resolved = resolveShell('pwsh', 'powershell', detected, installs[3].path)
    expect(resolved.kind).toBe('pwsh')
    expect(resolved.path).toMatch(/PowerShell\\7\\pwsh\.exe$/i)
  })

  it('uses the selected Windows PowerShell when the choice is automatic', () => {
    const detected = finalizeShellDetection(installs)
    const resolved = resolveShell('auto', 'pwsh', detected, installs[3].path)
    expect(resolved.kind).toBe('powershell')
  })

  it('falls back to the newest PowerShell 7 when nothing is selected', () => {
    const detected = finalizeShellDetection(installs)
    const resolved = resolveShell('auto', 'powershell', detected, null)
    expect(resolved.label).toBe('PowerShell 7.6.11')
  })

  it('refuses a zsh command on Windows and keeps inherit on the local shell', () => {
    const detected = finalizeShellDetection(installs)
    expect(() => resolveShell('zsh', 'pwsh', detected, null)).toThrow(AppError)
    const inherited = resolveShell('inherit', 'zsh', detected, null)
    expect(inherited.kind).toBe('pwsh')
    expect(inherited.label).toBe('PowerShell 7.6.11')
  })
})

describe('zsh detection', () => {
  const detected = {
    installs: [
      {
        kind: 'zsh' as const,
        path: '/bin/zsh',
        version: '5.9',
        edition: 'zsh',
        label: 'zsh 5.9'
      }
    ],
    pwsh: null,
    powershell: null,
    zsh: '/bin/zsh'
  }

  it('uses /bin/zsh for inherit even when the project recorded PowerShell', () => {
    const resolved = resolveZsh('inherit', 'pwsh', detected, null)
    expect(resolved).toEqual({ kind: 'zsh', path: '/bin/zsh', label: 'zsh 5.9' })
  })

  it('refuses PowerShell on macOS', () => {
    expect(() => resolveZsh('pwsh', 'zsh', detected, null)).toThrow(AppError)
    expect(() => resolveZsh('powershell', 'zsh', detected, null)).toThrow(AppError)
  })
})
