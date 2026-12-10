
const SCRIPT = `
$ErrorActionPreference = 'Continue'
try {
  if (-not $global:ChInstalled) {
    $global:ChInstalled = $true
    $global:ChPrompts = 0
    try { $global:ChOriginalPrompt = $function:Prompt } catch { $global:ChOriginalPrompt = $null }
    function global:Prompt {
      $previousOk = $?
      $previousCode = 0
      if (Test-Path variable:global:LASTEXITCODE) { $previousCode = $global:LASTEXITCODE }
      $global:ChPrompts = $global:ChPrompts + 1
      if ($global:ChPrompts -gt 1) {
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
        if ($global:ChOriginalPrompt) { $text = & $global:ChOriginalPrompt }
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

export function encodePowerShellCommand(source: string): string {
  return Buffer.from(source, 'utf16le').toString('base64')
}

export function quotePowerShell(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

export function buildShellArgs(
  shell: 'pwsh' | 'powershell',
  cwd: string,
  noProfile: boolean
): string[] {
  const source =
    shell === 'powershell'
      ? `Set-Location -LiteralPath ${quotePowerShell(cwd)}\r\n${SCRIPT}`
      : SCRIPT
  const args = noProfile ? ['-NoProfile'] : []
  args.push('-NoExit')
  if (shell === 'pwsh') {
    args.push('-WorkingDirectory', cwd)
  }
  args.push('-EncodedCommand', encodePowerShellCommand(source))
  return args
}
