import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { migrate } from './migrate'
import { seedIfEmpty } from './seed'

export type AppDatabase = Database.Database

export function openDatabase(dbPath: string): AppDatabase {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  seedIfEmpty(db)
  return db
}

export function databasePath(userData: string): string {
  return path.join(userData, 'commandhub.db')
}
