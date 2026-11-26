<script setup lang="ts">
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination'
import { useI18n } from '@/i18n'
const props = defineProps<{ total: number; page: number; pageSize: number; pageSizes?: readonly number[]; disabled?: boolean }>()
const emit = defineEmits<{ 'update:page': [page: number]; 'update:pageSize': [size: number] }>()
const { t } = useI18n()
function updateSize(event: Event) {
  const size = Number((event.target as HTMLSelectElement).value)
  if (props.pageSizes?.includes(size)) emit('update:pageSize', size)
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <span v-if="props.pageSizes" class="text-sm text-muted-foreground">{{ t('buttons.totalRows', { count: props.total }) }}</span>
    <select
      v-if="props.pageSizes"
      :aria-label="t('buttons.rowsPerPage')" :value="props.pageSize"
      :disabled="props.disabled"
      class="h-8 rounded-lg border bg-background px-2 text-sm"
      @change="updateSize"
    >
      <option v-for="size in props.pageSizes" :key="size" :value="size">{{ size }}</option>
    </select>
    <Pagination
      v-if="props.total > props.pageSize"
      v-slot="{ page }"
      :total="props.total" :items-per-page="props.pageSize" :page="props.page"
      :disabled="props.disabled"
      :sibling-count="0" show-edges class="w-auto"
      @update:page="emit('update:page', $event)"
    >
      <PaginationContent v-slot="{ items }" class="flex-wrap">
        <PaginationPrevious :aria-label="t('buttons.previous')" />
        <template v-for="(item, index) in items" :key="index">
          <PaginationItem v-if="item.type === 'page'" :value="item.value" :is-active="page === item.value">
            {{ item.value }}
          </PaginationItem>
          <PaginationEllipsis v-else :index="index" />
        </template>
        <PaginationNext :aria-label="t('buttons.next')" />
      </PaginationContent>
    </Pagination>
  </div>
</template>
