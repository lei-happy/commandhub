import { AppError } from '@shared/errors'
import { parsePsReadLineHistory, type ParsedHistory } from '@shared/historyFormat'
import { shellMismatchMessage, shellSupported } from '@shared/platform'
import type { ShellChoice, ShellKind } from '@shared/types'
import type { PlatformHost, SessionLaunch, SessionLaunchInput } from '../types'
import {
  buildShellArgs,
  powerShellDirectory,
  powerShellSubprocess,
  writePowerShellScript
} from './integration'
import { detectShells, resolveShell } from './shells'

export function createWin32Platform(): PlatformHost {
  return {
    id: 'win32',
    supports(kind: ShellKind): boolean {
      return shellSupported('win32', kind)
    },
    hostFallback(): ShellKind {
      return 'pwsh'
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
      if (input.shell === 'zsh') {
        throw new AppError('shell_mismatch', shellMismatchMessage('zsh'))
      }
      return {
        args: buildShellArgs(input.shell, input.cwd, input.noProfile),
        cwd: input.cwd,
        env: {},
        useConpty: true,
        cleanupPath: null
      }
    },
    writeScript: writePowerShellScript,
    prefixDirectory: powerShellDirectory,
    subprocessLaunch: powerShellSubprocess,
    parseHistory(content: string): ParsedHistory {
      return parsePsReadLineHistory(content)
    },
    historySource: 'psreadline'
  }
}
