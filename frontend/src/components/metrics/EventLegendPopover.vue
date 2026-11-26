<template>
  <Popover><PopoverTrigger as-child>
      <Button class="event-legend-trigger" type="button" variant="ghost" size="sm">
        <span data-slot="icon"><BookOpenIcon /></span>
        <span>{{ t('metrics.eventLegend.trigger') }}</span>
        <span class="event-legend-count">{{ uniqueEvents.length }}</span>
      </Button>
    </PopoverTrigger><PopoverContent side="bottom" align="end" :style="{ width: 'min(380px, calc(100vw - 2rem))' }"><section class="event-legend" :aria-label="t('metrics.eventLegend.title')">
      <header class="event-legend-header">
        <strong>{{ t('metrics.eventLegend.title') }}</strong>
        <span>{{ t('metrics.eventLegend.pageScope') }}</span>
      </header>
      <div class="event-legend-list">
        <article v-for="event in uniqueEvents" :key="event.eventKey" class="event-legend-item">
          <SemanticEventLabel v-bind="event" :show-help="false" />
          <p v-if="event.description?.trim()" class="event-legend-description">
            {{ event.description.trim() }}
          </p>
          <p v-else-if="event.knownBusinessName === false" class="event-legend-description">
            {{ t('metrics.eventLegend.unmapped') }}
          </p>
          <code class="event-legend-key">{{ event.eventKey }}</code>
        </article>
      </div>
    </section></PopoverContent></Popover>
</template>

<script setup lang="ts">
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { computed } from 'vue'
import { BookOpenIcon } from '@lucide/vue'
import SemanticEventLabel from '@/components/metrics/SemanticEventLabel.vue'
import { useI18n } from '@/i18n'
import {
  uniqueSemanticEvents,
  type SemanticEventPresentation,
} from '@/features/metrics/semanticEventPresentation'

const props = defineProps<{
  events: readonly SemanticEventPresentation[]
}>()

const { t } = useI18n()
const uniqueEvents = computed(() => uniqueSemanticEvents(props.events))
</script>

<style scoped>
.event-legend-trigger {
  min-height: 28px;
  color: var(--muted-foreground);
}

.event-legend-count {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--muted);
  color: var(--foreground);
  font-variant-numeric: tabular-nums;
}

.event-legend-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
}

.event-legend-header span {
  color: var(--muted-foreground);
  font-size: 12px;
}

.event-legend-list {
  max-height: 320px;
  overflow-y: auto;
}

.event-legend-item {
  padding: 12px 0;
}

.event-legend-item + .event-legend-item {
  border-top: 1px solid var(--border-color-extra-light);
}

.event-legend-description {
  margin: 5px 0 7px;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 1.55;
}

.event-legend-key {
  display: inline-block;
  max-width: 100%;
  padding: 2px 6px;
  overflow: hidden;
  border-radius: 5px;
  background: var(--muted);
  color: var(--foreground);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
