<script setup lang="ts">
const model = defineModel<string>({ required: true })

defineProps<{
  name: string
  options: Array<{ value: string; label: string }>
}>()
</script>

<template>
  <div class="radio-row" role="radiogroup">
    <label v-for="option in options" :key="option.value" class="radio">
      <input v-model="model" type="radio" :name="name" :value="option.value" />
      <span>{{ option.label }}</span>
    </label>
  </div>
</template>
