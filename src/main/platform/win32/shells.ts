import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '@shared/errors'
import { shellMismatchMessage } from '@shared/platform'
import type { ShellChoice, ShellDetection, ShellInstall, ShellKind } from '@shared/types'
import { samePath } from '../../paths'

const SHELL_NAMES = ['pwsh.exe', 'powershell.exe', 'pwsh-preview.exe'] as const

let cached: ShellDetection | null = null

export function detectShells(): ShellDetection {
  if (cached) {
    return cached
  }
  const installs: ShellInstall[] = []
  const candidates = collectCandidates()
  const aliases = candidates.filter((filePath) => /\\windowsapps\\/i.test(filePath))
  const regular = candidates.filter((filePath) => !/\\windowsapps\\/i.test(filePath))
  for (const filePath of regular) {
    const install = probeInstall(filePath)
    if (install) {
      installs.push(install)
    }
  }
  for (const filePath of aliases) {
    const kind = kindFromPath(filePath)
    if (installs.some((item) => item.kind === kind)) {
      continue
    }
    const install = probeInstall(filePath)
    if (install) {
      installs.push(install)
    }
  }
  cached = finalizeShellDetection(installs)
  return cached
}

export function finalizeShellDetection(installs: ShellInstall[]): ShellDetection {
  const sorted = [...installs].sort(compareInstalls)
  const counts = new Map<string, number>()
  for (const item of sorted) {
    counts.set(item.label, (counts.get(item.label) ?? 0) + 1)
  }
  const labeled = sorted.map((item) => {
    if ((counts.get(item.label) ?? 0) < 2) {
      return item
    }
    return { ...item, label: `${item.label}（${path.basename(path.dirname(item.path))}）` }
  })
  return {
    installs: labeled,
    pwsh: labeled.find((item) => item.kind === 'pwsh')?.path ?? null,
    powershell: labeled.find((item) => item.kind === 'powershell')?.path ?? null,
    zsh: labeled.find((item) => item.kind === 'zsh')?.path ?? null
  }
}

export function resolveShell(
  choice: ShellChoice | 'auto',
  projectDefault: ShellKind,
  detected: ShellDetection,
  preferredPath: string | null = null
): { kind: ShellKind; path: string; label: string } {
  let requested: ShellKind | 'auto' = choice === 'inherit' ? projectDefault : choice
  if (requested === 'zsh') {
    if (choice === 'inherit') {
      requested = 'auto'
    } else {
      throw new AppError('shell_mismatch', shellMismatchMessage('zsh'))
    }
  }
  const preferred = preferredPath
    ? detected.installs.find((item) => samePath(item.path, preferredPath))
    : undefined
  if (
    preferred &&
    preferred.kind !== 'zsh' &&
    (requested === 'auto' || preferred.kind === requested)
  ) {
    return { kind: preferred.kind, path: preferred.path, label: preferred.label }
  }
  const install = pickInstall(detected, requested)
  if (!install) {
    if (requested === 'pwsh') {
      throw new AppError(
        'shell_missing',
        '没有找到 PowerShell 7（pwsh.exe）。可以改用 Windows PowerShell 5.1。'
      )
    }
    throw new AppError('shell_missing', '没有找到可用的 PowerShell。')
  }
  return { kind: install.kind, path: install.path, label: install.label }
}

export function shellInstallLabel(
  kind: ShellKind,
  version: string,
  edition: string,
  filePath: string
): string {
  const preview = /preview/i.test(version) || /preview/i.test(filePath)
  if (kind === 'powershell' || edition.toLowerCase() === 'desktop') {
    return `Windows PowerShell ${version}`
  }
  if (kind === 'zsh') {
    return version ? `zsh ${version}` : 'zsh'
  }
  return preview ? `PowerShell ${version} 预览版` : `PowerShell ${version}`
}

function pickInstall(detected: ShellDetection, kind: ShellKind | 'auto'): ShellInstall | null {
  if (kind === 'powershell') {
    return detected.installs.find((item) => item.kind === 'powershell') ?? null
  }
  if (kind === 'zsh') {
    return null
  }
  const pwsh = detected.installs.find((item) => item.kind === 'pwsh')
  if (pwsh) {
    return pwsh
  }
  if (kind === 'auto') {
    return detected.installs.find((item) => item.kind === 'powershell') ?? null
  }
  return null
}

function compareInstalls(left: ShellInstall, right: ShellInstall): number {
  const leftRank = shellRank(left.kind)
  const rightRank = shellRank(right.kind)
  if (leftRank !== rightRank) {
    return leftRank - rightRank
  }
  return compareVersions(left.version, right.version)
}

function shellRank(kind: ShellKind): number {
  switch (kind) {
    case 'pwsh':
      return 0
    case 'powershell':
      return 1
    case 'zsh':
      return 2
    default: {
      const neverKind: never = kind
      return neverKind
    }
  }
}

