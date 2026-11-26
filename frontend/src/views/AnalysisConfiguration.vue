<script setup lang="ts">
import MetricHelpIcon from '@/components/metrics/MetricHelpIcon.vue'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import DateRangeField from '@/components/DateRangeField.vue'
import ChoicePicker from '@/components/ChoicePicker.vue'
import { AlertTitle, AlertDescription, Alert } from '@/components/ui/alert'
import { NumberField, NumberFieldContent, NumberFieldInput } from '@/components/ui/number-field'
import { Checkbox } from '@/components/ui/checkbox'
import ModalPanel from '@/components/ModalPanel.vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { EmptyDescription, Empty } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import DataTable from '@/components/DataTable.vue'
import { TableCell, TableHead } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { confirmAction } from '@/components/decision'
import PageHeader from '@/components/PageHeader.vue'
import { useI18n } from '@/i18n'
import { getApiErrorCode, getApiErrorDetails, getApiErrorMessage } from '@/utils/apiError'
import { projectIdFromParam, projectRoute } from '@/utils/projectRoutes'
import { getAnalyticsDataQuality, type AnalyticsDataQuality } from '@/api/metrics'
import {
  getAnalysisPacks,
  getAnalyticsMetricDefinitions,
  getAnalyticsMetricResult,
  getAnalyticsPropertyDefinitions,
  getSemanticDefinitions,
  getTrustedSchemaPolicy,
  importAnalysisPack,
  upsertAnalyticsMetricDefinition,
  upsertAnalyticsPropertyDefinition,
  type AnalysisPackDetail,
  type AnalyticsMetricDefinition,
  type AnalyticsMetricResult,
  type AnalyticsMetricType,
  type AnalyticsPropertyDataType,
  type AnalyticsPropertyDefinition,
  type SemanticDefinition,
  type TrustedSchemaPolicy,
} from '@/api/semantic'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const analysisErrorMessages = computed(() => ({
  INVALID_PROJECT: t('analysisConfig.errorCodes.invalidProject'),
  PROJECT_NOT_FOUND: t('analysisConfig.errorCodes.invalidProject'),
  PROJECT_INACTIVE: t('analysisConfig.errorCodes.inactiveProject'),
  PROJECT_DB_UNAVAILABLE: t('analysisConfig.errorCodes.projectDbUnavailable'),
  INVALID_ANALYSIS_CONFIGURATION: t('analysisConfig.errorCodes.invalidConfiguration'),
  ANALYSIS_PACK_DEFINITION_MANAGED: t('analysisConfig.errorCodes.managedByPack'),
  ANALYSIS_PACK_TRUSTED_SCHEMA_CONFLICT: t('analysisConfig.errorCodes.trustedSchemaConflict'),
  ANALYSIS_PACK_DEACTIVATION_CONFIRMATION_REQUIRED: t('analysisConfig.errorCodes.packConfirmation'),
  ANALYTICS_GOVERNANCE_TRANSITION_BLOCKED: t('analysisConfig.errorCodes.governanceBlocked'),
  INVALID_ANALYTICS_PROPERTY: t('analysisConfig.errorCodes.property'),
  INVALID_ANALYTICS_PROPERTY_FILTER: t('analysisConfig.errorCodes.property'),
  ANALYTICS_PROPERTY_NOT_FOUND: t('analysisConfig.errorCodes.property'),
  INVALID_ANALYTICS_METRIC: t('analysisConfig.errorCodes.metric'),
  ANALYTICS_METRIC_NOT_FOUND: t('analysisConfig.errorCodes.metric'),
  ANALYTICS_METRIC_INACTIVE: t('analysisConfig.errorCodes.metric'),
  SEMANTIC_DEFINITION_UNAVAILABLE: t('analysisConfig.errorCodes.semanticUnavailable'),
  ANALYTICS_QUERY_RANGE_EXCEEDED: t('analysisConfig.errorCodes.range'),
  ANALYTICS_QUERY_BUDGET_EXCEEDED: t('analysisConfig.errorCodes.budget'),
  ANALYTICS_QUERY_TIMEOUT: t('analysisConfig.errorCodes.timeout'),
  ANALYTICS_DISTRIBUTION_CARDINALITY_EXCEEDED: t('analysisConfig.errorCodes.cardinality'),
  VALIDATION_ERROR: t('analysisConfig.errorCodes.validation'),
}))
const getAnalysisErrorMessage = (error: unknown, fallback: string) =>
  getApiErrorMessage(error, fallback, analysisErrorMessages.value)
const qualityIssueMessages = computed<Record<string, string>>(() => ({
  missing_schema_version: t('analysisConfig.quality.issueCodes.missingSchemaVersion'),
  untrusted_schema_value: t('analysisConfig.quality.issueCodes.untrustedSchemaValue'),
  schema_version_distribution_truncated: t('analysisConfig.quality.issueCodes.schemaVersionDistributionTruncated'),
  oversized_properties: t('analysisConfig.quality.issueCodes.oversizedProperties'),
  future_event_timestamp: t('analysisConfig.quality.issueCodes.futureEventTimestamp'),
  stale_event_timestamp: t('analysisConfig.quality.issueCodes.staleEventTimestamp'),
  property_type_mismatch: t('analysisConfig.quality.issueCodes.propertyTypeMismatch'),
  property_value_outside_allowlist: t('analysisConfig.quality.issueCodes.propertyValueOutsideAllowlist'),
  property_coverage_truncated: t('analysisConfig.quality.issueCodes.propertyCoverageTruncated'),
}))
const qualityIssueDescription = (issue: AnalyticsDataQuality['issues'][number]) =>
  qualityIssueMessages.value[issue.code] || issue.description
