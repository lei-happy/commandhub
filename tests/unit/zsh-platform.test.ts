import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  prepareZshLaunch,
  quoteZsh,
  zshDirectory
} from '../../src/main/platform/darwin/integration'
import { createDarwinPlatform } from '../../src/main/platform/darwin'
import { createWin32Platform } from '../../src/main/platform/win32'
import { AppError } from '../../src/shared/errors'

describe('shell families', () => {
  it('refuses a command whose shell cannot run on that system', () => {
    expect(() => createWin32Platform().assertCommandShell('zsh')).toThrow(AppError)
    expect(() => createWin32Platform().assertCommandShell('inherit')).not.toThrow()
    expect(() => createDarwinPlatform().assertCommandShell('pwsh')).toThrow(AppError)
    expect(() => createDarwinPlatform().assertCommandShell('powershell')).toThrow(AppError)
    expect(() => createDarwinPlatform().assertCommandShell('zsh')).not.toThrow()
  })
})

describe('zsh session files', () => {
  it('quotes paths and changes directory without translating the command', () => {
    expect(quoteZsh("a'b")).toBe("'a'\\''b'")
    expect(zshDirectory('/tmp/a b', 'pwd')).toBe("cd -- '/tmp/a b' && pwd")
  })

  it('writes a temporary ZDOTDIR and does not load the user rc when noProfile is set', () => {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'commandhub-zsh-'))
    const launch = prepareZshLaunch({ cwd: '/tmp', noProfile: true, userData })
    expect(launch.args).toEqual(['-i'])
    expect(launch.useConpty).toBe(false)
    expect(launch.env.CH_LOAD_USER_RC).toBe('0')
    const script = fs.readFileSync(path.join(launch.env.ZDOTDIR ?? '', '.zshrc'), 'utf8')
    expect(script).toContain('7771')
    expect(script).toContain('ch_precmd')
    expect(script).not.toContain(path.join(userData, '.zshrc'))
    fs.rmSync(userData, { recursive: true, force: true })
  })
})
