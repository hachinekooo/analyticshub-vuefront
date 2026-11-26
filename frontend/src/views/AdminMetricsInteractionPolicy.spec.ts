import { describe, expect, it } from 'vitest'
import source from './AdminMetrics.vue?raw'

describe('AdminMetrics layout-editing interaction policy', () => {
  it('does not let an unready workspace overwrite its server definition', () => {
    expect(source).toContain(':disabled="!layoutVisible || dashboardSaving"')
    expect(source).toContain('if (!layoutVisible.value || isLayoutEditable.value) return')
    expect(source).toContain('if (!filters.projectId || !layoutVisible.value || dashboardSaving.value) return false')
    expect(source).toMatch(/const loaded = await loadLayout\(\)[\s\S]*?if \(!loaded\) \{[\s\S]*?return[\s\S]*?layoutVisible\.value = true/)
  })

  it('moves cards only from their title bar and suppresses text selection only while editing', () => {
    expect(source).toContain("dragAllowFrom: '.widget-header-bar'")

    expect(source).toMatch(/\.workspace-area\.is-editing\s*\{[^}]*user-select:\s*none/s)
    expect(source).not.toMatch(/\.workspace-area\s*\{[^}]*user-select:\s*none/s)
  })

  it('shows grid anchors and a distinct snapped destination only while editing', () => {
    expect(source).toContain('colNum: DASHBOARD_GRID.columns')
    expect(source).toContain('rowHeight: DASHBOARD_GRID.rowHeight')
    expect(source).toMatch(/\.workspace-area\.is-editing \.dashboard-grid\s*\{[^}]*background-image:/s)
    expect(source).toMatch(/\.workspace-area\.is-editing :deep\(\.vue-grid-placeholder\)\s*\{[^}]*display:\s*none/s)
    expect(source).toMatch(/\.dashboard-grid-drop-preview\s*\{[^}]*border:\s*2px dashed/s)
  })

  it('uses the same discrete interaction options for the card and destination preview', () => {
    expect(source).toContain('dragOption: dashboardGridDragOption')
    expect(source).toContain('resizeOption: dashboardGridResizeOption')
    expect(source).toContain('@move="handleDashboardGridMove"')
    expect(source).toContain('@moved="clearDashboardGridPreview"')
    expect(source).toContain('@resize="handleDashboardGridResize"')
  })

  it('does not silently convert a legacy overview into an explicit metric snapshot on layout save', () => {
    expect(source).not.toContain("type === 'core.overview' && !Array.isArray(config?.metricKeys)")
  })

  it('keeps an explicitly enabled empty workspace understandable and directly editable', () => {
    expect(source).toContain('layoutVisible && dashboardLayout.length === 0')
    expect(source).toContain("t('metrics.emptyWorkspace')")
    expect(source).toContain("t('metrics.emptyWorkspaceAction')")
    expect(source).toContain('v-if="!isLayoutEditable" @click="startLayoutEditing"')
  })

  it('clears project-scoped property filters and uses the committed snapshot for all supported views', () => {
    expect(source).toContain('filters.propertyFilters = []')
    expect(source.match(/propertyFilters: context\.snapshot\.propertyFilters/g)?.length).toBeGreaterThanOrEqual(5)
    expect(source).toContain('versionDistribution ? context.snapshot.versionPropertyFilters : undefined')
    expect(source).not.toContain('filters.versionPropertyFilters = response.data.data')
    expect(source).toMatch(/getAppVersionDistribution\(cleanParams\(\{[\s\S]*?\.\.\.rangeParams\(context\.snapshot\)/)
    expect(source).toContain('newestObservedVersionAdoption(appVersions.value)')
    expect(source).toContain('<AppVersionDistribution :distribution="appVersions"')
    expect(source).not.toContain('loadRecentAppVersions')
  })

  it('defaults governed projects to their trusted schema scope and labels diagnostic fallback', () => {
    expect(source).toContain('loadTrustedSchemaPolicy(projectId, ++trustedSchemaPolicyGeneration)')
    expect(source).toContain('await trustedSchemaPolicyRequest')
    expect(source).toContain('filters.propertyFilters = response.data.data ? [trustedSchemaFilter(response.data.data)] : []')
    expect(source).toContain("t('analyticsFilters.diagnosticScopeTitle')")
    expect(source).toContain("t('analyticsFilters.trustedScopeLoadFailedTitle')")
  })

  it('isolates event record requests from pagination in other widgets', () => {
    expect(source).toContain('generation === eventRecordsRequestGeneration && isCurrentProjectScope(context)')
    expect(source.match(/const clearLoadingStates = \(\) => \{([^}]*)\}/s)?.[1]).not.toContain('eventsLoading')
    expect(source).toMatch(/const applyEventRecordVersion = \(\) => \{[\s\S]*?events\.items = \[\][\s\S]*?void loadEvents\(\)/)
  })

  it('shows scope warnings only where event filters affect the current charts', () => {
    expect(source).toContain('v-if="hasEventFilterCharts && trustedScopeAlert.type === \'warning\'"')
    expect(source).not.toContain("key: trustedSchemaPolicy?.propertyKey")
    expect(source).not.toContain('class="trusted-scope-summary"')
  })

  it('applies dates without committing any unreleased scoped-filter edits', () => {
    const dateHandler = source.split('const applyDashboardDate =')[1]?.split('const applyEventRecordVersion =')[0]
    expect(dateHandler).toContain('{ ...appliedFilters.value, dateRange: range ? [...range] : null }')
    expect(dateHandler).not.toContain('commitFilterSnapshot')
    expect(dateHandler).not.toContain('analyticsPropertyFiltersRef')
  })

  it('commits a project snapshot before marking the date initialized', () => {
    const activation = source.split('const activateWorkspace =')[1]?.split('watch(activeSpace')[0]
    expect(activation).toMatch(/await loadAnalyticsMetricDefinitions\(\)[\s\S]*commitFilterSnapshot\(\)\s+dateRangeInitialized\.value = true/)
  })

  it('loads registered properties before the first product-funnel configuration', () => {
    expect(source.match(/Promise\.all\(\[loadSemanticDefinitions\(\), loadAnalyticsProperties\(\)\]\)/g)?.length)
      .toBeGreaterThanOrEqual(2)
    expect(source).toContain(':aria-busy="analyticsPropertiesLoading"')
  })

  it('localizes bounded-query recovery errors instead of exposing backend copy', () => {
    expect(source).toContain("ANALYTICS_QUERY_RANGE_EXCEEDED: t('analysisConfig.errorCodes.range')")
    expect(source).toContain("ANALYTICS_QUERY_BUDGET_EXCEEDED: t('analysisConfig.errorCodes.budget')")
    expect(source).toContain("ANALYTICS_QUERY_TIMEOUT: t('analysisConfig.errorCodes.timeout')")
    expect(source.match(/getAnalyticsQueryErrorMessage\(error/g)?.length).toBeGreaterThanOrEqual(6)
  })
})