const projectId = computed(() => projectIdFromParam(route.params.projectId))
const activeTab = ref('properties')
const loading = ref(false)
const saving = ref(false)
const properties = ref<AnalyticsPropertyDefinition[]>([])
const metrics = ref<AnalyticsMetricDefinition[]>([])
const semantics = ref<SemanticDefinition[]>([])
const trustedSchemaPolicy = ref<TrustedSchemaPolicy | null>(null)
const analysisPacks = ref<AnalysisPackDetail[]>([])
const quality = ref<AnalyticsDataQuality | null>(null)
const propertyDialogVisible = ref(false)
const editingPropertyKey = ref('')
const qualityRangeValid = ref(true)
const qualityRange = ref<[Date, Date] | null>([
  new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
  new Date(),
])
const localDateTimeInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 19)
const qualityInputRange = computed({
  get: () => qualityRange.value?.map(localDateTimeInput) ?? null,
  set: (value: string[] | null) => {
    qualityRange.value = value?.[0] && value[1] ? [new Date(value[0]), new Date(value[1])] : null
  },
})

const requireQualityRange = () => {
  const range = qualityRange.value
  if (!range || range.length !== 2) {
    toast.warning(t('analysisConfig.messages.rangeRequired'))
    return null
  }
  return range
}

const propertyForm = reactive({
  propertyKey: '',
  zhName: '',
  enName: '',
  dataType: 'STRING' as AnalyticsPropertyDataType,
  description: '',
  allowedValues: '',
  filterable: true,
  groupable: false,
  journeyKey: false,
  sensitive: false,
  active: true,
})

const packForm = reactive({
  packKey: 'custom.product-analytics',
  packVersion: 1,
  zhName: '产品分析配置',
  enName: 'Product Analytics Configuration',
  manifest: JSON.stringify({
    schemaVersion: 1,
    trustedSchemaPolicy: null,
    properties: [],
    metrics: [],
  }, null, 2),
})
const lastPackChecksum = ref('')
const loadedPackKey = ref('')
const packVersionOptions = computed(() => analysisPacks.value.flatMap(pack =>
  pack.versions.map(version => ({
    value: `${pack.packKey}@${version.packVersion}`,
    label: `${pack.packKey} · v${version.packVersion}`,
  })),
))
const metricResultVisible = ref(false)
const metricResult = ref<AnalyticsMetricResult | null>(null)
const metricDialogVisible = ref(false)
const editingMetricKey = ref('')

const activeSemanticKeys = computed(() => semantics.value
  .filter(item => item.isActive)
  .map(item => item.semanticKey))

const metricTypeOptions: AnalyticsMetricType[] = [
  'EVENT_COUNT',
  'UNIQUE_ACTORS',
  'FUNNEL_CONVERSION',
  'RETENTION',
  'PROPERTY_BREAKDOWN',
  'NUMERIC_PROPERTY_SUMMARY',
]

const defaultMetricDefinition = (type: AnalyticsMetricDefinition['metricType']) => {
  const [first = '', second = ''] = activeSemanticKeys.value
  const policy = trustedSchemaPolicy.value
  const propertyFilters = policy?.trustedValues[0]
    ? [{ propertyKey: policy.propertyKey, operator: 'EQ', values: [policy.trustedValues[0]] }]
    : []
  if (type === 'FUNNEL_CONVERSION') return { steps: [first, second], propertyFilters }
  if (type === 'RETENTION') return { cohortEvent: first, returnEvent: second, days: [1, 7, 30], propertyFilters }
  if (type === 'PROPERTY_BREAKDOWN') {
    const groupBy = properties.value.find(item =>
      item.active && item.groupable && !item.sensitive
      && item.propertyKey !== policy?.propertyKey,
    )?.propertyKey || ''
    return {
      semanticEvent: first,
      aggregation: 'EVENT_COUNT',
      groupBy,
      missingValuePolicy: 'INCLUDE',
      propertyFilters,
    }
  }
  if (type === 'NUMERIC_PROPERTY_SUMMARY') {
    const numericProperty = properties.value.find(item =>
      item.active && item.filterable && !item.sensitive
      && (item.dataType === 'INTEGER' || item.dataType === 'NUMBER'),
    )
    return {
      semanticEvent: first,
      propertyKey: numericProperty?.propertyKey || '',
      unit: numericProperty?.propertyKey.endsWith('_ms') ? 'MILLISECONDS' : 'NUMBER',
      propertyFilters,
    }
  }
  return { semanticEvent: first, propertyFilters }
}

const metricForm = reactive({
  metricKey: '',
  zhName: '',
  enName: '',
  metricType: 'EVENT_COUNT' as AnalyticsMetricDefinition['metricType'],
  description: '',
  definitionJson: JSON.stringify(defaultMetricDefinition('EVENT_COUNT'), null, 2),
  active: true,
})
let projectGeneration = 0

const localizedName = (names: Record<string, string>) => {
  const preferred = locale.value === 'zh' ? ['zh-CN', 'zh', 'default', 'en'] : ['en', 'default', 'zh-CN', 'zh']
  return preferred.map(key => names?.[key]).find(Boolean) || Object.values(names || {})[0] || '—'
}

const capabilityLabels = (item: AnalyticsPropertyDefinition) => [
  item.filterable ? t('analysisConfig.capabilities.filter') : '',
  item.groupable ? t('analysisConfig.capabilities.group') : '',
  item.journeyKey ? t('analysisConfig.capabilities.journey') : '',
].filter(Boolean)

const metricTypeLabel = (type: AnalyticsMetricDefinition['metricType']) =>
  t(`analysisConfig.metricTypes.${type}`)

