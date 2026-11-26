<template>
  <div class="admin-container">
    <PageHeader :title="t('semantics.title')">
      <template #actions>
        <Button @click="openCreateDialog" :disabled="Boolean(!projectId)" type="button" variant="default" size="default">
          <span data-slot="icon"><Plus /></span>
          {{ t('semantics.actions.create') }}
        </Button>
      </template>
    </PageHeader>

    <div class="content-card toolbar">
      <Input v-model="searchText" :placeholder="t('semantics.searchPlaceholder')" class="dictionary-search" />
      <div class="summary-tags">
        <Badge variant="outline">
          {{ t('semantics.summary.definitions', { count: definitions.length }) }}
        </Badge>
        <Badge variant="outline">{{ t('semantics.summary.raw', { count: catalog.length }) }}</Badge>
        <Badge variant="outline">
          {{ t('semantics.summary.mapped', { count: mappedCount }) }}
        </Badge>
        <Badge :variant="unmappedCount > 0 ? 'secondary' : 'outline'">
          {{ t('semantics.summary.unmapped', { count: unmappedCount }) }}
        </Badge>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button @click="catalogVisible = !catalogVisible" type="button" variant="outline" size="default">
          {{ catalogVisible ? t('semantics.actions.hideCatalog') : t('semantics.actions.showCatalog') }}
        </Button>
      </div>
      <Button :aria-label="t('buttons.refresh')" @click="refreshAll" :aria-busy="loading" :disabled="Boolean(loading)" type="button" variant="outline" size="icon-sm">
        <span data-slot="icon"><Refresh /></span>
      </Button>
    </div>

    <div :aria-busy="Boolean(loading)">
      <div class="content-card definitions-card">
        <div class="section-header">
          <div>
            <h2>{{ t('semantics.definitions.title') }}</h2>
          </div>
        </div>
        <DataTable :rows="filteredDefinitions" :column-count="8" :max-height="620">
          <template #header>
            <TableHead style="min-width: 180px">{{ t('semantics.fields.meaning') }}</TableHead>
            <TableHead style="min-width: 220px">{{ t('semantics.fields.semanticKey') }}</TableHead>
            <TableHead style="min-width: 90px">{{ t('semantics.fields.origin') }}</TableHead>
            <TableHead style="min-width: 110px">{{ t('semantics.fields.category') }}</TableHead>
            <TableHead style="min-width: 150px">{{ t('semantics.fields.aliases') }}</TableHead>
            <TableHead style="min-width: 90px">{{ t('tables.status') }}</TableHead>
            <TableHead class="table-row-actions" style="min-width: 130px">{{ t('buttons.actions') }}</TableHead>
          </template>
          <template #row="{ row }">
            <TableCell><div class="primary-cell">{{ localizedName(row.displayName) }}</div></TableCell>
            <TableCell><code>{{ row.semanticKey }}</code></TableCell>
            <TableCell><Badge :variant="row.origin === 'OFFICIAL' ? 'secondary' : 'outline'">
                {{ row.origin === 'OFFICIAL' ? t('semantics.origin.official') : t('semantics.origin.custom') }}
              </Badge></TableCell>
            <TableCell>{{ row.category || '-' }}</TableCell>
            <TableCell><Badge variant="outline">
                {{ t('semantics.definitions.aliasCount', { count: row.aliases.length }) }}
              </Badge></TableCell>
            <TableCell><Badge :variant="row.isActive ? 'secondary' : 'outline'">
                {{ row.isActive ? t('status.active') : t('status.inactive') }}
              </Badge></TableCell>
            <TableCell class="table-row-actions"><Button @click="openEditDialog(row)" type="button" variant="ghost" size="sm">
                {{ t('buttons.edit') }}
              </Button>
              <Button v-if="row.origin === 'CUSTOM'" @click="removeDefinition(row)" type="button" variant="destructive" size="sm">
                {{ t('buttons.delete') }}
              </Button></TableCell>
          </template>
          <template #details="{ row }">
            <div class="definition-alias-detail">
                <div class="alias-detail-heading">
                  <strong>{{ t('semantics.fields.aliases') }}</strong>
                </div>
                <Empty v-if="row.aliases.length === 0"><EmptyDescription>{{ t('semantics.definitions.noAliases') }}</EmptyDescription></Empty>
                <div v-else class="alias-detail-list">
                  <div v-for="alias in row.aliases" :key="alias" class="alias-detail-row">
                    <code>{{ alias }}</code>
                    <span>{{ t('tables.count') }}：{{ rawEventCount(alias) }}</span>
                    <span>{{ t('semantics.fields.lastSeen') }}：{{ rawLastSeenAt(alias) }}</span>
                  </div>
                </div>
              </div>
          </template>
        </DataTable>
      </div>

      <div v-show="catalogVisible" class="content-card catalog-panel">
          <div class="section-header catalog-header">
            <div>
              <h2>{{ t('semantics.catalog.title') }}</h2>
              <p>{{ t('semantics.catalog.help') }}</p>
            </div>
            <ChoicePicker v-model="catalogFilter" class="mapping-filter" :options="[{ value: 'unmapped', label: t('semantics.filters.unmapped') }, { value: 'all', label: t('semantics.filters.all') }, { value: 'mapped', label: t('semantics.filters.mapped') }]" />
          </div>
          <DataTable :rows="filteredCatalog" :column-count="5" :max-height="440">
            <template #header>
              <TableHead style="min-width: 190px">{{ t('semantics.fields.rawKey') }}</TableHead>
              <TableHead style="min-width: 220px">{{ t('semantics.fields.meaning') }}</TableHead>
              <TableHead style="min-width: 110px">{{ t('tables.count') }}</TableHead>
              <TableHead style="min-width: 180px">{{ t('semantics.fields.lastSeen') }}</TableHead>
              <TableHead class="table-row-actions" style="min-width: 110px">{{ t('buttons.actions') }}</TableHead>
            </template>
            <template #row="{ row }">
              <TableCell>{{ row.rawKey }}</TableCell>
              <TableCell><template v-if="row.mapped">
                  <div class="primary-cell">{{ localizedName(row.displayName) }}</div>
                  <code>{{ row.semanticKey }}</code>
                </template>
                <Badge v-else variant="secondary">{{ t('semantics.unmapped') }}</Badge></TableCell>
              <TableCell>{{ row.eventCount }}</TableCell>
              <TableCell>{{ formatDateTime(row.lastSeenAt) }}</TableCell>
              <TableCell class="table-row-actions"><Button @click="openFromRaw(row.rawKey)" type="button" variant="ghost" size="sm">
                  {{ row.mapped ? t('buttons.edit') : t('semantics.actions.map') }}
                </Button></TableCell>
            </template>
          </DataTable>
        </div>
    </div>

    <ModalPanel v-model:open="mappingVisible" :title="t('semantics.mappingDialog.title')" max-width="560px">
      <Alert><AlertTitle>{{ t('semantics.mappingDialog.rawKey', { key: pendingRawKey }) }}</AlertTitle></Alert>
      <form class="mapping-form" data-layout="stack" @submit.prevent>
        <div data-slot="field"><div class="field-label">{{ t('semantics.mappingDialog.existingMeaning') }}</div><ChoicePicker :label="t('semantics.mappingDialog.existingMeaning')" v-model="targetSemanticKey" style="width: 100%" :placeholder="t('semantics.mappingDialog.selectMeaning')" :options="[...(activeDefinitions).map(definition => ({ value: definition.semanticKey, label: `${localizedName(definition.displayName)} · ${definition.semanticKey}` }))]" /></div>
      </form>
      <template #footer>
        <Button @click="createMeaningFromPendingRaw" type="button" variant="outline" size="default">
          {{ t('semantics.mappingDialog.createNew') }}
        </Button>
        <Button @click="mapToExistingMeaning" :aria-busy="saving" :disabled="Boolean(!targetSemanticKey || saving)" type="button" variant="default" size="default">
          {{ t('semantics.mappingDialog.confirm') }}
        </Button>
      </template>
    </ModalPanel>

    <ModalPanel v-model:open="dialogVisible" :title="editingKey ? t('semantics.dialog.edit') : t('semantics.dialog.create')" max-width="620px">
      <form data-layout="stack" @submit.prevent>
        <div data-slot="field"><div class="field-label">{{ t('semantics.fields.semanticKey') }}</div><Input :aria-label="t('semantics.fields.semanticKey')" v-model="form.semanticKey" :disabled="Boolean(editingKey)" maxlength="100" /></div>
        <div data-slot="field-grid">
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('semantics.fields.zhName') }}</div><Input :aria-label="t('semantics.fields.zhName')" v-model="form.zhName" maxlength="200" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('semantics.fields.enName') }}</div><Input :aria-label="t('semantics.fields.enName')" v-model="form.enName" maxlength="200" /></div>
          </div>
        </div>
        <div data-slot="field"><div class="field-label">{{ t('semantics.fields.category') }}</div><Input :aria-label="t('semantics.fields.category')" v-model="form.category" maxlength="100" /></div>
        <div data-slot="field"><div class="field-label">{{ t('semantics.fields.aliases') }}</div><Textarea :aria-label="t('semantics.fields.aliases')" v-model="form.aliasesText" :rows="5" :placeholder="t('semantics.dialog.aliasesHelp')" /></div>
        <div data-slot="field"><div class="field-label">{{ t('semantics.fields.description') }}</div><Textarea :aria-label="t('semantics.fields.description')" v-model="form.description" :rows="3" maxlength="1000" show-word-limit /></div>
        <div data-slot="field"><label class="inline-flex items-center gap-2 text-sm"><Switch v-model="form.isActive" /><span>{{ t('status.active') }}</span></label></div>
      </form>
      <template #footer>
        <Button @click="dialogVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button>
        <Button @click="saveDefinition" :aria-busy="saving" :disabled="Boolean(saving)" type="button" variant="default" size="default">{{ t('buttons.save') }}</Button>
      </template>
    </ModalPanel>
  </div>
