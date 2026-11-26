<template>
  <span v-if="!presentation.hasValue" class="event-properties-empty">—</span>
  <section v-else-if="inline" class="property-panel">
    <div v-for="row in rows" :key="row.key" class="property-row">
      <div><strong>{{ row.label }}</strong><code v-if="row.showKey">{{ row.key }}</code></div>
      <span>{{ row.value }}</span>
    </div>
    <details><summary class="cursor-pointer font-medium">{{ t('metrics.eventProperties.rawJson') }}</summary>
        <pre>{{ presentation.formatted }}</pre>
      </details>
  </section>
  <Popover v-else><PopoverTrigger as-child>
      <Button class="event-properties-reference" type="button" variant="ghost" size="default">
        {{ t('metrics.eventProperties.viewSemantic', { count: rows.length }) }}
        <span aria-hidden="true" data-slot="icon"><EyeIcon /></span>
      </Button>
    </PopoverTrigger><PopoverContent side="top" align="start" :style="{ width: 'min(560px, calc(100vw - 2rem))' }"><section class="event-properties-detail" :aria-label="t('metrics.eventProperties.title')">
      <header><strong>{{ t('metrics.eventProperties.title') }}</strong></header>
      <div class="property-panel">
        <div v-for="row in rows" :key="row.key" class="property-row">
          <div><strong>{{ row.label }}</strong><code v-if="row.showKey">{{ row.key }}</code></div>
          <span>{{ row.value }}</span>
        </div>
        <details><summary class="cursor-pointer font-medium">{{ t('metrics.eventProperties.rawJson') }}</summary>
            <pre>{{ presentation.formatted }}</pre>
          </details>
      </div>
    </section></PopoverContent></Popover>
</template>

<script setup lang="ts">
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { computed } from 'vue'
import { EyeIcon } from '@lucide/vue'
import { useI18n } from '@/i18n'
import type { AnalyticsPropertyDefinition } from '@/api/semantic'
import { presentEventProperties } from '@/features/metrics/eventPropertiesPresentation'

const props = withDefaults(defineProps<{
  value: Record<string, unknown> | null
  definitions?: AnalyticsPropertyDefinition[]
  inline?: boolean
}>(), { definitions: () => [], inline: false })
const { t, locale } = useI18n()
const presentation = computed(() => presentEventProperties(props.value))
const definitionsByKey = computed(() => new Map(props.definitions.map(item => [item.propertyKey, item])))
const localizedName = (definition: AnalyticsPropertyDefinition | undefined, key: string) => {
  if (!definition) return key
  const preferred = locale.value === 'zh' ? ['zh-CN', 'zh', 'default', 'en'] : ['en', 'default', 'zh-CN', 'zh']
  return preferred.map(item => definition.displayName[item]).find(Boolean) || Object.values(definition.displayName)[0] || key
}
const formatValue = (value: unknown) => {
  if (value === null) return t('metrics.eventProperties.nullValue')
  if (typeof value === 'boolean') return value ? t('metrics.eventProperties.trueValue') : t('metrics.eventProperties.falseValue')
  if (typeof value === 'number') return new Intl.NumberFormat(locale.value, { maximumFractionDigits: 3 }).format(value)
  if (typeof value === 'string') return value || t('metrics.eventProperties.emptyValue')
  return JSON.stringify(value)
}
const rows = computed(() => Object.entries(props.value ?? {}).map(([key, value]) => {
  const label = localizedName(definitionsByKey.value.get(key), key)
  return { key, label, showKey: label !== key, value: formatValue(value) }
}))
</script>

<style scoped>
:global(.event-properties-popper) { max-width: calc(100vw - 32px); }
.event-properties-empty { color: var(--muted-foreground); }
.event-properties-reference { max-width: 100%; }
.event-properties-detail header { display: flex; justify-content: space-between; gap: 16px; padding-bottom: 10px; border-bottom: 1px solid var(--border); }
.event-properties-detail header span { color: var(--muted-foreground); font-size: 12px; }
.property-panel { display: grid; gap: 8px; max-height: min(58vh, 520px); overflow: auto; padding-top: 10px; }
.property-row { display: grid; grid-template-columns: minmax(160px, 1fr) minmax(120px, 1.2fr); gap: 16px; align-items: start; padding: 8px 10px; border-radius: 8px; background: var(--muted); }
.property-row > div { display: grid; min-width: 0; gap: 3px; }
.property-row strong { font-size: 13px; }
.property-row code { overflow: hidden; color: var(--muted-foreground); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.property-row > span { overflow-wrap: anywhere; text-align: right; }
.raw-collapse pre { max-height: 360px; margin: 0; padding: 12px; overflow: auto; border-radius: 8px; background: var(--muted); font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; white-space: pre-wrap; }
</style>
