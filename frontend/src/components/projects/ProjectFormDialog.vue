<script setup lang="ts">
import { AlertTitle, Alert } from '@/components/ui/alert'
import { NumberField, NumberFieldContent, NumberFieldInput } from '@/components/ui/number-field'
import { Switch } from '@/components/ui/switch'
import ModalPanel from '@/components/ModalPanel.vue'
import MetricHelpIcon from '@/components/metrics/MetricHelpIcon.vue'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { computed, reactive, ref, watch } from 'vue'
import { EyeIcon, EyeOffIcon } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { useI18n } from '@/i18n'
import type { Project, ProjectAnalysisTemplate } from '@/api/admin'

const props = defineProps<{
  modelValue: boolean
  project: Project | null
  saving: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [value: Partial<Project>]
}>()

const { t } = useI18n()
const step = ref(1)
const showPassword = ref(false)
const isEdit = computed(() => Boolean(props.project))
const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const emptyForm = (): Partial<Project> => ({
  projectId: '',
  projectName: '',
  analysisTemplate: 'app',
  dbHost: 'localhost',
  dbPort: 5432,
  dbName: '',
  dbSchema: 'analytics',
  dbUser: '',
  dbPassword: '',
  tablePrefix: 'analytics_',
  isActive: true,
})

const form = reactive<Partial<Project>>(emptyForm())
const templates: Array<{
  value: ProjectAnalysisTemplate
  titleKey: string
  descriptionKey: string
}> = [
  { value: 'app', titleKey: 'projectTemplates.app', descriptionKey: 'projectTemplates.appDescription' },
  { value: 'website', titleKey: 'projectTemplates.website', descriptionKey: 'projectTemplates.websiteDescription' },
  { value: 'webapp', titleKey: 'projectTemplates.webapp', descriptionKey: 'projectTemplates.webappDescription' },
  { value: 'blank', titleKey: 'projectTemplates.blank', descriptionKey: 'projectTemplates.blankDescription' },
]

const reset = () => {
  showPassword.value = false
  Object.assign(form, emptyForm(), props.project ? { ...props.project, dbPassword: '' } : {})
  step.value = 1
}

watch(() => props.modelValue, (open) => {
  if (open) reset()
}, { immediate: true })

const validateStep = () => {
  if (step.value === 1 && (!form.projectId?.trim() || !form.projectName?.trim())) {
    toast.warning(t('projectWizard.errors.basicRequired'))
    return false
  }
  if (step.value === 2 && !form.analysisTemplate) {
    toast.warning(t('projectWizard.errors.templateRequired'))
    return false
  }
  if (step.value === 3 && (!form.dbHost?.trim() || !form.dbName?.trim() || !form.dbUser?.trim())) {
    toast.warning(t('projectWizard.errors.databaseRequired'))
    return false
  }
  return true
}

const next = () => {
  if (!validateStep()) return
  if (step.value < 3) {
    step.value += 1
    return
  }
  emit('submit', { ...form })
}

const back = () => {
  if (step.value > 1) {
    step.value -= 1
  } else {
    visible.value = false
  }
}
</script>

