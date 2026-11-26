<script setup lang="ts">
import DateRangeField from '@/components/DateRangeField.vue'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { dateRangeForDashboardPreset, type DashboardDefaultRange } from '@/features/dashboard/dashboardDateRange'
import { useI18n } from '@/i18n'
import { CalendarDaysIcon, ChevronDownIcon } from '@lucide/vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'

const props = defineProps<{ range: readonly string[] | null; disabled: boolean; loading?: boolean }>()
const emit = defineEmits<{ select: [range: string[] | null] }>()
const { t, locale } = useI18n()
const presetOptions = [
  { key: '24h', labelKey: 'filters.today' },
  { key: '7d', labelKey: 'filters.recent7Days' },
  { key: '30d', labelKey: 'filters.recent30Days' },
  { key: '90d', labelKey: 'filters.recent90Days' },
] as const
const open = ref(false)
const draft = ref<readonly string[] | null>(null)
const valid = ref(true)
const presetClock = ref(new Date())
let dayChange: ReturnType<typeof setTimeout> | undefined
const updatePresetClock = () => {
  clearTimeout(dayChange)
  const now = new Date()
  presetClock.value = now
  const nextDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  dayChange = setTimeout(updatePresetClock, nextDay - now.getTime())
}
onMounted(() => {
  updatePresetClock()
  window.addEventListener('focus', updatePresetClock)
})
onUnmounted(() => {
  clearTimeout(dayChange)
  window.removeEventListener('focus', updatePresetClock)
})
const currentPreset = computed(() => presetOptions.find(option =>
  dateRangeForDashboardPreset(option.key, presetClock.value)?.every((day, index) => day === props.range?.[index]),
))
const selectedDates = computed(() => {
  const [from, to] = props.range ?? []
  if (!from || !to) return ''
  const formatter = new Intl.DateTimeFormat(locale.value === 'zh' ? 'zh-CN' : 'en', {
    dateStyle: 'medium', timeZone: 'UTC',
  })
  const start = new Date(from + 'T00:00:00Z')
  return from === to ? formatter.format(start) : `${formatter.format(start)} – ${formatter.format(new Date(to + 'T00:00:00Z'))}`
})
const buttonLabel = computed(() => props.loading ? t('status.loading')
  : currentPreset.value ? t(currentPreset.value.labelKey) : selectedDates.value || t('filters.anyDate'))
const updateOpen = (value: boolean) => {
  if (value) {
    draft.value = props.range ? [...props.range] : null
    valid.value = true
  }
  open.value = value
}
const select = (range: readonly string[] | null) => {
  if (props.disabled) return
  open.value = false
  if (range?.[0] === props.range?.[0] && range?.[1] === props.range?.[1]) return
  emit('select', range ? [...range] : null)
}
const selectPreset = (preset: DashboardDefaultRange) => select(dateRangeForDashboardPreset(preset))
</script>

<template>
  <Popover :open="open" @update:open="updateOpen">
    <PopoverTrigger as-child>
      <Button type="button" variant="outline" class="max-w-full whitespace-normal" :disabled="disabled" :title="selectedDates ? selectedDates + ' (UTC)' : undefined" :data-custom-range="selectedDates && !currentPreset ? '' : undefined" :aria-label="t('filters.dateControlLabel', { range: buttonLabel })">
        <CalendarDaysIcon aria-hidden="true" /> {{ buttonLabel }} <ChevronDownIcon aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" :aria-label="t('filters.dateRange')" class="w-max max-w-[calc(100vw-2rem)]">
      <p class="mb-2 text-xs text-muted-foreground">{{ t('filters.utcCalendarDays') }}</p>
      <div class="flex flex-wrap gap-2" role="group" :aria-label="t('filters.datePresets')">
        <Button v-for="option in presetOptions" :key="option.key" type="button" variant="outline" size="sm" :aria-pressed="currentPreset?.key === option.key" @click="selectPreset(option.key)">
          {{ t(option.labelKey) }}
        </Button>
      </div>
      <form class="mt-3 grid gap-3 border-t pt-3" @submit.prevent="valid && select(draft ?? dateRangeForDashboardPreset('7d'))">
        <DateRangeField :model-value="draft" @update:model-value="draft = $event" @validity-change="valid = $event" />
        <div class="flex justify-end">
          <Button type="submit" size="sm" :disabled="!valid || disabled">{{ t(draft ? 'buttons.applyFilters' : 'filters.resetToRecent7Days') }}</Button>
        </div>
      </form>
    </PopoverContent>
  </Popover>
</template>