</template>

<script setup lang="ts">
import ChoicePicker from '@/components/ChoicePicker.vue'
import { AlertTitle, Alert } from '@/components/ui/alert'
import ModalPanel from '@/components/ModalPanel.vue'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { EmptyDescription, Empty } from '@/components/ui/empty'
import { Textarea } from '@/components/ui/textarea'
import DataTable from '@/components/DataTable.vue'
import { TableCell, TableHead } from '@/components/ui/table'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import { toast } from 'vue-sonner'
import { confirmAction } from '@/components/decision'
import PageHeader from '@/components/PageHeader.vue'
import { useI18n } from '@/i18n'
import { useProjectContextStore } from '@/stores/projectContext'
import { getApiErrorMessage as getErrorMessage } from '@/utils/apiError'
import { projectIdFromParam } from '@/utils/projectRoutes'
import {
  deleteSemanticDefinition,
  getEventCatalog,
  getSemanticDefinitions,
  upsertSemanticDefinition,
  type EventCatalogEntry,
  type SemanticDefinition,
} from '@/api/semantic'

const { t, locale } = useI18n()
const semanticErrorMessages = computed(() => ({
  SEMANTIC_DEFINITION_IN_USE: t('semantics.errors.inUse'),
}))
const semanticErrorMessage = (error: unknown, fallback: string) =>
  getErrorMessage(error, fallback, semanticErrorMessages.value)
