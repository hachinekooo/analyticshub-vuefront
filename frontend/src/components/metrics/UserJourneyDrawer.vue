<template>
  <ModalPanel v-model:open="visible" class="user-journey-drawer" :max-width="'min(720px, 94vw)'" placement="side" :title="t('metrics.userJourney.title')">
    <template #header>
      <div class="journey-heading">
        <div class="inline-flex items-center gap-2">
          <h2>{{ t('metrics.userJourney.title') }}</h2>
          <MetricHelpIcon :content="t('metrics.userJourney.identityHelp')" />
        </div>
        <Badge v-if="journey" variant="outline">
          {{ t(`metrics.userJourney.subject.${journey.subjectType}`) }}
        </Badge>
      </div>
    </template>

    <div class="journey-toolbar">
      <RadioGroup :model-value="windowKey" :aria-label="t('metrics.userJourney.windowLabel')" @update:model-value="updateWindow" data-slot="radio-options">
        <label class="inline-flex items-center gap-2 text-sm" v-for="option in USER_JOURNEY_WINDOWS" :key="option.key"><RadioGroupItem :value="option.key" /><span>
          {{ t(`metrics.userJourney.windows.${option.key}`) }}
        </span></label>
      </RadioGroup>
      <div class="journey-toolbar-actions">
        <Button :aria-expanded="detailsExpanded" @click="detailsExpanded = !detailsExpanded" type="button" variant="outline" size="sm">
          {{ detailsExpanded
            ? t('metrics.userJourney.collapseDetails')
            : t('metrics.userJourney.expandDetails') }}
        </Button>
        <Button @click="emit('reload')" :aria-busy="loading" :disabled="Boolean(loading)" type="button" variant="outline" size="sm">
          {{ t('buttons.refresh') }}
        </Button>
      </div>
    </div>

    <div v-if="journey" class="journey-summary">
      <div class="journey-summary-identity">
        <span>{{ t('metrics.userJourney.identity') }}</span>
        <code>{{ journey.resolvedActorId || anchorEvent?.deviceId || '—' }}</code>
      </div>
      <div>
        <span>{{ t('metrics.userJourney.eventCount') }}</span>
        <strong>{{ journey.total }}</strong>
      </div>
      <div class="journey-summary-range">
        <span>{{ t('metrics.userJourney.range') }}</span>
        <strong>{{ formatRange(journey.rangeStart, journey.rangeEnd) }}</strong>
      </div>
    </div>

    <Alert v-if="journey?.truncated" class="journey-limit-alert"><AlertTitle>{{ t('metrics.userJourney.truncated', { total: journey.total }) }}</AlertTitle></Alert>

    <div :aria-busy="Boolean(loading)" class="journey-content">
      <Empty v-if="!loading && (!journey || journey.items.length === 0)"><EmptyDescription>{{ t('metrics.userJourney.empty') }}</EmptyDescription></Empty>

      <ol v-else-if="journey" data-slot="timeline">
        <li v-for="(event, index) in journey.items" :key="event.eventId"><div class="text-xs text-muted-foreground">{{ formatTimestamp(event.eventTimestamp) }}</div>
          <article
            class="journey-event"
            :class="{ 'is-anchor': event.eventId === journey.anchorEventId }"
          >
            <header>
              <Badge class="journey-event-order" :aria-label="t('metrics.userJourney.sequence', { position: index + 1 })" :title="t('metrics.userJourney.sequence', { position: index + 1 })" variant="outline">
                #{{ index + 1 }}
              </Badge>
              <SemanticEventLabel v-bind="presentEvent(event.eventType)" :show-help="false" />
              <Badge v-if="event.eventId === journey.anchorEventId" variant="secondary">
                {{ t('metrics.userJourney.selectedEvent') }}
              </Badge>
            </header>
            <div class="journey-event-meta">
              <Badge variant="outline">
                {{ identityScopeLabel(event.identityScope) }}
              </Badge>
              <span v-if="event.sessionId">
                {{ t('metrics.userJourney.session') }}
                <code :title="event.sessionId">{{ compactIdentifier(event.sessionId) }}</code>
              </span>
            </div>
            <EventPropertiesPreview
              v-if="detailsExpanded && event.properties"
              :value="event.properties"
              :definitions="propertyDefinitions"
              inline
            />
            <Button v-else-if="detailsExpanded && event.propertiesDeferred && event.propertiesLoadable" class="journey-deferred-properties" @click="emit('loadProperties', event.eventId)" :aria-busy="propertiesLoadingEventIds.includes(event.eventId)" :disabled="Boolean(propertiesLoadingEventIds.includes(event.eventId))" type="button" variant="outline" size="sm">
              {{ t('metrics.userJourney.loadCompleteProperties') }}
            </Button>
            <p
              v-else-if="detailsExpanded && event.propertiesDeferred"
              class="journey-properties-unavailable"
            >
              {{ t('metrics.userJourney.propertiesTooLarge', {
                size: formatByteCount(event.propertiesBytes),
              }) }}
            </p>
          </article>
        </li>
      </ol>
    </div>
  </ModalPanel>
</template>

<script setup lang="ts">
import { RadioGroupItem, RadioGroup } from '@/components/ui/radio-group'
import { AlertTitle, Alert } from '@/components/ui/alert'
import ModalPanel from '@/components/ModalPanel.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyDescription, Empty } from '@/components/ui/empty'
import { computed, ref, watch } from 'vue'

