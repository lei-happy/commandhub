export interface Marker {
  kind: 'ready' | 'failed' | 'prompt-start' | 'prompt-end' | 'command-end'
  cwd?: string
  exitCode?: number
  success?: boolean
}

const PREFIX = '\u001b]7771;'

export function pullMarkers(buffer: string): {
  visible: string
  markers: Marker[]
  remain: string
} {
  let rest = buffer
  let visible = ''
  const markers: Marker[] = []
  while (rest.length > 0) {
    const start = rest.indexOf(PREFIX)
    if (start < 0) {
      const held = holdPartialPrefix(rest)
      visible += held.safe
      rest = held.keep
      break
    }
    visible += rest.slice(0, start)
    const after = start + PREFIX.length
    const bel = rest.indexOf('\u0007', after)
    const st = rest.indexOf('\u001b\\', after)
    let end = -1
    let endLength = 0
    if (bel >= 0 && (st < 0 || bel < st)) {
      end = bel
      endLength = 1
    } else if (st >= 0) {
      end = st
      endLength = 2
    }
    if (end < 0) {
      rest = rest.slice(start)
      break
    }
    const marker = parsePayload(rest.slice(after, end))
    if (marker) {
      markers.push(marker)
    }
    rest = rest.slice(end + endLength)
  }
  return { visible, markers, remain: rest }
}

function holdPartialPrefix(text: string): { safe: string; keep: string } {
  const max = Math.min(PREFIX.length - 1, text.length)
  for (let size = max; size > 0; size -= 1) {
    if (PREFIX.startsWith(text.slice(-size))) {
      return { safe: text.slice(0, -size), keep: text.slice(-size) }
    }
  }
  return { safe: text, keep: '' }
}

function parsePayload(payload: string): Marker | null {
  if (payload === 'I') {
    return { kind: 'ready' }
  }
  if (payload === 'F') {
    return { kind: 'failed' }
  }
  if (payload === 'A') {
    return { kind: 'prompt-start' }
  }
  if (payload.startsWith('B;')) {
    const encoded = payload.slice(2)
    let cwd: string
    try {
      cwd = decodeURIComponent(encoded)
    } catch {
      cwd = encoded
    }
    return { kind: 'prompt-end', cwd }
  }
  if (payload.startsWith('D;')) {
    const parts = payload.split(';')
    const exitCode = Number(parts[1] ?? '0')
    const success = parts[2] !== 'False' && exitCode === 0
    return {
      kind: 'command-end',
      exitCode: Number.isFinite(exitCode) ? exitCode : undefined,
      success
    }
  }
  return null
}
