<script setup lang="ts">
defineProps<{
  title: string
  hint?: string
}>()
</script>

<template>
  <div class="empty-state">
    <svg class="empty-art" viewBox="0 0 160 120" fill="none" aria-hidden="true">
      <rect
        x="28"
        y="18"
        width="104"
        height="76"
        rx="16"
        stroke="currentColor"
        stroke-width="1.6"
      />
      <circle cx="46" cy="34" r="2.5" fill="currentColor" opacity="0.35" />
      <circle cx="56" cy="34" r="2.5" fill="currentColor" opacity="0.35" />
      <circle cx="66" cy="34" r="2.5" fill="currentColor" opacity="0.35" />
      <path
        d="M48 64l8 6-8 6"
        stroke="var(--ch-accent)"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path d="M64 76h20" stroke="var(--ch-accent)" stroke-width="2" stroke-linecap="round" />
    </svg>
    <p class="empty-title">{{ title }}</p>
    <p v-if="hint" class="empty-hint">{{ hint }}</p>
  </div>
</template>
