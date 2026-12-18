import type { PlatformHost } from './types'
import { createDarwinPlatform } from './darwin'
import { createWin32Platform } from './win32'

let host: PlatformHost | null = null

export function getPlatform(): PlatformHost {
  if (host) {
    return host
  }
  switch (process.platform) {
    case 'win32':
      host = createWin32Platform()
      return host
    case 'darwin':
      host = createDarwinPlatform()
      return host
    default:
      throw new Error(`unsupported platform ${process.platform}`)
  }
}

export type { PlatformHost } from './types'
