import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { databasePath, openDatabase } from './db/connection'
import { getPlatform } from './platform'
import { SessionManager } from './terminal/sessionManager'

export interface SmokeReport {
  sqlite: boolean
  pwsh: boolean
  powershell: boolean
  zsh: boolean
  chinese: boolean
  session: boolean
  interrupt: boolean
  notes: string[]
}

export async function runSmoke(userData: string): Promise<SmokeReport> {
  const notes: string[] = []
  const db = openDatabase(databasePath(userData))
  db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
    'm0',
    JSON.stringify('ok'),
    new Date().toISOString()
  )
  const row = db.prepare("SELECT value FROM settings WHERE key = 'm0'").get() as { value: string }
  const sqlite = row.value === JSON.stringify('ok')
  db.close()

  const shells = getPlatform().detectShells()
  const sessions = new SessionManager(userData)
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'commandhub-m0-'))
  const report: SmokeReport = {
    sqlite,
    pwsh: false,
    powershell: false,
    zsh: false,
    chinese: false,
    session: false,
    interrupt: false,
    notes
  }
  if (process.platform === 'darwin') {
    if (shells.zsh) {
      const result = await exerciseZsh(sessions, shells.zsh, cwd)
      report.zsh = result.location
      report.chinese = result.chinese
      report.session = result.session
      report.interrupt = result.interrupt
      notes.push(...result.notes)
    } else {
      notes.push('没有找到 /bin/zsh')
    }
    sessions.closeAll()
    return report
  }
  if (shells.pwsh) {
    const result = await exerciseShell(sessions, 'pwsh', shells.pwsh, cwd, 'PowerShell 7')
    report.pwsh = result.location
    report.chinese = result.chinese
    report.session = result.session
    report.interrupt = result.interrupt
    notes.push(...result.notes)
  } else {
    notes.push('未安装 pwsh.exe')
  }
  if (shells.powershell) {
    const result = await exerciseShell(
      sessions,
      'powershell',
      shells.powershell,
      cwd,
      'Windows PowerShell'
    )
    report.powershell = result.location
    notes.push(...result.notes)
  } else {
    notes.push('未找到 powershell.exe')
  }
  sessions.closeAll()
  return report
}

async function exerciseShell(
  sessions: SessionManager,
  shell: 'pwsh' | 'powershell',
  shellPath: string,
  cwd: string,
  projectName: string
): Promise<{
  location: boolean
  chinese: boolean
  session: boolean
  interrupt: boolean
  notes: string[]
}> {
  let output = ''
  sessions.on('output', (event: { data: string }) => {
    output += event.data
  })
  const created = sessions.create({
    shell,
    shellPath,
    projectId: null,
    projectName,
    cwd,
    cols: 100,
    rows: 30,
    noProfile: true
  })
  const idle = await sessions.waitForIdle(created.id, 12_000)
  const notes: string[] = []
  if (!idle) {
    notes.push(`${shell} 没有在时限内进入空闲提示符`)
    return { location: false, chinese: false, session: false, interrupt: false, notes }
  }
  output = ''
  sessions.write(created.id, "Write-Output '目录:' (Get-Location).Path\r")
  await waitFor(() => output.includes('目录:'), 8000)
  const location = output.toLowerCase().includes(cwd.toLowerCase())
  output = ''
  sessions.write(created.id, "$chTest = 'ok'\r")
  await waitForIdleAgain(sessions, created.id)
  sessions.write(created.id, '$chTest\r')
  await waitFor(() => /\bok\b/.test(output), 8000)
  const session = /\bok\b/.test(output)
  output = ''
  sessions.write(created.id, "Write-Output '中文测试'\r")
  await waitFor(() => output.includes('中文测试'), 8000)
  const chinese = output.includes('中文测试')
  output = ''
  sessions.write(created.id, 'Start-Sleep -Seconds 30\r')
  await delay(500)
  sessions.interrupt(created.id)
  const interrupted = await waitFor(
    () => !output.includes('still-running') && sessions.get(created.id).state === 'idle',
    8000
  )
  if (!location) {
    notes.push(`${shell} 的 Get-Location 没有返回预期目录`)
  }
  return { location, chinese, session, interrupt: interrupted, notes }
}

async function exerciseZsh(
  sessions: SessionManager,
  shellPath: string,
  cwd: string
): Promise<{
  location: boolean
  chinese: boolean
  session: boolean
  interrupt: boolean
  notes: string[]
}> {
  let output = ''
  sessions.on('output', (event: { data: string }) => {
    output += event.data
  })
  const created = sessions.create({
    shell: 'zsh',
    shellPath,
    projectId: null,
    projectName: 'zsh',
    cwd,
    cols: 100,
    rows: 30,
    noProfile: true
  })
  const idle = await sessions.waitForIdle(created.id, 12_000)
  const notes: string[] = []
  if (!idle) {
    notes.push('zsh 没有在时限内进入空闲提示符')
    return { location: false, chinese: false, session: false, interrupt: false, notes }
  }
  output = ''
  sessions.write(created.id, "printf '%s\\n' '目录:' \"$PWD\"\r")
  await waitFor(() => output.includes('目录:'), 8000)
  const location = output.includes(cwd)
  output = ''
  sessions.write(created.id, 'ch_test=ok\r')
  await waitForIdleAgain(sessions, created.id)
  sessions.write(created.id, 'printf \'%s\\n\' "$ch_test"\r')
  await waitFor(() => /\bok\b/.test(output), 8000)
  const session = /\bok\b/.test(output)
  output = ''
  sessions.write(created.id, "printf '%s\\n' '中文测试'\r")
  await waitFor(() => output.includes('中文测试'), 8000)
  const chinese = output.includes('中文测试')
  output = ''
  sessions.write(created.id, 'sleep 30\r')
  await delay(500)
  sessions.interrupt(created.id)
  const interrupted = await waitFor(
    () => !output.includes('still-running') && sessions.get(created.id).state === 'idle',
    8000
  )
  if (!location) {
    notes.push('zsh 的 pwd 没有返回预期目录')
  }
  return { location, chinese, session, interrupt: interrupted, notes }
}

async function waitForIdleAgain(sessions: SessionManager, id: string): Promise<void> {
  await sessions.waitForIdle(id, 8000)
}

async function waitFor(predicate: () => boolean, timeoutMs: number): Promise<boolean> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (predicate()) {
      return true
    }
    await delay(100)
  }
  return predicate()
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
