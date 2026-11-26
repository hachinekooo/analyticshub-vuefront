import { describe, expect, it } from 'vitest'
import type { AnalyticsMetricType } from '@/api/semantic'
import type { DashboardLayoutItem } from './projectDashboardTemplate'
import { automaticDashboardLayout, dashboardReadingOrder } from './automaticDashboardLayout'

const metric = (i: string, x: number, y: number, h = 8): DashboardLayoutItem =>
  ({ i, type: 'core.governedMetric', x, y, w: 6, h, minW: 4, minH: 4 })
const type: Record<string, AnalyticsMetricType> = {
  count: 'EVENT_COUNT', people: 'UNIQUE_ACTORS', format: 'PROPERTY_BREAKDOWN',
  resource: 'PROPERTY_BREAKDOWN', duration: 'NUMERIC_PROPERTY_SUMMARY', funnel: 'FUNNEL_CONVERSION',
}
const arrange = (items: DashboardLayoutItem[], single = false) =>
  automaticDashboardLayout(items, item => type[item.i], single)

describe('automatic dashboard layout', () => {
  it('keeps short totals out of long distribution rows without changing reading order', () => {
    const items = [
      metric('format', 6, 0), metric('count', 0, 0), metric('resource', 0, 8),
      metric('duration', 6, 8), metric('funnel', 0, 16),
    ]
    const placed = arrange(items)
    expect(placed.map(({ i, x, w }) => [i, x, w])).toEqual([
      ['count', 0, 12], ['format', 0, 6], ['resource', 6, 6], ['duration', 0, 12], ['funnel', 0, 12],
    ])
    expect(placed[1]?.y).toBe(placed[2]?.y)
    expect(arrange(placed)).toEqual(placed)
    expect(items[0]).toMatchObject({ i: 'format', x: 6, y: 0, w: 6, h: 8 })
  })

  it('sizes a compatible summary row evenly and leaves detail tables full width', () => {
    const items = [metric('count', 0, 0), metric('people', 0, 6)]
    expect(arrange(items).map(item => item.w)).toEqual([6, 6])
    expect(arrange(items, true).map(item => [item.x, item.w])).toEqual([[0, 12], [0, 12]])
  })

  it('keeps manually saved coordinates and sizes when only sorting for display', () => {
    const first = metric('format', 6, 5, 22)
    const second = metric('count', 0, 2, 4)
    expect(dashboardReadingOrder([first, second])).toEqual([second, first])
    expect(first).toMatchObject({ x: 6, y: 5, w: 6, h: 22 })
  })
})