const route = useRoute()
const projectContext = useProjectContextStore()
const { selectedProjectId } = storeToRefs(projectContext)
const routeProjectId = computed(() => projectIdFromParam(route.params.projectId))
const projectId = ref('')
const catalog = ref<EventCatalogEntry[]>([])
const definitions = ref<SemanticDefinition[]>([])
const searchText = ref('')
const catalogFilter = ref<'all' | 'mapped' | 'unmapped'>('unmapped')
const catalogVisible = ref(false)
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const mappingVisible = ref(false)
const editingKey = ref('')
const pendingRawKey = ref('')
const targetSemanticKey = ref('')
let refreshGeneration = 0

const form = reactive({
  semanticKey: '',
  zhName: '',
  enName: '',
  category: '',
  description: '',
  aliasesText: '',
  isActive: true,
})

const mappedCount = computed(() => catalog.value.filter((item) => item.mapped).length)
const unmappedCount = computed(() => catalog.value.length - mappedCount.value)
const catalogByRawKey = computed(() => new Map(catalog.value.map((item) => [item.rawKey, item])))
const activeDefinitions = computed(() => definitions.value.filter((item) => item.isActive))
const normalizedSearch = computed(() => searchText.value.trim().toLowerCase())
const filteredCatalog = computed(() => catalog.value.filter((item) => {
  if (catalogFilter.value === 'mapped' && !item.mapped) return false
  if (catalogFilter.value === 'unmapped' && item.mapped) return false
  if (!normalizedSearch.value) return true
  return [item.rawKey, item.semanticKey, localizedName(item.displayName), item.category]
    .some((value) => value?.toLowerCase().includes(normalizedSearch.value))
}))
const filteredDefinitions = computed(() => definitions.value.filter((item) => {
  if (!normalizedSearch.value) return true
  return [item.semanticKey, localizedName(item.displayName), item.category, ...item.aliases]
    .some((value) => value?.toLowerCase().includes(normalizedSearch.value))
}))

