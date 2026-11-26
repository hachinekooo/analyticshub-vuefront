<template>
  <div class="admin-container">
    <PageHeader :title="t('dashboard.title')">
      <template #actions>
        <Button type="button" @click="showAddDialog"><Plus aria-hidden="true" />{{ t('buttons.addProject') }}</Button>
      </template>
    </PageHeader>

    <div class="content-card">
      <div v-if="loading" class="loading-state">
        <span class="is-loading" data-slot="icon"><Loading /></span>
      </div>

      <div v-else class="project-grid">
        <Card
          v-for="project in projects"
          :key="project.id"
          class="project-card"
        >
          <div class="project-header">
            <div class="project-info">
              <h3>{{ project.projectName }}</h3>
              <p class="break-all">{{ project.projectId }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="project.isActive ? 'secondary' : 'outline'">
                {{ project.isActive ? t('status.active') : t('status.inactive') }}
              </Badge>
              <Badge class="template-tag" variant="outline">
                {{ t(`projectTemplates.${project.analysisTemplate}`) }}
              </Badge>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button v-if="project.isActive" type="button" size="sm" @click="openProjectMetrics(project)">
              {{ t('dashboard.viewMetrics') }} <ArrowRight aria-hidden="true" />
            </Button>
            <span v-else class="text-sm text-muted-foreground">{{ t('dashboard.inactiveHint') }}</span>
          </div>
          <details class="min-w-0">
            <summary class="cursor-pointer text-sm font-medium text-muted-foreground">{{ t('dashboard.projectSettings') }}</summary>
            <dl class="mt-3 text-sm" data-slot="description-list">
              <div data-slot="description-item"><dt>{{ t('dashboard.labels.db') }}</dt><dd>{{ project.dbName }}</dd></div>
              <div data-slot="description-item"><dt>{{ t('dashboard.labels.schema') }}</dt><dd>{{ project.dbSchema }}</dd></div>
              <div data-slot="description-item"><dt>{{ t('dashboard.labels.prefix') }}</dt><dd>{{ project.tablePrefix || '—' }}</dd></div>
            </dl>
            <div v-if="project.health" class="health-status">
            <span class="health-badge" :class="project.health.connected ? 'success' : 'error'">
              <span v-if="project.health.connected" data-slot="icon"><Check /></span>
              <span v-else data-slot="icon"><Close /></span>
              {{ t('status.connection') }}
            </span>
            <span class="health-badge" :class="project.health.tables?.devices ? 'success' : 'warning'">
              {{ project.health.tables?.devices ? '✓' : '✗' }} {{ t('status.devices') }}
            </span>
            <span class="health-badge" :class="project.health.tables?.events ? 'success' : 'warning'">
              {{ project.health.tables?.events ? '✓' : '✗' }} {{ t('status.events') }}
            </span>
            <span class="health-badge" :class="project.health.tables?.sessions ? 'success' : 'warning'">
              {{ project.health.tables?.sessions ? '✓' : '✗' }} {{ t('status.sessions') }}
            </span>
            <span class="health-badge" :class="project.health.tables?.traffic_metrics ? 'success' : 'warning'">
              {{ project.health.tables?.traffic_metrics ? '✓' : '✗' }} {{ t('status.traffic') }}
            </span>
            <span
              v-if="project.health.connected"
              class="health-badge"
              :class="project.health.schemaCurrent ? 'success' : 'warning'"
              :title="project.health.historyTable || undefined"
            >
              {{ t('dashboard.labels.schema') }}:
              {{ project.health.schemaVersion ? `v${project.health.schemaVersion}` : '-' }}
              <template v-if="project.health.pendingMigrations > 0">
                (+{{ project.health.pendingMigrations }})
              </template>
            </span>
          </div>

          <div class="action-buttons" @click.stop>
            <Button @click="handleCheckHealth(project)" :aria-busy="project.healthLoading" :disabled="Boolean(project.healthLoading)" type="button" variant="outline" size="sm">
              <span data-slot="icon"><View /></span> {{ t('buttons.checkStatus') }}
            </Button>
            <Button @click="handleInitDatabase(project)" v-if="project.health?.connected && !project.health.schemaCurrent" type="button" variant="outline" size="sm">
              <span data-slot="icon"><CirclePlus /></span> {{ t('buttons.initTables') }}
            </Button>
            <Button @click="handleEditProject(project)" type="button" variant="outline" size="sm">
              <span data-slot="icon"><Edit /></span> {{ t('buttons.edit') }}
            </Button>
            <Button @click="handleDeleteProject(project)" v-if="project.projectId !== 'analytics-system'" type="button" variant="destructive" size="sm">
              <span data-slot="icon"><Delete /></span> {{ t('buttons.delete') }}
            </Button>
          </div>
          </details>
        </Card>
      </div>
    </div>

    <ProjectFormDialog
      v-model="dialogVisible"
      :project="editingProject"
      :saving="saving"
      @submit="saveProject"
    />
  </div>
</template>

<script setup lang="ts">
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { confirmAction, DecisionCancelled } from '@/components/decision'
import PageHeader from '@/components/PageHeader.vue'
import ProjectFormDialog from '@/components/projects/ProjectFormDialog.vue'
import { useI18n } from '@/i18n'
import { useProjectContextStore } from '@/stores/projectContext'
import { getApiErrorMessage as getErrorMessage } from '@/utils/apiError'
import { projectRoute } from '@/utils/projectRoutes'
import { 
  createProject, 
  updateProject, 
  deleteProject, 
  checkProjectHealth, 
  initProjectDatabase,
  type Project 
} from '@/api/admin'

const projects = ref<Project[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const saving = ref(false)
const editingProject = ref<Project | null>(null)

const router = useRouter()
const projectContext = useProjectContextStore()
const { t } = useI18n()

const openProjectMetrics = (project: Project) => {
  if (!project.isActive) return
  router.push(projectRoute(project.projectId))
}

const loadProjects = async () => {
  loading.value = true
  try {
    await projectContext.ensureLoaded()
    projects.value = projectContext.projects.map((project) => ({
      ...project,
      health: null,
      healthLoading: false,
    }))
    // Trigger health checks after list load to avoid blocking initial render.
    projects.value.forEach(p => handleCheckHealth(p))
  } catch (error) {
    toast.error(getErrorMessage(error, t('messages.loadProjectsFailed')))
  } finally {
    loading.value = false
  }
}

const handleCheckHealth = async (project: Project) => {
  project.healthLoading = true
  try {
    const res = await checkProjectHealth(project.id)
    project.health = res.data.data
  } catch {
    // Fallback state keeps UI consistent when the health endpoint fails.
    project.health = { 
      connected: false, 
      tables: {},
      allTablesExist: false,
      schemaCurrent: false,
      migrationHistoryValid: false,
      schemaVersion: null,
      pendingMigrations: 0,
      historyTable: null,
      errorCode: null,
      error: null,
    }
  } finally {
    project.healthLoading = false
  }
}

const showAddDialog = () => {
  editingProject.value = null
  dialogVisible.value = true
}

const handleEditProject = (project: Project) => {
  editingProject.value = project
  dialogVisible.value = true
}

const saveProject = async (payload: Partial<Project>) => {
  saving.value = true
  let preferredProjectId = projectContext.selectedProjectId
  let createdProjectId = ''
  try {
    if (editingProject.value) {
      await updateProject(editingProject.value.id, payload)
      preferredProjectId = editingProject.value.projectId
      toast.success(t('messages.projectUpdated'))
    } else {
      const response = await createProject(payload)
      createdProjectId = response.data.data.projectId
      preferredProjectId = createdProjectId
      toast.success(t('messages.projectCreated'))
    }
    dialogVisible.value = false
  } catch (error) {
    toast.error(getErrorMessage(error, t('messages.saveProjectFailed')))
    saving.value = false
    return
  }
  try {
    await projectContext.reload(preferredProjectId)
    await loadProjects()
    if (createdProjectId) await router.push(projectRoute(createdProjectId))
  } catch (error) {
    toast.error(getErrorMessage(error, t('messages.loadProjectsFailed')))
  } finally {
    saving.value = false
  }
}

const handleInitDatabase = async (project: Project) => {
  try {
    await confirmAction(
      t('dialogs.confirmInitMessage', { name: project.projectName }),
      t('dialogs.confirmInitTitle'),
      { actionLabel: t('dialogs.confirmInitOk'), cancelLabel: t('buttons.cancel') }
    )
    
    const res = await initProjectDatabase(project.id)
    toast.success(res.data.data.message || t('messages.initSuccess'))
    handleCheckHealth(project)
  } catch (error) {
      if (!(error instanceof DecisionCancelled)) {
         toast.error(getErrorMessage(error, t('messages.initFailed')))
      }
  }
}

const handleDeleteProject = async (project: Project) => {
  try {
    await confirmAction(
      t('dialogs.confirmDeleteMessage', { name: project.projectName }),
      t('dialogs.confirmDeleteTitle'),
      { actionLabel: t('dialogs.confirmDeleteOk'), cancelLabel: t('buttons.cancel') }
    )
    
    await deleteProject(project.id)
    toast.success(t('messages.projectDeleted'))
  } catch (error) {
    if (!(error instanceof DecisionCancelled)) {
        toast.error(getErrorMessage(error, t('messages.deletionFailed')))
    }
    return
  }
  try {
    await projectContext.reload(projectContext.selectedProjectId)
    await loadProjects()
  } catch (error) {
    toast.error(getErrorMessage(error, t('messages.loadProjectsFailed')))
  }
}

onMounted(() => {
  loadProjects()
})
</script>

<style scoped>
.loading-state { padding: 5rem 0; text-align: center; color: var(--muted-foreground); }
.is-loading { animation: spin 1s linear infinite; }
.project-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  align-items: start;
  gap: 1rem;
}
.project-card { min-width: 0; gap: .75rem; padding: 1rem; }
.project-header { display: grid; min-width: 0; gap: .5rem; }
.project-info h3 { margin-bottom: .25rem; font-size: 1rem; font-weight: 600; }
.project-info p { color: var(--muted-foreground); font-size: .8125rem; }
.health-status, .action-buttons { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: .75rem; }
.health-badge {
  display: inline-flex;
  align-items: center;
  gap: .25rem;
  padding: .25rem .5rem;
  border-radius: var(--radius);
  background: var(--muted);
  color: var(--muted-foreground);
  font-size: .75rem;
}
.health-badge.success { color: var(--status-success); }
.health-badge.warning { color: var(--status-warning); }
.health-badge.error { color: var(--destructive); }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .is-loading { animation: none; } }
</style>
