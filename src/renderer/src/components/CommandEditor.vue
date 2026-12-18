<script setup lang="ts">
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { StreamLanguage, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { powerShell } from '@codemirror/legacy-modes/mode/powershell'
import { shell } from '@codemirror/legacy-modes/mode/shell'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isDarwin, monoFont } from '../platform'
import { useWorkspace } from '../stores/workspace'

const { t, locale } = useI18n()

const model = defineModel<string>({ required: true })
const store = useWorkspace()
const host = ref<HTMLElement | null>(null)
const themeCompartment = new Compartment()
const placeholderCompartment = new Compartment()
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
      backgroundColor: dark ? '#1d2025' : '#f2f3fb',
      color: dark ? '#e1e2ea' : '#191c21'
    },
    '.cm-scroller': {
      height: '100%',
      overflow: 'auto',
      fontFamily: monoFont
    },
    '.cm-content': {
      fontFamily: monoFont,
      fontSize: '13px',
      padding: '8px 0'
    },
    '.cm-gutters': {
      backgroundColor: dark ? '#101319' : '#e6e8f0',
      color: dark ? '#8b919d' : '#717783',
      borderRight: dark ? '1px solid #414752' : '1px solid #c1c6d4'
    },
    '.cm-activeLine': { backgroundColor: dark ? '#272a30' : '#dbe7ff' },
    '.cm-placeholder': { color: dark ? '#8b919d' : '#717783' }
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
        placeholderCompartment.of(
          placeholder(t(isDarwin() ? 'editorPlaceholderMac' : 'editorPlaceholder'))
        ),
        StreamLanguage.define(isDarwin() ? shell : powerShell),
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

watch(locale, () => {
  view?.dispatch({
    effects: placeholderCompartment.reconfigure(
      placeholder(t(isDarwin() ? 'editorPlaceholderMac' : 'editorPlaceholder'))
    )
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
  <div ref="host" class="editor" @mousedown="focusEditor" />
</template>
