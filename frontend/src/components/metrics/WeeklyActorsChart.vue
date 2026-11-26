<script lang="ts" setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '@/i18n'

export type WeeklyActorPoint = { weekStart: string; actors: number }

export type DailyActorPoint = { dayStart: string; actors: number }
const props = defineProps<{ weeks: readonly WeeklyActorPoint[]; days: readonly DailyActorPoint[]; daily: boolean }>()
const { t, locale } = useI18n()
const number = computed(() => new Intl.NumberFormat(locale.value))
const shortDate = computed(() => new Intl.DateTimeFormat(locale.value, {
  month: 'short', day: 'numeric', timeZone: 'UTC',
}))
const fullDate = computed(() => new Intl.DateTimeFormat(locale.value, {
  dateStyle: 'medium', timeZone: 'UTC',
}))
const points = computed(() => props.daily
  ? props.days.map(day => ({ start: day.dayStart, actors: day.actors }))
  : props.weeks.map(week => ({ start: week.weekStart, actors: week.actors })))
const scale = computed(() => Math.max(1, ...points.value.map(point => point.actors)))
const bars = computed(() => points.value.map((point, index) => {
  const start = new Date(point.start)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 6)
  return {
    key: point.start,
    label: shortDate.value.format(start),
    range: props.daily ? fullDate.value.format(start) : `${fullDate.value.format(start)} – ${fullDate.value.format(end)}`,
    count: number.value.format(point.actors),
    height: `${point.actors / scale.value * 100}%`,
    tick: !props.daily || index === 0 || index === points.value.length - 1 ||
      (index % Math.max(1, Math.ceil(points.value.length / 6)) === 0 && index < points.value.length - 2),
  }
}))
const selectedIndex = ref(-1)
const barDescription = ({ range, count }: { range: string; count: string }) =>
  t('metrics.governedMetric.weeklyValue', { range, count })
const chartScroller = ref<HTMLElement | null>(null)
watch(() => props.days, () => { selectedIndex.value = -1 })
const selectBar = async (event: KeyboardEvent, offset: number) => {
  if (!props.daily) return
  event.preventDefault()
  selectedIndex.value = selectedIndex.value < 0
    ? (offset < 0 ? bars.value.length - 1 : 0)
    : Math.min(bars.value.length - 1, Math.max(0, selectedIndex.value + offset))
  await nextTick()
  chartScroller.value?.querySelector('.selected-bar')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
</script>

<template>
  <div class="weekly-chart" :class="{ 'daily-chart': daily, 'long-daily-chart': daily && bars.length > 45 }">
    <div v-if="daily && bars.length > 7" class="daily-axis" aria-hidden="true">
      <span>{{ number.format(scale) }}</span><span>0</span>
    </div>
    <div ref="chartScroller" class="weekly-scroll" tabindex="0" role="region" :aria-label="t(daily ? 'metrics.governedMetric.dailyChart' : 'metrics.governedMetric.weeklyChart')"
      @keydown.left="selectBar($event, -1)" @keydown.right="selectBar($event, 1)">
      <ol class="weekly-bars">
        <li v-for="(bar, index) in bars" :key="bar.key" class="weekly-column" :class="{ 'selected-bar': daily && index === selectedIndex }"
          :title="barDescription(bar)" @click="daily && (selectedIndex = index)">
          <span class="sr-only">{{ barDescription(bar) }}</span>
          <strong v-if="!daily || bars.length <= 7" aria-hidden="true">{{ bar.count }}</strong>
          <span v-else aria-hidden="true"></span>
          <div class="weekly-track" aria-hidden="true">
            <div class="weekly-bar" :style="{ height: bar.height }"></div>
          </div>
          <span aria-hidden="true" class="weekly-date">{{ bar.tick ? bar.label : '\u00a0' }}</span>
        </li>
      </ol>
    </div>
    <p v-if="daily && bars[selectedIndex]" class="daily-selection" aria-live="polite">
      {{ barDescription(bars[selectedIndex]!) }}
    </p>
  </div>
</template>

<style scoped>
.weekly-scroll { position: relative; min-width: 0; overflow-x: auto; border-radius: 0.25rem; }
.weekly-bars { display: flex; gap: 0.75rem; margin: 0; padding: 0 0.375rem 0.375rem; list-style: none; }
.weekly-column {
  flex: 1 0 3.75rem;
  max-width: 9rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto 6.5rem auto;
  gap: 0.25rem;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.weekly-track { display: flex; align-items: flex-end; justify-content: center; border-bottom: 1px solid var(--border); }
.weekly-bar { width: min(1.75rem, 50%); border-radius: 0.25rem 0.25rem 0 0; background: var(--foreground); }
.weekly-date { color: var(--muted-foreground); font-size: 0.75rem; white-space: nowrap; }
.daily-chart .weekly-bars { gap: 0.25rem; }
.daily-chart:has(.daily-axis) { display: grid; grid-template-columns: max-content minmax(0, 1fr); column-gap: 0.25rem; }
.daily-axis { display: flex; flex-direction: column; height: 6.5rem; justify-content: space-between; margin-top: 0.25rem; color: var(--muted-foreground); font-size: 0.75rem; text-align: end; }
.daily-chart .weekly-column { flex-basis: 0; min-width: 0; max-width: none; }
.long-daily-chart .weekly-column { flex-basis: 0.75rem; }
.daily-chart .weekly-bar { width: min(2rem, 75%); }
.daily-chart .weekly-date { width: 0; justify-self: center; }
.daily-chart .weekly-column:first-child .weekly-date { justify-self: start; }
.daily-chart .weekly-column:last-child .weekly-date { width: auto; justify-self: end; }
.daily-chart .weekly-column { cursor: pointer; }
.selected-bar .weekly-track { background: var(--muted); }
.daily-selection { grid-column: 1 / -1; margin: 0; font-size: 0.8125rem; color: var(--muted-foreground); }
</style>
