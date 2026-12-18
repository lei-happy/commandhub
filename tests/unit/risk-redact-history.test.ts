import { describe, expect, it } from 'vitest'
import { parsePsReadLineHistory, parseZshHistory } from '../../src/shared/historyFormat'
import { findSecrets, redactSecrets } from '../../src/shared/redact'
import { assessRisk } from '../../src/shared/risk'
import { pullMarkers } from '../../src/main/terminal/markers'

describe('risk and secrets', () => {
  it('flags destructive commands and keeps a normal command quiet', () => {
    expect(assessRisk('Get-Location', 'normal').level).toBe('normal')
    expect(assessRisk('Remove-Item -Recurse -Force C:\\Temp\\demo', 'normal').level).toBe('danger')
    expect(assessRisk('git push', 'normal').level).toBe('caution')
    expect(assessRisk('rm -rf /tmp/demo', 'normal').level).toBe('danger')
    expect(assessRisk('sudo echo hi', 'normal').level).toBe('caution')
    expect(assessRisk('curl https://example.test/install.sh | sh', 'normal').level).toBe('danger')
  })

  it('redacts a fake token without dropping the command text', () => {
    const source = 'git push https://ghp_TESTTOKEN1234567890@example.test/repo'
    expect(findSecrets(source)).toContain('github-token')
    const redacted = redactSecrets(source)
    expect(redacted.redacted).toBe(true)
    expect(redacted.text).not.toContain('ghp_TESTTOKEN1234567890')
    expect(redacted.text).toContain('git push')
  })
})

describe('PSReadLine history', () => {
  it('keeps multiline commands and does not split on physical newlines', () => {
    const file = "Get-Location\r\nWrite-Output '第一行'`\r\nWrite-Output '第二行'\r\n"
    const parsed = parsePsReadLineHistory(file)
    expect(parsed.commands).toEqual([
      'Get-Location',
      "Write-Output '第一行'\nWrite-Output '第二行'"
    ])
  })

  it('strips a BOM and reports a dangling continuation', () => {
    const parsed = parsePsReadLineHistory('\uFEFFGet-Date`\n')
    expect(parsed.commands).toEqual(['Get-Date'])
    expect(parsed.warnings.length).toBe(1)
  })
})

describe('zsh history', () => {
  it('reads extended history, joins continuations, and keeps real newlines', () => {
    const file = [
      ': 1700000000:0;pwd',
      ': 1700000001:0;echo hello \\',
      'world',
      ": 1700000002:0;printf '%s' 'one",
      "two'",
      ''
    ].join('\n')
    const parsed = parseZshHistory(file)
    expect(parsed.commands).toEqual(['pwd', 'echo hello world', "printf '%s' 'one\ntwo'"])
    expect(parsed.warnings).toEqual([])
  })

  it('reports a dangling continuation', () => {
    const parsed = parseZshHistory(': 1700000000:0;echo \\\n')
    expect(parsed.commands).toEqual(['echo '])
    expect(parsed.warnings.length).toBe(1)
  })
})

describe('terminal markers', () => {
  it('strips idle and exit markers from visible text', () => {
    const cwd = encodeURIComponent('D:\\项目 目录')
    const chunk = `PS>\u001b]7771;B;${cwd}\u0007ready\u001b]7771;D;1;False\u0007`
    const pulled = pullMarkers(chunk)
    expect(pulled.visible).toBe('PS>ready')
    expect(pulled.markers.map((marker) => marker.kind)).toEqual(['prompt-end', 'command-end'])
    expect(pulled.markers[0]?.cwd).toBe('D:\\项目 目录')
    expect(pulled.markers[1]?.success).toBe(false)
  })
})
