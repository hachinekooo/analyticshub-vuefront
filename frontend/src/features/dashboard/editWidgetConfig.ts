/** 只替换表单负责的选项；通过配置包指定的筛选、聚合和空状态说明原样保留。 */
export function editableWidgetConfig(previous: Record<string, unknown> | undefined, type: string, metricKey: string) {
  const config = { ...previous }
  delete config.title
  if (type === 'core.productFunnel') {
    delete config.groupBy
    delete config.journeyKey
  }
  if (type === 'core.governedMetric') {
    delete config.interval
    if (config.metricKey !== metricKey) {
      delete config.responseMetricKey
      delete config.emptyState
    }
  }
  return config
}
