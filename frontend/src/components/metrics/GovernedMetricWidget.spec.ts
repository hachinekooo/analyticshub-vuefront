import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import GovernedMetricWidget from './GovernedMetricWidget.vue'
import { getAnalyticsMetricResult } from '@/api/semantic'
import { setLocale } from '@/i18n'

vi.mock('@/api/semantic', async importOriginal => {
  const actual = await importOriginal<typeof import('@/api/semantic')>()
  return { ...actual, getAnalyticsMetricResult: vi.fn() }
})

const response = (
  metricType: string,
  result: Record<string, unknown>,
  resultClassification = 'TRUSTED_SCHEMA',
) => ({
  data: {
    data: {
      projectId: 'demo', metricKey: 'demo.metric', metricType,
      from: '2026-08-01T00:00:00Z', to: '2026-08-31T23:59:59Z',
      resultClassification, diagnosticReason: null, result,
    },
  },
})

const mountWidget = (
  definition: Record<string, unknown> = {},
  emptyDescription?: Record<string, string>,
) => mount(GovernedMetricWidget, {
  props: {
    projectId: 'demo', metricKey: 'demo.metric', dateRange: null, refreshToken: 0,
    emptyDescription,
    definition: {
      projectId: 'demo', metricKey: 'demo.metric', metricType: 'PROPERTY_BREAKDOWN',
      displayName: { 'zh-CN': '操作偏好' }, definition, description: '直接回答用户更喜欢哪种操作',
      active: true, createdAt: '', updatedAt: '',
    },
    semanticDefinitions: [{
      projectId: 'demo', sourceKind: 'EVENT_TYPE', semanticKey: 'purchase_succeeded', origin: 'CUSTOM',
      displayName: { 'zh-CN': '完成购买' }, category: 'purchase', description: null,
      isActive: true, aliases: ['purchase_succeeded'], createdAt: '', updatedAt: '',
    }],
  },
  global: {
    directives: {
      loading: {
        mounted: (element, binding) => { element.dataset.loading = String(binding.value) },
        updated: (element, binding) => { element.dataset.loading = String(binding.value) },
      },
    },
    stubs: {
      MetricHelpIcon: { props: ['content'], template: '<i :aria-label="content" />' },
      Badge: { template: '<span class="classification"><slot /></span>' },
      Alert: true,
      Empty: { template: '<div class="metric-empty"><slot /></div>' },
      Progress: { props: ['modelValue'], template: '<i :data-percentage="modelValue" />' },
    },
  },
})

