import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { AppError } from '@shared/errors'
import { openDatabase, type AppDatabase } from '../db/connection'

export async function exportDatabase(db: AppDatabase, dest: string): Promise<void> {
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  await db.backup(dest)
}

export async function restoreDatabase(
  current: AppDatabase,
  dbPath: string,
  source: string
): Promise<AppDatabase> {
  if (!fs.existsSync(source)) {
    throw new AppError('invalid_backup', '找不到备份文件')
  }
  const incoming = new Database(source, { readonly: true, fileMustExist: true })
  try {
    const table = incoming
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
      .get()
    if (!table) {
      throw new AppError('invalid_backup', '这不是 CommandHub 数据库备份')
    }
  } finally {
    incoming.close()
  }

  const safety = `${dbPath}.before-restore`
  await current.backup(safety)
  current.close()
  try {
    for (const suffix of ['-wal', '-shm']) {
      const file = `${dbPath}${suffix}`
      if (fs.existsSync(file)) {
        fs.rmSync(file)
      }
    }
    fs.copyFileSync(source, dbPath)
    return openDatabase(dbPath)
  } catch (error) {
    if (fs.existsSync(safety)) {
      fs.copyFileSync(safety, dbPath)
    }
    const rolledBack = openDatabase(dbPath)
    const wrapped =
      error instanceof AppError
        ? error
        : new AppError('restore_failed', '恢复失败，已退回恢复前的数据库')
    throw Object.assign(wrapped, { database: rolledBack })
  }
}
