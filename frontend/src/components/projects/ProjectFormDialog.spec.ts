import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import ProjectFormDialog from './ProjectFormDialog.vue'
import { setLocale } from '@/i18n'
import type { Project } from '@/api/admin'

const project: Project = {
  id: 7,
  projectId: 'sample_app',
  projectName: 'Sample App',
  analysisTemplate: 'app',
  dbHost: 'localhost',
  dbPort: 5432,
  dbName: 'sample',
  dbSchema: 'analytics',
  dbUser: 'sample_user',
  dbPassword: '',
  tablePrefix: 'analytics_',
  isActive: true,
}

const mountDialog = () => mount(ProjectFormDialog, {
  props: { modelValue: true, project, saving: false },
  global: {
    stubs: {
      ModalPanel: defineComponent({
        props: ['open'],
        template: '<div v-if="open"><slot/><slot name="footer"/></div>',
      }),
    },
  },
})

const clickNext = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.find('.wizard-footer button:last-child').trigger('click')

describe('ProjectFormDialog', () => {
  beforeEach(() => setLocale('zh'))

  it('presents a short three-step project setup flow', async () => {
    const wrapper = mountDialog()

    expect(wrapper.text()).toContain('基础信息')
    await clickNext(wrapper)
    expect(wrapper.text()).toContain('分析模板')
    await clickNext(wrapper)
    expect(wrapper.text()).toContain('数据库连接与确认')
  })

  it('submits the stable analysis template with the project contract', async () => {
    const wrapper = mountDialog()

    await clickNext(wrapper)
    await clickNext(wrapper)
    await clickNext(wrapper)

    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      projectId: 'sample_app',
      analysisTemplate: 'app',
      dbSchema: 'analytics',
    })
  })

  it('explains combined app and website analysis without implying data migration', async () => {
    const wrapper = mountDialog()

    await clickNext(wrapper)

    expect(wrapper.text()).toContain('APP + 官网（组合分析）')
    expect(wrapper.text()).toContain('同一个 Project 同时接收 APP 产品事件与官网访问流量')
    expect(wrapper.get('h3 button').attributes('aria-label')).toContain('模板只决定工作台可用组件和默认布局')
    expect(wrapper.text()).toContain('切换模板不会迁移或删除数据')
    expect(wrapper.text()).toContain('不会覆盖已保存布局')
  })
})
