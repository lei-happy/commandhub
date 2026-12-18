<script setup lang="ts">
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { prepareTerminalPaste } from '@shared/terminalInput'
import { errorText } from '../locales/text'
import { isDarwin, monoFont } from '../platform'
import { httpLinksOnLine, type TerminalCell } from '../terminal/links'
import { useWorkspace } from '../stores/workspace'
import Icon from './Icon.vue'

const { t } = useI18n()

const store = useWorkspace()
const host = ref<HTMLElement | null>(null)
const renamingId = ref<string | null>(null)
const renameText = ref('')
const pendingClose = ref<{ id: string; title: string } | null>(null)
const terms = new Map<string, { term: Terminal; fit: FitAddon; el: HTMLElement }>()
let stops: Array<() => void> = []
let swallowNativePaste = false

function armShortcutPaste(): void {
  swallowNativePaste = true
  setTimeout(() => {
    swallowNativePaste = false
  }, 0)
}

function isPasteShortcut(event: KeyboardEvent): boolean {
  if (isDarwin()) {
    return event.metaKey && !event.ctrlKey && !event.altKey && event.code === 'KeyV'
  }
  return event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'KeyV'
}

function isCopyShortcut(event: KeyboardEvent): boolean {
  if (isDarwin()) {
    return event.metaKey && !event.ctrlKey && !event.altKey && event.code === 'KeyC'
  }
  return event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'KeyC'
}

async function pasteClipboard(id: string): Promise<void> {
  let text: string
  try {
    text = await navigator.clipboard.readText()
  } catch {
    store.message = 'msgPasteFailed'
    return
  }
  if (!text) {
    return
  }
  const result = await window.commandhub.terminals.input(id, prepareTerminalPaste(text))
  if (!result.ok) {
    store.message = errorText(result.error)
  }
}

function theme(): {
  background: string
  foreground: string
  cursor: string
  selectionBackground: string
} {
  const dark = store.settings.terminalTheme === 'dark'
  return dark
    ? {
        background: '#0B0E14',
        foreground: '#E6EDF3',
        cursor: '#38BDF8',
        selectionBackground: '#164E63'
      }
    : {
        background: '#F9F9FF',
        foreground: '#191C21',
        cursor: '#004F96',
        selectionBackground: '#DBE7FF'
      }
}

function openHttpLink(url: string): void {
  if (!/^https?:\/\//iu.test(url)) {
    return
  }
  void window.commandhub.app.openExternal(url).then((result) => {
    if (!result.ok) {
      store.message = errorText(result.error)
    }
  })
}

function lineCells(line: {
  length: number
  getCell(index: number): { getChars(): string; getWidth(): number } | undefined
}): TerminalCell[] {
  const cells: TerminalCell[] = []
  for (let index = 0; index < line.length; index += 1) {
    const cell = line.getCell(index)
    const chars = cell?.getChars() ?? ''
    if (!chars) {
      continue
    }
    cells.push({ chars, width: Math.max(cell?.getWidth() ?? 1, 1) })
  }
  return cells
}

function ensure(id: string): void {
  if (terms.has(id) || !host.value) {
    return
  }
  const el = document.createElement('div')
  el.className = 'term-host'
  host.value.appendChild(el)
  const term = new Terminal({
    fontFamily: monoFont,
    fontSize: 14,
    scrollback: 5000,
    cursorBlink: true,
    theme: theme(),
    linkHandler: {
      activate(_event, text) {
        term.clearSelection()
        openHttpLink(text)
      }
    }
  })
  const fit = new FitAddon()
  term.loadAddon(fit)
  term.open(el)
  fit.fit()
  term.registerLinkProvider({
    provideLinks(bufferLineNumber, callback) {
      const line = term.buffer.active.getLine(bufferLineNumber - 1)
      if (!line) {
        callback(undefined)
        return
      }
      const links = httpLinksOnLine(lineCells(line)).map((link) => ({
        text: link.url,
        range: {
          start: { x: link.startX, y: bufferLineNumber },
          end: { x: link.endX, y: bufferLineNumber }
        },
        activate() {
          term.clearSelection()
          openHttpLink(link.url)
        }
      }))
      callback(links.length > 0 ? links : undefined)
    }
  })
  term.onData((data) => {
    void window.commandhub.terminals.input(id, data)
  })
  el.addEventListener(
    'paste',
    (event) => {
      if (!swallowNativePaste) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
    },
    true
  )
  term.attachCustomKeyEventHandler((event) => {
    if (event.type !== 'keydown') {
      return true
    }
    const copy = isCopyShortcut(event)
    if (copy && (event.shiftKey || term.hasSelection())) {
      const selection = term.getSelection()
      if (selection) {
        void navigator.clipboard.writeText(selection)
        if (!event.shiftKey) {
          term.clearSelection()
        }
      }
      return false
    }
    if (isPasteShortcut(event)) {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) {
        armShortcutPaste()
        void pasteClipboard(id)
      }
      return false
    }
    return true
  })
  const observer = new ResizeObserver(() => sync(id))
  observer.observe(el)
  terms.set(id, { term, fit, el })
  sync(id)
}

function sync(id: string): void {
  const item = terms.get(id)
  if (!item) {
    return
  }
  item.fit.fit()
  void window.commandhub.terminals.resize(id, item.term.cols, item.term.rows)
}

