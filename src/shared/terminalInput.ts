export const SESSION_TITLE_MAX = 80

const BRACKETED_PASTE_START = '\x1b[200~'
const BRACKETED_PASTE_END = '\x1b[201~'

export function sessionTabTitle(commandTitle: string | null | undefined, fallback: string): string {
  const name = commandTitle?.trim()
  if (!name) {
    return fallback
  }
  return name.slice(0, SESSION_TITLE_MAX)
}

export function prepareTerminalPaste(text: string): string {
  const normalized = text.replace(/\r?\n/g, '\r')
  if (!hasMultipleLines(normalized)) {
    return normalized
  }
  return `${BRACKETED_PASTE_START}${normalized}${BRACKETED_PASTE_END}`
}

export function isBracketedPaste(data: string): boolean {
  return data.startsWith(BRACKETED_PASTE_START) && data.endsWith(BRACKETED_PASTE_END)
}

export function ptyWriteChunks(data: string): string[] {
  if (!/[\r\n][^\r\n]/.test(data)) {
    return [data]
  }
  return data.split(/(\r\n|\n|\r)/).filter((part) => part.length > 0)
}

function hasMultipleLines(normalized: string): boolean {
  const lines = normalized.split('\r')
  return lines.length > 2 || (lines.length === 2 && lines[1].length > 0)
}
