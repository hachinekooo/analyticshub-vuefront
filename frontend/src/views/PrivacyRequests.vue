<template>
  <div class="admin-container">
    <PageHeader :title="t('privacy.title')">
      <template #actions>
        <Tooltip><TooltipTrigger as-child>
          <Button :aria-label="t('buttons.refresh')" @click="loadRequests" :aria-busy="loading" :disabled="Boolean(loading)" type="button" variant="outline" size="icon-sm">
            <span data-slot="icon"><Refresh /></span>
          </Button>
        </TooltipTrigger><TooltipContent class="max-w-xs whitespace-normal">{{ t('buttons.refresh') }}</TooltipContent></Tooltip>
      </template>
    </PageHeader>

    <div class="content-card">
      <div class="filter-bar">
        <form class="filter-form" data-layout="inline" @submit.prevent>
          <div data-slot="field"><div class="field-label">{{ t('filters.dateRange') }}</div><DateRangeField @validity-change="dateRangeValid = $event" v-model="filters.dateRange" style="width: 270px" /></div>
          <div data-slot="field"><div class="field-label">{{ t('privacy.filters.status') }}</div><ChoicePicker :label="t('privacy.filters.status')" v-model="filters.status" clearable :placeholder="t('privacy.filters.status')" style="width: 150px" :options="[...(privacyStatuses).map(status => ({ value: status, label: statusLabel(status) }))]" /></div>
          <div data-slot="field"><div class="field-label">{{ t('privacy.filters.type') }}</div><ChoicePicker :label="t('privacy.filters.type')" v-model="filters.requestType" clearable :placeholder="t('privacy.filters.type')" style="width: 130px" :options="[{ value: 'EXPORT', label: 'EXPORT' }, { value: 'DELETE', label: 'DELETE' }]" /></div>
          <div data-slot="field"><div class="field-label">{{ t('privacy.filters.processor') }}</div><ChoicePicker :label="t('privacy.filters.processor')" v-model="filters.processor" clearable :placeholder="t('privacy.filters.processor')" style="width: 150px" :options="[{ value: 'ANALYTICSHUB', label: 'ANALYTICSHUB' }, { value: 'POSTHOG', label: 'POSTHOG' }]" /></div>
          <div data-slot="field"><div class="field-label">{{ t('filters.userId') }}</div><Input :aria-label="t('filters.userId')" v-model="filters.userId" :placeholder="t('filters.userId')" style="width: 180px" /></div>
          <div data-slot="field"><div class="field-label">{{ t('privacy.filters.queue') }}</div><label class="inline-flex items-center gap-2 text-sm"><Switch v-model="filters.openOnly" :disabled="Boolean(filters.status)" /><span>{{ t('privacy.filters.openOnly') }}</span></label></div>
          <div data-slot="field"><Button @click="applyFilters" :aria-busy="loading" :disabled="loading || !dateRangeValid" type="button" variant="default" size="default">
              <span data-slot="icon"><Search /></span>
              {{ t('buttons.applyFilters') }}
            </Button></div>
        </form>
      </div>

      <DataTable class="request-table" :rows="requests.items" :column-count="10" :busy="loading">
        <template #header>
          <TableHead style="min-width: 210px">{{ t('privacy.tables.requestId') }}</TableHead>
          <TableHead style="min-width: 100px">{{ t('privacy.tables.type') }}</TableHead>
          <TableHead style="min-width: 130px">{{ t('privacy.tables.processor') }}</TableHead>
          <TableHead style="min-width: 130px">{{ t('tables.status') }}</TableHead>
          <TableHead style="min-width: 190px">{{ t('privacy.tables.nextStep') }}</TableHead>
          <TableHead style="min-width: 180px">{{ t('privacy.tables.email') }}</TableHead>
          <TableHead style="min-width: 150px">{{ t('tables.userId') }}</TableHead>
          <TableHead style="min-width: 170px">{{ t('privacy.tables.requestedAt') }}</TableHead>
          <TableHead style="min-width: 120px">{{ t('privacy.tables.operator') }}</TableHead>
          <TableHead class="table-row-actions" style="min-width: 112px">{{ t('buttons.actions') }}</TableHead>
        </template>
        <template #row="{ row }">
          <TableCell>{{ row.requestId }}</TableCell>
          <TableCell><Badge :variant="(row.requestType === 'DELETE' ? 'danger' : 'primary') === 'danger' ? 'destructive' : 'secondary'">
              {{ row.requestType }}
            </Badge></TableCell>
          <TableCell>{{ row.processor }}</TableCell>
          <TableCell><Badge :variant="(statusTagType(row.status)) === 'danger' ? 'destructive' : 'secondary'">
              {{ statusLabel(row.status) }}
            </Badge></TableCell>
          <TableCell><span class="next-step">{{ nextStepLabel(row) }}</span></TableCell>
          <TableCell>{{ row.contactEmail }}</TableCell>
          <TableCell>{{ row.userId }}</TableCell>
          <TableCell>{{ formatDateTime(row.requestedAt) }}</TableCell>
          <TableCell>{{ row.operator }}</TableCell>
          <TableCell class="table-row-actions"><div class="row-actions max-w-36">
              <Button @click="openDetail(row)" type="button" variant="outline" size="sm">{{ t('privacy.actions.detail') }}</Button>
              <Button v-if="row.status === 'SUBMITTED'" @click="openStartProcessing(row)" type="button" variant="default" size="sm">
                {{ t('privacy.actions.startProcessing') }}
              </Button>
              <Button v-else-if="isExecutable(row)" @click="openExecution(row)" type="button" variant="outline" size="sm">
                {{ row.requestType === 'DELETE'
                  ? t('privacy.actions.anonymize')
                  : t('privacy.actions.export') }}
              </Button>
              <Button v-else-if="row.status === 'IN_PROGRESS'" @click="openUpdate(row)" type="button" variant="default" size="sm">
                {{ t('privacy.actions.completeProcessing') }}
              </Button>
              <Button v-if="!isFinalStatus(row.status)" @click="openUpdate(row)" type="button" variant="ghost" size="sm">
                {{ t('privacy.actions.otherActions') }}
              </Button>
              <Button v-if="isFinalStatus(row.status)" @click="openNotify(row)" type="button" variant="ghost" size="sm">
                {{ t('privacy.actions.notify') }}
              </Button>
            </div></TableCell>
        </template>
      </DataTable>

      <div class="table-footer">
        <TablePagination :disabled="loading" :total="requests.total" :page-size="filters.pageSize" :page="filters.page" :page-sizes="[20, 50, 100]" @update:page-size="handlePageSizeChange" @update:page="handlePageChange" />
      </div>
    </div>

    <ModalPanel v-model:open="detailVisible" :title="t('privacy.detailTitle')" max-width="620px" placement="side">
      <div :aria-busy="Boolean(detailLoading)" class="detail-body">
      <template v-if="selectedDetail">
        <dl data-slot="description-list">
          <div data-slot="description-item"><dt>{{ t('privacy.tables.requestId') }}</dt><dd>{{ selectedDetail.requestId }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('privacy.tables.type') }}</dt><dd>{{ selectedDetail.requestType }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('privacy.tables.processor') }}</dt><dd>{{ selectedDetail.processor }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('tables.status') }}</dt><dd>{{ statusLabel(selectedDetail.status) }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('privacy.tables.email') }}</dt><dd>{{ selectedDetail.contactEmail }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('tables.userId') }}</dt><dd>{{ selectedDetail.userId }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('tables.deviceId') }}</dt><dd>{{ selectedDetail.deviceId }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('privacy.fields.source') }}</dt><dd>{{ selectedDetail.source }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('privacy.fields.note') }}</dt><dd>{{ selectedDetail.requesterNote || '-' }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('privacy.tables.operator') }}</dt><dd>{{ selectedDetail.operator || '-' }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('privacy.fields.operatorNote') }}</dt><dd>{{ selectedDetail.operatorNote || '-' }}</dd></div>
        </dl>

        <h3 class="detail-section-title">{{ t('privacy.fields.metadata') }}</h3>
        <pre class="json-block">{{ formatJsonBlock(selectedDetail.metadata) }}</pre>

        <h3 class="detail-section-title">{{ t('privacy.fields.resultPayload') }}</h3>
        <pre class="json-block">{{ formatJsonBlock(selectedDetail.resultPayload) }}</pre>

        <h3 class="detail-section-title">{{ t('privacy.fields.activities') }}</h3>
        <ol v-if="activities.length" data-slot="timeline">
          <li v-for="activity in activities" :key="activity.activityId"><div class="text-xs text-muted-foreground">{{ formatDateTime(activity.createdAt) }}</div>
            <div class="activity-title">{{ activityLabel(activity.activityType) }}</div>
            <div v-if="activity.fromStatus || activity.toStatus" class="activity-meta">
              {{ activity.fromStatus || '-' }} → {{ activity.toStatus || '-' }}
            </div>
            <div v-if="activity.actor" class="activity-meta">
              {{ t('privacy.tables.operator') }}: {{ activity.actor }}
            </div>
          </li>
        </ol>
        <Empty v-else><EmptyDescription>{{ t('privacy.fields.noActivities') }}</EmptyDescription></Empty>
      </template>
      </div>
    </ModalPanel>

    <ModalPanel v-model:open="updateVisible" :title="updateDialogTitle" max-width="560px">
      <form data-layout="stack" @submit.prevent>
        <Alert v-if="updateMode === 'start'" class="execution-alert"><AlertTitle>{{ t('privacy.workflow.startTitle') }}</AlertTitle><AlertDescription>{{ t('privacy.workflow.startDescription') }}</AlertDescription></Alert>
        <div v-else data-slot="field"><div class="field-label">{{ t('privacy.filters.status') }}</div><ChoicePicker :label="t('privacy.filters.status')" v-model="updateForm.status" style="width: 100%" :options="[...(allowedTargetStatuses).map(status => ({ value: status, label: statusLabel(status) }))]" /></div>
        <div data-slot="field"><div class="field-label">{{ t('privacy.tables.operator') }}</div><Input :aria-label="t('privacy.tables.operator')" v-model="updateForm.operator" maxlength="64" show-word-limit /></div>
        <div data-slot="field"><div class="field-label">{{ t('privacy.fields.operatorNote') }}</div><Textarea :aria-label="t('privacy.fields.operatorNote')" v-model="updateForm.operatorNote" :rows="3" maxlength="4000" show-word-limit /></div>
        <div v-if="updateMode !== 'start'" data-slot="field"><div class="field-label">{{ t('privacy.fields.resultPayload') }}</div><Textarea :aria-label="t('privacy.fields.resultPayload')" v-model="resultPayloadText" :rows="5" :placeholder="t('privacy.placeholders.resultPayload')" /></div>
        <div data-slot="field"><label class="inline-flex items-center gap-2 text-sm"><Switch v-model="updateForm.notifyUser" /><span>{{ t('privacy.actions.notifyUser') }}</span></label></div>
        <div v-if="updateForm.notifyUser" data-slot="field"><div class="field-label">{{ t('privacy.fields.notificationMessage') }}</div><Textarea :aria-label="t('privacy.fields.notificationMessage')" v-model="updateForm.notificationMessage" :rows="3" maxlength="4000" show-word-limit /></div>
      </form>
      <template #footer>
        <Button @click="updateVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button>
        <Button @click="submitUpdate" :aria-busy="updating" :disabled="Boolean(updating)" type="button" variant="default" size="default">
          {{ updateMode === 'start' ? t('privacy.actions.startProcessing') : t('buttons.save') }}
        </Button>
      </template>
    </ModalPanel>

    <ModalPanel v-model:open="executionVisible" :title="executionDialogTitle" max-width="600px">
      <template v-if="selectedRequest">
        <Alert :variant="selectedRequest.requestType === 'DELETE' ? 'destructive' : 'default'" class="execution-alert"><AlertTitle>{{ executionAlertTitle }}</AlertTitle><AlertDescription>{{ executionAlertDescription }}</AlertDescription></Alert>
        <dl class="execution-subject" data-slot="description-list">
          <div data-slot="description-item"><dt>{{ t('privacy.tables.requestId') }}</dt><dd>
            {{ selectedRequest.requestId }}
          </dd></div>
          <div data-slot="description-item"><dt>{{ t('tables.userId') }}</dt><dd>{{ selectedRequest.userId }}</dd></div>
          <div data-slot="description-item"><dt>{{ t('tables.deviceId') }}</dt><dd>{{ selectedRequest.deviceId }}</dd></div>
        </dl>
        <form data-layout="stack" @submit.prevent>
          <div data-slot="field"><div class="field-label">{{ t('privacy.tables.operator') }}</div><Input :aria-label="t('privacy.tables.operator')" v-model="executionForm.operator" maxlength="64" show-word-limit /></div>
          <div v-if="selectedRequest.requestType === 'DELETE'" data-slot="field"><div class="field-label">{{ t('privacy.execution.confirmationLabel') }}</div><Input :aria-label="t('privacy.execution.confirmationLabel')" v-model="executionForm.confirmation" :placeholder="selectedRequest.requestId" autocomplete="off" /></div>
        </form>
      </template>
      <template #footer>
        <Button @click="executionVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button>
        <Button @click="submitExecution" :aria-busy="executing" :disabled="Boolean(executing)" type="button" :variant="selectedRequest?.requestType === 'DELETE' ? 'destructive' : 'default'" size="default">
          {{ selectedRequest?.requestType === 'DELETE'
            ? t('privacy.actions.confirmAnonymize')
            : t('privacy.actions.confirmExport') }}
        </Button>
      </template>
    </ModalPanel>

    <ModalPanel v-model:open="notifyVisible" :title="t('privacy.notifyTitle')" max-width="520px">
      <form data-layout="stack" @submit.prevent>
        <div data-slot="field"><div class="field-label">{{ t('privacy.fields.subject') }}</div><Input :aria-label="t('privacy.fields.subject')" v-model="notifyForm.subject" maxlength="120" show-word-limit /></div>
        <div data-slot="field"><div class="field-label">{{ t('privacy.fields.message') }}</div><Textarea :aria-label="t('privacy.fields.message')" v-model="notifyForm.message" :rows="5" maxlength="4000" show-word-limit /></div>
        <div data-slot="field"><div class="field-label">{{ t('privacy.tables.operator') }}</div><Input :aria-label="t('privacy.tables.operator')" v-model="notifyForm.operator" maxlength="64" show-word-limit /></div>
      </form>
      <template #footer>
        <Button @click="notifyVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button>
        <Button @click="submitNotify" :aria-busy="notifying" :disabled="Boolean(notifying)" type="button" variant="default" size="default">{{ t('privacy.actions.send') }}</Button>
      </template>
    </ModalPanel>
  </div>
