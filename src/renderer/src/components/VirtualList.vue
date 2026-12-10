<script setup lang="ts" generic="T extends { id: string }">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{ items: T[]; itemHeight?: number }>(), { itemHeight: 48 })
const scroller = ref<HTMLElement | null>(null)
const scrollTop = ref(0)
const viewHeight = ref(400)
let observer: ResizeObserver | null = null

const start = computed(() => Math.max(0, Math.floor(scrollTop.value / props.itemHeight) - 6))
const count = computed(() => Math.ceil(viewHeight.value / props.itemHeight) + 12)
const slice = computed(() => props.items.slice(start.value, start.value + count.value))
const offset = computed(() => start.value * props.itemHeight)
const total = computed(() => props.items.length * props.itemHeight)

function onScroll(): void {
  scrollTop.value = scroller.value?.scrollTop ?? 0
}

onMounted(() => {
  observer = new ResizeObserver(() => {
    viewHeight.value = scroller.value?.clientHeight ?? 400
  })
  if (scroller.value) {
    observer.observe(scroller.value)
    viewHeight.value = scroller.value.clientHeight
  }
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="scroller" class="vlist" @scroll="onScroll">
    <div :style="{ height: `${total}px`, position: 'relative' }">
      <div :style="{ transform: `translateY(${offset}px)` }">
        <div
          v-for="(item, index) in slice"
          :key="item.id"
          class="vlist-row"
          :style="{ height: `${props.itemHeight}px` }"
        >
          <slot :item="item" :index="start + index" />
        </div>
      </div>
    </div>
  </div>
</template>
