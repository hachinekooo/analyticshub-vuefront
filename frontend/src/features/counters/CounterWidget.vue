<template>
  <div class="counter-widget" :aria-busy="Boolean(loading)">
    <div class="widget-header">
      <span>{{ title }}</span>
      <Button @click="showCreateDialog" type="button" variant="outline" size="sm">
        <span data-slot="icon"><PlusIcon /></span>
        {{ t('metrics.createCounter') }}
      </Button>
    </div>

    <DataTable :rows="visibleCounters" :column-count="7">
      <template #header>
        <TableHead style="min-width: 170px">{{ t('metrics.counterFields.displayName') }}</TableHead>
        <TableHead style="min-width: 190px">{{ t('metrics.counterFields.key') }}</TableHead>
        <TableHead style="min-width: 120px">{{ t('tables.value') }}</TableHead>
        <TableHead style="min-width: 150px">{{ t('metrics.counterFields.countingPolicy') }}</TableHead>
        <TableHead style="min-width: 170px">{{ t('tables.lastRebuiltAt') }}</TableHead>
        <TableHead style="min-width: 120px">{{ t('metrics.counterFields.rebuildEventCount') }}</TableHead>
        <TableHead style="min-width: 170px">{{ t('buttons.actions') }}</TableHead>
      </template>
      <template #row="{ row }">
        <TableCell>{{ localizedText(row.displayName) || '-' }}</TableCell>
        <TableCell><code>{{ row.key }}</code></TableCell>
        <TableCell>{{ row.value }}<span v-if="localizedText(row.unit)"> {{ localizedText(row.unit) }}</span></TableCell>
        <TableCell><template v-if="row.eventTrigger">
            <Badge variant="outline">
              {{ t(`metrics.counterFields.historyModes.${row.historyMode}`) }}
            </Badge>
            <span v-if="row.rebuildOffset" class="counter-offset">
              {{ t('metrics.counterFields.offsetValue', { value: signedNumber(row.rebuildOffset) }) }}
            </span>
          </template>
          <span v-else>{{ t('metrics.counterFields.manualPolicy') }}</span></TableCell>
        <TableCell>{{ row.lastRebuiltAt ? formatTimestamp(row.lastRebuiltAt) : t('metrics.neverRebuilt') }}</TableCell>
        <TableCell>{{ row.lastRebuildEventCount ?? '-' }}</TableCell>
        <TableCell><div class="flex flex-wrap items-center gap-2">
            <Button v-if="!row.eventTrigger" :aria-label="t('buttons.increment')" @click="increment(row)" type="button" variant="ghost" size="icon-sm"><PlusIcon aria-hidden="true" /></Button>
            <Button :aria-label="t('buttons.edit')" @click="showEditDialog(row)" type="button" variant="ghost" size="icon-sm"><PencilIcon aria-hidden="true" /></Button>
            <Button v-if="row.eventTrigger" :aria-label="t('buttons.rebuild')" :title="t('buttons.rebuild')" @click="rebuild(row)" :aria-busy="rebuildingKey === row.key" :disabled="Boolean(rebuildingKey === row.key)" type="button" variant="ghost" size="icon-sm"><RefreshCwIcon aria-hidden="true" /></Button>
          </div></TableCell>
      </template>
    </DataTable>

    <ModalPanel v-model:open="dialogVisible" :title="editingKey ? t('metrics.editCounter') : t('metrics.createCounter')" max-width="760px">
      <form data-layout="stack" @submit.prevent>
        <div class="form-section-heading">
          <strong>{{ t('metrics.counterSections.basic') }}</strong>
          <span>{{ t('metrics.counterSections.basicHelp') }}</span>
        </div>
        <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.key') }}</div><Input :aria-label="t('metrics.counterFields.key')" v-model="form.key" :disabled="Boolean(editingKey)" maxlength="100" /></div>
        <div data-slot="field-grid">
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.displayNameZh') }}</div><Input :aria-label="t('metrics.counterFields.displayNameZh')" v-model="form.displayNameZh" maxlength="200" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.displayNameEn') }}</div><Input :aria-label="t('metrics.counterFields.displayNameEn')" v-model="form.displayNameEn" maxlength="200" /></div>
          </div>
        </div>
        <div data-slot="field-grid">
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.unitZh') }}</div><Input :aria-label="t('metrics.counterFields.unitZh')" v-model="form.unitZh" maxlength="50" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.unitEn') }}</div><Input :aria-label="t('metrics.counterFields.unitEn')" v-model="form.unitEn" maxlength="50" /></div>
          </div>
        </div>
        <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.description') }}</div><Textarea :aria-label="t('metrics.counterFields.description')" v-model="form.description" :rows="2" maxlength="1000" show-word-limit /></div>

        <div class="form-section-heading with-divider">
          <strong>{{ t('metrics.counterSections.rule') }}</strong>
          <span>{{ t('metrics.counterSections.ruleHelp') }}</span>
        </div>
        <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.triggerMode') }}</div><ChoicePicker :label="t('metrics.counterFields.triggerMode')" v-model="triggerDraft.mode" style="width: 100%" @update:model-value="$event && changeTriggerMode($event)" :options="[{ value: 'shared', label: t('metrics.counterFields.sharedRule') }, { value: 'anyOf', label: t('metrics.counterFields.anyOfRule') }]" /></div>
        <template v-if="triggerDraft.mode === 'shared'">
          <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.eventType') }}</div><ChoicePicker :label="t('metrics.counterFields.eventType')" v-model="triggerDraft.semanticKeys" multiple clearable style="width: 100%" :placeholder="t('metrics.counterFields.eventTypePlaceholder')" :options="[...(semanticDefinitions).map(definition => ({ value: definition.semanticKey, label: semanticOptionLabel(definition) }))]" /></div>
          <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.conditions') }}</div><Textarea :aria-label="t('metrics.counterFields.conditions')" v-model="triggerDraft.conditionsText" :rows="5" :placeholder="t('metrics.counterFields.conditionsPlaceholder')" /></div>
        </template>
        <template v-else>
          <div class="counter-clause-list">
            <div
              v-for="(clause, clauseIndex) in triggerDraft.clauses"
              :key="clauseIndex"
              class="counter-clause"
            >
              <div class="counter-clause-header">
                <strong>{{ t('metrics.counterFields.clauseLabel', { index: clauseIndex + 1 }) }}</strong>
                <Button @click="removeClause(clauseIndex)" type="button" variant="destructive" size="default">
                  {{ t('metrics.counterFields.removeClause') }}
                </Button>
              </div>
              <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.clauseEventType') }}</div><ChoicePicker :label="t('metrics.counterFields.clauseEventType')" v-model="clause.semanticKey" style="width: 100%" :placeholder="t('metrics.counterFields.clauseEventTypePlaceholder')" :options="[...(semanticDefinitions).map(definition => ({ value: definition.semanticKey, label: semanticOptionLabel(definition) }))]" /></div>
              <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.clauseConditions') }}</div><Textarea :aria-label="t('metrics.counterFields.clauseConditions')" v-model="clause.conditionsText" :rows="3" :placeholder="t('metrics.counterFields.conditionsPlaceholder')" /></div>
            </div>
          </div>
          <Button @click="addClause" :disabled="Boolean(triggerDraft.clauses.length >= 100)" type="button" variant="outline" size="default">
            <span data-slot="icon"><PlusIcon /></span>
            {{ t('metrics.counterFields.addClause') }}
          </Button>
        </template>

        <div v-if="hasEventRule" class="counter-policy-card">
          <div class="form-section-heading">
            <strong>{{ t('metrics.counterSections.initialization') }}</strong>
            <span>{{ t('metrics.counterSections.initializationHelp') }}</span>
          </div>
          <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.historyMode') }}</div><RadioGroup v-model="form.historyMode" class="history-mode-group" data-slot="radio-options">
              <label class="inline-flex items-center gap-2 text-sm"><RadioGroupItem value="INCLUDE_EXISTING" /><span>
                {{ t('metrics.counterFields.historyModes.INCLUDE_EXISTING') }}
              </span></label>
              <label class="inline-flex items-center gap-2 text-sm"><RadioGroupItem value="START_FROM_NOW" /><span>
                {{ t('metrics.counterFields.historyModes.START_FROM_NOW') }}
              </span></label>
            </RadioGroup></div>
          <div data-slot="field"><div class="field-label">{{ t('metrics.counterFields.rebuildOffset') }}</div><NumberField v-model="form.rebuildOffset" style="width: 220px"><NumberFieldContent><NumberFieldInput :aria-label="t('metrics.counterFields.rebuildOffset')" /></NumberFieldContent></NumberField>
            <span class="field-help">{{ t('metrics.counterFields.rebuildOffsetHelp') }}</span></div>
          <Alert><AlertTitle>{{ policySummary }}</AlertTitle><AlertDescription>{{ t('metrics.counterFields.autoRebuildHelp') }}</AlertDescription></Alert>
        </div>

        <div v-else class="manual-value-field" data-slot="field"><div class="field-label">{{ t('metrics.counterFields.manualValue') }}</div><NumberField v-model="form.value" style="width: 220px"><NumberFieldContent><NumberFieldInput :aria-label="t('metrics.counterFields.manualValue')" /></NumberFieldContent></NumberField>
          <span class="field-help">{{ t('metrics.counterFields.manualValueHelp') }}</span></div>

        <div data-slot="field"><label class="inline-flex items-center gap-2 text-sm"><Switch v-model="form.isPublic" /><span>{{ t('tables.isPublic') }}</span></label></div>
      </form>
      <template #footer>
        <Button v-if="editingKey" @click="remove" :aria-busy="deleting" :disabled="Boolean(deleting)" type="button" variant="destructive" size="default">
          {{ t('buttons.delete') }}
        </Button>
        <Button @click="dialogVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button>
        <Button @click="save" :aria-busy="saving" :disabled="Boolean(saving)" type="button" variant="default" size="default">{{ t('buttons.save') }}</Button>
      </template>
    </ModalPanel>
  </div>
