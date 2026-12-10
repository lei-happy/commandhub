import fs from 'node:fs'
import path from 'node:path'

const SCRIPT = `
$ErrorActionPreference = 'Continue'
try {
  if (-not $script:ChInstalled) {
    $script:ChInstalled = $true
    $script:ChPrompts = 0
    try { $script:ChOriginalPrompt = $function:Prompt } catch { $script:ChOriginalPrompt = $null }
    function global:Prompt {
      $previousOk = $?
      $previousCode = 0
      if (Test-Path variable:global:LASTEXITCODE) { $previousCode = $global:LASTEXITCODE }
      $script:ChPrompts = $script:ChPrompts + 1
      if ($script:ChPrompts -gt 1) {
        $flag = 'True'
        if (-not $previousOk) { $flag = 'False' }
        Write-Host -NoNewline "$([char]27)]7771;D;$previousCode;$flag$([char]7)"
      }
      $cwd = ''
      try { $cwd = (Get-Location).Path } catch { $cwd = '' }
      $enc = [uri]::EscapeDataString([string]$cwd)
      Write-Host -NoNewline "$([char]27)]7771;A$([char]7)"
      $text = 'PS> '
      try {
        if ($script:ChOriginalPrompt) { $text = & $script:ChOriginalPrompt }
      } catch {
        $text = 'PS> '
      }
      if ($null -eq $text) { $text = '' }
      return ([string]$text + "$([char]27)]7771;B;$enc$([char]7)")
    }
  }
  Write-Host -NoNewline "$([char]27)]7771;I$([char]7)"
} catch {
  Write-Host -NoNewline "$([char]27)]7771;F$([char]7)"
}
`.trim()

export function ensureIntegrationScript(userData: string): string {
  const dir = path.join(userData, 'shell')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'commandhub-integration.ps1')
  const body = `\uFEFF${SCRIPT}\r\n`
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== body) {
    fs.writeFileSync(file, body, 'utf8')
  }
  return file
}

export function quotePowerShell(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

export function buildShellArgs(
  shell: 'pwsh' | 'powershell',
  cwd: string,
  scriptPath: string,
  noProfile: boolean
): string[] {
  const dot = `. ${quotePowerShell(scriptPath)}`
  if (shell === 'pwsh') {
    const args = noProfile ? ['-NoProfile'] : []
    args.push('-NoExit', '-WorkingDirectory', cwd, '-Command', dot)
    return args
  }
  const args = noProfile ? ['-NoProfile'] : []
  args.push('-NoExit', '-Command', `Set-Location -LiteralPath ${quotePowerShell(cwd)}; ${dot}`)
  return args
}
