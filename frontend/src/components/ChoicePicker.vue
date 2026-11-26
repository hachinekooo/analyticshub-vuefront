<script setup lang="ts" generic="T extends string | number, M extends boolean = false">
import { computed, ref } from 'vue'
import { CheckIcon, ChevronsUpDownIcon, XIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  Combobox, ComboboxAnchor, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, ComboboxTrigger, ComboboxViewport,
} from '@/components/ui/combobox'
import { useI18n } from '@/i18n'

const props = defineProps<{
  options: readonly { value: T; label: string; disabled?: boolean }[]
  multiple?: M
  clearable?: boolean
  allowCreate?: boolean
  disabled?: boolean
  placeholder?: string
  label?: string
}>()
type Selection = M extends true ? T[] : T | ''
const model = defineModel<Selection>({ required: true })
const query = ref('')
const { t } = useI18n()
const selected = computed<readonly (T | '')[]>(() => Array.isArray(model.value) ? model.value : [model.value as T | ''])
const display = computed(() => selected.value
  .filter(value => value !== '' && value !== undefined && value !== null)
  .map(value => props.options.find(option => option.value === value)?.label ?? value).join(', '))
const canCreate = computed(() => !!props.allowCreate && query.value.trim()
  && !props.options.some(option => option.value === query.value.trim()))
function update(value: unknown) {
  if (Array.isArray(value) || typeof value === 'string' || typeof value === 'number') {
    model.value = value as Selection
    if (props.allowCreate) query.value = ''
  }
}
function reset() {
  update(props.multiple ? [] : '')
}
</script>

<template>
  <Combobox
    class="min-w-0 max-w-full"
    :model-value="model"
    :multiple="props.multiple"
    :disabled="props.disabled"
    @update:model-value="update"
    @update:open="query = ''"
  >
    <ComboboxAnchor class="flex min-w-0 items-center gap-1">
      <ComboboxTrigger as-child>
        <Button
          type="button"
          variant="outline"
          class="min-w-0 flex-1 justify-between font-normal"
          :aria-label="props.label || props.placeholder || t('buttons.select')"
          :disabled="props.disabled"
        >
          <span class="truncate">{{ (props.multiple ? '' : display) || props.placeholder || t('buttons.select') }}</span>
          <ChevronsUpDownIcon class="text-muted-foreground" aria-hidden="true" />
        </Button>
      </ComboboxTrigger>
      <Button
        v-if="props.clearable && display"
        type="button"
        variant="ghost"
        size="icon"
        :aria-label="t('buttons.clear')"
        :disabled="props.disabled"
        @click="reset"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </ComboboxAnchor>
    <div v-if="props.multiple && selected.length" class="mt-1 flex max-w-full flex-wrap gap-1">
      <Button
        v-for="value in selected"
        :key="value"
        type="button" variant="secondary" size="xs"
        :disabled="props.disabled"
        :aria-label="t('buttons.removeValue', { value: props.options.find(option => option.value === value)?.label ?? value })"
        @click="update(selected.filter(item => item !== value))"
      >
        <span class="max-w-[14rem] truncate">{{ props.options.find(option => option.value === value)?.label ?? value }}</span>
        <XIcon aria-hidden="true" />
      </Button>
    </div>
    <ComboboxList class="min-w-48 max-w-[calc(100vw-2rem)]" align="start">
      <ComboboxInput v-model="query" :display-value="() => ''" :placeholder="t('buttons.search')" />
      <ComboboxViewport>
        <ComboboxEmpty v-if="!canCreate">{{ t('metrics.noData') }}</ComboboxEmpty>
        <ComboboxItem v-for="option in props.options" :key="option.value" :value="option.value" :disabled="option.disabled">
          <span class="min-w-0 flex-1 whitespace-normal">{{ option.label }}</span>
          <CheckIcon v-if="selected.includes(option.value)" class="size-4" aria-hidden="true" />
        </ComboboxItem>
        <ComboboxItem v-if="canCreate" :key="query" :value="query.trim()" :text-value="query">{{ query.trim() }}</ComboboxItem>
      </ComboboxViewport>
    </ComboboxList>
  </Combobox>
</template>
