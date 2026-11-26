import { describe, expect, it } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import MetricHelpIcon from './MetricHelpIcon.vue'

describe('MetricHelpIcon', () => {
  it('exposes the complete explanation to keyboard and assistive-technology users', () => {
    const wrapper = shallowMount(MetricHelpIcon, {
      props: { content: 'Explains what this metric means.' },
      global: {
        stubs: {
          Popover: { template: '<div><slot /></div>' },
          PopoverTrigger: { template: '<div><slot /></div>' },
        },
      },
    })

    const icon = wrapper.find('.metric-help-icon')
    expect(icon.attributes('aria-label')).toBe('Explains what this metric means.')
    expect(icon.element.tagName).toBe('BUTTON')
    expect(icon.attributes('type')).toBe('button')
  })
})