const metricDefinitionSummary = (item: AnalyticsMetricDefinition) => {
  const definition = item.definition
  if (item.metricType === 'EVENT_COUNT' || item.metricType === 'UNIQUE_ACTORS') {
    return t('analysisConfig.metrics.eventSummary', { event: String(definition.semanticEvent || '—') })
  }
  if (item.metricType === 'FUNNEL_CONVERSION') {
    const steps = Array.isArray(definition.steps) ? definition.steps.join(' → ') : '—'
    return t('analysisConfig.metrics.funnelSummary', { steps })
  }
  if (item.metricType === 'PROPERTY_BREAKDOWN') {
    return t('analysisConfig.metrics.breakdownSummary', {
      event: String(definition.semanticEvent || '—'),
      property: String(definition.groupBy || '—'),
    })
  }
  if (item.metricType === 'NUMERIC_PROPERTY_SUMMARY') {
    return t('analysisConfig.metrics.numericSummary', {
      event: String(definition.semanticEvent || '—'),
      property: String(definition.propertyKey || '—'),
      unit: String(definition.unit || '—'),
    })
  }
  const days = Array.isArray(definition.days) ? definition.days.join(', ') : '—'
  return t('analysisConfig.metrics.retentionSummary', {
    cohort: String(definition.cohortEvent || '—'),
    returning: String(definition.returnEvent || '—'),
    days,
  })
}

const loadPackForNextVersion = (selection: string) => {
  const separator = selection.lastIndexOf('@')
  const packKey = separator < 0 ? selection : selection.slice(0, separator)
  const selectedVersion = separator < 0 ? undefined : Number(selection.slice(separator + 1))
  const pack = analysisPacks.value.find(item => item.packKey === packKey)
  if (!pack) return
  const snapshot = pack.versions.find(item => item.packVersion === selectedVersion)
    || pack.versions[0]
  if (!snapshot) return
  loadedPackKey.value = `${pack.packKey}@${snapshot.packVersion}`
  packForm.packKey = pack.packKey
  packForm.packVersion = pack.packVersion + 1
  packForm.zhName = snapshot.displayName['zh-CN'] || snapshot.displayName.zh || ''
  packForm.enName = snapshot.displayName.en || snapshot.displayName.default || ''
  packForm.manifest = JSON.stringify(snapshot.manifest, null, 2)
  lastPackChecksum.value = snapshot.checksumSha256
}

const refreshConfiguration = async (generation = projectGeneration) => {
  const requestedProjectId = projectId.value
  if (!requestedProjectId) return
  loading.value = true
  try {
    const [propertyResponse, metricResponse, semanticResponse, policyResponse, packResponse] = await Promise.all([
      getAnalyticsPropertyDefinitions(requestedProjectId),
      getAnalyticsMetricDefinitions(requestedProjectId),
      getSemanticDefinitions(requestedProjectId),
      getTrustedSchemaPolicy(requestedProjectId),
      getAnalysisPacks(requestedProjectId),
    ])
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    properties.value = propertyResponse.data.data.items
    metrics.value = metricResponse.data.data
    semantics.value = semanticResponse.data.data.items
    trustedSchemaPolicy.value = policyResponse.data.data
    analysisPacks.value = packResponse.data.data
    const onlyPack = analysisPacks.value.length === 1 ? analysisPacks.value[0] : undefined
    if (!loadedPackKey.value && onlyPack) loadPackForNextVersion(`${onlyPack.packKey}@${onlyPack.packVersion}`)
  } catch (error) {
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    toast.error(getAnalysisErrorMessage(error, t('analysisConfig.messages.loadFailed')))
  } finally {
    if (generation === projectGeneration) loading.value = false
  }
}

const loadQuality = async () => {
  const requestedProjectId = projectId.value
  const generation = projectGeneration
  if (!requestedProjectId) return
  const range = requireQualityRange()
  if (!range) return
  loading.value = true
  try {
    const response = await getAnalyticsDataQuality({
      projectId: requestedProjectId,
      from: range[0].toISOString(),
      to: range[1].toISOString(),
    })
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    quality.value = response.data.data
  } catch (error) {
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    toast.error(getAnalysisErrorMessage(error, t('analysisConfig.messages.qualityFailed')))
  } finally {
    if (generation === projectGeneration) loading.value = false
  }
}

const openPropertyDialog = () => {
  editingPropertyKey.value = ''
  Object.assign(propertyForm, {
    propertyKey: '', zhName: '', enName: '', dataType: 'STRING', description: '',
    allowedValues: '', filterable: true, groupable: false, journeyKey: false,
    sensitive: false, active: true,
  })
  propertyDialogVisible.value = true
}

const editProperty = (item: AnalyticsPropertyDefinition) => {
  editingPropertyKey.value = item.propertyKey
  Object.assign(propertyForm, {
    propertyKey: item.propertyKey,
    zhName: item.displayName['zh-CN'] || item.displayName.zh || '',
    enName: item.displayName.en || item.displayName.default || '',
    dataType: item.dataType,
    description: item.description || '',
    allowedValues: item.allowedValues?.join('\n') || '',
    filterable: item.filterable,
    groupable: item.groupable,
    journeyKey: item.journeyKey,
    sensitive: item.sensitive,
    active: item.active,
  })
  propertyDialogVisible.value = true
}

watch(() => propertyForm.sensitive, sensitive => {
  if (sensitive) {
    propertyForm.filterable = false
    propertyForm.groupable = false
    propertyForm.journeyKey = false
  }
})

watch(() => propertyForm.dataType, dataType => {
  if (dataType !== 'STRING') propertyForm.journeyKey = false
})