</template>

<script setup lang="ts">
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import DateRangeField from '@/components/DateRangeField.vue'
import ChoicePicker from '@/components/ChoicePicker.vue'
import TablePagination from '@/components/TablePagination.vue'
import { Switch } from '@/components/ui/switch'
import ModalPanel from '@/components/ModalPanel.vue'
import { AlertTitle, AlertDescription, Alert } from '@/components/ui/alert'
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
import PageHeader from '@/components/PageHeader.vue'
import { useI18n } from '@/i18n'
import { useProjectContextStore } from '@/stores/projectContext'
import { getApiErrorMessage as getErrorMessage } from '@/utils/apiError'
import { projectIdFromParam } from '@/utils/projectRoutes'
import { isFinalPrivacyStatus, privacyPrimaryAction } from '@/utils/privacyWorkflow'
import {
  getPrivacyRequestDetail,
  getPrivacyRequestActivities,
  getPrivacyRequests,
  executePrivacyRequest,
  notifyPrivacyRequestUser,
  updatePrivacyRequest,
  type PrivacyProcessor,
  type PrivacyRequestDetail,
  type PrivacyRequestItem,
  type PrivacyRequestListParams,
  type PrivacyRequestsResponse,
  type PrivacyRequestStatus,
  type PrivacyRequestType,
  type WorkOrderActivity,
} from '@/api/privacy'

