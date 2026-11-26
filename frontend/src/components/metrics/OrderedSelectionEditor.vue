<script setup lang="ts">
import ChoicePicker from '@/components/ChoicePicker.vue'
import { Button } from '@/components/ui/button'
import { computed } from 'vue'

export type OrderedSelectionOption = {
  key: string
  label: string
  description?: string
  disabled?: boolean
  disabledReason?: string
}

const props = defineProps<{
  modelValue: string[]
  options: OrderedSelectionOption[]
  placeholder: string
  emptyText: string
  moveUpLabel: string
  moveDownLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
}>()

const selection = computed({
  get: () => props.modelValue,
  set: (value: string[]) => emit('update:modelValue', [...new Set(value)]),
})
const optionByKey = computed(() => new Map(props.options.map(option => [option.key, option])))
const selectedOptions = computed(() => props.modelValue.map(key => optionByKey.value.get(key) ?? {
  key,
  label: key,
  disabledReason: '',
}))

const move = (index: number, offset: -1 | 1) => {
  const target = index + offset
  if (target < 0 || target >= props.modelValue.length) return
  const reordered = [...props.modelValue]
  const [value] = reordered.splice(index, 1)
  reordered.splice(target, 0, value!)
  emit('update:modelValue', reordered)
}
</script>

<template>
  <div class="ordered-selection-editor">
    <ChoicePicker v-model="selection" multiple clearable style="width: 100%" :placeholder="placeholder" :aria-busy="loading" :options="[...(options).map(option => ({ value: option.key, label: option.label, disabled: option.disabled }))]" />

    <div v-if="selectedOptions.length" class="selected-order">
      <article
        v-for="(option, index) in selectedOptions"
        :key="option.key"
        :class="{ 'is-unavailable': option.disabled }"
      >
        <div>
          <div class="selection-heading">
            <strong>{{ option.label }}</strong>
            <span v-if="option.disabledReason" class="selection-status">
              {{ option.disabledReason }}
            </span>
          </div>
          <small v-if="option.description">{{ option.description }}</small>
        </div>
        <div class="order-actions">
          <Button :aria-label="moveUpLabel" @click="move(index, -1)" :disabled="Boolean(index === 0)" type="button" variant="ghost" size="sm">↑</Button>
          <Button :aria-label="moveDownLabel" @click="move(index, 1)" :disabled="Boolean(index === selectedOptions.length - 1)" type="button" variant="ghost" size="sm">↓</Button>
        </div>
      </article>
    </div>
    <p v-else class="selection-empty">{{ emptyText }}</p>
  </div>
</template>

<style scoped>
.ordered-selection-editor { width: 100%; }
.selection-option,
.selected-order article,
.order-actions,
.selection-heading { display: flex; align-items: center; }
.selection-option { justify-content: space-between; gap: 16px; }
.selection-option small { color: var(--muted-foreground); }
.selected-order { margin-top: 10px; border: 1px solid var(--border); border-radius: 10px; }
.selected-order article { min-height: 46px; justify-content: space-between; gap: 12px; padding: 7px 10px; }
.selected-order article + article { border-top: 1px solid var(--border); }
.selected-order article.is-unavailable { background: var(--color-warning-light-9); }
.selection-heading { flex-wrap: wrap; gap: 6px; }
.selection-status {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--color-warning-light-8);
  color: var(--color-warning-dark-2);
  font-size: 10px;
  font-weight: 600;
}
.selected-order strong,
.selected-order small { display: block; }
.selected-order strong { color: var(--foreground); font-size: 13px; }
.selected-order small { margin-top: 2px; color: var(--muted-foreground); font-size: 11px; }
.order-actions { flex: 0 0 auto; }
.order-actions :deep([data-slot=button]) { margin: 0; font-size: 16px; }
.selection-empty { margin: 10px 0 0; color: var(--muted-foreground); font-size: 12px; }
</style>
