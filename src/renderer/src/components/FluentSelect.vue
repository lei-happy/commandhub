<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const model = defineModel<string>({ required: true })
const props = defineProps<{
  options: Array<{ value: string; label: string }>
}>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const label = computed(
  () => props.options.find((option) => option.value === model.value)?.label ?? ''
)

function choose(value: string): void {
  model.value = value
  open.value = false
}

function onPointerDown(event: PointerEvent): void {
  if (!root.value?.contains(event.target as Node)) {
    open.value = false
  }
}

onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<template>
  <div ref="root" class="combo" :class="{ open }">
    <button type="button" class="combo-btn" @click="open = !open">
      <span>{{ label }}</span>
      <i class="chevron" />
    </button>
    <div v-if="open" class="combo-pop" role="listbox">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="option"
        :class="{ selected: option.value === model }"
        @click="choose(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>