const saveProperty = async () => {
  if (!projectId.value || !propertyForm.propertyKey.trim() || (!propertyForm.zhName.trim() && !propertyForm.enName.trim())) {
    toast.warning(t('analysisConfig.messages.propertyRequired'))
    return
  }
  const requestedProjectId = projectId.value
  const generation = projectGeneration
  saving.value = true
  try {
    const displayName: Record<string, string> = {}
    if (propertyForm.zhName.trim()) displayName['zh-CN'] = propertyForm.zhName.trim()
    if (propertyForm.enName.trim()) displayName.en = propertyForm.enName.trim()
    const allowedValues = propertyForm.allowedValues.split('\n').map(value => value.trim()).filter(Boolean)
    await upsertAnalyticsPropertyDefinition(requestedProjectId, propertyForm.propertyKey.trim(), {
      displayName,
      dataType: propertyForm.dataType,
      description: propertyForm.description.trim() || null,
      allowedValues: allowedValues.length ? allowedValues : null,
      filterable: propertyForm.filterable,
      groupable: propertyForm.groupable,
      journeyKey: propertyForm.journeyKey,
      sensitive: propertyForm.sensitive,
      active: propertyForm.active,
    })
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    propertyDialogVisible.value = false
    await refreshConfiguration()
    toast.success(t('analysisConfig.messages.propertySaved'))
  } catch (error) {
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    toast.error(getAnalysisErrorMessage(error, t('analysisConfig.messages.saveFailed')))
  } finally {
    if (generation === projectGeneration) saving.value = false
  }
}

const openMetricDialog = () => {
  editingMetricKey.value = ''
  Object.assign(metricForm, {
    metricKey: '', zhName: '', enName: '', metricType: 'EVENT_COUNT', description: '',
    definitionJson: JSON.stringify(defaultMetricDefinition('EVENT_COUNT'), null, 2), active: true,
  })
  metricDialogVisible.value = true
}

const editMetric = (item: AnalyticsMetricDefinition) => {
  editingMetricKey.value = item.metricKey
  Object.assign(metricForm, {
    metricKey: item.metricKey,
    zhName: item.displayName['zh-CN'] || item.displayName.zh || '',
    enName: item.displayName.en || item.displayName.default || '',
    metricType: item.metricType,
    description: item.description || '',
    definitionJson: JSON.stringify(item.definition, null, 2),
    active: item.active,
  })
  metricDialogVisible.value = true
}

watch(() => metricForm.metricType, metricType => {
  if (!editingMetricKey.value && metricDialogVisible.value) {
    metricForm.definitionJson = JSON.stringify(defaultMetricDefinition(metricType), null, 2)
  }
})

const saveMetric = async () => {
  if (!projectId.value || !metricForm.metricKey.trim() || (!metricForm.zhName.trim() && !metricForm.enName.trim())) {
    toast.warning(t('analysisConfig.messages.metricRequired'))
    return
  }
  let definition: Record<string, unknown>
  try {
    const parsed = JSON.parse(metricForm.definitionJson)
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('invalid')
    definition = parsed
  } catch {
    toast.warning(t('analysisConfig.messages.invalidMetricJson'))
    return
  }
  const displayName: Record<string, string> = {}
  if (metricForm.zhName.trim()) displayName['zh-CN'] = metricForm.zhName.trim()
  if (metricForm.enName.trim()) displayName.en = metricForm.enName.trim()
  const requestedProjectId = projectId.value
  const generation = projectGeneration
  saving.value = true
  try {
    await upsertAnalyticsMetricDefinition(requestedProjectId, metricForm.metricKey.trim(), {
      displayName,
      metricType: metricForm.metricType,
      definition,
      description: metricForm.description.trim() || null,
      active: metricForm.active,
    })
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    metricDialogVisible.value = false
    await refreshConfiguration()
    toast.success(t('analysisConfig.messages.metricSaved'))
  } catch (error) {
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    toast.error(getAnalysisErrorMessage(error, t('analysisConfig.messages.metricSaveFailed')))
  } finally {
    if (generation === projectGeneration) saving.value = false
  }
}

const applyPack = async () => {
  if (!projectId.value) return
  const packKey = packForm.packKey.trim()
  const displayName: Record<string, string> = {}
  if (packForm.zhName.trim()) displayName['zh-CN'] = packForm.zhName.trim()
  if (packForm.enName.trim()) displayName.en = packForm.enName.trim()
  if (!packKey || Object.keys(displayName).length === 0) {
    toast.warning(t('analysisConfig.messages.packIdentityRequired'))
    return
  }
  let manifest: Record<string, unknown>
  try {
    const parsed = JSON.parse(packForm.manifest)
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('invalid')
    manifest = parsed
  } catch {
    toast.warning(t('analysisConfig.messages.invalidJson'))
    return
  }
  const requestedProjectId = projectId.value
  const generation = projectGeneration
  saving.value = true
  try {
    const submit = (confirmDeactivations: boolean) => importAnalysisPack(
      requestedProjectId,
      packKey,
      {
        packVersion: packForm.packVersion,
        displayName,
        manifest,
        confirmDeactivations,
      },
    )
    let response: Awaited<ReturnType<typeof importAnalysisPack>>
    try {
      response = await submit(false)
    } catch (error) {
      if (getApiErrorCode(error) !== 'ANALYSIS_PACK_DEACTIVATION_CONFIRMATION_REQUIRED') throw error
      const details = getApiErrorDetails<{
        removedPropertyKeys?: string[]
        removedMetricKeys?: string[]
        removesTrustedSchemaPolicy?: boolean
      }>(error)
      const removedProperties = details?.removedPropertyKeys?.join(', ') || t('analysisConfig.pack.none')
      const removedMetrics = details?.removedMetricKeys?.join(', ') || t('analysisConfig.pack.none')
      await confirmAction(
        t('analysisConfig.pack.deactivationConfirm', {
          properties: removedProperties,
          metrics: removedMetrics,
          policy: details?.removesTrustedSchemaPolicy
            ? t('analysisConfig.pack.yes')
            : t('analysisConfig.pack.no'),
        }),
        t('analysisConfig.pack.deactivationConfirmTitle'),
        { actionLabel: t('analysisConfig.pack.confirmReplace'), cancelLabel: t('buttons.cancel') },
      )
      response = await submit(true)
    }
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    lastPackChecksum.value = response.data.data.checksumSha256
    loadedPackKey.value = response.data.data.packKey
    packForm.packVersion = response.data.data.packVersion + 1
    await refreshConfiguration()
    toast.success(t('analysisConfig.messages.packApplied'))
  } catch (error) {
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    toast.error(getAnalysisErrorMessage(error, t('analysisConfig.messages.packFailed')))
  } finally {
    if (generation === projectGeneration) saving.value = false
  }
}

