import { describe, expect, it } from 'vitest'
import { detectCommandType, likePattern, rankMatch, tokenizeQuery } from '../../src/shared/search'

describe('search helpers', () => {
  it('splits keywords and ignores case', () => {
    expect(tokenizeQuery('  打包 Docker ')).toEqual(['打包', 'docker'])
  })

  it('escapes like wildcards', () => {
    expect(likePattern('a_b%\\c')).toBe('%a\\_b\\%\\\\c%')
  })

  it('ranks title above body', () => {
    expect(rankMatch('打包发布', '项目', 'docker logs', ['打包'])).toBe(1)
    expect(rankMatch('查看日志', 'docker', 'echo', ['docker'])).toBe(2)
    expect(rankMatch('其他', '说明', 'docker logs', ['docker'])).toBe(3)
    expect(rankMatch('docker', '项目', 'echo', ['docker'])).toBe(0)
  })

  it('detects multiline scripts without rewriting a trailing newline', () => {
    expect(detectCommandType('Get-Location\n')).toBe('single')
    expect(detectCommandType("Write-Output 'a'\nWrite-Output 'b'\n")).toBe('script')
  })
})
