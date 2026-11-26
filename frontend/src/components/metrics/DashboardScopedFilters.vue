<script setup lang="ts">
import ChoicePicker from '@/components/ChoicePicker.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { MetricsGranularity } from '@/api/metrics'
import { useI18n } from '@/i18n'
import { ListFilterIcon } from '@lucide/vue'

defineProps<{
  open: boolean
  detail: boolean
  showReportIds: boolean
  showRelatedId: boolean
  showDeviceId: boolean
  showGranularity: boolean
  granularity: MetricsGranularity
  userId: string
  resolvedActorId: string
  deviceId: string
  disabled: boolean
  label?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:granularity': [value: MetricsGranularity]
  'update:userId': [value: string]
  'update:resolvedActorId': [value: string]
  'update:deviceId': [value: string]
  apply: []
}>()

const { t } = useI18n()
</script>

<template>
  <Popover :open="open" @update:open="emit('update:open', $event)">
    <PopoverTrigger as-child>
      <Button type="button" variant="outline" :disabled="disabled">
        <ListFilterIcon aria-hidden="true" />
        {{ label ?? t(detail ? 'filters.recordFilters' : 'analyticsFilters.title') }}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" class="max-h-[min(65vh,var(--reka-popover-content-available-height,65vh))] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto" :aria-label="label ?? t(detail ? 'filters.recordFilters' : 'analyticsFilters.title')">
      <form class="grid gap-4" @submit.prevent="!disabled && emit('apply')">
        <div v-if="detail" class="grid gap-3 sm:grid-cols-2">
          <label v-if="showReportIds" class="grid gap-1 text-sm">{{ t('filters.userId') }} <Input :model-value="userId" @update:model-value="emit('update:userId', String($event))" /></label>
          <label v-if="showRelatedId" class="grid gap-1 text-sm">{{ t('filters.resolvedActorId') }} <Input :model-value="resolvedActorId" @update:model-value="emit('update:resolvedActorId', String($event))" /></label>
          <label v-if="showDeviceId" class="grid gap-1 text-sm">{{ t('filters.deviceId') }} <Input :model-value="deviceId" @update:model-value="emit('update:deviceId', String($event))" /></label>
        </div>
        <div v-else-if="showGranularity" class="grid gap-1">
          <span class="text-sm">{{ t('filters.granularity') }}</span>
          <ChoicePicker :label="t('filters.granularity')" :model-value="granularity" class="w-40" @update:model-value="$event && emit('update:granularity', $event)" :options="[{ value: 'hour', label: t('filters.hourly') }, { value: 'day', label: t('filters.daily') }]" />
        </div>
        <slot />
        <div class="flex justify-end">
          <Button type="submit" size="sm" :disabled="disabled">{{ t('buttons.applyFilters') }}</Button>
        </div>
      </form>
    </PopoverContent>
  </Popover>
</template>
