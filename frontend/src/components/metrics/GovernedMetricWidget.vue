<template>
  <section class="governed-metric" :aria-busy="Boolean(loading)">
    <header class="metric-header">
      <div class="metric-heading">
        <h3>{{ title || metricKey }}</h3>
        <MetricHelpIcon v-if="metricHelp" :content="metricHelp" />
      </div>
      <Badge v-if="showClassificationTag" :variant="classificationTagType === 'warning' ? 'secondary' : 'outline'">
        {{ classificationLabel }}
      </Badge>
    </header>
    <p v-if="responseSummary" class="response-summary">{{ responseSummary }}</p>

    <Alert v-if="errorMessage" variant="destructive"><AlertTitle>{{ errorMessage }}</AlertTitle></Alert>
    <p v-else-if="loading && !result" class="text-sm text-muted-foreground">{{ t('status.loading') }}</p>
    <Empty v-else-if="!result"><EmptyDescription>{{ resolvedEmptyDescription }}</EmptyDescription></Empty>
    <Empty v-else-if="isEmptyResult"><EmptyDescription>{{ responseMetricKey && result.metricType === 'PROPERTY_BREAKDOWN' ? t('metrics.governedMetric.noSurveyAnswers') : resolvedEmptyDescription }}</EmptyDescription></Empty>

    <WeeklyActorsChart v-else-if="interval" :weeks="weeklyActors" :days="dailyActors" :daily="interval === 'day'" />

    <div v-else-if="result.metricType === 'PROPERTY_BREAKDOWN'" class="breakdown-list">
      <div v-for="row in breakdownRows" :key="row.missing ? '__missing__' : (row.value || '__empty__')" class="breakdown-row">
        <div class="breakdown-label">
          <span :title="breakdownDiagnosticValue(row)">{{ breakdownLabel(row) }}</span>
          <span class="breakdown-values">
            <small>{{ t(breakdownUnitKey, { count: formatNumber(row.measure) }) }}</small>
            <strong>{{ formatPercent(row.share) }}</strong>
          </span>
        </div>
        <Progress :model-value="Math.round(row.share * 100)" />
      </div>
    </div>

    <div v-else-if="result.metricType === 'NUMERIC_PROPERTY_SUMMARY'" class="summary-grid">
      <div class="summary-primary">
        <span>{{ t('metrics.governedMetric.average') }}</span>
        <strong>{{ formatMeasure(numericResult.average) }}</strong>
      </div>
      <div><span>{{ t('metrics.governedMetric.median') }}</span><strong>{{ formatMeasure(numericResult.median) }}</strong></div>
      <div><span>P90</span><strong>{{ formatMeasure(numericResult.p90) }}</strong></div>
      <div><span>{{ t('metrics.governedMetric.samples') }}</span><strong>{{ formatNumber(numericResult.sampleCount) }}</strong></div>
    </div>

    <div v-else-if="result.metricType === 'FUNNEL_CONVERSION'" class="funnel-list" :class="{ 'milestone-funnel': isMilestoneFunnel }">
      <div class="funnel-legend" aria-hidden="true">
        <span>{{ t(funnelUnitKey) }}</span>
        <span>{{ t('metrics.governedMetric.rateFromFirstStep') }}</span>
        <span v-if="!isMilestoneFunnel">{{ t('metrics.governedMetric.dropOffFromPreviousStep') }}</span>
      </div>
      <section v-for="group in funnelGroups" :key="group.groupValue || '__all__'" class="funnel-group">
        <strong v-if="isGroupedFunnel" class="group-title" :title="funnelGroupDiagnosticValue(group.groupValue)">
          {{ funnelGroupLabel(group.groupValue) }}
        </strong>
        <div v-for="(step, index) in group.steps" :key="step.stepIndex" class="funnel-step">
          <SemanticEventLabel class="funnel-step-name" v-bind="funnelStepPresentation(step.eventType)" :show-help="false" />
          <div class="funnel-step-bar" aria-hidden="true">
            <Progress :model-value="step.conversionRate * 100" />
          </div>
          <div class="funnel-value">
            <span class="funnel-metric-label">{{ t(funnelUnitKey) }}</span>
            <strong>{{ formatNumber(step.users) }}</strong>
          </div>
          <div class="funnel-value">
            <span class="funnel-metric-label">{{ t('metrics.governedMetric.rateFromFirstStep') }}</span>
            <small>{{ (group.steps[0]?.users ?? 0) > 0 ? formatPercent(step.conversionRate) : '—' }}</small>
          </div>
          <div v-if="!isMilestoneFunnel" class="funnel-value">
            <span class="funnel-metric-label">{{ t('metrics.governedMetric.dropOffFromPreviousStep') }}</span>
            <small>{{ (group.steps[index - 1]?.users ?? 0) > 0 && step.dropOffRate != null ? formatPercent(step.dropOffRate) : '—' }}</small>
          </div>
        </div>
      </section>
    </div>

    <div v-else-if="result.metricType === 'RETENTION'" class="retention-result">
      <div v-for="bucket in retentionBuckets" :key="bucket.day" class="retention-row">
        <span>{{ bucket.day === 0 ? t('metrics.governedMetric.sameDay') : t('metrics.governedMetric.observationDay', { day: bucket.day }) }}</span>
        <template v-if="bucket.eligibleUsers > 0">
          <Progress :model-value="Math.round(bucket.retentionRate * 100)" />
          <span class="retention-value">
            <strong>{{ formatPercent(bucket.retentionRate) }}</strong>
            <small>{{ t('metrics.governedMetric.retentionFraction', {
              users: formatNumber(bucket.retainedUsers),
              eligible: formatNumber(bucket.eligibleUsers),
            }) }}</small>
          </span>
        </template>
        <small v-else class="retention-no-sample">{{ t('metrics.governedMetric.noEligibleSample') }}</small>
      </div>
    </div>

    <div v-else-if="result.metricType === 'EVENT_COUNT' || result.metricType === 'UNIQUE_ACTORS'" class="scalar-result">
      <strong>{{ formatNumber(scalarValue) }}</strong>
      <span>{{ t(result.metricType === 'EVENT_COUNT'
        ? 'metrics.governedMetric.eventOccurrences'
        : 'metrics.governedMetric.uniqueActors') }}</span>
    </div>

    <Empty v-else><EmptyDescription>{{ t('metrics.noData') }}</EmptyDescription></Empty>
  </section>
