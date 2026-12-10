<script setup lang="ts">
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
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
    '&': { backgroundColor: dark ? '#2c2c2c' : '#ffffff', color: dark ? '#ffffff' : '#1a1a1a' },
    '.cm-content': { fontFamily: '"Cascadia Mono", Consolas, monospace', fontSize: '13px' },
    '.cm-gutters': {
      backgroundColor: dark ? '#323232' : '#f6f6f6',
      color: '#667085',
      border: 'none'
    }
  })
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
  <div ref="host" class="editor" />
</template>