const localizedName = (names: Record<string, string> | null) => {
  if (!names) return '-'
  const preferred = locale.value === 'zh'
    ? ['zh-CN', 'zh', 'default', 'en']
    : ['en', 'default', 'zh-CN', 'zh']
  for (const key of preferred) {
    if (names[key]) return names[key]
  }
  return Object.values(names)[0] || '-'
}

const formatDateTime = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

const rawEventCount = (rawKey: string) => catalogByRawKey.value.get(rawKey)?.eventCount ?? 0
const rawLastSeenAt = (rawKey: string) => {
  const lastSeenAt = catalogByRawKey.value.get(rawKey)?.lastSeenAt
  return lastSeenAt ? formatDateTime(lastSeenAt) : '-'
}

const refreshAll = async () => {
  if (!projectId.value) return
  const requestedProjectId = projectId.value
  const generation = ++refreshGeneration
  loading.value = true
  try {
    const [catalogResponse, definitionsResponse] = await Promise.all([
      getEventCatalog(requestedProjectId),
      getSemanticDefinitions(requestedProjectId),
    ])
    if (generation !== refreshGeneration || projectId.value !== requestedProjectId) return
    catalog.value = catalogResponse.data.data.items
    definitions.value = definitionsResponse.data.data.items
  } catch (error) {
    if (generation === refreshGeneration && projectId.value === requestedProjectId) {
      toast.error(semanticErrorMessage(error, t('semantics.errors.loadFailed')))
    }
  } finally {
    if (generation === refreshGeneration && projectId.value === requestedProjectId) loading.value = false
  }
}

const handleProjectChange = async () => {
  refreshGeneration += 1
  catalog.value = []
  definitions.value = []
  loading.value = false
  await refreshAll()
}

const resetForm = () => {
  editingKey.value = ''
  Object.assign(form, {
    semanticKey: '',
    zhName: '',
    enName: '',
    category: '',
    description: '',
    aliasesText: '',
    isActive: true,
  })
}

const openCreateDialog = () => {
  resetForm()
  form.semanticKey = 'custom.'
  dialogVisible.value = true
}

const openEditDialog = (definition: SemanticDefinition) => {
  editingKey.value = definition.semanticKey
  Object.assign(form, {
    semanticKey: definition.semanticKey,
    zhName: definition.displayName['zh-CN'] || definition.displayName.zh || '',
    enName: definition.displayName.en || '',
    category: definition.category || '',
    description: definition.description || '',
    aliasesText: definition.aliases.join('\n'),
    isActive: definition.isActive,
  })
  dialogVisible.value = true
}

const suggestedSemanticKey = (rawKey: string) => {
  const normalized = rawKey.toLowerCase().replace(/[^a-z0-9._-]+/g, '_').replace(/^[_-]+/, '')
  return `custom.${normalized || 'event'}`.slice(0, 100)
}

const openFromRaw = (rawKey: string) => {
  const existing = definitions.value.find((definition) => definition.aliases.includes(rawKey))
  if (existing) {
    openEditDialog(existing)
    return
  }
  if (activeDefinitions.value.length > 0) {
    pendingRawKey.value = rawKey
    targetSemanticKey.value = ''
    mappingVisible.value = true
    return
  }
  openCreateFromRaw(rawKey)
}

const openCreateFromRaw = (rawKey: string) => {
  resetForm()
  form.semanticKey = suggestedSemanticKey(rawKey)
  form.aliasesText = rawKey
  dialogVisible.value = true
}

const createMeaningFromPendingRaw = () => {
  const rawKey = pendingRawKey.value
  mappingVisible.value = false
  openCreateFromRaw(rawKey)
}

const mapToExistingMeaning = async () => {
  const definition = definitions.value.find((item) => item.semanticKey === targetSemanticKey.value)
  if (!definition || !pendingRawKey.value) return
  saving.value = true
  try {
    await upsertSemanticDefinition(projectId.value, definition.semanticKey, {
      sourceKind: definition.sourceKind,
      displayName: definition.displayName,
      category: definition.category || undefined,
      description: definition.description || undefined,
      isActive: definition.isActive,
      aliasMode: 'REPLACE',
      aliases: Array.from(new Set([...definition.aliases, pendingRawKey.value])),
    })
    toast.success(t('semantics.messages.saved'))
    mappingVisible.value = false
    await refreshAll()
  } catch (error) {
    toast.error(semanticErrorMessage(error, t('semantics.errors.saveFailed')))
  } finally {
    saving.value = false
  }
}