</template>

<script setup lang="ts">
import ChoicePicker from '@/components/ChoicePicker.vue'
import { RadioGroupItem, RadioGroup } from '@/components/ui/radio-group'
import { NumberField, NumberFieldContent, NumberFieldInput } from '@/components/ui/number-field'
import { AlertTitle, AlertDescription, Alert } from '@/components/ui/alert'
import { Switch } from '@/components/ui/switch'
import ModalPanel from '@/components/ModalPanel.vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import DataTable from '@/components/DataTable.vue'
import { TableCell, TableHead } from '@/components/ui/table'
import { computed, reactive, ref, watch } from 'vue'
import { PencilIcon, PlusIcon, RefreshCwIcon } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { confirmAction } from '@/components/decision'
import { useI18n } from '@/i18n'
import { getApiErrorMessage } from '@/utils/apiError'
import {
  buildCounterEventTriggerPatch,
  createCounterEventTriggerDraft,
  type CounterTriggerMode,
} from './eventTrigger'
import { resolveCounterSavePolicy } from './counterPolicy'
import {
  deleteCounter,
  getCounters,
  incrementCounter,
  rebuildCounter,
  upsertCounter,
  type CounterEventTrigger,
  type CounterHistoryMode,
  type CounterItem,
  type CounterUpsertPayload,
} from '@/api/metrics'
import { getSemanticDefinitions, type SemanticDefinition } from '@/api/semantic'

