export function isDarwin(): boolean {
  return window.commandhub.platform === 'darwin'
}

export function modLabel(): 'Cmd' | 'Ctrl' {
  return isDarwin() ? 'Cmd' : 'Ctrl'
}

export function shortcutMod(event: KeyboardEvent): boolean {
  return isDarwin() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
}

export const monoFont =
  '"Cascadia Mono", "Cascadia Code", Consolas, "SF Mono", Menlo, Monaco, monospace'