const { t } = useI18n()
const route = useRoute()
const projectContext = useProjectContextStore()
const { selectedProjectId: contextProjectId } = storeToRefs(projectContext)
const routeProjectId = computed(() => projectIdFromParam(route.params.projectId))

const privacyStatuses: PrivacyRequestStatus[] = ['SUBMITTED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'CANCELLED']
const loading = ref(false)
const updating = ref(false)
const notifying = ref(false)
const executing = ref(false)
const selectedRequest = ref<PrivacyRequestItem | null>(null)
const selectedProjectId = ref('')
const selectedDetail = ref<PrivacyRequestDetail | null>(null)
const activities = ref<WorkOrderActivity[]>([])
const detailVisible = ref(false)
const detailLoading = ref(false)
const updateVisible = ref(false)
const notifyVisible = ref(false)
const executionVisible = ref(false)
const updateMode = ref<'start' | 'manage'>('manage')
const resultPayloadText = ref('')
let requestGeneration = 0

const requests = reactive<PrivacyRequestsResponse>({
  projectId: '',
  rangeStart: '',
  rangeEnd: '',
  page: 1,
  pageSize: 20,
  total: 0,
  items: [],
})

const dateRangeValid = ref(true)
const filters = reactive({
  projectId: '',
  dateRange: null as string[] | null,
  page: 1,
  pageSize: 20,
  status: '' as '' | PrivacyRequestStatus,
  requestType: '' as '' | PrivacyRequestType,
  processor: '' as '' | PrivacyProcessor,
  userId: '',
  openOnly: true,
})

const updateForm = reactive({
  status: 'IN_PROGRESS' as PrivacyRequestStatus,
  operator: '',
  operatorNote: '',
  notifyUser: false,
  notificationMessage: '',
})

const notifyForm = reactive({
  subject: '',
  message: '',
  operator: '',
})

const executionForm = reactive({
  operator: '',
  confirmation: '',
})

const isFinalStatus = isFinalPrivacyStatus

const isExecutable = (request: PrivacyRequestItem) =>
  privacyPrimaryAction(request) === 'ANONYMIZE'
  || privacyPrimaryAction(request) === 'EXPORT'

const allowedTargetStatuses = computed<PrivacyRequestStatus[]>(() => {
  const current = selectedRequest.value?.status
  const requiresDataExecution = selectedRequest.value?.processor === 'ANALYTICSHUB'
  if (current === 'SUBMITTED') {
    return requiresDataExecution
      ? ['IN_PROGRESS', 'REJECTED', 'CANCELLED']
      : ['IN_PROGRESS', 'COMPLETED', 'REJECTED', 'CANCELLED']
  }
  if (current === 'IN_PROGRESS') {
    return requiresDataExecution
      ? ['REJECTED', 'CANCELLED']
      : ['COMPLETED', 'REJECTED', 'CANCELLED']
  }
  return current ? [current] : []
})

const executionDialogTitle = computed(() => selectedRequest.value?.requestType === 'DELETE'
  ? t('privacy.execution.anonymizeTitle')
  : t('privacy.execution.exportTitle'))

const executionAlertTitle = computed(() => selectedRequest.value?.requestType === 'DELETE'
  ? t('privacy.execution.anonymizeAlertTitle')
  : t('privacy.execution.exportAlertTitle'))

const executionAlertDescription = computed(() => selectedRequest.value?.requestType === 'DELETE'
  ? t('privacy.execution.anonymizeDescription')
  : t('privacy.execution.exportDescription'))

const updateDialogTitle = computed(() => updateMode.value === 'start'
  ? t('privacy.actions.startProcessing')
  : t('privacy.processTitle'))

const cleanParams = <T extends Record<string, unknown>>(params: T): T => {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null),
  ) as T
}

