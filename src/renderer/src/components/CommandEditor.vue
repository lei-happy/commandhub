<script setup lang="ts">
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { StreamLanguage, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { powerShell } from '@codemirror/legacy-modes/mode/powershell'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useWorkspace } from '../stores/workspace'

const model = defineModel<string>({ required: true })
const store = useWorkspace()
const host = ref<HTMLElement | null>(null)
const themeCompartment = new Compartment()
let view: EditorView | null = null

function isDark(): boolean {
  return (
    store.settings.theme === 'dark' ||
    (store.settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  )
}

function themeExtension(): ReturnType<typeof EditorView.theme> {
  const dark = isDark()
  return EditorView.theme({
    '&': {
      height: '100%',
      backgroundColor: dark ? '#1e1e1e' : '#f6f8fa',
      color: dark ? '#d4d4d4' : '#1a1a1a'
    },
    '.cm-scroller': {
      height: '100%',
      overflow: 'auto',
      fontFamily: '"Cascadia Mono", Consolas, monospace'
    },
    '.cm-content': { fontFamily: '"Cascadia Mono", Consolas, monospace', fontSize: '13px', padding: '8px 0' },
    '.cm-gutters': {
      backgroundColor: dark ? '#252526' : '#eef1f4',
      color: dark ? '#858585' : '#6e7781',
      borderRight: dark ? '1px solid #333' : '1px solid #d8dee4'
    },
    '.cm-activeLine': { backgroundColor: dark ? '#2a2d2e' : '#e8f1fb' },
    '.cm-placeholder': { color: dark ? '#6e6e6e' : '#8c959f' }
  })
}

function focusEditor(): void {
  view?.focus()
}

onMounted(() => {
  if (!host.value) {
    return
  }
  view = new EditorView({
    parent: host.value,
    state: EditorState.create({
      doc: model.value,
      extensions: [
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        lineNumbers(),
        placeholder('在这里输入 PowerShell，例如 Get-Date'),
        StreamLanguage.define(powerShell),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        EditorView.lineWrapping,
        themeCompartment.of(themeExtension()),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            model.value = update.state.doc.toString()
          }
        })
      ]
    })
  })
})

watch(
  () => store.settings.theme,
  () => {
    view?.dispatch({ effects: themeCompartment.reconfigure(themeExtension()) })
  }
)

watch(model, (value) => {
  if (!view || value === view.state.doc.toString()) {
    return
  }
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
})

onBeforeUnmount(() => view?.destroy())
</script>

<template>
  <div ref="host" class="editor" @mousedown="focusEditor" />
</template>
