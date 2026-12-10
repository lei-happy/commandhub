import type { CommandHubApi } from '@shared/client'

declare global {
  interface Window {
    commandhub: CommandHubApi
  }
}

export {}