const inspectMetric = async (item: AnalyticsMetricDefinition) => {
  if (!projectId.value) return
  const range = requireQualityRange()
  if (!range) return
  const requestedProjectId = projectId.value
  const generation = projectGeneration
  loading.value = true
  try {
    const response = await getAnalyticsMetricResult(requestedProjectId, item.metricKey, {
      from: range[0].toISOString(),
      to: range[1].toISOString(),
    })
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    metricResult.value = response.data.data
    metricResultVisible.value = true
  } catch (error) {
    if (generation !== projectGeneration || requestedProjectId !== projectId.value) return
    toast.error(getAnalysisErrorMessage(error, t('analysisConfig.messages.metricFailed')))
  } finally {
    if (generation === projectGeneration) loading.value = false
  }
}

watch(projectId, () => {
  const generation = ++projectGeneration
  loading.value = false
  saving.value = false
  properties.value = []
  metrics.value = []
  semantics.value = []
  trustedSchemaPolicy.value = null
  analysisPacks.value = []
  loadedPackKey.value = ''
  quality.value = null
  propertyDialogVisible.value = false
  metricDialogVisible.value = false
  editingPropertyKey.value = ''
  editingMetricKey.value = ''
  metricResultVisible.value = false
  metricResult.value = null
  lastPackChecksum.value = ''
  packForm.packKey = 'custom.product-analytics'
  packForm.packVersion = 1
  packForm.zhName = '产品分析配置'
  packForm.enName = 'Product Analytics Configuration'
  packForm.manifest = JSON.stringify({
    schemaVersion: 1,
    trustedSchemaPolicy: null,
    properties: [],
    metrics: [],
  }, null, 2)
  void refreshConfiguration(generation)
}, { immediate: true })
</script>