const rangeParams = () => {
  if (Array.isArray(filters.dateRange) && filters.dateRange.length === 2) {
    return { from: filters.dateRange[0], to: filters.dateRange[1] }
  }
  return {}
}

const clearRequestContext = () => {
  Object.assign(requests, {
    projectId: filters.projectId,
    rangeStart: null,
    rangeEnd: null,
    page: 1,
    pageSize: filters.pageSize,
    total: 0,
    items: [],
  })
  selectedRequest.value = null
  selectedProjectId.value = ''
  selectedDetail.value = null
  activities.value = []
  detailVisible.value = false
  updateVisible.value = false
  notifyVisible.value = false
  executionVisible.value = false
  loading.value = false
  detailLoading.value = false
  updating.value = false
  notifying.value = false
  executing.value = false
}

const handleProjectChange = async () => {
  requestGeneration += 1
  filters.page = 1
  clearRequestContext()
  if (filters.projectId) await loadRequests()
}

const loadRequests = async () => {
  if (!filters.projectId) {
    toast.warning(t('errors.selectProject'))
    return
  }

  const projectId = filters.projectId
  const generation = ++requestGeneration
  loading.value = true
  try {
    const params: PrivacyRequestListParams = cleanParams({
      projectId,
      page: filters.page,
      pageSize: filters.pageSize,
      userId: filters.userId,
      openOnly: filters.openOnly,
      ...rangeParams(),
    })
    if (filters.status) params.status = filters.status
    if (filters.requestType) params.requestType = filters.requestType
    if (filters.processor) params.processor = filters.processor

    const res = await getPrivacyRequests(params)
    if (generation !== requestGeneration || filters.projectId !== projectId) return
    Object.assign(requests, res.data.data)
  } catch (error) {
    if (generation === requestGeneration && filters.projectId === projectId) {
      toast.error(getErrorMessage(error, t('privacy.errors.loadFailed')))
    }
  } finally {
    if (generation === requestGeneration && filters.projectId === projectId) loading.value = false
  }
}