function compareVersions(left: string, right: string): number {
  const leftParts = versionParts(left)
  const rightParts = versionParts(right)
  const length = Math.max(leftParts.length, rightParts.length)
  for (let index = 0; index < length; index += 1) {
    const diff = (rightParts[index] ?? 0) - (leftParts[index] ?? 0)
    if (diff !== 0) {
      return diff
    }
  }
  const leftPreview = /preview|rc|alpha|beta/i.test(left)
  const rightPreview = /preview|rc|alpha|beta/i.test(right)
  if (leftPreview !== rightPreview) {
    return leftPreview ? 1 : -1
  }
  return 0
}

function versionParts(version: string): number[] {
  return version
    .split(/[^0-9]+/u)
    .filter((part) => part.length > 0)
    .map((part) => Number(part))
}

function collectCandidates(): string[] {
  const found = new Map<string, string>()
  const add = (filePath: string | null | undefined): void => {
    if (!filePath) {
      return
    }
    const trimmed = filePath.trim().replace(/^"|"$/g, '')
    if (!trimmed || /\\syswow64\\/i.test(trimmed)) {
      return
    }
    const base = path.basename(trimmed).toLowerCase()
    if (!SHELL_NAMES.includes(base as (typeof SHELL_NAMES)[number])) {
      return
    }
    let resolved: string
    try {
      if (!fs.existsSync(trimmed)) {
        return
      }
      resolved = path.resolve(trimmed)
    } catch {
      return
    }
    const key = resolved.toLocaleLowerCase()
    if (!found.has(key)) {
      found.set(key, resolved)
    }
  }

  for (const name of SHELL_NAMES) {
    for (const line of whereLines(name)) {
      add(line)
    }
  }
  const windows = process.env.SystemRoot || 'C:\\Windows'
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files'
  add(path.join(windows, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'))
  add(path.join(programFiles, 'PowerShell', '7', 'pwsh.exe'))
  add(path.join(programFiles, 'PowerShell', '7-preview', 'pwsh.exe'))
  for (const location of registryInstallLocations()) {
    add(path.join(location, 'pwsh.exe'))
    add(path.join(location, 'pwsh-preview.exe'))
  }
  return [...found.values()]
}

function whereLines(fileName: string): string[] {
  try {
    return decodeConsole(
      execFileSync('where.exe', [fileName], {
        windowsHide: true,
        timeout: 5000,
        stdio: ['ignore', 'pipe', 'pipe']
      })
    )
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
  } catch {
    return []
  }
}

function registryInstallLocations(): string[] {
  const keys = [
    'HKLM\\SOFTWARE\\Microsoft\\PowerShellCore\\InstalledVersions',
    'HKCU\\SOFTWARE\\Microsoft\\PowerShellCore\\InstalledVersions'
  ]
  const locations: string[] = []
  for (const key of keys) {
    try {
      const output = decodeConsole(
        execFileSync('reg.exe', ['query', key, '/s'], {
          windowsHide: true,
          timeout: 5000,
          stdio: ['ignore', 'pipe', 'pipe']
        })
      )
      for (const match of output.matchAll(/InstallLocation\s+REG_\w+\s+(.+)/giu)) {
        const location = match[1]?.trim()
        if (location) {
          locations.push(location)
        }
      }
    } catch {
      continue
    }
  }
  return locations
}

function probeInstall(filePath: string): ShellInstall | null {
  try {
    const output = decodeConsole(
      execFileSync(
        filePath,
        [
          '-NoLogo',
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          "$PSVersionTable.PSVersion.ToString() + '|' + $PSVersionTable.PSEdition"
        ],
        { windowsHide: true, timeout: 8000, stdio: ['ignore', 'pipe', 'pipe'] }
      )
    )
    const line = output
      .split(/\r?\n/u)
      .map((item) => item.trim())
      .find((item) => /^\d+\.\d+[^\s|]*\|/u.test(item))
    if (!line) {
      return null
    }
    const [version, edition = ''] = line.split('|')
    if (!version) {
      return null
    }
    const kind = kindFromPath(filePath)
    return {
      kind,
      path: filePath,
      version,
      edition,
      label: shellInstallLabel(kind, version, edition, filePath)
    }
  } catch {
    return null
  }
}

function kindFromPath(filePath: string): ShellKind {
  return path.basename(filePath).toLowerCase() === 'powershell.exe' ? 'powershell' : 'pwsh'
}

function decodeConsole(output: Buffer | string): string {
  const buffer = Buffer.isBuffer(output) ? output : Buffer.from(output)
  const text =
    buffer.length >= 2 && buffer[1] === 0 ? buffer.toString('utf16le') : buffer.toString('utf8')
  return text.replace(/^\uFEFF/u, '')
}
