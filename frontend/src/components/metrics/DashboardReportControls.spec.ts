import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import DashboardDateControl from './DashboardDateControl.vue'
import DashboardNavigation from './DashboardNavigation.vue'
import DashboardScopedFilters from './DashboardScopedFilters.vue'
import { dateRangeForDashboardPreset } from '@/features/dashboard/dashboardDateRange'
import { dashboardSpacesForTemplate } from '@/features/dashboard/projectDashboardTemplate'
import { setLocale } from '@/i18n'

const slot = { template: '<div><slot /></div>' }
const popover = { name: 'Popover', props: ['open'], emits: ['update:open'], template: '<div><slot /></div>' }
const dateMount = (range: string[] | null) => mount(DashboardDateControl, {
  props: { range, disabled: false },
  global: { stubs: { Popover: popover, PopoverTrigger: slot, PopoverContent: slot, DateRangeField: true } },
})

describe('Dashboard report controls', () => {
  it('navigates directly to the chosen report and marks the active one', async () => {
    setLocale('zh')
    const wrapper = mount(DashboardNavigation, {
      props: { spaces: dashboardSpacesForTemplate('app'), activeKey: 'overview', disabled: false },
      global: { stubs: { DropdownMenu: slot, DropdownMenuTrigger: slot, DropdownMenuContent: slot, DropdownMenuItem: slot, DropdownMenuSeparator: true } },
    })
    expect(wrapper.get('.report-list button[aria-current="page"]').text()).toBe('总览')
    await wrapper.get('.report-list button:last-child').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['details']])
  })

  it('uses a date preset with one action and does not reapply the current range', async () => {
    setLocale('zh')
    const wrapper = dateMount(dateRangeForDashboardPreset('30d'))
    expect(wrapper.get('button').text()).toBe('近 30 天')
    await wrapper.get('[aria-pressed=true]').trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
    await wrapper.findAll('[aria-pressed]')[1]!.trigger('click')
    expect(wrapper.emitted('select')).toEqual([[dateRangeForDashboardPreset('7d')]])
  })

  it('only publishes a complete custom range after confirmation', async () => {
    const wrapper = dateMount(dateRangeForDashboardPreset('30d'))
    wrapper.getComponent({ name: 'Popover' }).vm.$emit('update:open', true)
    const field = wrapper.getComponent({ name: 'DateRangeField' })
    const range = ['2026-09-01', '2026-09-20']
    field.vm.$emit('update:modelValue', range)
    field.vm.$emit('validity-change', false)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('select')).toBeUndefined()
    field.vm.$emit('validity-change', true)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('select')).toEqual([[range]])
  })

  it('uses UTC calendar boundaries regardless of the browser date', () => {
    expect(dateRangeForDashboardPreset('24h', new Date('2026-11-24T01:00:00+08:00')))
      .toEqual(['2026-11-23', '2026-11-23'])
  })

  it('switches a stale relative label to the actual dates at UTC midnight without changing the filter', async () => {
    setLocale('zh')
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-11-24T23:59:59Z'))
    const wrapper = dateMount(['2026-11-24', '2026-11-24'])
    try {
      expect(wrapper.get('button').text()).toBe('今天')
      await vi.advanceTimersByTimeAsync(1000)
      expect(wrapper.get('button').text()).not.toBe('今天')
      expect(wrapper.get('button').attributes('title')).toContain('UTC')
      expect(wrapper.emitted('select')).toBeUndefined()
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('clearing the dates applies the explicit seven-day default', async () => {
    const wrapper = dateMount(dateRangeForDashboardPreset('30d'))
    wrapper.getComponent({ name: 'Popover' }).vm.$emit('update:open', true)
    wrapper.getComponent({ name: 'DateRangeField' }).vm.$emit('update:modelValue', null)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('select')).toEqual([[dateRangeForDashboardPreset('7d')]])
  })

  it('keeps the event-only ID out of unrelated detail views', () => {
    setLocale('zh')
    const wrapper = mount(DashboardScopedFilters, {
      props: { open: true, detail: true, showReportIds: false, showRelatedId: false, showDeviceId: true,
        showGranularity: false, granularity: 'day', userId: '', resolvedActorId: '', deviceId: '', disabled: false },
      global: { stubs: { Popover: popover, PopoverTrigger: slot, PopoverContent: slot } },
    })
    expect(wrapper.findAll('input')).toHaveLength(1)
    expect(wrapper.text()).toContain('设备 ID')
    expect(wrapper.text()).not.toContain('关联后 ID')
  })
})