const applyFilters = () => {
  filters.page = 1
  loadRequests()
}

const openDetail = async (row: PrivacyRequestItem) => {
  const projectId = requests.projectId || filters.projectId
  selectedRequest.value = row
  selectedProjectId.value = projectId
  selectedDetail.value = null
  activities.value = []
  detailVisible.value = true
  detailLoading.value = true
  try {
    const [detailResponse, activityResponse] = await Promise.all([
      getPrivacyRequestDetail(projectId, row.requestId),
      getPrivacyRequestActivities(projectId, row.requestId),
    ])
    if (selectedProjectId.value !== projectId
      || selectedRequest.value?.requestId !== row.requestId) return
    selectedDetail.value = detailResponse.data.data
    activities.value = activityResponse.data.data
  } catch (error) {
    if (selectedProjectId.value === projectId) {
      toast.error(getErrorMessage(error, t('privacy.errors.detailFailed')))
    }
  } finally {
    if (selectedProjectId.value === projectId) detailLoading.value = false
  }
}

const openUpdate = async (row: PrivacyRequestItem) => {
  if (isFinalStatus(row.status)) return
  updateMode.value = 'manage'
  selectedRequest.value = row
  selectedProjectId.value = requests.projectId || filters.projectId
  updateForm.status = row.status === 'SUBMITTED' ? 'IN_PROGRESS' : row.status
  updateForm.operator = row.operator || ''
  updateForm.operatorNote = ''
  updateForm.notifyUser = false
  updateForm.notificationMessage = ''
  resultPayloadText.value = ''
  updateVisible.value = true
}