const props = defineProps<{
  projectId: string
  title: string
  configuredKeys?: unknown
  refreshToken: number
}>()

const { locale, t } = useI18n()
const counters = ref<CounterItem[]>([])
const semanticDefinitions = ref<SemanticDefinition[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const editingKey = ref('')
const saving = ref(false)
const deleting = ref(false)
const rebuildingKey = ref('')
const originalValue = ref(0)
const originalTrigger = ref<CounterEventTrigger | null>(null)
const originalHistoryMode = ref<CounterHistoryMode>('INCLUDE_EXISTING')
const originalRebuildOffset = ref(0)
const originalLastRebuiltAt = ref<string | null>(null)
const form = reactive({
  key: '',
  value: 0,
  isPublic: false,
  displayNameZh: '',
  displayNameEn: '',
  unitZh: '',
  unitEn: '',
  description: '',
  historyMode: 'INCLUDE_EXISTING' as CounterHistoryMode,
  rebuildOffset: 0,
})
const triggerDraft = reactive(createCounterEventTriggerDraft(null))

const configuredKeySet = computed(() => Array.isArray(props.configuredKeys)
  ? new Set(props.configuredKeys.filter((key): key is string => typeof key === 'string'))
  : null)
const visibleCounters = computed(() => configuredKeySet.value
  ? counters.value.filter((counter) => configuredKeySet.value!.has(counter.key))
  : counters.value)
const hasEventRule = computed(() => triggerDraft.mode === 'shared'
  ? triggerDraft.semanticKeys.some((key) => key.trim())
  : triggerDraft.clauses.some((clause) => clause.semanticKey.trim()))
const signedNumber = (value: number) => value > 0 ? `+${value}` : String(value)
const policySummary = computed(() => form.historyMode === 'INCLUDE_EXISTING'
  ? t('metrics.counterFields.includeHistoryFormula', { offset: signedNumber(form.rebuildOffset) })
  : t('metrics.counterFields.startNowFormula', { offset: signedNumber(form.rebuildOffset) }))

const localizedText = (value: Record<string, string> | string | null) => {
  if (!value) return ''
  if (typeof value === 'string') return value
  const preferred = locale.value === 'zh'
    ? ['zh-CN', 'zh', 'default', 'en']
    : ['en', 'default', 'zh-CN', 'zh']
  for (const key of preferred) {
    if (value[key]) return value[key]
  }
  return Object.values(value)[0] || ''
}

const semanticOptionLabel = (definition: SemanticDefinition) => {
  const name = localizedText(definition.displayName)
  return name ? `${name} · ${definition.semanticKey}` : definition.semanticKey
}

const formatTimestamp = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

const load = async () => {
  const projectId = props.projectId
  if (!projectId) {
    counters.value = []
    return
  }
  loading.value = true
  try {
    const response = await getCounters({ projectId })
    if (props.projectId === projectId) counters.value = response.data.data.items
  } catch (error) {
    if (props.projectId === projectId) {
      toast.error(getApiErrorMessage(error, t('errors.countersFailed')))
    }
  } finally {
    if (props.projectId === projectId) loading.value = false
  }
}

const loadSemanticDefinitions = async () => {
  const projectId = props.projectId
  if (!projectId) return
  try {
    const response = await getSemanticDefinitions(projectId)
    if (props.projectId === projectId) {
      semanticDefinitions.value = response.data.data.items.filter((item) => item.isActive)
    }
  } catch {
    if (props.projectId === projectId) semanticDefinitions.value = []
  }
}

const formText = (value: Record<string, string> | string | null, keys: string[]) => {
  if (!value) return ''
  if (typeof value === 'string') return value
  for (const key of keys) {
    if (value[key]) return value[key]
  }
  return ''
}

const resetForm = (counter?: CounterItem) => {
  editingKey.value = counter?.key ?? ''
  originalValue.value = counter?.value ?? 0
  originalTrigger.value = counter?.eventTrigger ?? null
  originalHistoryMode.value = counter?.historyMode ?? 'INCLUDE_EXISTING'
  originalRebuildOffset.value = counter?.rebuildOffset ?? 0
  originalLastRebuiltAt.value = counter?.lastRebuiltAt ?? null
  Object.assign(form, {
    key: counter?.key ?? '',
    value: counter?.value ?? 0,
    isPublic: counter?.isPublic ?? false,
    displayNameZh: formText(counter?.displayName ?? null, ['zh-CN', 'zh', 'default']),
    displayNameEn: formText(counter?.displayName ?? null, ['en', 'default']),
    unitZh: formText(counter?.unit ?? null, ['zh-CN', 'zh', 'default']),
    unitEn: formText(counter?.unit ?? null, ['en', 'default']),
    description: counter?.description ?? '',
    historyMode: counter?.historyMode ?? 'INCLUDE_EXISTING',
    rebuildOffset: counter?.rebuildOffset ?? 0,
  })
  Object.assign(triggerDraft, createCounterEventTriggerDraft(counter?.eventTrigger))
}

const showCreateDialog = () => {
  resetForm()
  dialogVisible.value = true
  void loadSemanticDefinitions()
}

const showEditDialog = (counter: CounterItem) => {
  resetForm(counter)
  dialogVisible.value = true
  void loadSemanticDefinitions()
}

const addClause = () => {
  if (triggerDraft.clauses.length < 100) {
    triggerDraft.clauses.push({ semanticKey: '', conditionsText: '' })
  }
}

const removeClause = (index: number) => triggerDraft.clauses.splice(index, 1)

const changeTriggerMode = (mode: CounterTriggerMode) => {
  if (mode === 'anyOf' && triggerDraft.clauses.length === 0) addClause()
}

const save = async () => {
  const projectId = props.projectId
  const key = form.key.trim()
  if (!projectId || !key) {
    toast.warning(t('metrics.counterErrors.keyRequired'))
    return
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(key)) {
    toast.warning(t('metrics.counterErrors.invalidKey'))
    return
  }

  const triggerResult = buildCounterEventTriggerPatch(originalTrigger.value, triggerDraft)
  if ('error' in triggerResult) {
    const params = triggerResult.clauseIndex === undefined
      ? undefined
      : { index: triggerResult.clauseIndex + 1 }
    toast.warning(t(`metrics.counterErrors.${triggerResult.error}`, params))
    return
  }

  const displayName: Record<string, string> = {}
  if (form.displayNameZh.trim()) displayName.zh = form.displayNameZh.trim()
  if (form.displayNameEn.trim()) displayName.en = form.displayNameEn.trim()
  const unit: Record<string, string> = {}
  if (form.unitZh.trim()) unit.zh = form.unitZh.trim()
  if (form.unitEn.trim()) unit.en = form.unitEn.trim()
  const payload: CounterUpsertPayload = {
    displayName,
    unit,
    isPublic: form.isPublic,
    description: form.description.trim(),
    ...triggerResult.patch,
  }
  const ruleChanged = Boolean(triggerResult.patch.eventTrigger || triggerResult.patch.clearEventTrigger)
  const savePolicy = resolveCounterSavePolicy({
    isEditing: Boolean(editingKey.value),
    hasEventRule: hasEventRule.value,
    ruleChanged,
    value: form.value,
    originalValue: originalValue.value,
    historyMode: form.historyMode,
    originalHistoryMode: originalHistoryMode.value,
    rebuildOffset: form.rebuildOffset,
    originalRebuildOffset: originalRebuildOffset.value,
    lastRebuiltAt: originalLastRebuiltAt.value,
  })
  Object.assign(payload, savePolicy.patch)

  saving.value = true
  try {
    await upsertCounter(key, projectId, payload)
    if (props.projectId !== projectId) return
    if (savePolicy.shouldRebuild) {
      try {
        const rebuilt = await rebuildCounter(key, { projectId })
        if (props.projectId !== projectId) return
        toast.success(t('metrics.counterMessages.savedAndRebuilt', {
          value: rebuilt.data.data.value,
        }))
      } catch (error) {
        toast.warning(t('metrics.counterMessages.savedButRebuildFailed', {
          message: getApiErrorMessage(error, t('errors.counterRebuildFailed')),
        }))
      }
    } else {
      toast.success(t('metrics.counterMessages.saved'))
    }
    dialogVisible.value = false
    await load()
  } catch (error) {
    toast.error(getApiErrorMessage(error, t('metrics.counterErrors.saveFailed')))
  } finally {
    saving.value = false
  }
}

const remove = async () => {
  const projectId = props.projectId
  const key = editingKey.value
  if (!projectId || !key) return
  try {
    await confirmAction(
      t('metrics.counterMessages.deleteConfirm', { key }),
      t('dialogs.confirmDeleteTitle'),
      { actionLabel: t('buttons.delete'), cancelLabel: t('buttons.cancel') },
    )
  } catch {
    return
  }

  deleting.value = true
  try {
    await deleteCounter(key, { projectId })
    if (props.projectId !== projectId) return
    toast.success(t('metrics.counterMessages.deleted'))
    dialogVisible.value = false
    await load()
  } catch (error) {
    toast.error(getApiErrorMessage(error, t('metrics.counterErrors.deleteFailed')))
  } finally {
    deleting.value = false
  }
}

const increment = async (counter: CounterItem) => {
  const projectId = props.projectId
  try {
    await incrementCounter(counter.key, { projectId })
    if (props.projectId !== projectId) return
    toast.success(t('messages.counterIncremented'))
    await load()
  } catch (error) {
    toast.error(getApiErrorMessage(error, t('errors.networkFailed')))
  }
}

const rebuild = async (counter: CounterItem) => {
  if (!counter.eventTrigger || rebuildingKey.value) return
  try {
    await confirmAction(
      t('dialogs.confirmCounterRebuildMessage', { key: counter.key }),
      t('dialogs.confirmCounterRebuildTitle'),
      {
        actionLabel: t('dialogs.confirmCounterRebuildOk'),
        cancelLabel: t('buttons.cancel'),

      },
    )
  } catch {
    return
  }

  rebuildingKey.value = counter.key
  const projectId = props.projectId
  try {
    const response = await rebuildCounter(counter.key, { projectId })
    if (props.projectId !== projectId) return
    toast.success(t('messages.counterRebuilt', { value: response.data.data.value }))
    await load()
  } catch (error) {
    toast.error(getApiErrorMessage(error, t('errors.counterRebuildFailed')))
  } finally {
    rebuildingKey.value = ''
  }
}

watch(() => props.projectId, () => {
  dialogVisible.value = false
  void load()
}, { immediate: true })

watch(() => props.refreshToken, () => {
  void load()
})
</script>

<style scoped>
.counter-widget {
  min-width: 0;
}

.widget-header {
  min-height: 32px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-weight: 600;
}

.counter-offset {
  display: block;
  margin-top: 5px;
  color: var(--muted-foreground);
  font-size: 12px;
}

.form-section-heading {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 14px;
}

.form-section-heading strong {
  color: var(--foreground);
  font-size: 15px;
}

.form-section-heading span,
.field-help {
  color: var(--muted-foreground);
  font-size: 12px;
}

.form-section-heading.with-divider {
  margin-top: 6px;
  padding-top: 18px;
  border-top: 1px solid var(--border);
}

.counter-policy-card {
  margin: 18px 0;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--muted);
}

.history-mode-group {
  display: flex;
}

.history-mode-group :deep(label) {
  flex: 1;
}

.history-mode-group :deep([data-slot=radio-group-item]) {
  width: 100%;
}

.field-help {
  margin-left: 12px;
  line-height: 1.5;
}

.manual-value-field {
  margin-top: 18px;
  padding: 16px;
  border-radius: 10px;
  background: var(--muted);
}

.counter-clause-list {
  display: grid;
  gap: 12px;
  margin-bottom: 12px;
}

.counter-clause {
  padding: 12px 14px 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--muted);
}

.counter-clause-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
</style>
