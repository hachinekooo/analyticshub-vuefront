<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { DashboardSpaceDefinition } from '@/features/dashboard/projectDashboardTemplate'
import { useI18n } from '@/i18n'
import { ChevronDownIcon, PanelLeftIcon } from '@lucide/vue'
import { computed } from 'vue'

const props = defineProps<{
  spaces: readonly DashboardSpaceDefinition[]
  activeKey: string
  disabled: boolean
}>()
const emit = defineEmits<{ select: [key: string] }>()
const { t, locale } = useI18n()
const reports = computed(() => props.spaces.filter(space => !space.detailFilters))
const detailViews = computed(() => props.spaces.filter(space => space.detailFilters))
const nameOf = (space: DashboardSpaceDefinition) => {
  if (space.detailFilters) return t('metrics.viewModes.details')
  const preferred = locale.value === 'zh' ? ['zh-CN', 'zh', 'default', 'en'] : ['en', 'default', 'zh-CN', 'zh']
  return space.labelKey ? t(space.labelKey) : preferred.map(key => space.displayName[key]).find(Boolean)
    || Object.values(space.displayName)[0] || space.key
}
const current = computed(() => props.spaces.find(space => space.key === props.activeKey))
</script>

<template>
  <nav class="dashboard-navigation" :aria-label="t('metrics.reportNavigation')">
    <div class="report-list">
      <button v-for="report in reports" :key="report.key" type="button" :aria-current="report.key === activeKey ? 'page' : undefined" :disabled="disabled" @click="emit('select', report.key)">
        {{ nameOf(report) }}
      </button>
      <div v-if="detailViews.length" class="report-divider" aria-hidden="true" />
      <button v-for="view in detailViews" :key="view.key" type="button" :aria-current="view.key === activeKey ? 'page' : undefined" :disabled="disabled" @click="emit('select', view.key)">
        {{ nameOf(view) }}
      </button>
    </div>
    <div class="report-picker-bar">
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button class="report-picker" type="button" variant="outline" :disabled="disabled" :aria-label="t('metrics.chooseReport', { name: current ? nameOf(current) : '' })">
          <PanelLeftIcon aria-hidden="true" />
          <span>{{ current ? nameOf(current) : t('metrics.reportNavigation') }}</span>
          <ChevronDownIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" class="max-w-[calc(100vw-2rem)]">
        <DropdownMenuItem v-for="report in reports" :key="report.key" :aria-current="report.key === activeKey ? 'page' : undefined" @select="emit('select', report.key)">
          {{ nameOf(report) }}
        </DropdownMenuItem>
        <DropdownMenuSeparator v-if="detailViews.length" />
        <DropdownMenuItem v-for="view in detailViews" :key="view.key" :aria-current="view.key === activeKey ? 'page' : undefined" @select="emit('select', view.key)">
          {{ nameOf(view) }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
      <slot name="compact-help" />
    </div>
  </nav>
</template>

<style scoped>
.dashboard-navigation { min-width: 0; }
.report-list { position: sticky; top: calc(var(--report-shell-header-height, 58px) + 1rem); display: grid; gap: 3px; }
.report-list button { min-height: 36px; border-radius: var(--radius); padding: 7px 10px; text-align: start; color: var(--muted-foreground); overflow-wrap: anywhere; }
.report-list button:hover:not(:disabled) { background: var(--accent); }
.report-list button[aria-current] { color: var(--foreground); background: var(--muted); font-weight: 600; }
.report-list button:disabled { cursor: not-allowed; opacity: .65; }
.report-divider { margin: 8px 0; border-top: 1px solid var(--border); }
.report-picker-bar { display: none; min-width: 0; }
.report-picker { min-width: 0; max-width: 100%; }
.report-picker span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 1100px) {
  .report-list { display: none; }
  .report-picker-bar { display: flex; align-items: center; gap: 8px; }
}
</style>