</template>

<script setup lang="ts">
import { AlertTitle, Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { EmptyDescription, Empty } from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n'
import {
  getAnalyticsMetricResult,
  type AnalyticsMetricDefinition,
  type AnalyticsMetricResult,
} from '@/api/semantic'
import { getApiErrorMessage } from '@/utils/apiError'
import MetricHelpIcon from '@/components/metrics/MetricHelpIcon.vue'
import SemanticEventLabel from '@/components/metrics/SemanticEventLabel.vue'
import WeeklyActorsChart, { type WeeklyActorPoint, type DailyActorPoint } from '@/components/metrics/WeeklyActorsChart.vue'
import type { SemanticDefinition } from '@/api/semantic'

const props = defineProps<{
  projectId: string
  metricKey: string
  title?: string
  emptyDescription?: Record<string, string>
  definition?: AnalyticsMetricDefinition
  semanticDefinitions?: SemanticDefinition[]
  dateRange: readonly [string, string] | null
  refreshToken: number
  interval?: 'week' | 'day'
  responseMetricKey?: string
}>()

const { t, locale } = useI18n()
const isScalarDefinition = computed(() =>
  !props.interval && (props.definition?.metricType === 'EVENT_COUNT' || props.definition?.metricType === 'UNIQUE_ACTORS'),
)
const metricHelp = computed(() => {
  if (isScalarDefinition.value) return undefined
  const description = props.definition?.description
  const type = result.value?.metricType ?? props.definition?.metricType
  if (props.responseMetricKey) return [description, t('metrics.governedMetric.surveyWindowHelp')].filter(Boolean).join(' ')
  if (props.interval === 'week') return t('metrics.governedMetric.completeWeeks')
  if (type === 'FUNNEL_CONVERSION' && props.definition?.definition?.firstEventMilestones) {
    return [description, t('metrics.governedMetric.funnelPeriod')].filter(Boolean).join(' ')
  }
  if (type === 'RETENTION') {
    const followsUp = retentionBuckets.value.some(bucket => bucket.day > 0)
    return [description, followsUp ? t('metrics.governedMetric.retentionWindowHelp') : '',
      t('metrics.governedMetric.retentionDenominator')].filter(Boolean).join(' ')
  }
  return undefined
})
const loading = ref(false)
const result = ref<AnalyticsMetricResult | null>(null)
const responseCounts = ref<{ seen: number; answered: number }>()
const responseUnavailable = ref(false)
const responseSummary = computed(() => {
  if (responseUnavailable.value) return t('metrics.governedMetric.responseUnavailable')
  if (!responseCounts.value) return ''
  const { seen, answered } = responseCounts.value
  if (seen === 0) return t('metrics.governedMetric.responseNoExposure')
  return t('metrics.governedMetric.responseSummary', {
    seen: formatNumber(seen), answered: formatNumber(answered), rate: formatPercent(answered / seen),
  })
})
const errorMessage = ref('')
let generation = 0
let loadedScope = ''

/** 按项目、指标和日期请求后端结果，切换报表后不显示前一次查询的迟到响应。 */
const load = async () => {
  const current = ++generation
  const { projectId, metricKey, dateRange, interval, responseMetricKey } = props
  const scope = JSON.stringify([projectId, metricKey, dateRange?.[0], dateRange?.[1], interval, responseMetricKey])
  if (scope !== loadedScope) result.value = null
  responseCounts.value = undefined
  responseUnavailable.value = false
  errorMessage.value = ''
  if (!projectId || !metricKey) {
    loading.value = false
    return
  }
  loading.value = true
  const range = { from: dateRange?.[0], to: dateRange?.[1] }
  // 回答率是同一卡片引用的另一项指标，不用答案分布反推看到过问卷的人数。
  if (responseMetricKey) {
    void getAnalyticsMetricResult(projectId, responseMetricKey, range).then(({ data }) => {
      if (current !== generation) return
      const summary = data.data
      const groups = summary?.result.groups as FunnelGroup[] | undefined
      if (summary?.metricType !== 'FUNNEL_CONVERSION' || summary.result.countingUnit !== 'actors' || !Array.isArray(groups)) {
        responseUnavailable.value = true
        return
      }
      if (groups.length === 0) {
        responseCounts.value = { seen: 0, answered: 0 }
        return
      }
      const steps = groups.length === 1 ? groups[0]?.steps : undefined
      const seen = steps?.[0]?.users
      const answered = steps?.[1]?.users
      if (steps?.length !== 2 || typeof seen !== 'number' || seen < 0 ||
          typeof answered !== 'number' || answered < 0 || answered > seen) {
        responseUnavailable.value = true
        return
      }
      responseCounts.value = { seen, answered }
    }).catch(() => {
      if (current === generation) responseUnavailable.value = true
    })
  }
  try {
    const response = await getAnalyticsMetricResult(projectId, metricKey, {
      ...range,
      ...(interval ? { interval } : {}),
    })
    if (current !== generation) return
    if (interval && !Array.isArray(response.data.data?.result[interval === 'week' ? 'weeks' : 'days'])) {
      errorMessage.value = t(interval === 'week' ? 'metrics.governedMetric.weeklyUnavailable' : 'metrics.governedMetric.loadFailed')
      return
    }
    result.value = response.data.data
    loadedScope = scope
  } catch (error) {
    if (current === generation) {
      result.value = null
      errorMessage.value = getApiErrorMessage(error, t('metrics.governedMetric.loadFailed'))
    }
  } finally {
    if (current === generation) loading.value = false
  }
}

watch(
  () => [props.projectId, props.metricKey, props.responseMetricKey, props.dateRange?.[0], props.dateRange?.[1], props.interval, props.refreshToken],
  load,
  { immediate: true },
)

const localizedName = computed(() => {
  const names = props.definition?.displayName
  if (!names) return ''
  const keys = locale.value === 'zh'
    ? ['zh-CN', 'zh', 'default', 'en']
    : ['en', 'default', 'zh-CN', 'zh']
  return keys.map(key => names[key]).find(Boolean) || Object.values(names)[0] || ''
})
const title = computed(() => props.title || localizedName.value)
const resolvedEmptyDescription = computed(() => {
  const names = props.emptyDescription
  if (!names) return t(props.interval === 'week' ? 'metrics.governedMetric.weeklyEmpty' : 'metrics.noData')
  const keys = locale.value === 'zh'
    ? ['zh-CN', 'zh', 'default', 'en']
    : ['en', 'default', 'zh-CN', 'zh']
  return keys.map(key => names[key]).find(Boolean)
    || Object.values(names)[0]
    || t('metrics.noData')
})
const semanticDefinitionByKey = computed(() => new Map(
  (props.semanticDefinitions ?? []).map(definition => [definition.semanticKey, definition]),
))
const eventPresentation = (eventKey: string) => {
  const definition = semanticDefinitionByKey.value.get(eventKey)
  return {
    eventKey,
    displayName: definition?.displayName ?? null,
    description: definition?.description ?? null,
    knownBusinessName: Boolean(definition),
  }
}
const classificationLabel = computed(() => {
  if (result.value?.resultClassification === 'TRUSTED_SCHEMA') return t('metrics.governedMetric.trusted')
  if (result.value?.resultClassification === 'CROSS_VERSION_DIAGNOSTIC') return t('metrics.governedMetric.crossVersion')
  return t('metrics.governedMetric.diagnostic')
})
const showClassificationTag = computed(() => Boolean(
  result.value && result.value.resultClassification !== 'TRUSTED_SCHEMA',
))
const classificationTagType = computed(() =>
  result.value?.resultClassification === 'TRUSTED_SCHEMA' ? 'success' : 'warning')
const breakdownRows = computed(() => (result.value?.result.rows ?? []) as Array<{
  value: string | null
  displayName?: Record<string, string>
  missing: boolean
  measure: number
  share: number
}>)
const breakdownUnitKey = computed(() => result.value?.result.aggregation === 'UNIQUE_ACTORS'
  ? 'metrics.governedMetric.breakdownActors'
  : 'metrics.governedMetric.breakdownOccurrences')
const breakdownLabel = (row: { value: string | null; missing: boolean; displayName?: Record<string, string> }) => {
  if (row.missing) return t('metrics.governedMetric.missing')
  const names = row.displayName
  if (!names) return t('metrics.governedMetric.unclassified')
  const keys = locale.value === 'zh' ? ['zh-CN', 'zh', 'default', 'en'] : ['en', 'default', 'zh-CN', 'zh']
  return keys.map(key => names[key]).find(Boolean) || Object.values(names)[0]
    || t('metrics.governedMetric.unclassified')
}
const breakdownDiagnosticValue = (row: {
  value: string | null
  missing: boolean
  displayName?: Record<string, string>
}) => row.missing || row.displayName || !row.value ? undefined : row.value
const numericResult = computed(() => result.value?.result as Record<string, number | string | null>)
type FunnelStep = { stepIndex: number; eventType: string; users: number; conversionRate: number; dropOffRate: number | null }
type FunnelGroup = { groupValue: string | null; steps: FunnelStep[] }
type RetentionBucket = { day: number; eligibleUsers: number; retainedUsers: number; retentionRate: number }
const funnelGroups = computed(() => (result.value?.result.groups ?? []) as FunnelGroup[])
const isMilestoneFunnel = computed(() => Boolean(props.definition?.definition.firstEventMilestones))
const isGroupedFunnel = computed(() => {
  const groupBy = result.value?.result.groupBy ?? props.definition?.definition.groupBy
  return (typeof groupBy === 'string' && groupBy.length > 0) || funnelGroups.value.length > 1
})
const funnelUnitKey = computed(() => result.value?.result.countingUnit === 'journeys'
  ? 'metrics.governedMetric.journeys'
  : 'metrics.governedMetric.uniqueActors')
const funnelGroupLabel = (groupValue: string | null) => {
  if (!groupValue || groupValue === '(none)') return t('metrics.governedMetric.missing')
  const names = funnelGroupNames(groupValue)
  const keys = locale.value === 'zh' ? ['zh-CN', 'zh', 'default', 'en'] : ['en', 'default', 'zh-CN', 'zh']
  return keys.map(key => names?.[key]).find(value => typeof value === 'string' && value)
    || Object.values(names ?? {}).find(value => typeof value === 'string' && value)
    || t('metrics.governedMetric.unclassified')
}
const funnelGroupNames = (groupValue: string) => {
  const labels = props.definition?.definition.valueLabels
  if (!labels || typeof labels !== 'object' || Array.isArray(labels)) return undefined
  const names = (labels as Record<string, unknown>)[groupValue]
  return names && typeof names === 'object' && !Array.isArray(names) ? names as Record<string, unknown> : undefined
}
const funnelStepPresentation = (eventKey: string) => {
  const separator = eventKey.lastIndexOf('::')
  if (separator < 0 || !props.definition?.definition.firstEventMilestones) return eventPresentation(eventKey)
  const value = eventKey.slice(separator + 2)
  const displayName = Object.fromEntries(Object.entries(funnelGroupNames(value) ?? {})
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  if (!Object.keys(displayName).length) displayName.default = value
  return { eventKey, displayName, description: null, knownBusinessName: true }
}
const funnelGroupDiagnosticValue = (groupValue: string | null) =>
  groupValue && groupValue !== '(none)' && !funnelGroupNames(groupValue) ? groupValue : undefined
const weeklyActors = computed(() => (result.value?.result.weeks ?? []) as WeeklyActorPoint[])
const dailyActors = computed(() => (result.value?.result.days ?? []) as DailyActorPoint[])
const retentionBuckets = computed(() => (result.value?.result.buckets ?? []) as RetentionBucket[])
const scalarValue = computed(() => {
  if (result.value?.metricType === 'EVENT_COUNT') return result.value.result.occurrences
  if (result.value?.metricType === 'UNIQUE_ACTORS') return result.value.result.actors
  return undefined
})
const isEmptyResult = computed(() => {
  if (!result.value) return false
  if (props.interval === 'week') return weeklyActors.value.length === 0
  if (props.interval === 'day') return dailyActors.value.length === 0
  switch (result.value.metricType) {
    case 'PROPERTY_BREAKDOWN':
      return breakdownRows.value.length === 0
    case 'FUNNEL_CONVERSION':
      return funnelGroups.value.length === 0
    case 'NUMERIC_PROPERTY_SUMMARY':
      return typeof numericResult.value.sampleCount !== 'number'
        || numericResult.value.sampleCount <= 0
    case 'RETENTION':
      return retentionBuckets.value.length === 0
    case 'EVENT_COUNT':
    case 'UNIQUE_ACTORS':
      return Boolean(props.emptyDescription) && scalarValue.value === 0
    default:
      return false
  }
})
const formatNumber = (value: unknown) => typeof value === 'number'
  ? new Intl.NumberFormat(locale.value).format(value)
  : '—'
const formatPercent = (value: number) => new Intl.NumberFormat(locale.value, {
  style: 'percent', maximumFractionDigits: 1,
}).format(value)
const formatMeasure = (value: unknown) => {
  if (typeof value !== 'number') return '—'
  const unit = numericResult.value.unit
  if (unit === 'MILLISECONDS') {
    const formatted = new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(value / 1000)
    return locale.value === 'zh' ? `${formatted} 秒` : `${formatted} s`
  }
  return new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }).format(value)
}
</script>