const openStartProcessing = (row: PrivacyRequestItem) => {
  if (row.status !== 'SUBMITTED') return
  updateMode.value = 'start'
  selectedRequest.value = row
  selectedProjectId.value = requests.projectId || filters.projectId
  updateForm.status = 'IN_PROGRESS'
  updateForm.operator = row.operator || ''
  updateForm.operatorNote = ''
  updateForm.notifyUser = false
  updateForm.notificationMessage = ''
  resultPayloadText.value = ''
  updateVisible.value = true
}

const openNotify = (row: PrivacyRequestItem) => {
  selectedRequest.value = row
  selectedProjectId.value = requests.projectId || filters.projectId
  notifyForm.subject = `Privacy request update: ${row.requestId}`
  notifyForm.message = ''
  notifyForm.operator = row.operator || ''
  notifyVisible.value = true
}

const openExecution = (row: PrivacyRequestItem) => {
  if (!isExecutable(row)) return
  selectedRequest.value = row
  selectedProjectId.value = requests.projectId || filters.projectId
  executionForm.operator = row.operator || ''
  executionForm.confirmation = ''
  executionVisible.value = true
}

const downloadExport = (data: Record<string, unknown>, fileName: string) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

const submitExecution = async () => {
  if (!selectedRequest.value) return
  const projectId = selectedProjectId.value
  const workOrder = selectedRequest.value
  if (!projectId || !executionForm.operator.trim()) {
    toast.warning(t('privacy.errors.operatorRequired'))
    return
  }
  if (workOrder.requestType === 'DELETE'
    && executionForm.confirmation.trim() !== workOrder.requestId) {
    toast.warning(t('privacy.errors.confirmationMismatch'))
    return
  }

  executing.value = true
  try {
    const response = await executePrivacyRequest(projectId, workOrder.requestId, {
      version: workOrder.version,
      operator: executionForm.operator.trim(),
      confirmation: workOrder.requestType === 'DELETE'
        ? executionForm.confirmation.trim()
        : undefined,
    })
    if (selectedProjectId.value !== projectId || filters.projectId !== projectId) return
    const result = response.data.data
    if (result.exportData && result.downloadFileName) {
      downloadExport(result.exportData, result.downloadFileName)
      toast.success(t('privacy.messages.exported'))
    } else {
      toast.success(t('privacy.messages.anonymized'))
    }
    executionVisible.value = false
    await loadRequests()
  } catch (error) {
    toast.error(getErrorMessage(error, t('privacy.errors.executionFailed')))
  } finally {
    executing.value = false
  }
}