describe('GovernedMetricWidget', () => {
  beforeEach(() => {
    setLocale('zh')
    vi.mocked(getAnalyticsMetricResult).mockReset()
  })
  afterEach(() => vi.restoreAllMocks())

  it('requests the selected dates for a daily trend and keeps zero days visible', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('UNIQUE_ACTORS', { days: [
      { dayStart: '2026-11-03T00:00:00Z', actors: 2 },
      { dayStart: '2026-11-04T00:00:00Z', actors: 0 },
      { dayStart: '2026-11-05T00:00:00Z', actors: 1 },
    ] }) as never)
    const wrapper = mountWidget()
    await wrapper.setProps({ interval: 'day', dateRange: ['2026-11-03', '2026-11-05'] })
    await flushPromises()
    expect(vi.mocked(getAnalyticsMetricResult).mock.lastCall?.[2]).toEqual({
      from: '2026-11-03', to: '2026-11-05', interval: 'day',
    })
    expect(wrapper.get('[aria-label="每日去重人数"]').findAll('li').map(row => row.get('strong').text())).toEqual(['2', '0', '1'])
    expect(wrapper.find('.weekly-scope').exists()).toBe(false)
  })

  it('shows the response rate as one line above the answer distribution, not as funnel steps', async () => {
    vi.mocked(getAnalyticsMetricResult).mockImplementation((_project, key) => Promise.resolve(
      key === 'response.counts'
        ? response('FUNNEL_CONVERSION', { countingUnit: 'actors', groups: [{ steps: [{ users: 3 }, { users: 2 }] }] })
        : response('PROPERTY_BREAKDOWN', { rows: [{ value: 'channel', measure: 2, share: 1 }] }),
    ) as never)
    const wrapper = mountWidget()
    await wrapper.setProps({ responseMetricKey: 'response.counts' })
    await flushPromises()
    expect(wrapper.get('.response-summary').text()).toBe('这段时间看到的 3 人中，2 人回答（66.7%）')
    expect(wrapper.text()).not.toContain('回答率只算')
    expect(wrapper.find('i[aria-label*="回答率只算"]').exists()).toBe(true)
    expect(wrapper.find('.funnel-list').exists()).toBe(false)
    expect(wrapper.find('.breakdown-list').exists()).toBe(true)
  })

  it.each([
    [false, '这段时间没人看到这道题'],
    [true, '暂时无法获取回答率'],
  ])('keeps answers visible when the exposure count is zero or unavailable (%s)', async (unavailable, message) => {
    vi.mocked(getAnalyticsMetricResult).mockImplementation((_project, key) => {
      if (key !== 'response.counts') {
        return Promise.resolve(response('PROPERTY_BREAKDOWN', { rows: [{ value: 'channel', measure: 1, share: 1 }] })) as never
      }
      return (unavailable
        ? Promise.reject(new Error('summary unavailable'))
        : Promise.resolve(response('FUNNEL_CONVERSION', { countingUnit: 'actors', groups: [] }))) as never
    })
    const wrapper = mountWidget()
    await wrapper.setProps({ responseMetricKey: 'response.counts' })
    await flushPromises()
    expect(wrapper.get('.response-summary').text()).toBe(message)
    expect(wrapper.text()).not.toContain('回答率只算')
    expect(wrapper.find('.breakdown-row').exists()).toBe(true)
  })

  it('shows configured no-record copy for empty counts without hiding unconfigured zero counts', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('EVENT_COUNT', { occurrences: 0 }) as never)
    const defaultWidget = mountWidget()
    const scopedWidget = mountWidget({}, { 'zh-CN': '这段时间没有新版记录' })
    await flushPromises()
    expect(defaultWidget.get('.scalar-result strong').text()).toBe('0')
    expect(scopedWidget.get('.metric-empty').text()).toBe('这段时间没有新版记录')
    expect(scopedWidget.find('.scalar-result').exists()).toBe(false)
  })

  it('does not add an icon or subtitle to an ordinary breakdown', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('PROPERTY_BREAKDOWN', { rows: [] }) as never)
    const wrapper = mountWidget()
    await flushPromises()
    expect(wrapper.find('.metric-heading i').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('直接回答用户更喜欢哪种操作')
  })

  it('keeps simple count cards free of help icons and extra rows', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('EVENT_COUNT', { occurrences: 16 }) as never)
    const wrapper = mountWidget()
    await wrapper.setProps({ definition: { ...wrapper.props('definition')!, metricType: 'EVENT_COUNT' } })
    await flushPromises()
    expect(wrapper.find('.metric-heading i').exists()).toBe(false)
    expect(wrapper.get('.metric-heading h3').attributes('title')).toBeUndefined()
    expect(wrapper.get('.scalar-result').text()).toContain('16')
  })

  it('presents business labels and shares for a property breakdown', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('PROPERTY_BREAKDOWN', {
      rows: [{ value: 'skip', displayName: { 'zh-CN': '直接跳过' }, missing: false, measure: 3, share: 0.75 }],
    }) as never)

    const wrapper = mountWidget()
    await flushPromises()

    expect(wrapper.text()).toContain('操作偏好')
    expect(wrapper.text()).toContain('直接跳过')
    expect(wrapper.text()).toContain('75%')
    expect(wrapper.text()).toContain('3 条记录')
    expect(wrapper.get('[data-percentage="75"]').attributes('data-percentage')).toBe('75')
    expect(wrapper.find('.classification').exists()).toBe(false)
  })

  it('only surfaces a classification badge when operator attention is required', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response(
      'EVENT_COUNT',
      { occurrences: 2 },
      'CROSS_VERSION_DIAGNOSTIC',
    ) as never)

    const wrapper = mountWidget()
    await flushPromises()

    expect(wrapper.get('.classification').text()).toBe('跨版本诊断')
  })

  it('renders governed funnel steps instead of falling back to an arbitrary number', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('FUNNEL_CONVERSION', {
      countingUnit: 'journeys',
      groups: [{
        groupValue: 'all',
        steps: [
          { stepIndex: 1, eventType: 'paywall_presented', users: 10, conversionRate: 1, dropOffRate: 0 },
          { stepIndex: 2, eventType: 'purchase_succeeded', users: 3, conversionRate: 0.3, dropOffRate: 0.7 },
        ],
      }],
    }) as never)

    const wrapper = mountWidget()
    await flushPromises()

    expect(wrapper.find('.group-title').exists()).toBe(false)
    expect(wrapper.findAll('.funnel-step-bar [data-percentage]').map(bar => bar.attributes('data-percentage'))).toEqual(['100', '30'])
    expect(wrapper.text()).not.toContain('全部用户')
    expect(wrapper.text()).toContain('完成购买')
    expect(wrapper.text()).not.toContain('purchase_succeeded')
    expect(wrapper.text()).toContain('30%')
    expect(wrapper.text()).toContain('流程次数')
    expect(wrapper.text()).toContain('占第一步的比例')
    expect(wrapper.text()).toContain('比上一步少')
    expect(wrapper.text()).toContain('70%')
  })

  it('uses declared business labels for funnel groups', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('FUNNEL_CONVERSION', {
      countingUnit: 'actors',
      groups: [{
        groupValue: 'letters_home',
        steps: [
          { stepIndex: 1, eventType: 'purchase_succeeded', users: 3, conversionRate: 1, dropOffRate: 0 },
          { stepIndex: 2, eventType: 'purchase_succeeded', users: 2, conversionRate: 2 / 3, dropOffRate: 1 / 3 },
        ],
      }],
    }) as never)

    const wrapper = mountWidget({
      groupBy: 'entry_point',
      valueLabels: { letters_home: { 'zh-CN': '信件首页', en: 'Letters Home' } },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('信件首页')
    expect(wrapper.text()).not.toContain('letters_home')
  })

  it('shows zero reached but does not invent a zero drop-off when nobody reached the previous step', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('FUNNEL_CONVERSION', {
      groups: [{ groupValue: 'all', steps: [
        { stepIndex: 1, eventType: 'enter', users: 10, conversionRate: 1, dropOffRate: 0 },
        { stepIndex: 2, eventType: 'review', users: 0, conversionRate: 0, dropOffRate: 1 },
        { stepIndex: 3, eventType: 'finish', users: 0, conversionRate: 0, dropOffRate: 0 },
      ] }],
    }) as never)
    const wrapper = mountWidget()
    await flushPromises()
    const totals = wrapper.findAll('.funnel-step')[2]?.findAll('.funnel-value small')
    expect(totals?.map(value => value.text())).toEqual(['0%', '—'])
  })

  it('shows named milestones without implying adjacent-step drop-off', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('FUNNEL_CONVERSION', {
      countingUnit: 'journeys',
      groups: [{ groupValue: 'all', steps: [
        { stepIndex: 1, eventType: 'page::1', users: 2, conversionRate: 1, dropOffRate: null },
        { stepIndex: 2, eventType: 'page::2', users: 1, conversionRate: 0.5, dropOffRate: null },
        { stepIndex: 3, eventType: 'completed', users: 2, conversionRate: 1, dropOffRate: null },
      ] }],
    }) as never)
    const wrapper = mountWidget({
      firstEventMilestones: { propertyKey: 'page_number', values: ['1', '2'] },
      valueLabels: { '1': { 'zh-CN': '第 1 页' }, '2': { 'zh-CN': '第 2 页' } },
    })
    await flushPromises()
    expect(wrapper.get('.milestone-funnel').text()).toContain('第 2 页')
    expect(wrapper.get('.milestone-funnel').text()).not.toContain('比上一步少')
  })

  it('keeps unlabelled dimension values out of the primary operator copy', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('PROPERTY_BREAKDOWN', {
      rows: [{ value: 'future_internal_value', missing: false, measure: 1, share: 1 }],
    }) as never)

    const wrapper = mountWidget()
    await flushPromises()

    expect(wrapper.text()).toContain('其他 / 未归类')
    expect(wrapper.text()).not.toContain('future_internal_value')
    expect(wrapper.get('.breakdown-label span').attributes('title')).toBe('future_internal_value')
  })

  it('keeps a single real group visible even without its metric definition', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('FUNNEL_CONVERSION', {
      groupBy: 'entry_point',
      countingUnit: 'journeys',
      groups: [{
        groupValue: '(none)',
        steps: [{ stepIndex: 1, eventType: 'purchase_succeeded', users: 3, conversionRate: 1, dropOffRate: 0 }],
      }],
    }) as never)
    const wrapper = mountWidget()
    await wrapper.setProps({ definition: undefined })
    await flushPromises()
    expect(wrapper.get('.group-title').text()).toBe('未上报')
  })

  it('uses the backend countingUnit contract for ungrouped journey funnels', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('FUNNEL_CONVERSION', {
      countingUnit: 'journeys',
      groups: [{
        groupValue: null,
        steps: [{ stepIndex: 1, eventType: 'purchase_succeeded', users: 1, conversionRate: 1, dropOffRate: 0 }],
      }],
    }) as never)

    const wrapper = mountWidget()
    await flushPromises()

    expect(wrapper.find('.group-title').exists()).toBe(false)
    expect(wrapper.text()).toContain('流程次数')
    expect(wrapper.text()).not.toContain('全部纳入统计的用户')
  })

  it.each([
    ['PROPERTY_BREAKDOWN', { rows: [] }],
    ['FUNNEL_CONVERSION', { groups: [] }],
    ['NUMERIC_PROPERTY_SUMMARY', { sampleCount: 0 }],
    ['RETENTION', { cohortUsers: 0, buckets: [] }],
  ])('explains an empty %s result instead of leaving a blank card', async (metricType, result) => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response(metricType, result) as never)

    const wrapper = mountWidget()
    await flushPromises()

    expect(wrapper.get('.metric-empty').text()).toBe('所选时间范围内没有记录')
  })

  it('uses the dashboard-declared explanation when a future metric has no records', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('PROPERTY_BREAKDOWN', { rows: [] }) as never)

    const wrapper = mountWidget({}, {
      'zh-CN': '此指标从 iOS 1.1.8 开始记录；当前时间范围内没有记录。',
      en: 'This metric is collected from iOS 1.1.8; no records exist in this date range.',
    })
    await flushPromises()

    expect(wrapper.get('.metric-empty').text())
      .toBe('此指标从 iOS 1.1.8 开始记录；当前时间范围内没有记录。')
  })

  it('clears stale results and loading when the widget becomes invalid during a request', async () => {
    let resolveRequest: ((value: ReturnType<typeof response>) => void) | undefined
    vi.mocked(getAnalyticsMetricResult).mockImplementation(() => new Promise(resolve => {
      resolveRequest = resolve as typeof resolveRequest
    }) as never)
    const wrapper = mountWidget()
    await wrapper.setProps({ metricKey: '' })
    await flushPromises()

    expect(wrapper.find('.scalar-result').exists()).toBe(false)
    expect(wrapper.attributes('aria-busy')).toBe('false')

    resolveRequest?.(response('EVENT_COUNT', { occurrences: 99 }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('99')
  })

  it('keeps the current card rendered during a refresh but clears it for a different metric', async () => {
    vi.mocked(getAnalyticsMetricResult)
      .mockResolvedValueOnce(response('EVENT_COUNT', { occurrences: 16 }) as never)
      .mockImplementation(() => new Promise(() => {}) as never)
    const wrapper = mountWidget()
    await flushPromises()
    await wrapper.setProps({ refreshToken: 1 })
    expect(wrapper.attributes('aria-busy')).toBe('true')
    expect(wrapper.get('.scalar-result').text()).toContain('16')
    await wrapper.setProps({ metricKey: 'demo.other' })
    expect(wrapper.find('.scalar-result').exists()).toBe(false)
  })

  it('does not show the previous range count under a new date selection', async () => {
    vi.mocked(getAnalyticsMetricResult)
      .mockResolvedValueOnce(response('UNIQUE_ACTORS', { actors: 16 }) as never)
      .mockImplementation(() => new Promise(() => {}) as never)
    const wrapper = mountWidget()
    await flushPromises()
    expect(wrapper.get('.scalar-result').text()).toContain('16')
    await wrapper.setProps({ dateRange: ['2026-08-17', '2026-08-23'] })
    expect(wrapper.find('.scalar-result').exists()).toBe(false)
    expect(wrapper.attributes('aria-busy')).toBe('true')
  })

  it('requests completed weeks and displays precise counts including zero', async () => {
    vi.mocked(getAnalyticsMetricResult)
      .mockResolvedValue(response('UNIQUE_ACTORS', { weeks: [
        { weekStart: '2026-08-17T00:00:00Z', actors: 16 },
        { weekStart: '2026-08-24T00:00:00Z', actors: 0 },
      ] }) as never)
    const wrapper = mountWidget()
    await wrapper.setProps({ interval: 'week', dateRange: ['2026-08-17', '2026-08-30'] })
    await flushPromises()
    expect(getAnalyticsMetricResult).toHaveBeenLastCalledWith('demo', 'demo.metric', {
      from: '2026-08-17', to: '2026-08-30', interval: 'week',
    })
    expect(wrapper.get('[aria-label="每周去重人数"]').findAll('li strong').map(node => node.text())).toEqual(['16', '0'])
  })

  it('uses each observation day’s own denominator without a separate cohort total', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('RETENTION', {
      cohortUsers: 8,
      buckets: [
        { day: 0, eligibleUsers: 8, retainedUsers: 2, retentionRate: 0.25 },
        { day: 7, eligibleUsers: 6, retainedUsers: 3, retentionRate: 0.5 },
      ],
    }) as never)

    const wrapper = mountWidget()
    await flushPromises()

    expect(wrapper.text()).not.toContain('纳入观察人数')
    const [sameDay, daySeven] = wrapper.findAll('.retention-row')
    expect(sameDay?.text()).toContain('2 / 8 人')
    expect(daySeven?.text()).toContain('第 7 天')
    expect(daySeven?.text()).toContain('50%')
    expect(daySeven?.text()).toContain('3 / 6 人')
  })

  it('distinguishes an unobservable day from a measured zero', async () => {
    vi.mocked(getAnalyticsMetricResult).mockResolvedValue(response('RETENTION', {
      cohortUsers: 2,
      buckets: [
        { day: 0, eligibleUsers: 2, retainedUsers: 0, retentionRate: 0 },
        { day: 7, eligibleUsers: 0, retainedUsers: 0, retentionRate: 0 },
      ],
    }) as never)
    const wrapper = mountWidget()
    await flushPromises()
    const [sameDay, daySeven] = wrapper.findAll('.retention-row')
    expect(sameDay?.text()).toContain('当天')
    expect(sameDay?.text()).toContain('0%')
    expect(daySeven?.text()).toContain('暂无可计算样本')
    expect(daySeven?.text()).not.toContain('0%')
  })
})
