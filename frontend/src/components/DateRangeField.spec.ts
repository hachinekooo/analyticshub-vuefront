import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import DateRangeField from './DateRangeField.vue'

describe('DateRangeField', () => {
  it('keeps a partial interval from being applied as an unbounded query', async () => {
    const wrapper = mount(DateRangeField, { props: { modelValue: ['2026-11-01', '2026-11-22'] } })
    const inputs = wrapper.findAll('input')
    await inputs[1]!.setValue('')
    expect(wrapper.emitted('validity-change')).toEqual([[true], [false]])
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[null]])
    expect(wrapper.emitted('validity-change')).toEqual([[true], [false], [true]])
  })

  it('emits the selected bounds once the range is ordered and complete', async () => {
    const wrapper = mount(DateRangeField, { props: { modelValue: null } })
    const inputs = wrapper.findAll('input')
    await inputs[0]!.setValue('2026-11-10')
    await inputs[1]!.setValue('2026-11-08')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await inputs[1]!.setValue('2026-11-16')
    expect(wrapper.emitted('update:modelValue')).toEqual([[['2026-11-10', '2026-11-16']]])
  })

  it('does not truncate an unchanged end time when editing the start', async () => {
    const wrapper = mount(DateRangeField, {
      props: { modelValue: ['2026-11-10T10:00:21', '2026-11-10T10:30:47'], includeTime: true },
    })
    const inputs = wrapper.findAll('input')
    expect(inputs[1]?.attributes('step')).toBe('1')
    await inputs[0]!.setValue('2026-11-10T10:00:05')
    expect(wrapper.emitted('update:modelValue')).toEqual([[
      [expect.stringMatching(/^2026-11-10T10:00:05(?:\.000)?$/), '2026-11-10T10:30:47'],
    ]])
  })
})
