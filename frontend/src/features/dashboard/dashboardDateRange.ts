import type { DashboardDefinition } from '@/api/dashboard'

export type DashboardDefaultRange = NonNullable<DashboardDefinition['defaultRange']>

const presetDays: Record<Exclude<DashboardDefaultRange, 'custom'>, number> = {
  '24h': 1,
  '7d': 7,
  '30d': 30,
  '90d': 90,
}

const toDateValue = (date: Date) => date.toISOString().slice(0, 10)

/** 报表日期和服务端查询共用 UTC 自然日。 */
export const dateRangeForDashboardPreset = (
  preset: DashboardDefaultRange | undefined,
  now = new Date(),
): string[] | null => {
  if (!preset || preset === 'custom') return null
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - presetDays[preset] + 1)
  return [toDateValue(start), toDateValue(end)]
}
