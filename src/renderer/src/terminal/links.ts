export interface TerminalCell {
  chars: string
  width: number
}

export interface TextLink {
  start: number
  end: number
  url: string
}

export interface LineText {
  text: string
  startColumns: number[]
  endColumns: number[]
}

export interface LinkRange {
  url: string
  startX: number
  endX: number
}

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/giu
const TRAILING = /[.,;:!?)\]]+$/u

export function findHttpLinks(text: string): TextLink[] {
  const links: TextLink[] = []
  for (const match of text.matchAll(URL_PATTERN)) {
    const raw = match[0]
    const index = match.index
    if (index === undefined) {
      continue
    }
    const trimmed = raw.replace(TRAILING, '')
    if (!isHttpUrl(trimmed)) {
      continue
    }
    links.push({ start: index, end: index + trimmed.length, url: trimmed })
  }
  return links
}

export function textFromCells(cells: TerminalCell[]): LineText {
  let text = ''
  const startColumns: number[] = []
  const endColumns: number[] = []
  let column = 0
  for (const cell of cells) {
    if (!cell.chars) {
      column += 1
      continue
    }
    const width = Math.max(cell.width, 1)
    const start = column + 1
    const end = column + width
    for (let index = 0; index < cell.chars.length; index += 1) {
      text += cell.chars.charAt(index)
      startColumns.push(start)
      endColumns.push(end)
    }
    column += width
  }
  return { text, startColumns, endColumns }
}

export function httpLinksOnLine(cells: TerminalCell[]): LinkRange[] {
  const line = textFromCells(cells)
  const ranges: LinkRange[] = []
  for (const link of findHttpLinks(line.text)) {
    const startX = line.startColumns[link.start]
    const endX = line.endColumns[link.end - 1]
    if (startX === undefined || endX === undefined) {
      continue
    }
    ranges.push({ url: link.url, startX, endX })
  }
  return ranges
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0
  } catch {
    return false
  }
}