const parseAliases = () => Array.from(new Set(
  form.aliasesText
    .split(/[\n,]/)
    .map((value) => value.trim())
    .filter(Boolean),
))

const saveDefinition = async () => {
  const semanticKey = form.semanticKey.trim()
  const displayName: Record<string, string> = {}
  if (form.zhName.trim()) displayName['zh-CN'] = form.zhName.trim()
  if (form.enName.trim()) displayName.en = form.enName.trim()
  if (!semanticKey || Object.keys(displayName).length === 0) {
    toast.warning(t('semantics.errors.required'))
    return
  }
  if (!editingKey.value && !/^custom\.[a-z0-9][a-z0-9._-]*$/.test(semanticKey)) {
    toast.warning(t('semantics.errors.customNamespace'))
    return
  }

  saving.value = true
  try {
    await upsertSemanticDefinition(projectId.value, semanticKey, {
      sourceKind: 'EVENT_TYPE',
      displayName,
      category: form.category.trim() || undefined,
      description: form.description.trim() || undefined,
      isActive: form.isActive,
      aliasMode: 'REPLACE',
      aliases: parseAliases(),
    })
    toast.success(t('semantics.messages.saved'))
    dialogVisible.value = false
    await refreshAll()
  } catch (error) {
    toast.error(semanticErrorMessage(error, t('semantics.errors.saveFailed')))
  } finally {
    saving.value = false
  }
}

const removeDefinition = async (definition: SemanticDefinition) => {
  try {
    await confirmAction(
      t('semantics.dialog.deleteMessage', { key: definition.semanticKey }),
      t('semantics.dialog.deleteTitle'),
      { actionLabel: t('buttons.delete'), cancelLabel: t('buttons.cancel') },
    )
    await deleteSemanticDefinition(projectId.value, definition.semanticKey)
    toast.success(t('semantics.messages.deleted'))
    await refreshAll()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    toast.error(semanticErrorMessage(error, t('semantics.errors.deleteFailed')))
  }
}

watch(routeProjectId, async (nextProjectId) => {
  if (!nextProjectId || nextProjectId === projectId.value) return
  projectContext.selectProject(nextProjectId)
  projectId.value = nextProjectId
  await handleProjectChange()
})

onMounted(async () => {
  try {
    await projectContext.ensureLoaded(routeProjectId.value)
    projectId.value = routeProjectId.value || selectedProjectId.value
    await refreshAll()
  } catch (error) {
    toast.error(semanticErrorMessage(error, t('messages.loadProjectsFailed')))
  }
})
</script>

<style scoped>
.admin-container { max-width: 1600px; margin: 0 auto; color: var(--foreground); }
.content-card { background: rgba(255, 255, 255, 0.88); border: 1px solid rgba(0, 0, 0, 0.05); border-radius: 18px; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.04); }
.section-header p { margin: 8px 0 0; color: var(--muted-foreground); font-size: 14px; }
.toolbar, .summary-tags { display: flex; align-items: center; gap: 12px; }
.mapping-form { margin-top: 18px; }
.toolbar { padding: 16px 20px; margin-bottom: 20px; }
.dictionary-search { width: min(360px, 35vw); }
.mapping-filter { width: 150px; }
.summary-tags { flex: 1; }
.content-card { padding: 20px; min-width: 0; }
.section-header { min-height: 64px; }
.section-header h2 { margin: 0; font-size: 20px; }
.primary-cell { font-weight: 600; margin-bottom: 4px; }
code { color: #5f6368; font-size: 12px; }
.catalog-panel { margin-top: 20px; }
.catalog-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
.definition-alias-detail { padding: 14px 52px 18px; background: var(--muted); }
.alias-detail-heading { display: flex; align-items: baseline; gap: 12px; margin-bottom: 12px; }
.alias-detail-heading span { color: var(--muted-foreground); font-size: 12px; }
.alias-detail-list { display: grid; gap: 8px; }
.alias-detail-row { display: grid; grid-template-columns: minmax(180px, 1fr) 140px 240px; gap: 16px; align-items: center; padding: 9px 12px; background: var(--card); border: 1px solid var(--border); border-radius: 8px; }
.alias-detail-row span { color: var(--muted-foreground); font-size: 12px; }
@media (max-width: 1100px) {
  .toolbar { align-items: flex-start; flex-wrap: wrap; }
  .dictionary-search { width: 100%; }
  .summary-tags { flex-basis: 100%; flex-wrap: wrap; }
  .alias-detail-row { grid-template-columns: 1fr; gap: 5px; }
}
</style>
