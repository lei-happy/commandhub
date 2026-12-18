export interface ParsedHistory {
  commands: string[]
  warnings: string[]
}

export function parsePsReadLineHistory(content: string): ParsedHistory {
  let text = content
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1)
  }
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const lines = text.split('\n')
  if (text.endsWith('\n')) {
    lines.pop()
  }

  const commands: string[] = []
  const warnings: string[] = []
  let pending: string[] = []
  let open = false
  for (const line of lines) {
    if (line.endsWith('`')) {
      pending.push(line.slice(0, -1))
      open = true
      continue
    }
    if (open) {
      pending.push(line)
      commands.push(pending.join('\n'))
      pending = []
      open = false
      continue
    }
    commands.push(line)
  }
  if (open) {
    warnings.push('文件末尾有未闭合的续行，已按已读到的内容保留')
    commands.push(pending.join('\n'))
  }
  return {
    commands: commands.filter((command) => command.length > 0),
    warnings
  }
}

export function parseZshHistory(content: string): ParsedHistory {
  let text = content
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1)
  }
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const lines = text.split('\n')
  if (text.endsWith('\n')) {
    lines.pop()
  }

  const commands: string[] = []
  const warnings: string[] = []
  let current: string | null = null
  let continued = false

  const flush = (): void => {
    if (current !== null && current.length > 0) {
      commands.push(current)
    }
    current = null
    continued = false
  }

  for (const line of lines) {
    if (continued && current !== null) {
      current += line
      continued = endsWithContinuation(current)
      if (continued) {
        current = current.slice(0, -1)
      }
      continue
    }
    const extended = /^: \d+:\d+;(.*)$/u.exec(line)
    if (extended) {
      flush()
      current = extended[1] ?? ''
      continued = endsWithContinuation(current)
      if (continued) {
        current = current.slice(0, -1)
      }
      continue
    }
    if (current === null) {
      if (line.length === 0) {
        continue
      }
      current = line
    } else {
      current = `${current}\n${line}`
    }
    continued = endsWithContinuation(line)
    if (continued && current.endsWith('\\')) {
      current = current.slice(0, -1)
    }
  }
  if (continued) {
    warnings.push('文件末尾有未闭合的续行，已按已读到的内容保留')
  }
  flush()
  return { commands, warnings }
}

function endsWithContinuation(line: string): boolean {
  return /(?<!\\)\\$/u.test(line)
}
