$ErrorActionPreference = 'Stop'
Import-Module PSReadLine
$path = Join-Path $PSScriptRoot 'psreadline_probe.txt'
if (Test-Path $path) { Remove-Item $path -Force }
Set-PSReadLineOption -HistorySavePath $path -HistorySaveStyle SaveIncrementally
$methods = [Microsoft.PowerShell.PSConsoleReadLine].GetMethods() | Where-Object { $_.Name -match 'History' }
$methods | ForEach-Object { $_.ToString() }
$adder = [Microsoft.PowerShell.PSConsoleReadLine].GetMethods() | Where-Object { $_.Name -eq 'AddToHistory' } | Select-Object -First 1
if (-not $adder) { throw 'AddToHistory missing' }
[Microsoft.PowerShell.PSConsoleReadLine]::AddToHistory('Get-Location')
[Microsoft.PowerShell.PSConsoleReadLine]::AddToHistory('Write-Output "中文"')
[Microsoft.PowerShell.PSConsoleReadLine]::AddToHistory("Get-ChildItem -LiteralPath 'C:\Program Files\空 格'")
$here = @"
`$a = @'
hello
world
'@
"@
[Microsoft.PowerShell.PSConsoleReadLine]::AddToHistory($here)
[Microsoft.PowerShell.PSConsoleReadLine]::AddToHistory("Get-Date`r`nWrite-Output 'line2'")
Write-Output 'FILE-START'
Get-Content -Raw -Encoding UTF8 $path
Write-Output 'FILE-END'
