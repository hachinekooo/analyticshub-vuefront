<script setup lang="ts">
import ChoicePicker from '@/components/ChoicePicker.vue'

import { computed, onMounted, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterView, useRoute, useRouter } from 'vue-router'
import LanguageToggle from '@/components/LanguageToggle.vue'
import { useI18n } from '@/i18n'
import { useProjectContextStore } from '@/stores/projectContext'
import { getApiErrorMessage as getErrorMessage } from '@/utils/apiError'
import {
  projectIdFromParam,
  projectRoute,
  type ProjectSection,
} from '@/utils/projectRoutes'
import { toast } from 'vue-sonner'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const projectContext = useProjectContextStore()
const { activeProjects, loading, selectedProject, selectedProjectId } = storeToRefs(projectContext)

const projectScoped = computed(() => Boolean(route.meta.projectScoped))
const routeProjectId = computed(() => projectIdFromParam(route.params.projectId))
const activeSection = computed<ProjectSection>(() => {
  const section = route.meta.projectSection
  return section === 'semantics' || section === 'analysis-config' || section === 'counters' || section === 'privacy'
    ? section
    : 'dashboard'
})
const projectNavigation = computed(() => [
  { section: 'dashboard' as const, label: t('nav.metrics') },
  { section: 'semantics' as const, label: t('nav.semantics') },
  { section: 'analysis-config' as const, label: t('nav.analysisConfig') },
  { section: 'counters' as const, label: t('nav.counters') },
  { section: 'privacy' as const, label: t('nav.privacyRequests') },
])

const openProjects = () => router.push({ name: 'home' })

const openProjectSection = (section: ProjectSection) => {
  if (!selectedProjectId.value) return
  router.push(projectRoute(selectedProjectId.value, section))
}

const changeProject = (projectId: string) => {
  projectContext.selectProject(projectId)
  if (selectedProjectId.value) {
    router.push(projectRoute(selectedProjectId.value, activeSection.value))
  }
}

watch(routeProjectId, (projectId) => {
  if (projectId) projectContext.selectProject(projectId)
})

onMounted(async () => {
  try {
    await projectContext.ensureLoaded(routeProjectId.value)
    if (projectScoped.value && !selectedProject.value) {
      await router.replace({ name: 'home' })
    }
  } catch (error) {
    toast.error(getErrorMessage(error, t('messages.loadProjectsFailed')))
  }
})
</script>

<template>
  <div class="admin-shell">
    <header class="shell-header">
      <div class="project-anchor">
        <button
          type="button"
          class="home-button"
          :aria-label="t('nav.projects')"
          :title="t('nav.projects')"
          @click="openProjects"
        >
          <span data-slot="icon"><FolderOpened /></span>
        </button>

        <div v-if="projectScoped" class="project-switcher">
          <ChoicePicker :model-value="selectedProjectId" :placeholder="t('filters.selectProject')" @update:model-value="changeProject" :aria-busy="loading" :options="[...(activeProjects).map(project => ({ value: project.projectId, label: `${project.projectName} · ${project.projectId}` }))]" />
        </div>
        <button v-else type="button" class="projects-label" @click="openProjects">
          {{ t('nav.projects') }}
        </button>
      </div>

      <nav v-if="projectScoped" class="project-nav" :aria-label="t('shell.projectWorkspace')">
        <button
          v-for="item in projectNavigation"
          :key="item.section"
          type="button"
          :class="{ 'is-active': activeSection === item.section }"
          @click="openProjectSection(item.section)"
        >
          {{ item.label }}
        </button>
      </nav>
      <div v-else class="project-nav-placeholder" />

      <div class="header-actions">
        <LanguageToggle />
      </div>
    </header>

    <main class="shell-content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.admin-shell { min-height: 100vh; background: var(--background); }
.shell-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: grid;
  grid-template-columns: minmax(230px, 0.8fr) minmax(420px, 2fr) minmax(80px, 0.8fr);
  align-items: center;
  min-height: 58px;
  padding: 0 max(24px, calc((100vw - 1500px) / 2));
  color: var(--foreground);
  background: color-mix(in oklch, var(--background) 94%, transparent);
  border-bottom: 1px solid var(--border);
  backdrop-filter: saturate(180%) blur(20px);
}
.project-anchor { display: flex; align-items: center; min-width: 0; gap: 8px; }
.home-button,
.projects-label,
.project-nav button {
  min-height: 36px;
  color: #515154;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.home-button {
  display: grid;
  flex: 0 0 36px;
  place-items: center;
  width: 36px;
  padding: 0;
  border-radius: 9px;
  font-size: 18px;
}
.home-button:hover,
.projects-label:hover { color: #0066cc; background: #edf5fc; }
.projects-label { padding: 0 10px; border-radius: 8px; font-weight: 600; }
.project-switcher { width: min(280px, 24vw); min-width: 0; }
.project-option { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.project-option code { color: var(--muted-foreground); font-size: 11px; }
.project-nav { display: flex; align-self: stretch; justify-content: center; min-width: 0; overflow-x: auto; }
.project-nav button {
  flex: 0 0 auto;
  min-width: 82px;
  padding: 0 14px;
  border-bottom: 2px solid transparent;
  font-size: 13px;
  white-space: nowrap;
}
.project-nav button:hover { color: var(--foreground); background: var(--accent); }
.project-nav button.is-active { color: var(--foreground); border-bottom-color: var(--primary); font-weight: 600; }
.header-actions { display: flex; justify-content: flex-end; }
.shell-content { width: 100%; max-width: 1500px; margin-inline: auto; min-width: 0; padding: 24px 32px 48px; }

@media (max-width: 900px) {
  .shell-header {
    grid-template-columns: minmax(0,1fr) auto;
    min-height: 58px;
    padding: 0 16px;
  }
  .project-nav {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-content: flex-start;
    height: 44px;
    margin: 0 -16px;
    border-top: 1px solid rgba(0, 0, 0, 0.06);
  }
  .project-nav-placeholder { display: none; }
  .project-switcher { width: min(260px, 54vw); }
  .shell-content { padding: 22px 16px 48px; }
}
@media (max-width: 500px) {
  .project-nav button { flex: 1 0 auto; min-width: 0; padding-inline: 10px; }
}
</style>
