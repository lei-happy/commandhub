import fs from 'node:fs'
import path from 'node:path'

let logFile: string | null = null

export function initLogger(userData: string): void {
  const dir = path.join(userData, 'logs')
  fs.mkdirSync(dir, { recursive: true })
  logFile = path.join(dir, 'main.log')
}

export function logInfo(
  event: string,
  meta?: Record<string, string | number | boolean | null>
): void {
  if (!logFile) {
    return
  }
  const fields = meta
    ? Object.entries(meta)
        .map(([key, value]) => `${key}=${String(value)}`)
        .join(' ')
    : ''
  const line = `${new Date().toISOString()} ${event}${fields ? ` ${fields}` : ''}\n`
  try {
    fs.appendFileSync(logFile, line, 'utf8')
  } catch {
    // 日志失败不能影响主流程。
  }
}
