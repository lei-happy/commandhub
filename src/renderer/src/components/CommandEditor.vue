<script setup lang="ts">
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { StreamLanguage, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { powerShell } from '@codemirror/legacy-modes/mode/powershell'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const model = defineModel<string>({ required: true })
const host = ref<HTMLElement | null>(null)
let view: EditorView | null = null

function themeExtension(): ReturnType<typeof EditorView.theme> {
  const dark = document.documentElement.classList.contains('dark')
  return EditorView.theme({
    '&': { backgroundColor: dark ? '#1e2128' : '#ffffff', color: dark ? '#e8eaed' : '#1b1e24' },
    '.cm-content': { fontFamily: '"Cascadia Mono", Consolas, monospace', fontSize: '13px' },
    '.cm-gutters': {
      backgroundColor: dark ? '#252932' : '#f7f8fa',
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
        themeExtension(),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            model.value = update.state.doc.toString()
          }
        })
      ]
    })
  })
})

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
