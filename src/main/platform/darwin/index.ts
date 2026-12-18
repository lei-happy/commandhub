import { AppError } from '@shared/errors'
import { parseZshHistory, type ParsedHistory } from '@shared/historyFormat'
import { shellMismatchMessage, shellSupported } from '@shared/platform'
import type { ShellChoice, ShellKind } from '@shared/types'
import type { PlatformHost, SessionLaunch, SessionLaunchInput } from '../types'
import { prepareZshLaunch, writeZshScript, zshDirectory, zshSubprocess } from './integration'
import { detectShells, resolveShell } from './shells'

export function createDarwinPlatform(): PlatformHost {
  return {
    id: 'darwin',
    supports(kind: ShellKind): boolean {
      return shellSupported('darwin', kind)
    },
    hostFallback(): ShellKind {
      return 'zsh'
    },
    assertCommandShell(choice: ShellChoice): void {
      if (choice === 'inherit') {
        return
      }
      if (this.supports(choice)) {
        return
      }
      throw new AppError('shell_mismatch', shellMismatchMessage(choice))
    },
    detectShells,
    resolveShell,
    launchSession(input: SessionLaunchInput): SessionLaunch {
      if (input.shell !== 'zsh') {
        throw new AppError('shell_mismatch', shellMismatchMessage(input.shell))
      }
      return prepareZshLaunch(input)
    },
    writeScript: writeZshScript,
    prefixDirectory: zshDirectory,
    subprocessLaunch: zshSubprocess,
    parseHistory(content: string): ParsedHistory {
      return parseZshHistory(content)
    },
    historySource: 'zsh_history'
  }
}
