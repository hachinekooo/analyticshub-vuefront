<script setup lang="ts" generic="T">
import { ref, watch } from 'vue'
import { ChevronDownIcon, ChevronRightIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { useI18n } from '@/i18n'

const props = defineProps<{
  rows: readonly T[]
  columnCount: number
  busy?: boolean
  emptyText?: string
  maxHeight?: number
}>()
const { t } = useI18n()
const expanded = ref(new Set<number>())
watch(() => props.rows, () => expanded.value.clear())

function toggleDetails(index: number) {
  if (expanded.value.has(index)) expanded.value.delete(index)
  else expanded.value.add(index)
}
</script>

<template>
  <div
    class="admin-data-table min-w-0 overflow-auto rounded-lg border"
    :style="maxHeight ? { maxHeight: maxHeight + 'px' } : undefined"
    :aria-busy="busy || undefined"
  >
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead v-if="$slots.details" class="w-10" />
          <slot name="header" />
        </TableRow>
      </TableHeader>
      <TableBody :inert="busy || undefined">
        <template v-for="(row, index) in rows" :key="index">
          <TableRow>
            <TableCell v-if="$slots.details">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                :aria-expanded="expanded.has(index)"
                :aria-label="t('semantics.fields.aliases')"
                @click="toggleDetails(index)"
              >
                <ChevronDownIcon v-if="expanded.has(index)" aria-hidden="true" />
                <ChevronRightIcon v-else aria-hidden="true" />
              </Button>
            </TableCell>
            <slot name="row" :row="row" :index="index" />
          </TableRow>
          <TableRow v-if="$slots.details && expanded.has(index)">
            <TableCell :colspan="columnCount" class="whitespace-normal">
              <slot name="details" :row="row" :index="index" />
            </TableCell>
          </TableRow>
        </template>
        <TableRow v-if="!rows.length">
          <TableCell :colspan="columnCount" class="h-16 text-center text-muted-foreground">
            {{ busy ? t('status.loading') : (emptyText || t('metrics.noData')) }}
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>
</template>

<style>
.admin-data-table [data-slot="table-container"] { overflow: visible; }
.admin-data-table [data-slot="table-cell"] { vertical-align: top; white-space: normal; overflow-wrap: anywhere; }
.admin-data-table .table-row-actions { position: sticky; right: 0; z-index: 1; background: var(--card); white-space: nowrap; }
</style>