<style scoped>
.response-summary { margin: 0 0 12px; color: var(--muted-foreground); font-size: .875rem; }
.governed-metric { box-sizing: border-box; min-width: 0; }
.metric-header { display: flex; align-items: start; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.metric-heading { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.metric-header h3 { min-width: 0; margin: 0; font-size: 16px; overflow-wrap: anywhere; }
.breakdown-list { display: grid; gap: 10px; }
.breakdown-label { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.breakdown-label > span:first-child { min-width: 0; overflow-wrap: anywhere; }
.breakdown-values { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: baseline; gap: 0 8px; text-align: end; }
.breakdown-values strong { min-width: 3.7em; font-variant-numeric: tabular-nums; }
.breakdown-row small { color: var(--muted-foreground); }
.summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.summary-grid > div { display: grid; gap: 6px; padding: 12px; border-radius: 10px; background: var(--muted); }
.summary-grid span { color: var(--muted-foreground); font-size: 12px; }
.summary-grid strong { font-size: 18px; }
.summary-primary { grid-column: span 3; }
.summary-primary strong, .scalar-result strong { font-size: 32px; }
.scalar-result { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.scalar-result span { color: var(--muted-foreground); font-size: 12px; }
.funnel-list { container-type: inline-size; display: grid; gap: 12px; }
.funnel-legend,
.funnel-step { display: grid; grid-template-columns: minmax(0, 12rem) minmax(4rem, 1fr) repeat(3, minmax(0, 6.5rem)); gap: 12px; align-items: center; }
.funnel-legend { padding: 0 10px; color: var(--muted-foreground); font-size: 11px; text-align: right; }
.funnel-legend span:first-child { grid-column: 3; }
.funnel-group { display: grid; min-width: 0; gap: 8px; }
.group-title { color: var(--muted-foreground); font-size: 12px; overflow-wrap: anywhere; }
.funnel-step { padding: 8px 10px; border-radius: 8px; background: var(--muted); }
.milestone-funnel :is(.funnel-legend, .funnel-step) { grid-template-columns: minmax(0, 12rem) minmax(4rem, 1fr) repeat(2, minmax(0, 6.5rem)); }
.funnel-step :deep(.funnel-step-name) { min-width: 0; overflow-wrap: anywhere; }
.funnel-step-bar { min-width: 0; }
.funnel-step-bar :deep([data-slot="progress"]) { background: var(--border); }
.funnel-value { min-width: 0; overflow-wrap: anywhere; text-align: right; font-variant-numeric: tabular-nums; }
.funnel-value small { color: var(--muted-foreground); }
.funnel-metric-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.retention-result { display: grid; gap: 12px; }
.retention-row { display: grid; grid-template-columns: minmax(3.5em, max-content) minmax(24px, 1fr) minmax(0, max-content); gap: 8px; align-items: center; }
.retention-value { display: flex; justify-content: end; flex-wrap: wrap; align-items: baseline; gap: 0 8px; text-align: end; font-variant-numeric: tabular-nums; }
.retention-row small { color: var(--muted-foreground); }
.retention-row .retention-no-sample { grid-column: 2 / -1; text-align: start; }
@container (max-width: 560px) {
  .funnel-legend { display: none; }
  .funnel-step { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; align-items: start; }
  .milestone-funnel .funnel-step { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .funnel-step-name, .funnel-step-bar { grid-column: 1 / -1; }
  .funnel-value { text-align: start; display: grid; gap: 2px; }
  .funnel-metric-label { position: static; width: auto; height: auto; clip-path: none; white-space: normal; font-size: 11px; color: var(--muted-foreground); }
}
</style>
