<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'

const props = defineProps<{ modelValue: readonly string[] | null; includeTime?: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [value: [string, string] | null]
  'validity-change': [valid: boolean]
}>()
const { t } = useI18n()
const start = ref('')
const end = ref('')
const messageId = useId()
const inputType = computed(() => props.includeTime ? 'datetime-local' : 'date')
const valid = computed(() => (!start.value && !end.value)
  || !!(start.value && end.value && (props.includeTime
    ? new Date(start.value).getTime() <= new Date(end.value).getTime()
    : start.value <= end.value)))
watch(valid, value => emit('validity-change', value), { immediate: true })
function publish() {
  if (!valid.value) return
  if (start.value && end.value) {
    emit('update:modelValue', [start.value, end.value])
  } else {
    emit('update:modelValue', null)
  }
}
watch(() => props.modelValue, (value) => {
  start.value = value?.[0] ?? ''
  end.value = value?.[1] ?? ''
}, { immediate: true })
</script>

<template>
  <div data-slot="date-range" class="flex min-w-0 flex-wrap items-center gap-2" role="group" :aria-label="t('filters.dateRange')">
    <Input
      :model-value="start" :type="inputType" :max="end || undefined"
      :step="props.includeTime ? 1 : undefined"
      :aria-label="t('filters.startDate')" class="w-auto max-w-full"
      :aria-invalid="!valid" :aria-describedby="valid ? undefined : messageId"
      @update:model-value="start = String($event); publish()"
    />
    <span aria-hidden="true" class="text-xs text-muted-foreground">{{ t('filters.rangeSeparator') }}</span>
    <Input
      :model-value="end" :type="inputType" :min="start || undefined"
      :step="props.includeTime ? 1 : undefined"
      :aria-label="t('filters.endDate')" class="w-auto max-w-full"
      :aria-invalid="!valid" :aria-describedby="valid ? undefined : messageId"
      @update:model-value="end = String($event); publish()"
    />
    <Button v-if="start || end" type="button" variant="ghost" size="sm" @click="start = ''; end = ''; publish()">
      {{ t('buttons.clear') }}
    </Button>
    <p v-if="!valid" :id="messageId" class="w-full text-xs text-destructive">{{ t('filters.invalidRange') }}</p>
  </div>
</template>
