import { describe, expect, it } from 'vitest'
import {
  isBracketedPaste,
  prepareTerminalPaste,
  ptyWriteChunks,
  sessionTabTitle
} from '../../src/shared/terminalInput'

describe('session tab title', () => {
  it('uses the command title and keeps the shell fallback', () => {
    expect(sessionTabTitle('启动运营端', 'PowerShell 7.6.11 · DL')).toBe('启动运营端')
    expect(sessionTabTitle('  ', 'PowerShell 7.6.11 · DL')).toBe('PowerShell 7.6.11 · DL')
    expect(sessionTabTitle(null, 'PowerShell 7.6.11 · DL')).toBe('PowerShell 7.6.11 · DL')
  })

  it('caps the title at 80 characters', () => {
    expect(sessionTabTitle('命'.repeat(90), 'fallback')).toBe('命'.repeat(80))
  })
})

describe('terminal paste', () => {
  it('leaves a single line unchanged', () => {
    expect(prepareTerminalPaste('echo hello')).toBe('echo hello')
    expect(isBracketedPaste(prepareTerminalPaste('echo hello'))).toBe(false)
  })

  it('turns one trailing newline into a carriage return without wrapping', () => {
    expect(prepareTerminalPaste('echo hello\n')).toBe('echo hello\r')
    expect(prepareTerminalPaste('echo hello\r\n')).toBe('echo hello\r')
  })

  it('wraps multiple lines and keeps a trailing newline inside the brackets', () => {
    const pasted = prepareTerminalPaste('echo one\necho two\n')
    expect(pasted).toBe('\x1b[200~echo one\recho two\r\x1b[201~')
    expect(isBracketedPaste(pasted)).toBe(true)
  })

  it('normalizes CRLF inside a multi-line paste', () => {
    expect(prepareTerminalPaste('echo one\r\necho two')).toBe(
      '\x1b[200~echo one\recho two\x1b[201~'
    )
  })
})

describe('pty write chunks', () => {
  it('keeps a single line, including a trailing enter, as one write', () => {
    expect(ptyWriteChunks('echo hello')).toEqual(['echo hello'])
    expect(ptyWriteChunks('echo hello\r')).toEqual(['echo hello\r'])
    expect(ptyWriteChunks('echo hello\r\n')).toEqual(['echo hello\r\n'])
  })

  it('splits bodies from line breaks and preserves order', () => {
    const data = 'a\r\nb\nc\r'
    const chunks = ptyWriteChunks(data)
    expect(chunks).toEqual(['a', '\r\n', 'b', '\n', 'c', '\r'])
    expect(chunks.join('')).toBe(data)
  })

  it('splits a bracketed paste without dropping later lines', () => {
    const data = prepareTerminalPaste('echo one\necho two\n')
    const chunks = ptyWriteChunks(data)
    expect(chunks.join('')).toBe(data)
    expect(chunks.some((chunk) => chunk.includes('\r') && chunk.includes('echo two'))).toBe(false)
  })
})
