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
