<template>
  <Popover><PopoverTrigger as-child>
    <button type="button" class="metric-help-icon" :aria-label="content" data-slot="icon">
      <InfoIcon aria-hidden="true" />
    </button>
  </PopoverTrigger><PopoverContent class="metric-help-popover" side="top">{{ content }}</PopoverContent></Popover>
</template>

<script setup lang="ts">
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'

import { InfoIcon } from '@lucide/vue'

defineProps<{
  content: string
}>()
</script>

<style scoped>
.metric-help-icon {
  flex: 0 0 auto;
  color: var(--muted-foreground);
  font-size: 14px;
  cursor: pointer;
}

.metric-help-icon:hover,
.metric-help-icon:focus-visible {
  color: var(--primary);
}

.metric-help-icon:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
  border-radius: 50%;
}

:global(.metric-help-popover) {
  width: max-content;
  max-width: min(320px, calc(100vw - 32px));
  line-height: 1.55;
}
</style>