import type { EventJourney, EventRecord } from '@/api/metrics'
import SemanticEventLabel from '@/components/metrics/SemanticEventLabel.vue'
import MetricHelpIcon from '@/components/metrics/MetricHelpIcon.vue'
import EventPropertiesPreview from '@/components/metrics/EventPropertiesPreview.vue'
import type { AnalyticsPropertyDefinition } from '@/api/semantic'
import type { SemanticEventPresentation } from '@/features/metrics/semanticEventPresentation'
import {
  USER_JOURNEY_WINDOWS,
  type UserJourneyWindow,
} from '@/features/metrics/userJourney'
import { useI18n } from '@/i18n'

const props = withDefaults(defineProps<{
  modelValue: boolean
  anchorEvent: EventRecord | null
  journey: EventJourney | null
  loading: boolean
  windowKey: UserJourneyWindow
  propertiesLoadingEventIds: string[]
  presentEvent: (eventKey: string) => SemanticEventPresentation
  propertyDefinitions?: AnalyticsPropertyDefinition[]
}>(), { propertyDefinitions: () => [] })

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:windowKey': [value: UserJourneyWindow]
  reload: []
  loadProperties: [eventId: string]
}>()

const { t, locale } = useI18n()
const detailsExpanded = ref(true)
const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const dateTimeFormatter = computed(() => new Intl.DateTimeFormat(
  locale.value === 'zh' ? 'zh-CN' : 'en',
  { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    second: '2-digit', timeZone: 'UTC', timeZoneName: 'short' },
))

const formatTimestamp = (timestamp: number) => dateTimeFormatter.value.format(new Date(timestamp))
const formatRange = (start: string, end: string) =>
  `${dateTimeFormatter.value.format(new Date(start))} – ${dateTimeFormatter.value.format(new Date(end))}`

const byteCountFormatter = computed(() => new Intl.NumberFormat(
  locale.value === 'zh' ? 'zh-CN' : 'en',
  { maximumFractionDigits: 1 },
))
const formatByteCount = (bytes: number) => {
  if (bytes < 1024) return `${byteCountFormatter.value.format(bytes)} B`
  if (bytes < 1024 * 1024) return `${byteCountFormatter.value.format(bytes / 1024)} KB`
  return `${byteCountFormatter.value.format(bytes / (1024 * 1024))} MB`
}

const identityScopeLabel = (scope: string | null) => {
  if (scope === 'anonymous') return t('metrics.analyticsIdentity.anonymous')
  if (scope === 'cloud_account') return t('metrics.analyticsIdentity.cloudAccount')
  return t('metrics.analyticsIdentity.unknown')
}

const compactIdentifier = (value: string) =>
  value.length <= 14 ? value : `${value.slice(0, 6)}…${value.slice(-6)}`

watch(
  () => [props.modelValue, props.anchorEvent?.eventId] as const,
  ([isVisible]) => {
    if (isVisible) detailsExpanded.value = true
  },
)

const updateWindow = (value: unknown) => {
  if (typeof value !== 'string') return
  if (!USER_JOURNEY_WINDOWS.some((option) => option.key === value)) return
  emit('update:windowKey', value as UserJourneyWindow)
}
</script>

<style scoped>
.journey-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-right: 8px;
}

.journey-heading h2 {
  margin: 0;
  color: var(--foreground);
  font-size: 18px;
}

.journey-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.journey-toolbar-actions {
  display: flex;
  flex: 0 0 auto;
}

.journey-summary {
  display: grid;
  grid-template-columns: minmax(100px, auto) minmax(0, 1fr);
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--muted);
}

.journey-summary-identity {
  grid-column: 1 / -1;
}

.journey-summary > div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
}

.journey-summary span {
  color: var(--muted-foreground);
  font-size: 12px;
}

.journey-summary code,
.journey-summary strong {
  overflow: hidden;
  color: var(--foreground);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.journey-summary .journey-summary-range strong {
  overflow: visible;
  line-height: 1.4;
  text-overflow: clip;
  white-space: normal;
}

.journey-limit-alert {
  margin-bottom: 16px;
}

.journey-content {
  min-height: 180px;
}

:deep(.journey-content [data-slot=timeline] li > div:first-child) {
  overflow: visible;
  line-height: 1.4;
  text-overflow: clip;
  white-space: normal;
}

.journey-event {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--background);
}

.journey-event.is-anchor {
  border-color: var(--color-primary-light-5);
  background: var(--accent);
}

.journey-event header,
.journey-event-meta {
  display: flex;
  align-items: center;
  gap: 8px;
}

.journey-event header {
  justify-content: space-between;
}

.journey-event-meta {
  flex-wrap: wrap;
  color: var(--muted-foreground);
  font-size: 12px;
}

.journey-event-meta code {
  color: var(--foreground);
}

.journey-event-properties {
  margin: 0;
  padding: 10px 12px;
  overflow: auto;
  border-radius: 8px;
  background: var(--muted);
  color: var(--foreground);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  tab-size: 2;
  white-space: pre-wrap;
}

.journey-deferred-properties {
  align-self: flex-start;
}

.journey-properties-unavailable {
  margin: 10px 0 0;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 1.5;
}

@media (max-width: 640px) {
  .journey-summary {
    grid-template-columns: 1fr;
  }

  .journey-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