function startResize(event: PointerEvent): void {
  const startY = event.clientY
  const startH = store.terminalHeight
  const move = (ev: PointerEvent): void => {
    store.terminalHeight = Math.max(
      120,
      Math.min(window.innerHeight - 180, startH + (startY - ev.clientY))
    )
  }
  const up = (): void => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function showActive(): void {
  if (store.activeSessionId) {
    ensure(store.activeSessionId)
  }
  for (const [id, item] of terms) {
    item.el.style.display = id === store.activeSessionId ? 'block' : 'none'
  }
}

onMounted(() => {
  stops = [
    window.commandhub.terminals.onData(({ sessionId, data }) => {
      ensure(sessionId)
      terms.get(sessionId)?.term.write(data, () => {
        void window.commandhub.terminals.ack(sessionId, data.length)
      })
    }),
    window.commandhub.terminals.onStatus((session) => store.upsertSession(session)),
    window.commandhub.terminals.onExit(({ sessionId }) => {
      forgetSession(sessionId)
    })
  ]
  for (const session of store.sessions) {
    ensure(session.id)
  }
  showActive()
})

function forgetSession(sessionId: string): void {
  const item = terms.get(sessionId)
  item?.term.dispose()
  item?.el.remove()
  terms.delete(sessionId)
  store.sessions = store.sessions.filter((session) => session.id !== sessionId)
  if (store.activeSessionId === sessionId) {
    store.activeSessionId = store.sessions.at(-1)?.id ?? null
  }
  showActive()
}

function requestClose(session: { id: string; title: string; state: string }): void {
  if (session.state === 'running' || session.state === 'starting' || session.state === 'unknown') {
    pendingClose.value = { id: session.id, title: session.title }
    return
  }
  void closeNow(session.id)
}

function closeNow(id: string): void {
  pendingClose.value = null
  void window.commandhub.terminals.close(id)
}

function startRename(id: string, title: string): void {
  renamingId.value = id
  renameText.value = title
  void nextTick(() => {
    document.querySelector<HTMLInputElement>('.tab-rename')?.focus()
  })
}

function commitRename(id: string): void {
  if (renamingId.value !== id) {
    return
  }
  const title = renameText.value.trim()
  renamingId.value = null
  if (!title) {
    return
  }
  void window.commandhub.terminals.rename(id, title).then((result) => {
    if (result.ok) {
      store.upsertSession(result.data)
    }
  })
}

watch(() => store.activeSessionId, showActive)
watch(
  () => store.settings.terminalTheme,
  () => {
    const next = theme()
    for (const item of terms.values()) {
      item.term.options.theme = next
    }
  }
)
watch(
  () => store.sessions.map((session) => session.id).join(','),
  () => {
    for (const session of store.sessions) {
      ensure(session.id)
    }
    showActive()
  }
)

onBeforeUnmount(() => {
  for (const stop of stops) {
    stop()
  }
  for (const item of terms.values()) {
    item.term.dispose()
  }
})
</script>

<template>
  <div
    class="dock"
    :class="{ 'is-collapsed': store.terminalCollapsed }"
    :style="{ height: store.terminalCollapsed ? '40px' : `${store.terminalHeight}px` }"
  >
    <div v-show="!store.terminalCollapsed" class="dock-resizer" @pointerdown="startResize" />
    <div class="dock-head">
      <template v-for="session in store.sessions" :key="session.id">
        <span class="term-tab" :class="{ active: session.id === store.activeSessionId }">
          <input
            v-if="renamingId === session.id"
            v-model="renameText"
            class="tab-rename"
            @keydown.enter="commitRename(session.id)"
            @keydown.esc="renamingId = null"
            @blur="commitRename(session.id)"
          />
          <button
            v-else
            class="text-btn"
            :title="t('renameTab')"
            @click="store.activeSessionId = session.id"
            @dblclick.stop="startRename(session.id, session.title)"
          >
            <Icon name="terminal" :size="16" />
            {{ session.title }}
          </button>
          <button
            class="tab-close"
            type="button"
            :aria-label="t('closeTab')"
            @click.stop="requestClose(session)"
          >
            <Icon name="close" :size="14" />
          </button>
        </span>
      </template>
      <button class="text-btn" @click="store.createTerminal()">
        <Icon name="add" :size="16" />
        {{ t('newTerminal') }}
      </button>
      <span class="spacer" />
      <button class="text-btn" @click="store.terminalCollapsed = !store.terminalCollapsed">
        <Icon
          :name="store.terminalCollapsed ? 'keyboard_arrow_up' : 'keyboard_arrow_down'"
          :size="16"
        />
        {{ store.terminalCollapsed ? t('expand') : t('collapse') }}
      </button>
    </div>
    <div v-show="!store.terminalCollapsed" ref="host" class="term-wrap" />
    <div v-if="pendingClose" class="modal-back">
      <div class="modal">
        <div class="dialog-head">
          <strong>{{ t('closeTerminal') }}</strong>
          <button
            class="icon-btn dialog-close"
            type="button"
            :aria-label="t('close')"
            @click="pendingClose = null"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>
        <p>{{ t('closeTerminalBody', { title: pendingClose.title }) }}</p>
        <div class="actions">
          <button class="danger" type="button" @click="closeNow(pendingClose.id)">
            {{ t('close') }}
          </button>
          <button class="ghost" type="button" @click="pendingClose = null">
            {{ t('cancel') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
