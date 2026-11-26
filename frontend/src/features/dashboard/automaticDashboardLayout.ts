import type { AnalyticsMetricType } from '@/api/semantic'
import type { DashboardLayoutItem } from './projectDashboardTemplate'
import { DASHBOARD_GRID } from './dashboardGridContract'

type CardSize = 'summary' | 'numeric' | 'distribution' | 'wide'
type MetricTypeFor = (item: DashboardLayoutItem) => AnalyticsMetricType | undefined
const { columns } = DASHBOARD_GRID

export const dashboardReadingOrder = (items: readonly DashboardLayoutItem[]) =>
  [...items].sort((a, b) => a.y - b.y || a.x - b.x)

const cardSize = (item: DashboardLayoutItem, metricType: AnalyticsMetricType | undefined): CardSize => {
  if ((item.minW ?? 1) > 6) return 'wide'
  if (item.type === 'core.governedMetric') {
    if (item.config?.interval === 'week' || item.config?.interval === 'day') return 'wide'
    if (metricType === 'EVENT_COUNT' || metricType === 'UNIQUE_ACTORS') {
      return (item.minW ?? 1) <= 4 ? 'summary' : 'wide'
    }
    if (metricType === 'PROPERTY_BREAKDOWN') return 'distribution'
    if (metricType === 'NUMERIC_PROPERTY_SUMMARY') return 'numeric'
  }
  return 'wide'
}

/** 按卡片类型分行，不按接口结果的行数或返回顺序搬动卡片。 */
export const automaticDashboardLayout = (
  items: readonly DashboardLayoutItem[],
  metricTypeFor: MetricTypeFor,
  singleColumn = false,
): DashboardLayoutItem[] => {
  const ordered = dashboardReadingOrder(items)
  const result: DashboardLayoutItem[] = []
  let y = 0
  for (let index = 0; index < ordered.length;) {
    const size = singleColumn ? 'wide' : cardSize(ordered[index]!, metricTypeFor(ordered[index]!))
    const nextFour = ordered.slice(index, index + 4)
    const compactQuartet = size === 'summary' && nextFour.length === 4
      && nextFour.every(item => (item.minW ?? 1) <= 3 && cardSize(item, metricTypeFor(item)) === 'summary')
    const limit = { summary: compactQuartet ? 4 : 3, numeric: 2, distribution: 2, wide: 1 }[size]
    const row = [ordered[index++]!]
    while (index < ordered.length && row.length < limit &&
      cardSize(ordered[index]!, metricTypeFor(ordered[index]!)) === size) {
      row.push(ordered[index++]!)
    }
    const w = columns / row.length
    const cardHeight = { summary: 4, numeric: 6, distribution: 10, wide: 10 }[size]
    const h = Math.max(cardHeight, ...row.map(item => item.minH ?? 1))
    row.forEach((item, column) => result.push({ ...item, x: column * w, y, w, h }))
    y += h
  }
  return result
}