<template>
  <div class="admin-container">
    <PageHeader :title="t('analysisConfig.title')">
      <template #actions>
        <Button @click="refreshConfiguration" :aria-busy="loading" :disabled="Boolean(loading)" type="button" variant="outline" size="default">{{ t('buttons.refresh') }}</Button>
      </template>
    </PageHeader>

    <Alert v-if="!loading && properties.length === 0" class="boundary-alert"><AlertTitle>{{ t('analysisConfig.legacyMode.title') }}</AlertTitle><AlertDescription>{{ t('analysisConfig.legacyMode.description') }}</AlertDescription></Alert>

    <div class="min-w-0 rounded-xl border bg-card p-4 sm:p-6">
      <Tabs v-model="activeTab" class="min-w-0 gap-5">
        <TabsList class="h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="properties">{{ t('analysisConfig.tabs.properties') }}</TabsTrigger>
          <TabsTrigger value="metrics">{{ t('analysisConfig.tabs.metrics') }}</TabsTrigger>
          <TabsTrigger value="quality">{{ t('analysisConfig.tabs.quality') }}</TabsTrigger>
          <TabsTrigger value="pack">{{ t('analysisConfig.tabs.pack') }}</TabsTrigger>
        </TabsList>
        <TabsContent value="properties" class="min-w-0">
          <div class="section-actions">
            <h2>{{ t('analysisConfig.properties.title') }}</h2>
            <Button @click="openPropertyDialog" type="button" variant="default" size="default">{{ t('analysisConfig.properties.add') }}</Button>
          </div>
          <DataTable :rows="properties" :column-count="6" :busy="loading" :max-height="640">
            <template #header>
              <TableHead style="min-width: 180px">{{ t('analysisConfig.fields.name') }}</TableHead>
              <TableHead style="min-width: 220px">{{ t('analysisConfig.fields.propertyKey') }}</TableHead>
              <TableHead style="min-width: 110px">{{ t('analysisConfig.fields.dataType') }}</TableHead>
              <TableHead style="min-width: 230px">{{ t('analysisConfig.fields.capabilities') }}</TableHead>
              <TableHead style="min-width: 100px">{{ t('tables.status') }}</TableHead>
              <TableHead style="min-width: 100px">{{ t('buttons.actions') }}</TableHead>
            </template>
            <template #row="{ row }">
              <TableCell>{{ localizedName(row.displayName) }}</TableCell>
              <TableCell><code>{{ row.propertyKey }}</code></TableCell>
              <TableCell>{{ row.dataType }}</TableCell>
              <TableCell><div class="flex flex-wrap items-center gap-1.5"><Badge v-for="label in capabilityLabels(row)" :key="label" variant="outline">{{ label }}</Badge>
                <Badge v-if="row.sensitive" variant="destructive">{{ t('analysisConfig.capabilities.sensitive') }}</Badge>
                <span v-if="!capabilityLabels(row).length && !row.sensitive">—</span></div></TableCell>
              <TableCell><Badge :variant="row.active ? 'secondary' : 'outline'">{{ row.active ? t('status.active') : t('status.inactive') }}</Badge></TableCell>
              <TableCell><Button @click="editProperty(row)" type="button" variant="ghost" size="default">{{ t('buttons.edit') }}</Button></TableCell>
            </template>
          </DataTable>
        </TabsContent>

        <TabsContent value="metrics" class="min-w-0">
          <div class="section-actions"><h2>{{ t('analysisConfig.metrics.title') }}</h2><Button @click="openMetricDialog" type="button" variant="default" size="default">{{ t('analysisConfig.metrics.add') }}</Button></div>
          <DataTable :rows="metrics" :column-count="5" :busy="loading" :max-height="640">
            <template #header>
              <TableHead style="min-width: 180px">{{ t('analysisConfig.fields.name') }}</TableHead>
              <TableHead style="min-width: 220px">{{ t('analysisConfig.fields.metricKey') }}</TableHead>
              <TableHead style="min-width: 160px">{{ t('analysisConfig.fields.metricType') }}</TableHead>
              <TableHead style="min-width: 340px">{{ t('analysisConfig.fields.definition') }}</TableHead>
              <TableHead style="min-width: 180px">{{ t('buttons.actions') }}</TableHead>
            </template>
            <template #row="{ row }">
              <TableCell>{{ localizedName(row.displayName) }}</TableCell>
              <TableCell><code>{{ row.metricKey }}</code></TableCell>
              <TableCell>{{ metricTypeLabel(row.metricType) }}</TableCell>
              <TableCell><div class="metric-definition">
                  <span>{{ row.description || metricDefinitionSummary(row) }}</span>
                  <Badge v-if="row.definition.schemaScope === 'CROSS_VERSION_VERIFIED'" variant="outline">
                    {{ t('analysisConfig.metrics.crossVersionDiagnostic') }}
                  </Badge>
                  <Popover><PopoverTrigger as-child><Button type="button" variant="ghost" size="default">{{ t('analysisConfig.metrics.technicalDetails') }}</Button></PopoverTrigger><PopoverContent side="bottom" align="center" :style="{ width: 'min(460px, calc(100vw - 2rem))' }"><pre class="metric-result">{{ JSON.stringify(row.definition, null, 2) }}</pre></PopoverContent></Popover>
                </div></TableCell>
              <TableCell><Button @click="editMetric(row)" type="button" variant="ghost" size="default">{{ t('buttons.edit') }}</Button><Button @click="inspectMetric(row)" type="button" variant="ghost" size="default">{{ t('analysisConfig.metrics.inspect') }}</Button></TableCell>
            </template>
          </DataTable>
        </TabsContent>

        <TabsContent value="quality" class="min-w-0">
          <div class="section-actions">
            <h2>{{ t('analysisConfig.quality.title') }}</h2>
            <div class="quality-actions"><DateRangeField v-model="qualityInputRange" @validity-change="qualityRangeValid = $event" include-time /><Button @click="loadQuality" :aria-busy="loading" :disabled="Boolean(!qualityRange || !qualityRangeValid || loading)" type="button" variant="default" size="default">{{ t('analysisConfig.quality.inspect') }}</Button></div>
          </div>
          <Empty v-if="!quality"><EmptyDescription>{{ t('analysisConfig.quality.empty') }}</EmptyDescription></Empty>
          <template v-else>
            <div class="quality-summary"><strong>{{ quality.totalEvents.toLocaleString() }}</strong><span>{{ t('analysisConfig.quality.eventsInspected') }}</span></div>
            <Alert v-if="!quality.trustedSchemaPolicyConfigured"><AlertTitle>{{ t('analysisConfig.quality.unverifiedSchema') }}</AlertTitle></Alert>
            <div v-else class="quality-distributions">
              <div v-if="quality.schemaVersionPropertyKey"><h3>{{ t('analysisConfig.quality.schemaVersions', { key: quality.schemaVersionPropertyKey }) }}</h3><Badge v-for="(count, value) in quality.schemaVersions" :key="value" variant="outline"><code>{{ value }}</code> · {{ count }}</Badge></div>
            </div>
            <Alert v-if="quality.trustedSchemaPolicyConfigured && !quality.issues.length"><AlertTitle>{{ t('analysisConfig.quality.clean') }}</AlertTitle></Alert>
            <DataTable v-else :rows="quality.issues" :column-count="3">
              <template #header>
                <TableHead style="min-width: 300px">{{ t('analysisConfig.quality.issue') }}</TableHead>
                <TableHead style="min-width: 120px">{{ t('tables.count') }}</TableHead>
                <TableHead style="min-width: 120px">{{ t('analysisConfig.quality.severity') }}</TableHead>
              </template>
              <template #row="{ row }">
                <TableCell>{{ qualityIssueDescription(row) }}</TableCell>
                <TableCell>{{ row.count }}</TableCell>
                <TableCell><Badge :variant="(row.severity === 'error' ? 'danger' : 'warning') === 'danger' ? 'destructive' : 'secondary'">{{ t(`analysisConfig.quality.severityLabels.${row.severity}`) }}</Badge></TableCell>
              </template>
            </DataTable>
            <h3>{{ t('analysisConfig.quality.coverage') }}</h3>
            <p class="coverage-scope">
              {{ quality.propertyCoverageTruncated
                ? t('analysisConfig.quality.coveragePartial', {
                    inspected: quality.propertyCoverage.length,
                    total: quality.propertyCoverageTotal,
                  })
                : t('analysisConfig.quality.coverageComplete', { total: quality.propertyCoverageTotal }) }}
            </p>
            <DataTable :rows="quality.propertyCoverage" :column-count="4">
              <template #header>
                <TableHead style="min-width: 220px">{{ t('analysisConfig.fields.propertyKey') }}</TableHead>
                <TableHead>{{ t('analysisConfig.quality.present') }}</TableHead>
                <TableHead>{{ t('analysisConfig.quality.mismatch') }}</TableHead>
                <TableHead>{{ t('analysisConfig.quality.disallowed') }}</TableHead>
              </template>
              <template #row="{ row }">
                <TableCell><code>{{ row.propertyKey }}</code></TableCell>
                <TableCell>{{ row.presentEvents }}</TableCell>
                <TableCell>{{ row.typeMismatchEvents }}</TableCell>
                <TableCell>{{ row.disallowedValueEvents }}</TableCell>
              </template>
            </DataTable>
          </template>
        </TabsContent>

        <TabsContent value="pack" class="min-w-0">
          <div class="section-actions"><h2>{{ t('analysisConfig.pack.title') }}</h2></div>
          <form class="pack-form" data-layout="stack" @submit.prevent>
            <div v-if="analysisPacks.length" data-slot="field">
              <div class="field-label inline-flex items-center gap-2">{{ t('analysisConfig.pack.existing') }}<MetricHelpIcon :content="t('analysisConfig.pack.existingHelp')" /></div>
              <ChoicePicker :label="t('analysisConfig.pack.existing')" :model-value="loadedPackKey" style="width: 100%" @update:model-value="loadPackForNextVersion" :options="[...(packVersionOptions).map(option => ({ value: option.value, label: option.label }))]" />
            </div>
            <div data-slot="field-grid"><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ "Pack Key" }}</div><Input aria-label="Pack Key" v-model="packForm.packKey" /></div></div><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ t('analysisConfig.pack.version') }}</div><NumberField v-model="packForm.packVersion" :min="1"><NumberFieldContent><NumberFieldInput :aria-label="t('analysisConfig.pack.version')" /></NumberFieldContent></NumberField></div></div></div>
            <div data-slot="field-grid"><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.zhName') }}</div><Input :aria-label="t('analysisConfig.fields.zhName')" v-model="packForm.zhName" /></div></div><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.enName') }}</div><Input :aria-label="t('analysisConfig.fields.enName')" v-model="packForm.enName" /></div></div></div>
            <div data-slot="field"><div class="field-label">{{ t('analysisConfig.pack.manifest') }}</div><Textarea :aria-label="t('analysisConfig.pack.manifest')" v-model="packForm.manifest" :rows="18" class="json-editor" /></div>
            <Alert v-if="lastPackChecksum"><AlertTitle>{{ `SHA-256: ${lastPackChecksum}` }}</AlertTitle></Alert>
            <Button @click="applyPack" :aria-busy="saving" :disabled="Boolean(saving)" type="button" variant="default" size="default">{{ t('analysisConfig.pack.apply') }}</Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>

    <ModalPanel v-model:open="propertyDialogVisible" :title="t('analysisConfig.properties.dialogTitle')" max-width="640px">
      <form data-layout="stack" @submit.prevent>
        <div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.propertyKey') }}</div><Input :aria-label="t('analysisConfig.fields.propertyKey')" v-model="propertyForm.propertyKey" :disabled="Boolean(editingPropertyKey)" /></div>
        <div data-slot="field-grid"><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.zhName') }}</div><Input :aria-label="t('analysisConfig.fields.zhName')" v-model="propertyForm.zhName" /></div></div><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.enName') }}</div><Input :aria-label="t('analysisConfig.fields.enName')" v-model="propertyForm.enName" /></div></div></div>
        <div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.dataType') }}</div><ChoicePicker :label="t('analysisConfig.fields.dataType')" v-model="propertyForm.dataType" style="width: 100%" :options="[...(['STRING','BOOLEAN','INTEGER','NUMBER']).map(type => ({ value: type, label: type }))]" /></div>
        <div data-slot="field"><div class="field-label">{{ t('analysisConfig.properties.allowedValues') }}</div><Textarea :aria-label="t('analysisConfig.properties.allowedValues')" v-model="propertyForm.allowedValues" :rows="4" :placeholder="t('analysisConfig.properties.allowedValuesHelp')" /></div>
        <div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.description') }}</div><Textarea :aria-label="t('analysisConfig.fields.description')" v-model="propertyForm.description" /></div>
        <div class="capability-switches"><label class="inline-flex items-center gap-2 text-sm"><Checkbox v-model="propertyForm.filterable" :disabled="propertyForm.sensitive" /><span>{{ t('analysisConfig.capabilities.filter') }}</span></label><label class="inline-flex items-center gap-2 text-sm"><Checkbox v-model="propertyForm.groupable" :disabled="propertyForm.sensitive" /><span>{{ t('analysisConfig.capabilities.group') }}</span></label><label class="inline-flex items-center gap-2 text-sm"><Checkbox v-model="propertyForm.journeyKey" :disabled="propertyForm.sensitive || propertyForm.dataType !== 'STRING'" /><span>{{ t('analysisConfig.capabilities.journey') }}</span></label><label class="inline-flex items-center gap-2 text-sm"><Checkbox v-model="propertyForm.sensitive" /><span>{{ t('analysisConfig.capabilities.sensitive') }}</span></label><label class="inline-flex items-center gap-2 text-sm"><Checkbox v-model="propertyForm.active" /><span>{{ t('status.active') }}</span></label></div>
      </form>
      <template #footer><Button @click="propertyDialogVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button><Button @click="saveProperty" :aria-busy="saving" :disabled="Boolean(saving)" type="button" variant="default" size="default">{{ t('buttons.save') }}</Button></template>
    </ModalPanel>
    <ModalPanel v-model:open="metricDialogVisible" :title="t('analysisConfig.metrics.dialogTitle')" max-width="720px">
      <form data-layout="stack" @submit.prevent>
        <Alert v-if="!activeSemanticKeys.length" class="boundary-alert"><AlertTitle>{{ t('analysisConfig.metrics.semanticRequired') }}</AlertTitle><AlertDescription>{{ t('analysisConfig.metrics.semanticRequiredHelp') }}</AlertDescription></Alert>
        <div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.metricKey') }}</div><Input :aria-label="t('analysisConfig.fields.metricKey')" v-model="metricForm.metricKey" :disabled="Boolean(editingMetricKey)" /></div>
        <div data-slot="field-grid"><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.zhName') }}</div><Input :aria-label="t('analysisConfig.fields.zhName')" v-model="metricForm.zhName" /></div></div><div data-slot="field-column" style="--field-span:12"><div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.enName') }}</div><Input :aria-label="t('analysisConfig.fields.enName')" v-model="metricForm.enName" /></div></div></div>
        <div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.metricType') }}</div><ChoicePicker :label="t('analysisConfig.fields.metricType')" v-model="metricForm.metricType" :disabled="Boolean(editingMetricKey)" style="width: 100%" :options="[...(metricTypeOptions).map(type => ({ value: type, label: metricTypeLabel(type) }))]" /></div>
        <div data-slot="field">
          <div class="field-label inline-flex items-center gap-2">{{ t('analysisConfig.fields.definition') }}<MetricHelpIcon :content="t(`analysisConfig.metrics.definitionHelp.${metricForm.metricType}`)" /></div>
          <Textarea :aria-label="t('analysisConfig.fields.definition')" v-model="metricForm.definitionJson" :rows="10" class="json-editor" />
        </div>
        <Alert v-if="trustedSchemaPolicy" class="boundary-alert"><AlertTitle>{{ t('analysisConfig.metrics.trustedPolicyTitle') }}</AlertTitle><AlertDescription>{{ t('analysisConfig.metrics.trustedPolicyHelp', { key: trustedSchemaPolicy.propertyKey, values: trustedSchemaPolicy.trustedValues.join(', ') }) }}</AlertDescription></Alert>
        <div data-slot="field"><div class="field-label">{{ t('analysisConfig.fields.description') }}</div><Textarea :aria-label="t('analysisConfig.fields.description')" v-model="metricForm.description" /></div>
        <label class="inline-flex items-center gap-2 text-sm"><Checkbox v-model="metricForm.active" /><span>{{ t('status.active') }}</span></label>
      </form>
      <template #footer><Button v-if="!activeSemanticKeys.length" @click="router.push(projectRoute(projectId, 'semantics'))" type="button" variant="outline" size="default">{{ t('analysisConfig.metrics.openSemantics') }}</Button><Button @click="metricDialogVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button><Button @click="saveMetric" :aria-busy="saving" :disabled="Boolean(!activeSemanticKeys.length || saving)" type="button" variant="default" size="default">{{ t('buttons.save') }}</Button></template>
    </ModalPanel>
    <ModalPanel v-model:open="metricResultVisible" :title="t('analysisConfig.metrics.resultTitle')" max-width="720px">
      <template v-if="metricResult">
        <dl data-slot="description-list">
          <div data-slot="description-item"><dt>{{ t('analysisConfig.fields.metricKey') }}</dt><dd><code>{{ metricResult.metricKey }}</code></dd></div>
          <div data-slot="description-item"><dt>{{ t('filters.startDate') }}</dt><dd>{{ metricResult.from }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('filters.endDate') }}</dt><dd>{{ metricResult.to }}</dd></div>
        </dl>
        <Alert v-if="metricResult.resultClassification === 'CROSS_VERSION_DIAGNOSTIC'" class="boundary-alert"><AlertTitle>{{ t('analysisConfig.metrics.diagnosticResultTitle') }}</AlertTitle><AlertDescription>{{ t('analysisConfig.metrics.diagnosticResultDescription', { reason: metricResult.diagnosticReason || '—' }) }}</AlertDescription></Alert>
        <Alert v-else-if="metricResult.resultClassification === 'UNGOVERNED_DIAGNOSTIC'" class="boundary-alert"><AlertTitle>{{ t('analysisConfig.metrics.ungovernedResultTitle') }}</AlertTitle><AlertDescription>{{ t('analysisConfig.metrics.ungovernedResultDescription') }}</AlertDescription></Alert>
        <pre class="metric-result">{{ JSON.stringify(metricResult.result, null, 2) }}</pre>
      </template>
    </ModalPanel>
  </div>
