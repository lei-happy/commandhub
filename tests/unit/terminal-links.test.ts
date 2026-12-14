import { describe, expect, it } from 'vitest'
import {
  findHttpLinks,
  httpLinksOnLine,
  type TerminalCell
} from '../../src/renderer/src/terminal/links'

function cells(text: string): TerminalCell[] {
  return [...text].map((chars) => ({ chars, width: chars.charCodeAt(0) > 255 ? 2 : 1 }))
}

describe('terminal http links', () => {
  it('finds the local and network addresses Vite prints', () => {
    const text = [
      '  ➜  Local:   http://localhost:5173/',
      '  ➜  Network: http://100.121.211.27:5173/  Tailscale',
      '  ➜  Network: http://172.18.28.109:5173/   WLAN',
      '  ➜  Network: http://10.239.141.139:5173/  手机网络'
    ].join('\n')
    expect(findHttpLinks(text).map((link) => link.url)).toEqual([
      'http://localhost:5173/',
      'http://100.121.211.27:5173/',
      'http://172.18.28.109:5173/',
      'http://10.239.141.139:5173/'
    ])
  })

  it('drops trailing punctuation without eating the path', () => {
    expect(
      findHttpLinks('open http://localhost:5173/docs, please').map((link) => link.url)
    ).toEqual(['http://localhost:5173/docs'])
    expect(findHttpLinks('see (http://127.0.0.1:8000/health).').map((link) => link.url)).toEqual([
      'http://127.0.0.1:8000/health'
    ])
  })

  it('ignores text that is not an http address', () => {
    expect(findHttpLinks('file:///D:/work and ftp://files.example')).toEqual([])
  })

  it('keeps the column of an address that follows a wide character', () => {
    const ranges = httpLinksOnLine(cells('网 http://localhost:5173/'))
    expect(ranges).toEqual([{ url: 'http://localhost:5173/', startX: 4, endX: 25 }])
  })
})