const parseResultPayload = () => {
  const text = resultPayloadText.value.trim()
  if (!text) return undefined
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    toast.error(t('privacy.errors.invalidJson'))
    throw new Error('invalid result payload json')
  }
}

const submitUpdate = async () => {
  if (!selectedRequest.value) return
  const projectId = selectedProjectId.value
  const requestId = selectedRequest.value.requestId
  if (!projectId) return
  if (updateMode.value === 'start' && !updateForm.operator.trim()) {
    toast.warning(t('privacy.errors.operatorRequired'))
    return
  }
  updating.value = true
  try {
    const resultPayload = parseResultPayload()
    await updatePrivacyRequest(projectId, requestId, cleanParams({
      version: selectedRequest.value.version,
      status: updateForm.status,
      operator: updateForm.operator,
      operatorNote: updateForm.operatorNote,
      resultPayload,
      notifyUser: updateForm.notifyUser,
      notificationMessage: updateForm.notificationMessage,
    }))
    if (selectedProjectId.value !== projectId || filters.projectId !== projectId) return
    toast.success(t('privacy.messages.updated'))
    updateVisible.value = false
    loadRequests()
  } catch (error) {
    if ((error as Error).message !== 'invalid result payload json') {
      toast.error(getErrorMessage(error, t('privacy.errors.updateFailed')))
    }
  } finally {
    updating.value = false
  }
}