</template>

<style scoped>
.boundary-alert { margin-bottom: 18px; }
.section-actions { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
.section-actions h2 { margin: 0 0 6px; font-size: 18px; }
.section-actions p { margin: 0; color: var(--muted-foreground); }
.quality-actions { display: flex; gap: 10px; }
.quality-summary { display: flex; align-items: baseline; gap: 8px; margin-bottom: 16px; }
.quality-summary strong { font-size: 28px; }
.quality-distributions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-bottom: 18px; }
.quality-distributions h3 { margin: 0 0 8px; font-size: 14px; }
.quality-distributions :deep([data-slot=badge]) { margin: 0 6px 6px 0; }
.coverage-scope { color: var(--muted-foreground); font-size: 13px; }
.quality-summary span { color: var(--muted-foreground); }
.pack-form { width: 100%; min-width: 0; max-width: 900px; overflow-wrap: anywhere; }
.json-editor :deep(textarea) { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.capability-switches { display: flex; flex-wrap: wrap; gap: 14px; }
.metric-result { max-height: 55vh; overflow: auto; padding: 14px; border-radius: 10px; background: var(--muted); font-size: 12px; }
.metric-definition { display: grid; gap: 4px; align-items: start; }
.metric-definition :deep([data-slot=button]) { justify-self: start; padding: 0; }
code { color: #4b4b4f; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
@media (max-width: 900px) { .quality-distributions { grid-template-columns: 1fr; } }
@media (max-width: 760px) { .section-actions, .quality-actions { flex-direction: column; } }
</style>
