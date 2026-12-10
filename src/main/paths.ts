import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '@shared/errors'

export function samePath(left: string, right: string): boolean {
  return canonical(left) === canonical(right)
}

export function canonical(value: string): string {
  return path
    .resolve(value)
    .replace(/[\\/]+$/u, '')
    .toLocaleLowerCase()
}

export function assertExistingDirectory(dir: string): void {
  let stat: fs.Stats
  try {
    stat = fs.statSync(dir)
  } catch {
    throw new AppError('missing_directory', '目录不存在，请重新选择')
  }
  if (!stat.isDirectory()) {
    throw new AppError('missing_directory', '选择的路径不是文件夹')
  }
}