<template>
  <ModalPanel v-model:open="visible" :title="isEdit ? t('dialogs.editProject') : t('dialogs.addProject')" max-width="680px" :dismiss-outside="false">
    <div class="wizard-progress" aria-label="Project setup progress">
      <div v-for="index in 3" :key="index" :class="{ active: index === step, done: index < step }">
        <span>{{ index }}</span>
        {{ t(`projectWizard.steps.${index}`) }}
      </div>
    </div>

    <form class="project-form" data-layout="stack" @submit.prevent>
      <section v-if="step === 1">
        <h3>{{ t('projectWizard.basicTitle') }}</h3>
        <div data-slot="field-grid">
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('form.projectName') }}</div><Input :aria-label="t('form.projectName')" v-model="form.projectName" :placeholder="t('form.placeholders.projectName')" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label inline-flex items-center gap-2">{{ t('form.projectId') }}<MetricHelpIcon :content="t('projectWizard.basicDescription')" /></div><Input :aria-label="t('form.projectId')" v-model="form.projectId" :disabled="isEdit" :placeholder="t('form.placeholders.projectId')" /></div>
          </div>
        </div>
      </section>

      <section v-else-if="step === 2">
        <h3 class="inline-flex items-center gap-2">{{ t('projectWizard.templateTitle') }}<MetricHelpIcon :content="t('projectWizard.templateDescription')" /></h3>
        <Alert class="template-guidance"><AlertTitle>{{ t(isEdit ? 'projectWizard.templateEditHint' : 'projectWizard.templateCreateHint') }}</AlertTitle></Alert>
        <div class="template-grid">
          <button
            v-for="template in templates"
            :key="template.value"
            type="button"
            :class="{ selected: form.analysisTemplate === template.value }"
            :aria-pressed="form.analysisTemplate === template.value"
            @click="form.analysisTemplate = template.value"
          >
            <strong>{{ t(template.titleKey) }}</strong>
            <span>{{ t(template.descriptionKey) }}</span>
          </button>
        </div>
      </section>

      <section v-else>
        <h3 class="inline-flex items-center gap-2">{{ t('projectWizard.databaseTitle') }}<MetricHelpIcon :content="t('projectWizard.databaseDescription')" /></h3>
        <div class="creation-summary">
          <span>{{ form.projectName }}</span>
          <code>{{ form.projectId }}</code>
          <span>{{ t(`projectTemplates.${form.analysisTemplate}`) }}</span>
        </div>
        <div data-slot="field-grid">
          <div data-slot="field-column" style="--field-span:16">
            <div data-slot="field"><div class="field-label">{{ t('form.dbHost') }}</div><Input :aria-label="t('form.dbHost')" v-model="form.dbHost" :placeholder="t('form.placeholders.dbHost')" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:8">
            <div data-slot="field"><div class="field-label">{{ t('form.port') }}</div><NumberField v-model="form.dbPort" :min="1" :max="65535" style="width: 100%"><NumberFieldContent><NumberFieldInput :aria-label="t('form.port')" /></NumberFieldContent></NumberField></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('form.dbName') }}</div><Input :aria-label="t('form.dbName')" v-model="form.dbName" :placeholder="t('form.placeholders.dbName')" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('form.dbSchema') }}</div><Input :aria-label="t('form.dbSchema')" v-model="form.dbSchema" :placeholder="t('form.placeholders.dbSchema')" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('form.username') }}</div><Input :aria-label="t('form.username')" v-model="form.dbUser" :placeholder="t('form.placeholders.username')" /></div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field">
              <label for="connection-password" class="field-label">{{ t('form.password') }}</label>
              <div class="flex gap-2">
                <Input id="connection-password" v-model="form.dbPassword" :type="showPassword ? 'text' : 'password'" :placeholder="isEdit ? t('form.placeholders.passwordEdit') : t('form.placeholders.password')" />
                <Button type="button" variant="outline" size="icon" :aria-label="t(showPassword ? 'buttons.hidePassword' : 'buttons.showPassword')" :aria-pressed="showPassword" @click="showPassword = !showPassword">
                  <EyeOffIcon v-if="showPassword" aria-hidden="true" />
                  <EyeIcon v-else aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>
          <div data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('form.tablePrefix') }}</div><Input :aria-label="t('form.tablePrefix')" v-model="form.tablePrefix" :placeholder="t('form.placeholders.tablePrefix')" /></div>
          </div>
          <div v-if="isEdit" data-slot="field-column" style="--field-span:12">
            <div data-slot="field"><div class="field-label">{{ t('form.status') }}</div><label class="inline-flex items-center gap-2 text-sm"><Switch v-model="form.isActive" /><span>{{ t('status.active') }}</span></label></div>
          </div>
        </div>
      </section>
    </form>

    <template #footer>
      <div class="wizard-footer">
        <Button @click="back" type="button" variant="outline" size="default">
          {{ step === 1 ? t('buttons.cancel') : t('projectWizard.previous') }}
        </Button>
        <Button @click="next" :aria-busy="saving" :disabled="Boolean(saving)" type="button" variant="default" size="default">
          {{ step === 3 ? t('buttons.save') : t('projectWizard.next') }}
        </Button>
      </div>
    </template>
  </ModalPanel>
</template>

<style scoped>
.wizard-progress { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 24px; }
.wizard-progress div { padding-top: 10px; color: var(--muted-foreground); border-top: 3px solid #d8d8dc; font-size: 12px; }
.wizard-progress div.active { color: #0066cc; border-color: #0071e3; font-weight: 600; }
.wizard-progress div.done { color: #397549; border-color: #72b883; }
.wizard-progress span { margin-right: 4px; }
.project-form section { min-height: 310px; }
.project-form h3 { margin: 0 0 6px; font-size: 19px; }
.project-form section > p { margin: 0 0 20px; color: var(--muted-foreground); font-size: 13px; line-height: 1.5; }
.template-guidance { margin: -6px 0 16px; }
.template-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.template-grid button { min-height: 126px; padding: 16px; text-align: left; border: 1px solid #d2d2d7; border-radius: 12px; background: var(--muted); cursor: pointer; }
.template-grid button:hover { border-color: #8fc7ff; }
.template-grid button.selected { border-color: #0071e3; background: #f5faff; box-shadow: 0 0 0 2px rgba(0, 113, 227, 0.12); }
.template-grid strong,
.template-grid span { display: block; }
.template-grid strong { margin-bottom: 7px; color: var(--foreground); }
.template-grid span { color: var(--muted-foreground); font-size: 12px; line-height: 1.5; }
.creation-summary { display: flex; align-items: center; gap: 8px; margin: -4px 0 18px; padding: 10px 12px; background: var(--muted); border-radius: 9px; font-size: 12px; }
.creation-summary code { color: var(--muted-foreground); }
.wizard-footer { display: flex; justify-content: space-between; }
@media (max-width: 640px) {
  .template-grid { grid-template-columns: 1fr; }
  .project-form section { min-height: 0; }
}
</style>
