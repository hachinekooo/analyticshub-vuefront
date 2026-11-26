import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import LanguageToggle from './LanguageToggle.vue'
import { setLocale } from '@/i18n'

describe('LanguageToggle', () => {
  beforeEach(() => {
    localStorage.clear()
    setLocale('en')
  })

  it('offers the supported languages and updates the preference on selection', async () => {
    const wrapper = mount(LanguageToggle, { attachTo: document.body })
    try {
      expect(wrapper.get('button').text()).toContain('EN')
      await wrapper.get('button').trigger('keydown', { key: 'Enter' })
      const options = [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
      expect(options.map(option => option.textContent?.trim())).toEqual(['English', '中文'])
      options[1]?.click()
      expect(localStorage.getItem('locale')).toBe('zh')
    } finally {
      wrapper.unmount()
    }
  })
})
