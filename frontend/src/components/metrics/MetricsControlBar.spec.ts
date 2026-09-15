import { beforeEach, describe, expect, it } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import MetricsControlBar from './MetricsControlBar.vue'
import { dashboardSpacesForTemplate } from '@/features/dashboard/projectDashboardTemplate'
import { setLocale } from '@/i18n'

const mountBar = (space: 'overview' | 'details') => shallowMount(MetricsControlBar, {
  props: {
    space,
    spaces: dashboardSpacesForTemplate('app'),
    dateRange: null,
    granularity: 'day',
    userId: '',
    resolvedActorId: '',
    deviceId: '',
    refreshing: false,
    editing: false,
  },
  global: {
    stubs: {
      ElButton: true,
      ElIcon: true,
      ElForm: { template: '<form><slot /></form>' },
      ElFormItem: { props: ['label'], template: '<label>{{ label }}<slot /></label>' },
      ElDatePicker: true,
      ElSelect: true,
      ElOption: true,
      ElInput: true,
      Refresh: true,
      Setting: true,
      MetricHelpIcon: { props: ['content'], template: '<span class="topic-help">{{ content }}</span>' },
    },
  },
})

const mountDeclaredSpace = () => shallowMount(MetricsControlBar, {
  props: {
    space: 'survey-insights',
    spaces: [
      ...dashboardSpacesForTemplate('app'),
      {
        key: 'survey-insights',
        displayName: { 'zh-CN': '评分与调研', en: 'Ratings & Surveys' },
        description: 'iOS 1.1.8 起可用；发布前暂无数据属于正常情况。',
        defaultLayout: [],
        widgetTemplates: [],
        detailFilters: false,
        projectDeclared: true,
      },
    ],
    dateRange: null,
    granularity: 'day',
    userId: '',
    resolvedActorId: '',
    deviceId: '',
    refreshing: false,
    editing: false,
  },
  global: {
    stubs: {
      ElButton: true,
      ElIcon: true,
      ElForm: { template: '<form><slot /></form>' },
      ElFormItem: { props: ['label'], template: '<label>{{ label }}<slot /></label>' },
      ElDatePicker: true,
      ElSelect: true,
      ElOption: true,
      ElInput: true,
      Refresh: true,
      Setting: true,
      MetricHelpIcon: { props: ['content'], template: '<span class="topic-help">{{ content }}</span>' },
    },
  },
})

describe('MetricsControlBar', () => {
  beforeEach(() => setLocale('zh'))

  it('places data-range and detail filters in one divided section', () => {
    const wrapper = mountBar('details')

    expect(wrapper.findAll('.filter-section')).toHaveLength(1)
    expect(wrapper.find('.filter-section').classes()).toContain('combined-filters')
    expect(wrapper.find('.filter-divider').exists()).toBe(true)
    expect(wrapper.findAll('.filter-group')).toHaveLength(2)
    expect(wrapper.text()).toContain('事件归一身份')
    expect(wrapper.text()).not.toContain('官网')
    expect(wrapper.text()).not.toContain('App')
  })

  it('emits the resolved actor entered for the event journey filter', () => {
    const wrapper = mountBar('details')
    const inputs = wrapper.findAllComponents({ name: 'ElInput' })

    inputs[1]?.vm.$emit('update:modelValue', '22222222-2222-4222-8222-222222222222')

    expect(wrapper.emitted('update:resolvedActorId')).toEqual([
      ['22222222-2222-4222-8222-222222222222'],
    ])
  })

  it('keeps the normal dashboard filter section compact without a divider', () => {
    const wrapper = mountBar('overview')

    expect(wrapper.findAll('.filter-section')).toHaveLength(1)
    expect(wrapper.find('.filter-divider').exists()).toBe(false)
    expect(wrapper.findAll('.filter-group')).toHaveLength(1)
    expect(wrapper.find('.topic-tabs').exists()).toBe(true)
    expect(wrapper.find('.topic-tabs').text()).toContain('总览')
    expect(wrapper.find('.topic-note').exists()).toBe(false)
  })

  it('separates view modes from analysis topics', async () => {
    const analysis = mountDeclaredSpace()
    const details = mountBar('details')

    expect(analysis.find('.segmented-control').text()).toContain('运营分析')
    expect(analysis.find('.segmented-control').text()).toContain('数据明细')
    expect(analysis.find('.view-mode-note').exists()).toBe(false)
    expect(details.find('.view-mode-note').exists()).toBe(false)
    expect(analysis.find('.topic-tabs').text()).toContain('总览')
    expect(analysis.find('.topic-tabs').text()).toContain('评分与调研')
    expect(analysis.find('.topic-note').exists()).toBe(false)
    expect(analysis.find('.topic-help').text()).toContain('iOS 1.1.8')
    expect(details.find('.topic-tabs').exists()).toBe(false)

    await details.find('.segmented-control button').trigger('click')
    expect(details.emitted('update:mode')).toEqual([['analysis']])
  })

  it('offers layout editing in both overview and detailed-data workspaces', () => {
    expect(mountBar('overview').findAllComponents({ name: 'ElButton' })).toHaveLength(2)
    expect(mountBar('details').findAllComponents({ name: 'ElButton' })).toHaveLength(2)
  })

  it('uses the localized display name for a project-declared analytics space', () => {
    const wrapper = mountDeclaredSpace()

    expect(wrapper.find('.topic-tabs').text()).toContain('评分与调研')
    expect(wrapper.find('.filter-divider').exists()).toBe(false)
  })

  it('localizes a project-declared analytics workspace in English', () => {
    setLocale('en')
    const wrapper = mountDeclaredSpace()

    expect(wrapper.find('.topic-tabs').text()).toContain('Ratings & Surveys')
    expect(wrapper.find('.view-mode-note').exists()).toBe(false)
  })
})
