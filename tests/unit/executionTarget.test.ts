import { describe, expect, it } from 'vitest'
import { samePath } from '../../src/main/paths'
import { quotePowerShell } from '../../src/main/platform/win32/integration'
import {
  cwdMismatchForSession,
  modeUsesSession,
  quickRunMode,
  withDirectoryChange
} from '../../src/shared/executionTarget'
import type { ExecutionMode, SessionState } from '../../src/shared/types'

const modes: ExecutionMode[] = ['fill', 'run-session', 'run-subprocess', 'new-session']

describe('execution target', () => {
  it('binds only fill and the current terminal', () => {
    expect(modes.filter((mode) => modeUsesSession(mode))).toEqual(['fill', 'run-session'])
  })

  it('starts a new terminal when the current one is missing or busy', () => {
    const busy: Array<SessionState | null | undefined> = [
      null,
      undefined,
      'running',
      'starting',
      'unknown',
      'exited',
      'failed'
    ]
    for (const state of busy) {
      expect(quickRunMode(state)).toBe('new-session')
    }
    expect(quickRunMode('idle')).toBe('run-session')
  })

  it('does not treat another terminal directory as a conflict for a new terminal', () => {
    expect(
      cwdMismatchForSession('new-session', 'D:\\zhitu\\frontend', 'D:\\zhitu\\backend', samePath)
    ).toBe(false)
    expect(
      cwdMismatchForSession('run-subprocess', 'D:\\zhitu\\frontend', 'D:\\zhitu\\backend', samePath)
    ).toBe(false)
  })

  it('flags an idle terminal whose directory differs from the command', () => {
    expect(
      cwdMismatchForSession('run-session', 'D:\\zhitu\\frontend', 'D:\\zhitu\\backend', samePath)
    ).toBe(true)
    expect(
      cwdMismatchForSession('run-session', 'D:\\zhitu\\frontend', 'd:\\zhitu\\frontend\\', samePath)
    ).toBe(false)
    expect(cwdMismatchForSession('run-session', 'D:\\zhitu\\frontend', null, samePath)).toBe(true)
    expect(cwdMismatchForSession('run-session', 'D:\\zhitu\\frontend', undefined, samePath)).toBe(
      false
    )
    expect(
      cwdMismatchForSession('fill', 'D:\\zhitu\\frontend', 'D:\\zhitu\\backend', samePath)
    ).toBe(true)
  })

  it('moves the current terminal before running when the user asks to enter the command folder', () => {
    expect(withDirectoryChange('D:\\zhitu\\frontend', 'npm run dev', quotePowerShell)).toBe(
      "Set-Location -LiteralPath 'D:\\zhitu\\frontend'; npm run dev"
    )
    expect(withDirectoryChange(null, 'npm run dev', quotePowerShell)).toBe('npm run dev')
  })
})