const submitNotify = async () => {
  if (!selectedRequest.value) return
  const projectId = selectedProjectId.value
  const requestId = selectedRequest.value.requestId
  if (!projectId) return
  if (!notifyForm.subject.trim() || !notifyForm.message.trim()) {
    toast.warning(t('privacy.errors.notifyRequired'))
    return
  }

  notifying.value = true
  try {
    const response = await notifyPrivacyRequestUser(projectId, requestId, cleanParams({
      subject: notifyForm.subject,
      message: notifyForm.message,
      operator: notifyForm.operator,
    }))
    if (selectedProjectId.value !== projectId || filters.projectId !== projectId) return
    toast.success(t('privacy.messages.notificationQueued', {
      notificationId: response.data.data.notificationId,
    }))
    notifyVisible.value = false
    loadRequests()
  } catch (error) {
    toast.error(getErrorMessage(error, t('privacy.errors.notifyFailed')))
  } finally {
    notifying.value = false
  }
}

const handlePageChange = (page: number) => {
  filters.page = page
  loadRequests()
}

const handlePageSizeChange = (pageSize: number) => {
  filters.pageSize = pageSize
  filters.page = 1
  loadRequests()
}

const statusTagType = (status: PrivacyRequestStatus) => {
  if (status === 'COMPLETED') return 'success'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'danger'
  if (status === 'IN_PROGRESS') return 'warning'
  return 'info'
}

const statusLabel = (status: PrivacyRequestStatus) => t(`privacy.status.${status}`)

const nextStepLabel = (request: PrivacyRequestItem) => {
  const action = privacyPrimaryAction(request)
  if (action === 'START') return t('privacy.workflow.nextStart')
  if (action === 'ANONYMIZE') return t('privacy.workflow.nextAnonymize')
  if (action === 'EXPORT') return t('privacy.workflow.nextExport')
  if (action === 'COMPLETE') return t('privacy.workflow.nextComplete')
  return t('privacy.workflow.finished')
}

const activityLabel = (activityType: string) => {
  const key = `privacy.activities.${activityType}`
  const label = t(key)
  return label === key ? activityType : label
}

const formatDateTime = (value?: string | null) => {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

const formatJsonBlock = (value: unknown) => {
  if (!value) return '-'
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

watch(routeProjectId, async (projectId) => {
  if (!projectId || projectId === filters.projectId) return
  projectContext.selectProject(projectId)
  filters.projectId = projectId
  await handleProjectChange()
})

onMounted(async () => {
  try {
    await projectContext.ensureLoaded(routeProjectId.value)
    filters.projectId = routeProjectId.value || contextProjectId.value
    if (filters.projectId) loadRequests()
  } catch (error) {
    toast.error(getErrorMessage(error, t('messages.loadProjectsFailed')))
  }
})
</script>

<style scoped>
.admin-container {
  max-width: 1400px;
  margin: 0 auto;
  color: var(--foreground);
}

.content-card {
  background: var(--card);
  border-radius: 24px;
  padding: 24px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.04);
}

.filter-bar {
  margin-bottom: 18px;
}

.filter-form {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
}
.filter-form :deep([data-slot=field]) { margin: 0; }
.filter-form :deep(.field-label) { height: auto; padding-bottom: 6px; line-height: 1.2; }

.request-table {
  width: 100%;
}

.next-step {
  color: var(--muted-foreground);
  font-size: 13px;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.row-actions :deep([data-slot=button] + [data-slot=button]) {
  margin-left: 0;
}

.table-footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 18px;
}

.detail-body {
  padding-right: 4px;
}

.detail-section-title {
  margin: 24px 0 10px;
  font-size: 14px;
  color: var(--foreground);
}

.json-block {
  margin: 0;
  padding: 12px;
  background: var(--muted);
  border-radius: 8px;
  color: var(--foreground);
  font-size: 12px;
  line-height: 1.5;
  overflow: auto;
}

.execution-alert {
  margin-bottom: 16px;
}

.execution-subject {
  margin-bottom: 18px;
}

@media (max-width: 760px) {
  .filter-form,
  .filter-form :deep([data-slot=field]),
  .filter-form :deep([data-slot=field]) { width: 100%; }
}
</style>
