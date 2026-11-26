import { expect, it } from 'vitest'
import { editableWidgetConfig } from './editWidgetConfig'

it('keeps query settings when only the card title changes', () => {
  const stored = { title: 'Before', aggregation: 'raw', limit: 20 }
  expect({ ...editableWidgetConfig(stored, 'core.topEvents', ''), title: 'After' })
    .toEqual({ ...stored, title: 'After' })
})

it('keeps summary settings on resize but drops them when switching metrics', () => {
  const stored = { metricKey: 'answers', responseMetricKey: 'survey', emptyState: 'Pending' }
  expect(editableWidgetConfig(stored, 'core.governedMetric', 'answers')).toEqual(stored)
  expect(editableWidgetConfig(stored, 'core.governedMetric', 'other')).not.toHaveProperty('responseMetricKey')
})
