<template>
  <div class="admin-container">
    <DashboardNavigation
      :spaces="dashboardSpaces"
      :active-key="activeSpace"
      :disabled="isLayoutEditable || dashboardSaving"
      @select="activeSpace = $event"
    >
      <template #compact-help>
        <MetricHelpIcon v-if="reportHelp" :content="reportHelp" />
      </template>
    </DashboardNavigation>
    <div class="dashboard-report">
      <PageHeader :title="activeReportTitle" class="metrics-page-header">
        <template #help>
          <MetricHelpIcon v-if="reportHelp" :content="reportHelp" />
        </template>
        <template #actions>
          <DashboardDateControl
            :key="filters.projectId + ':' + activeSpace"
            :range="dateRangeInitialized ? appliedFilters.dateRange : null"
            :loading="!dateRangeInitialized && !layoutLoadFailed"
            :disabled="!layoutVisible || refreshing || isLayoutEditable"
            @select="applyDashboardDate"
          />
          <DropdownMenu v-if="dashboardLayout.length > 0 && !isLayoutEditable">
            <DropdownMenuTrigger as-child>
              <Button type="button" variant="ghost" size="icon" :disabled="!layoutVisible || dashboardSaving" :aria-label="t('metrics.reportActions')">
                <EllipsisIcon aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem @select="startLayoutEditing">{{ t('metrics.customization.open') }}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>
      </PageHeader>

      <div v-if="layoutVisible && !isLayoutEditable && missingTrustedEventSchema !== null" class="report-context">
        {{ t('analyticsFilters.noTrustedEvents', { version: missingTrustedEventSchema }) }}
      </div>

      <div v-if="layoutVisible && isProjectOverview && !isLayoutEditable" class="report-version flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span class="font-medium">{{ t('metrics.appVersions.adoption') }}</span>
        <span v-if="versionAdoption" class="tabular-nums">
          {{ t('metrics.appVersions.adoptionValue', {
            version: versionAdoption.appVersion,
            share: formatPercent(versionAdoption.share),
            devices: formatNumber(versionAdoption.activeDevices),
            total: formatNumber(versionAdoption.totalDevices),
          }) }}
        </span>
        <span v-else class="text-muted-foreground">
          {{ t(appVersionsLoading ? 'status.loading' : appVersionsFailed ? 'metrics.appVersions.unavailable' : 'metrics.appVersions.noKnownVersion') }}
        </span>
        <Popover v-if="appVersions?.items.length">
          <PopoverTrigger as-child>
            <Button variant="link" size="sm" class="h-auto px-0">{{ t('metrics.appVersions.openDetails') }}</Button>
          </PopoverTrigger>
          <PopoverContent align="start" class="max-h-[70vh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto">
            <AppVersionDistribution :distribution="appVersions" />
          </PopoverContent>
        </Popover>
      </div>

      <nav v-if="layoutVisible && !isLayoutEditable && reportSections.length > 1" class="report-sections" :aria-label="t('metrics.reportSections')">
        <Button v-for="section in reportSections" :key="section.id" type="button" variant="outline" size="sm" @click="moveToReportSection(section.id)">
          {{ section.label }}
        </Button>
      </nav>

      <div v-if="layoutVisible && hasScopedFilters" class="report-filters">
        <DashboardScopedFilters
          :open="scopedFiltersOpen"
          :detail="isDetailWorkspace"
          :show-report-ids="hasUserIdFilter"
          :show-related-id="hasEventRecords"
          :show-device-id="hasDeviceIdFilter"
          :granularity="filters.granularity"
          :show-granularity="hasTrendCharts"
          :user-id="filters.userId"
          :resolved-actor-id="filters.resolvedActorId"
          :device-id="filters.deviceId"
          :disabled="!layoutVisible || refreshing || isLayoutEditable"
          @update:open="setScopedFiltersOpen"
          @update:granularity="filters.granularity = $event"
          @update:user-id="filters.userId = $event"
          @update:resolved-actor-id="filters.resolvedActorId = $event"
          @update:device-id="filters.deviceId = $event"
          @apply="applyFilters(isDetailWorkspace ? 'records' : 'charts')"
        >
          <AnalyticsPropertyFilters
            v-if="hasEventFilterCharts"
            ref="analyticsPropertyFiltersRef"
            v-model="filters.propertyFilters"
            :project-id="filters.projectId"
          />
          <div v-if="hasEventRecords && !configForWidget('core.events').eventType" class="grid gap-1">
            <span class="text-sm">{{ t('tables.eventType') }}</span>
            <ChoicePicker v-model="filters.eventType" :label="t('tables.eventType')"
              :placeholder="t('filters.allEventTypes')" :options="eventFilterOptions" clearable />
          </div>
        </DashboardScopedFilters>
        <ul v-if="appliedScopeLabels.length" class="applied-scope" :aria-label="t('filters.appliedConditions')">
          <li v-for="(label, index) in appliedScopeLabels" :key="index">{{ label }}</li>
        </ul>
        <Alert v-if="hasEventFilterCharts && trustedScopeAlert.type === 'warning'" class="scoped-filter-warning">
          <AlertTitle>{{ trustedScopeAlert.title }}</AlertTitle><AlertDescription>{{ trustedScopeAlert.description }}</AlertDescription>
        </Alert>
      </div>

    <DashboardEditorPanel
      :visible="isLayoutEditable"
      :available-widgets="availableWidgetTypes"
      :saving="dashboardSaving"
      @add="addWidgetType"
      @reset="resetToDefaultLayout"
      @cancel="cancelLayoutEditing"
      @complete="completeLayoutEditing"
    />

      <p v-if="refreshing" class="report-refresh-note" role="status">{{ t('metrics.refreshingReport') }}</p>
      <div class="workspace-area" :class="{ 'is-editing': isLayoutEditable }" :inert="dashboardSaving">
        <Alert v-if="layoutLoadFailed" variant="destructive">
          <AlertTitle>{{ t('metrics.dashboardLoadFailed') }}</AlertTitle>
          <AlertDescription><Button type="button" variant="outline" size="sm" @click="activateWorkspace(false)">{{ t('metrics.retryDashboard') }}</Button></AlertDescription>
        </Alert>
        <div
          v-if="layoutVisible && dashboardLayout.length === 0"
          class="empty-dashboard"
        >
          <Empty><EmptyDescription>{{ t('metrics.emptyWorkspace') }}</EmptyDescription>
            <Button v-if="!isLayoutEditable" @click="startLayoutEditing" type="button" variant="outline" size="default">
              {{ t('metrics.emptyWorkspaceAction') }}
            </Button>
          </Empty>
        </div>
        <component
          :is="isLayoutEditable ? GridLayout : 'div'"
          v-else-if="layoutVisible"
          v-bind="isLayoutEditable ? editableCanvasProps : {}"
          @update:layout="replaceEditedLayout"
          @layout-updated="handleLayoutUpdated"
          class="dashboard-grid"
          :class="{
            'dashboard-grid-reading': !isLayoutEditable,
            'dashboard-grid-custom': !isLayoutEditable && usesSavedCoordinates,
          }"
          :style="isLayoutEditable ? dashboardGridStyle : undefined"
        >
          <component
            :is="isLayoutEditable ? GridItem : 'article'"
            v-for="item in renderedDashboardItems"
            :key="item.i"
            :id="isLayoutEditable ? undefined : reportSectionTargetId(item.i)"
            :tabindex="isLayoutEditable ? undefined : -1"
            v-bind="isLayoutEditable ? editableTileProps(item) : {}"
            :style="isLayoutEditable ? undefined : readingCardStyle(item)"
            @move="handleDashboardGridMove"
            @dragend="clearDashboardGridPreview"
            @moved="clearDashboardGridPreview"
            @resize="handleDashboardGridResize"
            @resized="clearDashboardGridPreview"

            class="grid-item-card" :class="{ 'is-editing': isLayoutEditable, 'standalone-summary': isStandaloneSummary(item) }"
          >
            <div class="widget-container">
              <!-- Widget Header with Actions -->
              <div class="widget-header-bar" v-if="isLayoutEditable">
                 <span class="widget-drag-handle"><span data-slot="icon"><MoveIcon /></span></span>
                 <span class="widget-label">{{ getWidgetLabel(item) }}</span>
                 <Button v-if="canConfigureWidget(item)" :aria-label="t('metrics.widgetConfig.editAction')" :title="t('metrics.widgetConfig.editAction')" @click.stop="openWidgetConfig(item)" type="button" variant="ghost" size="sm">
                   <span data-slot="icon"><SettingsIcon /></span>
                 </Button>
                 <Button :aria-label="t('buttons.delete')" :title="t('buttons.delete')" @click.stop="removeWidget(item.i)" type="button" variant="destructive" size="sm">
                   <span data-slot="icon"><XIcon /></span>
                 </Button>
              </div>

              <!-- Widget Content Overlay -->
              <div class="widget-inner">
                <!-- Overview Widget -->
                <Alert v-if="!isWidgetType(item, 'core.devices') && !isWidgetType(item, 'core.events') && reportLoadErrors[resolvedWidgetType(item) ?? '']" variant="destructive">
                  <AlertTitle>{{ reportLoadErrors[resolvedWidgetType(item) ?? ''] }}</AlertTitle>
                </Alert>
                <div v-else-if="isWidgetType(item, 'core.overview')" class="widget-content" :aria-busy="Boolean(overviewLoading)">
                  <div v-if="hasCustomWidgetTitle(item)" class="widget-header">
                    <span>{{ getWidgetLabel(item) }}</span>
                  </div>
                  <div v-if="overview" class="overview-grid-compact">
                    <div v-for="metric in overviewItemsForWidget(item)" :key="metric.key" class="overview-mini-card">
                       <p class="mini-label">
                         <span>{{ metric.label }}</span>
                         <MetricHelpIcon v-if="metric.key !== OVERVIEW_METRIC_KEYS.eventOccurrences" :content="metric.help" />
                       </p>
                       <p class="mini-value">{{ metric.value }}</p>
                    </div>
                  </div>
                  <Empty v-else><EmptyDescription>{{ t(overviewLoading ? 'status.loading' : 'metrics.noData') }}</EmptyDescription></Empty>
                </div>

                <!-- Trends Widget -->
                <div v-else-if="isWidgetType(item, 'core.trends')" class="widget-content" :aria-busy="Boolean(trendsLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                   </div>
                   <div :id="'chart-business-' + item.i" class="echart-container"></div>
                </div>

                <!-- Top Events Widget -->
                <div v-else-if="isWidgetType(item, 'core.topEvents')" class="widget-content" :aria-busy="Boolean(topEventsLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                   </div>
                   <DataTable :rows="topEvents?.items || []" :column-count="2">
                     <template #header>
                       <TableHead style="min-width: 160px">{{ t('tables.eventType') }}</TableHead>
                       <TableHead style="min-width: 120px">{{ t('tables.count') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell><SemanticEventLabel v-bind="eventPresentation(row.eventType)" :show-help="false" /></TableCell>
                       <TableCell>{{ row.count }}</TableCell>
                     </template>
                   </DataTable>
                </div>

                <!-- Product Funnel Widget -->
                <div v-else-if="isWidgetType(item, 'core.productFunnel')" class="widget-content" :aria-busy="Boolean(productFunnelLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                      <MetricHelpIcon :content="t('metrics.help.productFunnel')" />
                   </div>
                   <Empty v-if="!dashboardAnalyticsConfig.funnel"><EmptyDescription>{{ t('metrics.notConfigured') }}</EmptyDescription></Empty>
                   <DataTable v-else :rows="productFunnelRows" :column-count="5">
                     <template #header>
                       <TableHead style="min-width: 140px">{{ t('tables.group') }}</TableHead>
                       <TableHead style="min-width: 180px">{{ t('tables.step') }}</TableHead>
                       <TableHead style="min-width: 90px">{{ productFunnelCountLabel }}</TableHead>
                       <TableHead style="min-width: 110px">{{ t('tables.conversion') }}</TableHead>
                       <TableHead style="min-width: 100px">{{ t('tables.dropOff') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell>{{ funnelGroupLabel(row.groupKey) }}</TableCell>
                       <TableCell><SemanticEventLabel v-bind="eventPresentation(row.step)" :show-help="false" /></TableCell>
                       <TableCell>{{ row.users }}</TableCell>
                       <TableCell>{{ row.conversionRate === null ? '—' : formatPercent(row.conversionRate) }}</TableCell>
                       <TableCell>{{ row.dropOffRate === null ? '—' : formatPercent(row.dropOffRate) }}</TableCell>
                     </template>
                   </DataTable>
                </div>

                <!-- Retention Widget -->
                <div v-else-if="isWidgetType(item, 'core.retention')" class="widget-content" :aria-busy="Boolean(retentionLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                      <MetricHelpIcon :content="legacyRetentionHelp" />
                      <Badge v-if="retention && !retention.observationComplete" variant="outline">{{ t('metrics.retentionPending') }}</Badge>
                   </div>
                   <Empty v-if="!dashboardAnalyticsConfig.retention"><EmptyDescription>{{ t('metrics.notConfigured') }}</EmptyDescription></Empty>
                   <template v-else>
                   <DataTable :busy="retentionLoading" :rows="retention?.buckets || []" :column-count="4">
                     <template #header>
                       <TableHead style="min-width: 80px">{{ t('tables.day') }}</TableHead>
                       <TableHead style="min-width: 110px">{{ t('tables.eligibleUsers') }}</TableHead>
                       <TableHead style="min-width: 100px">{{ t('tables.users') }}</TableHead>
                       <TableHead style="min-width: 110px">{{ t('tables.retention') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell>D{{ row.day }}</TableCell>
                       <TableCell>{{ row.eligibleUsers }}</TableCell>
                       <TableCell>{{ row.retainedUsers }}</TableCell>
                       <TableCell>{{ row.eligibleUsers > 0 ? formatPercent(row.retentionRate) : '—' }}</TableCell>
                     </template>
                   </DataTable>
                   </template>
                </div>

                <!-- Traffic Trends Widget -->
                <div v-else-if="isWidgetType(item, 'core.trafficOverview')" class="widget-content" :aria-busy="Boolean(trafficSummaryLoading)">
                  <div v-if="hasCustomWidgetTitle(item)" class="widget-header">
                    <span>{{ getWidgetLabel(item) }}</span>
                  </div>
                  <div v-if="trafficSummary" class="overview-grid-compact traffic-overview-grid">
                    <div v-for="(val, label) in trafficOverviewItems" :key="label" class="overview-mini-card">
                      <p class="mini-label">{{ label }}</p>
                      <p class="mini-value">{{ val }}</p>
                    </div>
                  </div>
                  <Empty v-else><EmptyDescription>{{ t('metrics.noData') }}</EmptyDescription></Empty>
                </div>

                <!-- Traffic Trends Widget -->
                <div v-else-if="isWidgetType(item, 'core.trafficTrends')" class="widget-content" :aria-busy="Boolean(trafficTrendsLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                   </div>
                   <div :id="'chart-traffic-' + item.i" class="echart-container"></div>
                </div>
                
                <!-- Rankings Widget -->
                <div v-else-if="isWidgetType(item, 'core.topPages')" class="widget-content" :aria-busy="Boolean(topPagesLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                   </div>
                   <DataTable :rows="topPages" :column-count="2">
                     <template #header>
                       <TableHead style="min-width: 120px">{{ t('tables.page') }}</TableHead>
                       <TableHead style="min-width: 120px">{{ t('tables.count') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell>{{ row.key }}</TableCell>
                       <TableCell>{{ row.count }}</TableCell>
                     </template>
                   </DataTable>
                </div>

                <div v-else-if="isWidgetType(item, 'core.topReferrers')" class="widget-content" :aria-busy="Boolean(topReferrersLoading)">
                  <div class="widget-header">
                    <span>{{ getWidgetLabel(item) }}</span>
                  </div>
                  <DataTable :rows="topReferrers" :column-count="2">
                    <template #header>
                      <TableHead style="min-width: 180px">{{ t('tables.referrer') }}</TableHead>
                      <TableHead style="min-width: 120px">{{ t('tables.count') }}</TableHead>
                    </template>
                    <template #row="{ row }">
                      <TableCell>{{ row.key || t('metrics.directTraffic') }}</TableCell>
                      <TableCell>{{ row.count }}</TableCell>
                    </template>
                  </DataTable>
                </div>

                <!-- Counters Widget -->
                <CounterDisplayWidget
                  v-else-if="isWidgetType(item, 'core.counters')"
                  class="widget-content"
                  :project-id="filters.projectId"
                  :title="getWidgetLabel(item)"
                  :configured-keys="item.config?.keys"
                  :refresh-token="extensionRefreshToken"
                />

                <GovernedMetricWidget
                  v-else-if="isWidgetType(item, 'core.governedMetric')"
                  class="widget-content"
                  :project-id="filters.projectId"
                  :metric-key="typeof item.config?.metricKey === 'string' ? item.config.metricKey : ''"
                  :response-metric-key="typeof item.config?.responseMetricKey === 'string' ? item.config.responseMetricKey : undefined"
                  :interval="widgetTrendInterval(item)"
                  :title="getWidgetLabel(item)"
                  :empty-description="metricEmptyDescription(item)"
                  :definition="metricDefinitionForWidget(item)"
                  :semantic-definitions="semanticDefinitions"
                  :date-range="extensionDateRange"
                  :refresh-token="extensionRefreshToken"
                />

                <!-- Traffic Table Widget -->
                <div v-else-if="isWidgetType(item, 'core.traffic')" class="widget-content" :aria-busy="Boolean(trafficLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                   </div>
                   <DataTable :busy="refreshing || trafficLoading" :rows="traffic.items" :column-count="4">
                     <template #header>
                       <TableHead style="min-width: 120px">{{ t('tables.deviceId') }}</TableHead>
                       <TableHead style="min-width: 200px">{{ t('tables.page') }}</TableHead>
                       <TableHead style="min-width: 150px">{{ t('tables.referrer') }}</TableHead>
                       <TableHead style="min-width: 140px">{{ t('tables.eventTime') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell>{{ row.deviceId }}</TableCell>
                       <TableCell>{{ row.pagePath }}</TableCell>
                       <TableCell>{{ row.referrer }}</TableCell>
                       <TableCell>{{ formatTimestamp(row.metricTimestamp) }}</TableCell>
                     </template>
                   </DataTable>
                   <div class="widget-footer-mini">
                      <TablePagination :disabled="refreshing || trafficLoading" :total="traffic.total" :page-size="traffic.pageSize" :page="traffic.page" @update:page="handleTrafficPageChange" />
                   </div>
                </div>

                <!-- Events Table Widget -->
                <div v-else-if="isWidgetType(item, 'core.events')" class="widget-content" :aria-busy="Boolean(eventsLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                      <div class="event-record-tools">
                        <ChoicePicker v-if="eventSchemaVersions.length" v-model="filters.eventSchemaSelection" :label="t('analyticsFilters.eventRecordVersion')" class="event-record-version" @update:model-value="applyEventRecordVersion" :options="[...(defaultEventSchemaVersion === undefined ? [] : [{ value: 'default', label: t('analyticsFilters.eventRecordDefaultVersion', { version: defaultEventSchemaVersion }) }]), ...(historicalEventSchemaVersions).map(version => ({ value: String(version), label: `V${version}` })), { value: 'all', label: t('analyticsFilters.eventRecordAllVersions') }]" />
                        <EventLegendPopover :events="currentEventLegendEvents" />
                      </div>
                   </div>
                   <Alert v-if="reportLoadErrors['core.events']" variant="destructive">
                     <AlertTitle>{{ reportLoadErrors['core.events'] }}</AlertTitle>
                   </Alert>
                   <DataTable v-else :busy="refreshing || eventsLoading" :rows="events.items" :column-count="5" :empty-text="t('analyticsFilters.eventRecordsEmpty')">
                     <template #header>
                       <TableHead style="min-width: 160px">{{ t('tables.eventType') }}</TableHead>
                       <TableHead style="min-width: 160px">{{ t('tables.eventTime') }}</TableHead>
                       <TableHead style="min-width: 220px"><span>{{ t('tables.analyticsIdentity') }}</span>
                          <Tooltip><TooltipTrigger as-child>
                            <span class="table-header-help" tabindex="0" data-slot="icon"><InfoIcon /></span>
                          </TooltipTrigger><TooltipContent class="max-w-xs whitespace-normal">{{ t('metrics.analyticsIdentity.help') }}</TooltipContent></Tooltip></TableHead>
                       <TableHead style="min-width: 240px">{{ t('tables.properties') }}</TableHead>
                       <TableHead class="table-row-actions" style="min-width: 108px">{{ t('buttons.actions') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell><SemanticEventLabel v-bind="eventPresentation(row.eventType)" :show-help="false" /></TableCell>
                       <TableCell>{{ formatTimestamp(row.eventTimestamp) }}</TableCell>
                       <TableCell><div class="analytics-identity-cell">
                            <code>{{ row.resolvedActorId || row.userId || '—' }}</code>
                            <div class="analytics-identity-meta">
                              <Badge variant="outline">
                                {{ identityScopeLabel(row.identityScope) }}
                              </Badge>
                              <Tooltip v-if="row.actorLinked"><TooltipTrigger as-child>
                                <Badge variant="outline">
                                  {{ t('metrics.analyticsIdentity.linked') }}
                                </Badge>
                              </TooltipTrigger><TooltipContent class="max-w-xs whitespace-normal">{{ t('metrics.analyticsIdentity.linkedHelp', { rawActor: row.userId ?? '—' }) }}</TooltipContent></Tooltip>
                            </div>
                          </div></TableCell>
                       <TableCell><EventPropertiesPreview :value="row.properties" :definitions="analyticsProperties" /></TableCell>
                       <TableCell class="table-row-actions"><Button @click="openUserJourney(row)" type="button" variant="ghost" size="default">
                            {{ t('metrics.userJourney.view') }}
                          </Button></TableCell>
                     </template>
                   </DataTable>
                   <div v-if="!reportLoadErrors['core.events']" class="widget-footer-mini">
                      <TablePagination :disabled="refreshing || eventsLoading" :total="events.total" :page-size="events.pageSize" :page="events.page" @update:page="handleEventsPageChange" />
                   </div>
                </div>

                <!-- Devices Table Widget -->
                <div
                  v-else-if="isWidgetType(item, 'core.devices')"
                  class="widget-content"
                  :aria-busy="Boolean(devicesLoading || appVersionsLoading)"
                >
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                   </div>
                   <div class="report-filters">
                     <DashboardScopedFilters
                       :open="versionFiltersOpen"
                       :label="t('filters.versionFilters')"
                       :detail="false" :show-report-ids="false" :show-related-id="false" :show-device-id="false"
                       :show-granularity="false" :granularity="filters.granularity"
                       user-id="" resolved-actor-id="" device-id=""
                       :disabled="!layoutVisible || refreshing || isLayoutEditable"
                       @update:open="setVersionFiltersOpen"
                       @apply="applyFilters('versions')"
                     >
                       <AnalyticsPropertyFilters
                         ref="versionPropertyFiltersRefs"
                         v-model="filters.versionPropertyFilters"
                         :project-id="filters.projectId"
                         version-distribution
                       />
                     </DashboardScopedFilters>
                     <ul v-if="appliedVersionLabels.length" class="applied-scope" :aria-label="t('filters.appliedConditions')">
                       <li v-for="(label, index) in appliedVersionLabels" :key="index">{{ label }}</li>
                     </ul>
                   </div>
                   <AppVersionDistribution
                     :distribution="appVersions"
                     :failed="appVersionsFailed"
                     :loading="appVersionsLoading"
                   />
                   <Alert v-if="reportLoadErrors['core.devices']" variant="destructive">
                     <AlertTitle>{{ reportLoadErrors['core.devices'] }}</AlertTitle>
                   </Alert>
                   <DataTable v-else :busy="refreshing || devicesLoading" :rows="devices.items" :column-count="6">
                     <template #header>
                       <TableHead style="min-width: 120px">{{ t('tables.deviceId') }}</TableHead>
                       <TableHead style="min-width: 120px">{{ t('tables.model') }}</TableHead>
                       <TableHead style="min-width: 120px">{{ t('tables.registrationVersion') }}</TableHead>
                       <TableHead style="min-width: 140px">{{ t('tables.registrationTime') }}</TableHead>
                       <TableHead style="min-width: 140px">{{ t('tables.lastActive') }}</TableHead>
                       <TableHead style="min-width: 100px">{{ t('tables.status') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell>{{ row.deviceId }}</TableCell>
                       <TableCell>{{ row.deviceModel }}</TableCell>
                       <TableCell>{{ row.appVersion }}</TableCell>
                       <TableCell>{{ formatTimestamp(new Date(row.createdAt).getTime()) }}</TableCell>
                       <TableCell>{{ formatTimestamp(new Date(row.lastActiveAt).getTime()) }}</TableCell>
                       <TableCell><Badge :variant="(row.isBanned ? 'danger' : 'success') === 'danger' ? 'destructive' : 'secondary'">
                            {{ row.isBanned ? t('status.banned') : t('status.normal') }}
                          </Badge></TableCell>
                     </template>
                   </DataTable>
                   <div v-if="!reportLoadErrors['core.devices']" class="widget-footer-mini">
                      <TablePagination :disabled="refreshing || devicesLoading" :total="devices.total" :page-size="devices.pageSize" :page="devices.page" @update:page="handleDevicesPageChange" />
                   </div>
                </div>

                <!-- Sessions Table Widget -->
                <div v-else-if="isWidgetType(item, 'core.sessions')" class="widget-content" :aria-busy="Boolean(sessionsLoading)">
                   <div class="widget-header">
                      <span>{{ getWidgetLabel(item) }}</span>
                   </div>
                   <DataTable :busy="refreshing || sessionsLoading" :rows="sessions.items" :column-count="3">
                     <template #header>
                       <TableHead style="min-width: 120px">{{ t('tables.sessionId') }}</TableHead>
                       <TableHead style="min-width: 120px">{{ t('tables.duration') }}</TableHead>
                       <TableHead style="min-width: 120px">{{ t('tables.events') }}</TableHead>
                     </template>
                     <template #row="{ row }">
                       <TableCell>{{ row.sessionId }}</TableCell>
                       <TableCell>{{ formatDuration(row.sessionDurationMs) }}</TableCell>
                       <TableCell>{{ row.eventCount }}</TableCell>
                     </template>
                   </DataTable>
                   <div class="widget-footer-mini">
                      <TablePagination :disabled="refreshing || sessionsLoading" :total="sessions.total" :page-size="sessions.pageSize" :page="sessions.page" @update:page="handleSessionsPageChange" />
                   </div>
                </div>

                <!-- Trusted build-time extension widget -->
                <div v-else-if="extensionForWidget(item)" class="widget-content">
                  <div class="widget-header">
                    <span>{{ getWidgetLabel(item) }}</span>
                  </div>
                  <component
                    :is="extensionComponent(item)"
                    :project-id="filters.projectId"
                    :widget-id="item.i"
                    :config="extensionConfig(item)"
                    :date-range="extensionDateRange"
                    :locale="locale"
                    :editable="isLayoutEditable"
                    :refresh-token="extensionRefreshToken"
                    @update:config="updateExtensionWidgetConfig(item, $event)"
                  />
                </div>

                <Empty v-else><EmptyDescription>{{ t('metrics.dashboardUnsupportedWidget') }}</EmptyDescription></Empty>
              </div>
            </div>
          </component>
          <div
            v-if="dashboardGridPreview"
            class="dashboard-grid-drop-preview"
            :style="dashboardGridPreviewStyle(dashboardGridPreview)"
            aria-hidden="true"
          />
        </component>
      </div>

    </div>
    <ModalPanel v-model:open="widgetConfigDialogVisible" :title="t('metrics.widgetConfig.dialogTitle', { widget: pendingWidgetLabel })" max-width="620px">
      <form data-layout="stack" @submit.prevent>
        <div v-if="widgetConfigTargetId" class="widget-size-fields">
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.width') }}</div><NumberField v-model="widgetConfigForm.width" :min="widgetConfigMinWidth" :max="DASHBOARD_GRID.columns"><NumberFieldContent><NumberFieldInput :aria-label="t('metrics.widgetConfig.width')" /></NumberFieldContent></NumberField></div>
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.height') }}</div><NumberField v-model="widgetConfigForm.height" :min="widgetConfigMinHeight" :max="DASHBOARD_GRID.maxItemRows"><NumberFieldContent><NumberFieldInput :aria-label="t('metrics.widgetConfig.height')" /></NumberFieldContent></NumberField></div>
        </div>
        <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.customTitle') }}</div><Input :aria-label="t('metrics.widgetConfig.customTitle')" v-model="widgetConfigForm.title" maxlength="100" :placeholder="t('metrics.widgetConfig.customTitlePlaceholder')" /></div>

        <template v-if="widgetConfigType === 'core.overview'">
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.overviewMetrics') }}</div><OrderedSelectionEditor
              v-model="widgetConfigForm.overviewMetricKeys"
              :options="overviewMetricSelectionOptions"
              :placeholder="t('metrics.widgetConfig.overviewMetricsPlaceholder')"
              :empty-text="t('metrics.widgetConfig.overviewMetricsEmpty')"
              :move-up-label="t('metrics.widgetConfig.moveUp')"
              :move-down-label="t('metrics.widgetConfig.moveDown')"
            /></div>
        </template>

        <template v-else-if="widgetConfigType === 'core.counters'">
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.counterKeys') }}</div><OrderedSelectionEditor
              v-model="widgetConfigForm.counterKeys"
              :options="counterSelectionOptions"
              :placeholder="t('metrics.widgetConfig.counterKeysPlaceholder')"
              :empty-text="t('metrics.widgetConfig.counterKeysEmpty')"
              :move-up-label="t('metrics.widgetConfig.moveUp')"
              :move-down-label="t('metrics.widgetConfig.moveDown')"
              :loading="counterOptionsLoading"
            /></div>
        </template>

        <template v-else-if="widgetConfigType === 'core.governedMetric'">
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.governedMetric') }}</div><ChoicePicker :label="t('metrics.widgetConfig.governedMetric')" v-model="widgetConfigForm.metricKey" style="width: 100%" :placeholder="t('metrics.widgetConfig.governedMetricPlaceholder')" :aria-busy="analyticsMetricDefinitionsLoading" :options="[...(activeAnalyticsMetricDefinitions).map(metric => ({ value: metric.metricKey, label: localizedMetricName(metric) }))]" /></div>
          <div v-if="activeAnalyticsMetricDefinitions.some(metric => metric.metricKey === widgetConfigForm.metricKey && metric.metricType === 'UNIQUE_ACTORS')" data-slot="field">
            <div class="field-label">{{ t('metrics.widgetConfig.metricPresentation') }}</div>
            <ChoicePicker
              v-model="widgetConfigForm.metricPresentation"
              :label="t('metrics.widgetConfig.metricPresentation')"
              :options="[
                { value: 'total', label: t('metrics.widgetConfig.metricTotal') },
                { value: 'day', label: t('metrics.widgetConfig.metricDaily') },
                { value: 'week', label: t('metrics.widgetConfig.metricWeekly') },
              ]"
            />
          </div>
        </template>

        <template v-else-if="widgetConfigType === 'core.productFunnel'">
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.funnelSteps') }}</div><ChoicePicker :label="t('metrics.widgetConfig.funnelSteps')" v-model="widgetConfigForm.funnelSteps" multiple style="width: 100%" :placeholder="t('metrics.widgetConfig.funnelStepsPlaceholder')" :options="[...(activeSemanticDefinitions).map(definition => ({ value: definition.semanticKey, label: semanticDefinitionLabel(definition) }))]" /></div>
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.groupBy') }}</div><ChoicePicker :label="t('metrics.widgetConfig.groupBy')" v-model="widgetConfigForm.groupBy" clearable style="width: 100%" :placeholder="t('metrics.widgetConfig.groupByPlaceholder')" :aria-busy="analyticsPropertiesLoading" :options="[...(groupableProperties).map(item => ({ value: item.propertyKey, label: item.displayName[locale === 'zh' ? 'zh-CN' : 'en'] || item.displayName.default || item.propertyKey }))]" /></div>
          <div data-slot="field"><div class="field-label inline-flex items-center gap-2">{{ t('metrics.widgetConfig.journeyKey') }}<MetricHelpIcon :content="t('metrics.widgetConfig.journeyKeyTip')" /></div><ChoicePicker :label="t('metrics.widgetConfig.journeyKey')" v-model="widgetConfigForm.journeyKey" clearable style="width: 100%" :placeholder="t('metrics.widgetConfig.journeyKeyPlaceholder')" :aria-busy="analyticsPropertiesLoading" :options="[...(journeyKeyProperties).map(item => ({ value: item.propertyKey, label: item.displayName[locale === 'zh' ? 'zh-CN' : 'en'] || item.displayName.default || item.propertyKey }))]" />
          </div>
        </template>

        <template v-else-if="widgetConfigType === 'core.retention'">
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.cohortEvent') }}</div><ChoicePicker :label="t('metrics.widgetConfig.cohortEvent')" v-model="widgetConfigForm.cohortEvent" style="width: 100%" :placeholder="t('metrics.widgetConfig.eventPlaceholder')" :options="[...(activeSemanticDefinitions).map(definition => ({ value: definition.semanticKey, label: semanticDefinitionLabel(definition) }))]" /></div>
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.returnEvent') }}</div><ChoicePicker :label="t('metrics.widgetConfig.returnEvent')" v-model="widgetConfigForm.returnEvent" style="width: 100%" :placeholder="t('metrics.widgetConfig.eventPlaceholder')" :options="[...(activeSemanticDefinitions).map(definition => ({ value: definition.semanticKey, label: semanticDefinitionLabel(definition) }))]" /></div>
          <div data-slot="field"><div class="field-label">{{ t('metrics.widgetConfig.retentionDays') }}</div><Input :aria-label="t('metrics.widgetConfig.retentionDays')" v-model="widgetConfigForm.retentionDaysText" :placeholder="t('metrics.widgetConfig.retentionDaysPlaceholder')" /></div>
        </template>
      </form>
      <template #footer>
        <Button @click="widgetConfigDialogVisible = false" type="button" variant="outline" size="default">{{ t('buttons.cancel') }}</Button>
        <Button @click="confirmConfiguredWidget" type="button" variant="default" size="default">
          {{ widgetConfigTargetId ? t('buttons.save') : t('metrics.addWidget') }}
        </Button>
      </template>
    </ModalPanel>

    <UserJourneyDrawer
      :model-value="userJourneyVisible"
      :anchor-event="userJourneyAnchor"
      :journey="userJourney"
      :loading="userJourneyLoading"
      :window-key="userJourneyWindow"
      :properties-loading-event-ids="userJourneyPropertiesLoading"
      :present-event="eventPresentation"
      :property-definitions="analyticsProperties"
      @update:model-value="setUserJourneyVisible"
      @update:window-key="updateUserJourneyWindow"
      @reload="loadUserJourney"
      @load-properties="loadUserJourneyEventProperties"
    />

  </div>
</template>

<script setup lang="ts">
import { editableWidgetConfig } from '@/features/dashboard/editWidgetConfig'
import TablePagination from '@/components/TablePagination.vue'
import ChoicePicker from '@/components/ChoicePicker.vue'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { AlertTitle, AlertDescription, Alert } from '@/components/ui/alert'
import { NumberField, NumberFieldContent, NumberFieldInput } from '@/components/ui/number-field'
import ModalPanel from '@/components/ModalPanel.vue'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { EmptyDescription, Empty } from '@/components/ui/empty'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import DataTable from '@/components/DataTable.vue'
import { TableCell, TableHead } from '@/components/ui/table'
import { computed, nextTick, onMounted, onUnmounted, reactive, readonly, ref, watch } from 'vue'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { init, use, type ECharts } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useI18n } from '@/i18n'
import { GridLayout, GridItem } from 'vue3-grid-layout-next'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import PageHeader from '@/components/PageHeader.vue'
import DashboardDateControl from '@/components/metrics/DashboardDateControl.vue'
import DashboardNavigation from '@/components/metrics/DashboardNavigation.vue'
import DashboardScopedFilters from '@/components/metrics/DashboardScopedFilters.vue'
import DashboardEditorPanel from '@/components/metrics/DashboardEditorPanel.vue'
import AppVersionDistribution from '@/components/metrics/AppVersionDistribution.vue'
import MetricHelpIcon from '@/components/metrics/MetricHelpIcon.vue'
import SemanticEventLabel from '@/components/metrics/SemanticEventLabel.vue'
import EventLegendPopover from '@/components/metrics/EventLegendPopover.vue'
import EventPropertiesPreview from '@/components/metrics/EventPropertiesPreview.vue'
import UserJourneyDrawer from '@/components/metrics/UserJourneyDrawer.vue'
import OrderedSelectionEditor, { type OrderedSelectionOption } from '@/components/metrics/OrderedSelectionEditor.vue'
import CounterDisplayWidget from '@/features/counters/CounterDisplayWidget.vue'
import GovernedMetricWidget from '@/components/metrics/GovernedMetricWidget.vue'
import AnalyticsPropertyFilters from '@/features/analytics/AnalyticsPropertyFilters.vue'
import { trustedSchemaFilter, trustedSchemaScopeValues } from '@/features/analytics/trustedAnalyticsScope'
import { useProjectContextStore } from '@/stores/projectContext'
import { getApiErrorMessage as getErrorMessage } from '@/utils/apiError'
import { projectIdFromParam, projectRoute } from '@/utils/projectRoutes'
import {
  cloneDashboardLayout,
  dashboardSpacesForProject,
  type DashboardLayoutItem,
  type DashboardSpaceKey,
} from '@/features/dashboard/projectDashboardTemplate'
import {
  dateRangeForDashboardPreset,
  type DashboardDefaultRange,
} from '@/features/dashboard/dashboardDateRange'
import { findTopActiveAppVersion, newestObservedVersionAdoption } from '@/features/metrics/appVersionDistribution'
import type { SemanticEventPresentation } from '@/features/metrics/semanticEventPresentation'
import {
  OVERVIEW_METRIC_CATALOG,
  OVERVIEW_METRIC_KEYS,
  isOverviewMetricKey,
  resolveOverviewMetricKeys,
  resolveTrendMetricKeys,
  type OverviewMetricKey,
} from '@/features/metrics/overviewMetricCatalog'
import {
  adaptiveWidgetPageSize,
  withoutLegacyFixedPageSize,
} from '@/features/dashboard/adaptiveWidgetPageSize'
import { DASHBOARD_GRID } from '@/features/dashboard/dashboardGridContract'
import { automaticDashboardLayout, dashboardReadingOrder } from '@/features/dashboard/automaticDashboardLayout'
import {
  dashboardGridDragOption,
  dashboardGridPreviewStyle,
  dashboardGridResizeOption,
  dashboardGridOverlaps,
  type DashboardGridPreview,
} from '@/features/dashboard/dashboardGridInteraction'
import {
  getDashboardWidgetExtension,
  getDashboardWidgetExtensions,
  normalizeDashboardExtensionConfig,
  type DashboardExtensionConfig,
  type DashboardWidgetExtension,
} from '@/extensions/dashboard'
import {
  getEventCatalog,
  getSemanticDefinitions,
  getAnalyticsPropertyDefinitions,
  getTrustedSchemaPolicy,
  getAnalyticsMetricDefinitions,
  type EventCatalogEntry,
  type SemanticDefinition,
  type AnalyticsPropertyDefinition,
  type TrustedSchemaPolicy,
  type AnalyticsMetricDefinition,
} from '@/api/semantic'
import {
  getProjectDashboards,
  upsertProjectDashboard,
  type AdminDashboard,
  type DashboardDefinition,
  type DashboardWidgetDefinition,
} from '@/api/dashboard'
import { XIcon, InfoIcon, MoveIcon, SettingsIcon, EllipsisIcon } from '@lucide/vue'
import {
  getDevices,
  getEvents,
  getAppVersionDistribution,
  getMetricsOverview,
  getMetricsTrends,
  getSessions,
  getTopEvents,
  getTrafficMetrics,
  getTrafficSummary,
  getTrafficTrends,
  getTopPages,
  getTopReferrers,
  type MetricsOverview,
  type AppVersionDistribution as AppVersionDistributionData,
  type MetricsTopEvents,
  type MetricsTrends,
  type PagedResult,
  type DeviceRecord,
  type EventRecord,
  type SessionRecord,
  type TrafficMetricRecord,
  type TrafficSummary,
  type MetricsGranularity,
  type TrafficGranularity,
  type TrafficTrends,
  type TopPageItem,
  type TopReferrerItem,
  getProductFunnel,
  getProductRetention,
  getCounters,
  type FunnelResponse,
  type RetentionResponse,
  type CounterItem,
  type AnalyticsPropertyFilter,
} from '@/api/metrics'
import { buildEventRecordQuery } from '@/features/metrics/eventRecordQuery'
import { useUserJourney } from '@/features/metrics/useUserJourney'

use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

// --- 1. Types & Interfaces ---
type DashboardItem = DashboardLayoutItem

interface DashboardAnalyticsConfig {
  funnel?: {
    steps: string[]
    groupBy?: string
    journeyKey?: string
  }
  retention?: {
    cohortEvent: string
    returnEvent: string
    days: number[]
  }
}

// --- 2. State & Basic Setup ---
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const analyticsQueryErrorMessages = computed(() => ({
  ANALYTICS_QUERY_RANGE_EXCEEDED: t('analysisConfig.errorCodes.range'),
  ANALYTICS_QUERY_BUDGET_EXCEEDED: t('analysisConfig.errorCodes.budget'),
  ANALYTICS_QUERY_TIMEOUT: t('analysisConfig.errorCodes.timeout'),
  ANALYTICS_DISTRIBUTION_CARDINALITY_EXCEEDED: t('analysisConfig.errorCodes.cardinality'),
}))
const getAnalyticsQueryErrorMessage = (error: unknown, fallback: string) =>
  getErrorMessage(error, fallback, analyticsQueryErrorMessages.value)
const projectContext = useProjectContextStore()
const { activeProjects: projects, selectedProjectId, selectedProject } = storeToRefs(projectContext)

const routeProjectId = computed(() => {
  return projectIdFromParam(route.params.projectId)
})

const refreshing = ref(false)
const reportLoadErrors = reactive<Record<string, string>>({})
const analyticsPropertyFiltersRef = ref<{ commit: () => boolean } | null>(null)
const versionPropertyFiltersRefs = ref<{ commit: () => boolean }[]>([])
const isLayoutEditable = ref(false)
const dashboardGridSpacing: [number, number] = [DASHBOARD_GRID.gap, DASHBOARD_GRID.gap]
const dashboardGridStyle = {
  '--dashboard-grid-column-pitch': `calc((100% - ${DASHBOARD_GRID.gap}px) / ${DASHBOARD_GRID.columns})`,
  '--dashboard-grid-row-pitch': `${DASHBOARD_GRID.rowHeight + DASHBOARD_GRID.gap}px`,
  '--dashboard-grid-offset': `${DASHBOARD_GRID.gap}px`,
}
const dashboardGridPreview = ref<DashboardGridPreview | null>(null)
const serverDashboards = ref<AdminDashboard[]>([])
const dashboardSpaces = computed(() => dashboardSpacesForProject(
  selectedProject.value?.analysisTemplate ?? 'app',
  serverDashboards.value,
))
const activeSpace = ref<DashboardSpaceKey>(dashboardSpaces.value[0]!.key)
const dashboardLayout = ref<DashboardItem[]>([])
type PresentationMode = NonNullable<DashboardDefinition['layoutMode']> | 'legacy'
const layoutMode = ref<PresentationMode>('automatic')
const automaticLayout = (items = dashboardLayout.value) => automaticDashboardLayout(
  items,
  item => metricDefinitionForWidget(item)?.metricType,
  isDetailWorkspace.value,
)
const renderedDashboardItems = computed(() => {
  if (isLayoutEditable.value) return dashboardLayout.value
  if (layoutMode.value !== 'automatic') return dashboardReadingOrder(dashboardLayout.value)
  const range = extensionDateRange.value
  const items = range && range[0] === range[1]
    ? dashboardLayout.value.filter(item => widgetTrendInterval(item) !== 'day')
    : dashboardLayout.value
  return automaticLayout(items)
})
const reportSectionTargetId = (id: string) => `report-widget-${id}`
const reportSections = computed(() => renderedDashboardItems.value.flatMap(item => {
  const label = item.config?.sectionLabel
  if (!label || typeof label !== 'object' || Array.isArray(label)) return []
  const localized = localizedCounterText(label as Record<string, string>)
  return localized ? [{ id: item.i, label: localized }] : []
}))
const moveToReportSection = (id: string) => {
  const target = document.getElementById(reportSectionTargetId(id))
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'start' })
}
const usesSavedCoordinates = computed(() => layoutMode.value !== 'automatic'
  && !dashboardLayout.value.some(item => dashboardGridOverlaps(item, dashboardLayout.value)))
const readingCardStyle = (item: DashboardItem) => ({
  '--dashboard-card-start': item.x + 1,
  '--dashboard-card-span': item.w,
  '--dashboard-card-top': item.y + 1,
  '--dashboard-card-height': item.h,
})
const editableCanvasProps = computed(() => ({
  layout: dashboardLayout.value,
  colNum: DASHBOARD_GRID.columns,
  rowHeight: DASHBOARD_GRID.rowHeight,
  margin: dashboardGridSpacing,
  containerPadding: dashboardGridSpacing,
  isDraggable: !dashboardSaving.value,
  isResizable: !dashboardSaving.value,
  verticalCompact: false,
  useCssTransforms: true,
}))
const replaceEditedLayout = (layout: DashboardItem[]) => {
  if (isLayoutEditable.value && !dashboardSaving.value) dashboardLayout.value = layout
}
const editableTileProps = (item: DashboardItem) => ({
  x: item.x, y: item.y, w: item.w, h: item.h, i: item.i,
  minW: item.minW ?? 1, minH: item.minH ?? 1, maxH: DASHBOARD_GRID.maxItemRows,
  dragAllowFrom: '.widget-header-bar',
  dragOption: dashboardGridDragOption,
  resizeOption: dashboardGridResizeOption,
})
const dashboardDefaultRange = ref<DashboardDefaultRange>('7d')
const dateRangeInitialized = ref(false)
const scopedFiltersOpen = ref(false)
const versionFiltersOpen = ref(false)
const dashboardSaving = ref(false)
const layoutBeforeEditing = ref<DashboardItem[] | null>(null)
let layoutModeBeforeEditing: typeof layoutMode.value = 'automatic'

// Filters & Params
const filters = reactive({
  projectId: '',
  dateRange: null as string[] | null,
  granularity: 'day' as MetricsGranularity,
  topEventsLimit: 10,
  eventType: '',
  eventSchemaSelection: 'all',
  userId: '',
  resolvedActorId: '',
  deviceId: '',
  sessionId: '',
  apiKey: '',
  isBanned: '',
  propertyFilters: [] as AnalyticsPropertyFilter[],
  versionPropertyFilters: [] as AnalyticsPropertyFilter[],
})
const extensionRefreshToken = ref(0)

type MetricsRequestSnapshot = Readonly<{
  dateRange: readonly string[] | null
  granularity: MetricsGranularity
  topEventsLimit: number
  eventType: string
  eventSchemaVersion?: number
  userId: string
  resolvedActorId: string
  deviceId: string
  sessionId: string
  apiKey: string
  isBanned: string
  propertyFilters: string
  versionPropertyFilters: string
  eventsPage: number
  devicesPage: number
  sessionsPage: number
  trafficPage: number
}>

type ProjectRequestContext = {
  projectId: string
  projectGeneration: number
  requestGeneration: number
  snapshot: MetricsRequestSnapshot
}
type AppliedMetricsFilters = Omit<MetricsRequestSnapshot,
  'eventsPage' | 'devicesPage' | 'sessionsPage' | 'trafficPage'>

let projectContextGeneration = 0
let metricsRequestGeneration = 0
const captureFilterSnapshot = (): AppliedMetricsFilters => ({
  dateRange: Array.isArray(filters.dateRange) ? [...filters.dateRange] : null,
  granularity: filters.granularity,
  topEventsLimit: filters.topEventsLimit,
  eventType: filters.eventType,
  eventSchemaVersion: filters.eventSchemaSelection === 'default'
    ? defaultEventSchemaVersion.value
    : filters.eventSchemaSelection === 'all' ? undefined : Number(filters.eventSchemaSelection),
  userId: filters.userId,
  resolvedActorId: filters.resolvedActorId,
  deviceId: filters.deviceId,
  sessionId: filters.sessionId,
  apiKey: filters.apiKey,
  isBanned: filters.isBanned,
  propertyFilters: filters.propertyFilters.length ? JSON.stringify(filters.propertyFilters) : '',
  versionPropertyFilters: filters.versionPropertyFilters.length ? JSON.stringify(filters.versionPropertyFilters) : '',
})
// `filters` is the editable form state; requests only read this committed snapshot.
// This prevents half-entered filters from triggering competing request batches.
const appliedFilters = ref<AppliedMetricsFilters>(captureFilterSnapshot())
const extensionDateRange = computed<readonly [string, string] | null>(() =>
  Array.isArray(appliedFilters.value.dateRange) && appliedFilters.value.dateRange.length === 2
    ? [appliedFilters.value.dateRange[0]!, appliedFilters.value.dateRange[1]!] as const
    : null,
)
const commitFilterSnapshot = () => {
  appliedFilters.value = captureFilterSnapshot()
}
const captureMetricsSnapshot = (): MetricsRequestSnapshot => ({
  ...appliedFilters.value,
  eventsPage: events.page,
  devicesPage: devices.page,
  sessionsPage: sessions.page,
  trafficPage: traffic.page,
})
const captureProjectContext = (): ProjectRequestContext => ({
  projectId: filters.projectId,
  projectGeneration: projectContextGeneration,
  requestGeneration: metricsRequestGeneration,
  snapshot: captureMetricsSnapshot(),
})
const beginRefreshContext = () => {
  metricsRequestGeneration += 1
  return captureProjectContext()
}
const isCurrentProjectScope = (context: ProjectRequestContext) =>
  context.projectGeneration === projectContextGeneration
  && context.projectId === filters.projectId
const isCurrentProjectContext = (context: ProjectRequestContext) =>
  isCurrentProjectScope(context) && context.requestGeneration === metricsRequestGeneration

// Metrics Data Collections
const overview = ref<MetricsOverview | null>(null)
const appVersions = ref<AppVersionDistributionData | null>(null)
const versionAdoption = computed(() => newestObservedVersionAdoption(appVersions.value))
const appVersionsFailed = ref(false)
const trends = ref<MetricsTrends | null>(null)
const topEvents = ref<MetricsTopEvents | null>(null)
const trafficTrends = ref<TrafficTrends | null>(null)
const trafficSummary = ref<TrafficSummary | null>(null)
const topPages = ref<TopPageItem[]>([])
const topReferrers = ref<TopReferrerItem[]>([])
const productFunnel = ref<FunnelResponse | null>(null)
const retention = ref<RetentionResponse | null>(null)
const legacyRetentionHelp = computed(() => {
  const result = retention.value
  const definition = t('metrics.help.retention')
  if (!result || result.observationComplete) return definition
  return definition + ' ' + t('metrics.retentionObservationPartial', {
    cohortEnd: formatTimestamp(result.rangeEnd),
    observationEnd: formatTimestamp(result.observationEnd),
    requestedObservationEnd: formatTimestamp(result.requestedObservationEnd),
  })
})
const dashboardAnalyticsConfig = ref<DashboardAnalyticsConfig>({})
const semanticEventCatalog = ref<EventCatalogEntry[]>([])
const semanticDefinitions = ref<SemanticDefinition[]>([])
const analyticsProperties = ref<AnalyticsPropertyDefinition[]>([])
const analyticsPropertiesLoading = ref(false)
const analyticsMetricDefinitions = ref<AnalyticsMetricDefinition[]>([])
const analyticsMetricDefinitionsLoading = ref(false)
const trustedSchemaPolicy = ref<TrustedSchemaPolicy | null>(null)
const trustedSchemaPolicyLoadFailed = ref(false)
let trustedSchemaPolicyRequest = Promise.resolve()
let trustedSchemaPolicyGeneration = 0
const EVENT_SCHEMA_VERSION_KEY = 'event_schema_version'
const parseEventSchemaVersion = (value: string): number | undefined => {
  const version = Number(value)
  return Number.isInteger(version) && version > 0 && version <= 2147483647 && String(version) === value
    ? version
    : undefined
}
const defaultEventSchemaVersion = computed(() => {
  const policy = trustedSchemaPolicy.value
  if (policy?.propertyKey !== EVENT_SCHEMA_VERSION_KEY || policy.trustedValues.length !== 1) return undefined
  return parseEventSchemaVersion(policy.trustedValues[0]!)
})
const missingTrustedEventSchema = ref<number | null>(null)
const eventSchemaVersions = computed(() => {
  const property = analyticsProperties.value.find(item => item.propertyKey === EVENT_SCHEMA_VERSION_KEY)
  const versions = (property?.allowedValues ?? []).flatMap(value => {
    const version = parseEventSchemaVersion(value)
    return version === undefined ? [] : [version]
  })
  const defaultVersion = defaultEventSchemaVersion.value
  if (defaultVersion !== undefined) versions.push(defaultVersion)
  return [...new Set(versions)].sort((a, b) => b - a)
})
const historicalEventSchemaVersions = computed(() =>
  eventSchemaVersions.value.filter(version => version !== defaultEventSchemaVersion.value),
)

const appliedTrustedScopeValues = computed(() => trustedSchemaScopeValues(
  isDetailWorkspace.value ? appliedFilters.value.versionPropertyFilters : appliedFilters.value.propertyFilters,
  trustedSchemaPolicy.value,
))
const hasAppliedTrustedScope = computed(() => appliedTrustedScopeValues.value !== null)

const trustedScopeAlert = computed(() => {
  if (trustedSchemaPolicyLoadFailed.value) {
    return {
      type: 'warning' as const,
      title: t('analyticsFilters.trustedScopeLoadFailedTitle'),
      description: t('analyticsFilters.trustedScopeLoadFailedDescription'),
    }
  }
  const policy = trustedSchemaPolicy.value
  if (!policy) {
    return {
      type: 'warning' as const,
      title: t('analyticsFilters.ungovernedScopeTitle'),
      description: t('analyticsFilters.ungovernedScopeDescription'),
    }
  }
  if (!hasAppliedTrustedScope.value) {
    return {
      type: 'warning' as const,
      title: t('analyticsFilters.diagnosticScopeTitle'),
      description: t('analyticsFilters.diagnosticScopeDescription', {
        key: policy.propertyKey,
        values: policy.trustedValues.join(', '),
      }),
    }
  }
  return {
    type: 'success' as const,
    title: t('analyticsFilters.trustedScopeTitle'),
    description: t('analyticsFilters.trustedScopeDescription', {
      key: policy.propertyKey,
      values: appliedTrustedScopeValues.value?.join(', ') ?? '',
    }),
  }
})

// Paged Results
const events = reactive<PagedResult<EventRecord>>({ projectId: '', rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })
let eventRecordsRequestGeneration = 0
const pageRequests = { devices: 0, sessions: 0, traffic: 0 }
const devices = reactive<PagedResult<DeviceRecord>>({ projectId: '', rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })
const sessions = reactive<PagedResult<SessionRecord>>({ projectId: '', rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })
const traffic = reactive<PagedResult<TrafficMetricRecord>>({ projectId: '', rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })

const {
  visible: userJourneyVisible,
  loading: userJourneyLoading,
  anchor: userJourneyAnchor,
  journey: userJourney,
  windowKey: userJourneyWindow,
  propertiesLoadingEventIds: userJourneyPropertiesLoading,
  load: loadUserJourney,
  open: openUserJourney,
  loadProperties: loadUserJourneyEventProperties,
  setVisible: setUserJourneyVisible,
  updateWindow: updateUserJourneyWindow,
  clearProjectState: clearUserJourneyProjectState,
} = useUserJourney({
  projectId: () => filters.projectId,
  onLoadFailure: (error, kind) => {
    const fallback = kind === 'journey'
      ? t('errors.userJourneyFailed')
      : t('errors.eventPropertiesFailed')
    toast.error(getErrorMessage(error, fallback))
  },
})

// Dialogs & Form
const widgetConfigDialogVisible = ref(false)
const widgetConfigType = ref('')
const widgetConfigTargetId = ref('')
const widgetConfigForm = reactive({
  title: '',
  width: 6,
  height: 8,
  funnelSteps: [] as string[],
  groupBy: '',
  journeyKey: '',
  cohortEvent: '',
  returnEvent: '',
  retentionDaysText: '1, 7, 30',
  overviewMetricKeys: [] as string[],
  initialOverviewMetricKeys: [] as string[],
  counterKeys: [] as string[],
  initialCounterKeys: [] as string[],
  metricKey: '',
  metricPresentation: 'total',
})
const counterOptions = ref<CounterItem[]>([])
const counterOptionsLoading = ref(false)
const widgetConfigTarget = computed(() =>
  dashboardLayout.value.find((item) => item.i === widgetConfigTargetId.value),
)
const widgetConfigMinWidth = computed(() => widgetConfigTarget.value?.minW ?? 1)
const widgetConfigMinHeight = computed(() => widgetConfigTarget.value?.minH ?? 1)
const activeSemanticDefinitions = computed(() => semanticDefinitions.value
  .filter((definition) => definition.isActive)
  .sort((left, right) => left.semanticKey.localeCompare(right.semanticKey)))
const groupableProperties = computed(() => analyticsProperties.value
  .filter((item) => item.active && item.groupable && !item.sensitive)
  .sort((left, right) => left.propertyKey.localeCompare(right.propertyKey)))
const journeyKeyProperties = computed(() => analyticsProperties.value
  .filter((item) => item.active && item.journeyKey && !item.sensitive)
  .sort((left, right) => left.propertyKey.localeCompare(right.propertyKey)))
const activeAnalyticsMetricDefinitions = computed(() => analyticsMetricDefinitions.value
  .filter(metric => metric.active)
  .sort((left, right) => localizedMetricName(left).localeCompare(localizedMetricName(right))))
const availableOverviewMetricKeySet = computed(() => new Set(
  resolveOverviewMetricKeys(undefined, overview.value?.availableMetricKeys ?? []),
))
const overviewMetricSelectionOptions = computed<OrderedSelectionOption[]>(() =>
  OVERVIEW_METRIC_CATALOG.map(metric => {
    const available = availableOverviewMetricKeySet.value.has(metric.key)
    return {
      key: metric.key,
      label: t(metric.labelKey),
      description: t(metric.helpKey),
      disabled: !available,
      disabledReason: !available && metric.kind === 'business'
        ? t('metrics.widgetConfig.semanticMappingRequired')
        : undefined,
    }
  }),
)

const localizedCounterText = (value: Record<string, string> | string | null) => {
  if (!value) return ''
  if (typeof value === 'string') return value
  const preferred = locale.value === 'zh'
    ? ['zh-CN', 'zh', 'default', 'en']
    : ['en', 'default', 'zh-CN', 'zh']
  return preferred.map(key => value[key]).find(Boolean) || Object.values(value)[0] || ''
}
const localizedMetricName = (metric: AnalyticsMetricDefinition) =>
  localizedCounterText(metric.displayName) || metric.metricKey
const counterSelectionOptions = computed<OrderedSelectionOption[]>(() => {
  const availableOptions = counterOptions.value.map(counter => ({
    key: counter.key,
    label: localizedCounterText(counter.displayName) || counter.key,
    description: counter.description || counter.key,
  }))
  const availableKeys = new Set(availableOptions.map(option => option.key))
  const unavailableOptions = widgetConfigForm.initialCounterKeys
    .filter(key => !availableKeys.has(key))
    .map(key => ({
      key,
      label: key,
      description: t('metrics.widgetConfig.unavailableCounterDescription'),
      disabled: true,
      disabledReason: t('metrics.widgetConfig.unavailableCounterKey'),
    }))
  return [...availableOptions, ...unavailableOptions]
})

// Loading States
const overviewLoading = ref(false)
const appVersionsLoading = ref(false)
const trendsLoading = ref(false)
const topEventsLoading = ref(false)
const eventsLoading = ref(false)
const devicesLoading = ref(false)
const sessionsLoading = ref(false)
const trafficLoading = ref(false)
const trafficTrendsLoading = ref(false)
const trafficSummaryLoading = ref(false)
const topPagesLoading = ref(false)
const topReferrersLoading = ref(false)
const productFunnelLoading = ref(false)
const retentionLoading = ref(false)

// --- 3. Utility Functions ---
const cleanParams = <T extends Record<string, unknown>>(params: T): T => {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null)
  ) as T
}

const rangeParams = (snapshot: MetricsRequestSnapshot = captureMetricsSnapshot()) => {
  if (Array.isArray(snapshot.dateRange) && snapshot.dateRange.length === 2) {
    return { from: snapshot.dateRange[0], to: snapshot.dateRange[1] }
  }
  return {}
}

const semanticEventByRawKey = computed(() => {
  const entries = new Map<string, EventCatalogEntry>()
  for (const entry of semanticEventCatalog.value) {
    entries.set(entry.rawKey, entry)
    if (entry.mapped && entry.semanticKey && !entries.has(entry.semanticKey)) {
      entries.set(entry.semanticKey, entry)
    }
  }
  return entries
})

const semanticDefinitionByKey = computed(() => new Map(
  semanticDefinitions.value.map((definition) => [definition.semanticKey, definition]),
))

const eventPresentation = (eventKey: string): SemanticEventPresentation => {
  const catalogEntry = semanticEventByRawKey.value.get(eventKey)
  const semanticKey = catalogEntry?.semanticKey || eventKey
  const definition = semanticDefinitionByKey.value.get(semanticKey)
  const displayName = definition?.displayName || catalogEntry?.displayName || null
  return {
    eventKey,
    displayName,
    description: definition?.description || catalogEntry?.description || null,
    knownBusinessName: Boolean(displayName && Object.values(displayName).some(Boolean)),
  }
}
const currentEventLegendEvents = computed(() =>
  events.items.map(event => eventPresentation(event.eventType)),
)
const eventFilterOptions = computed(() => {
  const options = new Map<string, { value: string; label: string }>()
  for (const entry of semanticEventCatalog.value) {
    const value = entry.mapped && entry.semanticKey ? `semantic:${entry.semanticKey}` : `raw:${entry.rawKey}`
    if (!options.has(value)) {
      options.set(value, {
        value,
        label: localizedCounterText(eventPresentation(entry.rawKey).displayName ?? null) || entry.rawKey,
      })
    }
  }
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label, locale.value))
})
const semanticDefinitionLabel = (definition: SemanticDefinition) => {
  const preferred = locale.value === 'zh'
    ? ['zh-CN', 'zh', 'default', 'en']
    : ['en', 'default', 'zh-CN', 'zh']
  const name = preferred.map((key) => definition.displayName[key]).find(Boolean)
    || Object.values(definition.displayName)[0]
  return name ? `${name} · ${definition.semanticKey}` : definition.semanticKey
}

const requireProject = () => {
  if (!filters.projectId) {
    toast.warning(t('errors.selectProject'))
    return false
  }
  return true
}
// --- 4. Layout Management ---
const activeSpaceDefinition = computed(() =>
  dashboardSpaces.value.find((space) => space.key === activeSpace.value) ?? dashboardSpaces.value[0]!,
)
const reportHelp = computed(() => layoutVisible.value && !isLayoutEditable.value
  ? activeSpaceDefinition.value.description : undefined)
const isDetailWorkspace = computed(() => activeSpaceDefinition.value.detailFilters)
const isProjectOverview = computed(() => !isDetailWorkspace.value && activeSpace.value
  === (serverDashboards.value.find(dashboard => dashboard.isActive && dashboard.isDefault)?.dashboardKey
    ?? dashboardSpaces.value.find(space => !space.detailFilters)?.key))
const activeReportTitle = computed(() => {
  const space = activeSpaceDefinition.value
  if (space.detailFilters) return t('metrics.viewModes.details')
  const preferred = locale.value === 'zh' ? ['zh-CN', 'zh', 'default', 'en'] : ['en', 'default', 'zh-CN', 'zh']
  return space.labelKey ? t(space.labelKey) : preferred.map(key => space.displayName[key]).find(Boolean)
    || Object.values(space.displayName)[0] || space.key
})
const trendGranularities = ['hour', 'day'] as const
const trafficGranularities = [...trendGranularities, 'week', 'month', 'year'] as const
const isTrendGranularity = (value: unknown): value is MetricsGranularity =>
  trendGranularities.some(granularity => granularity === value)
const isTrafficGranularity = (value: unknown): value is TrafficGranularity =>
  trafficGranularities.some(granularity => granularity === value)
const hasTrendCharts = computed(() => dashboardLayout.value.some(item => {
  const type = resolvedWidgetType(item)
  const granularity = item.config?.granularity
  return (type === 'core.trends' && !isTrendGranularity(granularity))
    || (type === 'core.trafficTrends' && !isTrafficGranularity(granularity))
}))
const hasEventFilterCharts = computed(() => !isDetailWorkspace.value && dashboardLayout.value.some(item => {
  const type = resolvedWidgetType(item)
  return type !== null && ['core.overview', 'core.trends', 'core.topEvents', 'core.productFunnel', 'core.retention'].includes(type)
}))

const hasDetailWidget = (types: readonly string[]) => isDetailWorkspace.value
  && dashboardLayout.value.some(item => types.some(type => isWidgetType(item, type)))
const hasEventRecords = computed(() => hasDetailWidget(['core.events']))
const hasUserIdFilter = computed(() => hasDetailWidget(['core.events', 'core.sessions', 'core.traffic']))
const hasDeviceIdFilter = computed(() => hasDetailWidget(['core.events', 'core.devices', 'core.sessions', 'core.traffic']))
const hasVersionDistribution = computed(() => hasDetailWidget(['core.devices']))
const hasScopedFilters = computed(() => hasDeviceIdFilter.value || hasEventFilterCharts.value || hasTrendCharts.value)
const readAppliedProperties = (serialized: string): AnalyticsPropertyFilter[] => serialized
  ? JSON.parse(serialized) as AnalyticsPropertyFilter[]
  : []
const propertyConditionLabels = (serialized: string) => readAppliedProperties(serialized).map(condition => {
    const definition = analyticsProperties.value.find(property => property.propertyKey === condition.propertyKey)
    const name = localizedCounterText(definition?.displayName ?? null) || condition.propertyKey
    const value = condition.operator === 'EXISTS' ? t('analyticsFilters.exists') : condition.values.join(', ')
    return t('filters.appliedCondition', { name, value })
})
const appliedChartLabels = computed(() => [
  ...(hasTrendCharts.value && appliedFilters.value.granularity === 'hour' ? [t('filters.hourly')] : []),
  ...(hasEventFilterCharts.value ? propertyConditionLabels(appliedFilters.value.propertyFilters) : []),
])
const appliedVersionLabels = computed(() => propertyConditionLabels(appliedFilters.value.versionPropertyFilters))
const appliedScopeLabels = computed(() => {
  if (!isDetailWorkspace.value) return appliedChartLabels.value
  const snapshot = appliedFilters.value
  return [
    hasUserIdFilter.value && snapshot.userId ? t('filters.appliedCondition', { name: t('filters.userId'), value: snapshot.userId }) : '',
    hasEventRecords.value && snapshot.resolvedActorId ? t('filters.appliedCondition', { name: t('filters.resolvedActorId'), value: snapshot.resolvedActorId }) : '',
    hasEventRecords.value && snapshot.eventType ? t('filters.appliedCondition', {
      name: t('tables.eventType'),
      value: eventFilterOptions.value.find(item => item.value === snapshot.eventType)?.label ?? snapshot.eventType,
    }) : '',
    hasDeviceIdFilter.value && snapshot.deviceId ? t('filters.appliedCondition', { name: t('filters.deviceId'), value: snapshot.deviceId }) : '',
  ].filter(Boolean)
})
const restoreScopedDraft = () => {
  const snapshot = appliedFilters.value
  filters.granularity = snapshot.granularity
  filters.userId = snapshot.userId
  filters.resolvedActorId = snapshot.resolvedActorId
  filters.deviceId = snapshot.deviceId
  filters.eventType = snapshot.eventType
  filters.propertyFilters = readAppliedProperties(snapshot.propertyFilters)
  filters.versionPropertyFilters = readAppliedProperties(snapshot.versionPropertyFilters)
}
const setScopedFiltersOpen = (open: boolean) => {
  if (open) restoreScopedDraft()
  scopedFiltersOpen.value = open
}
const setVersionFiltersOpen = (open: boolean) => {
  if (open) restoreScopedDraft()
  versionFiltersOpen.value = open
}

const widgetLabelKeys: Record<string, string> = {
  'core.overview': 'metrics.overview',
  'core.trends': 'metrics.trends',
  'core.topEvents': 'metrics.topEvents',
  'core.productFunnel': 'metrics.productFunnel',
  'core.retention': 'metrics.retention',
  'core.trafficOverview': 'metrics.trafficOverview',
  'core.trafficTrends': 'metrics.trafficTrends',
  'core.topPages': 'metrics.topPages',
  'core.topReferrers': 'metrics.topReferrers',
  'core.counters': 'metrics.counters',
  'core.governedMetric': 'metrics.governedMetric.title',
  'core.events': 'metrics.events',
  'core.devices': 'metrics.devices',
  'core.sessions': 'metrics.sessions',
  'core.traffic': 'metrics.traffic',
}

const pendingWidgetLabel = computed(() => {
  const key = widgetConfigType.value ? widgetLabelKeys[widgetConfigType.value] : ''
  return key ? t(key) : ''
})

const removeWidget = (id: string) => {
  const removed = dashboardLayout.value.find((item) => item.i === id)
  const removedType = removed ? resolvedWidgetType(removed) : null
  dashboardLayout.value = dashboardLayout.value.filter(item => item.i !== id)
  if (removedType === 'core.productFunnel') {
    const next = { ...dashboardAnalyticsConfig.value }
    delete next.funnel
    dashboardAnalyticsConfig.value = next
  }
  if (removedType === 'core.retention') {
    const next = { ...dashboardAnalyticsConfig.value }
    delete next.retention
    dashboardAnalyticsConfig.value = next
  }
}

const resetToDefaultLayout = () => {
  if (dashboardSaving.value) return
  layoutMode.value = 'automatic'
  dashboardLayout.value = automaticLayout()
  void nextTick(handleLayoutUpdated)
}

const startLayoutEditing = () => {
  if (!layoutVisible.value || isLayoutEditable.value) return
  layoutBeforeEditing.value = JSON.parse(JSON.stringify(dashboardLayout.value))
  layoutModeBeforeEditing = layoutMode.value
  if (layoutMode.value === 'automatic') dashboardLayout.value = automaticLayout()
  isLayoutEditable.value = true
}

const clearDashboardGridPreview = () => {
  dashboardGridPreview.value = null
}

const handleDashboardGridMove = (id: string | number, x: number, y: number) => {
  if (dashboardSaving.value) return
  const item = dashboardLayout.value.find(candidate => candidate.i === String(id))
  if (!item) return
  layoutMode.value = 'custom'
  dashboardGridPreview.value = { i: item.i, x, y, w: item.w, h: item.h }
}

const handleDashboardGridResize = (id: string | number, h: number, w: number) => {
  if (dashboardSaving.value) return
  const item = dashboardLayout.value.find(candidate => candidate.i === String(id))
  if (!item) return
  layoutMode.value = 'custom'
  dashboardGridPreview.value = { i: item.i, x: item.x, y: item.y, w, h }
}

const cancelLayoutEditing = () => {
  if (dashboardSaving.value) return
  if (layoutBeforeEditing.value) {
    dashboardLayout.value = JSON.parse(JSON.stringify(layoutBeforeEditing.value))
    layoutMode.value = layoutModeBeforeEditing
    syncAnalyticsConfigFromLayout()
  }
  layoutBeforeEditing.value = null
  isLayoutEditable.value = false
  void nextTick(handleLayoutUpdated)
}

const availableWidgetTypes = computed(() => {
  const present = new Set(dashboardLayout.value.map((item) => resolvedWidgetType(item)))
  const coreWidgets = activeSpaceDefinition.value.widgetTemplates
    .filter((item) => item.type
      && (item.type === 'core.governedMetric' || !present.has(item.type)))
    .map((item) => ({
      type: item.type as string,
      label: t(widgetLabelKeys[item.type as string] || 'metrics.dashboardUnsupportedWidget'),
    }))
  const extensionWidgets = getDashboardWidgetExtensions(activeSpace.value)
    .filter((extension) => !present.has(extension.type))
    .map((extension) => ({
      type: extension.type,
      label: extensionDisplayName(extension),
    }))
  return [...coreWidgets, ...extensionWidgets]
})
const appendExtensionWidget = (type: string) => {
  const extension = getDashboardWidgetExtension(type)
  if (!extension || !extension.spaces.includes(activeSpace.value)) return
  if (dashboardLayout.value.some((item) => resolvedWidgetType(item) === type)) return
  const nextY = dashboardLayout.value.reduce(
    (bottom, item) => Math.max(bottom, item.y + item.h),
    0,
  )
  const config = extension.defaultConfig === undefined
    ? undefined
    : normalizeDashboardExtensionConfig(extension, extension.defaultConfig) || undefined
  if (extension.configRequired && config === undefined) return
  const idPrefix = extension.type.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)
  dashboardLayout.value.push({
    i: `${idPrefix}_${Date.now()}`,
    type: extension.type,
    x: 0,
    y: nextY,
    w: extension.defaultLayout.w,
    h: extension.defaultLayout.h,
    minW: extension.defaultLayout.minW,
    minH: extension.defaultLayout.minH,
    config,
  })
}

const appendWidgetType = (type: string, config?: Record<string, unknown>) => {
  if (type !== 'core.governedMetric'
    && dashboardLayout.value.some((item) => resolvedWidgetType(item) === type)) return
  const template = activeSpaceDefinition.value.widgetTemplates.find((item) => item.type === type)
  if (!template) return
  const nextY = dashboardLayout.value.reduce(
    (bottom, item) => Math.max(bottom, item.y + item.h),
    0,
  )
  dashboardLayout.value.push({
    ...JSON.parse(JSON.stringify(template)),
    i: `${template.i.replace(/_default$/, '')}_${Date.now()}`,
    x: 0,
    y: nextY,
    config,
  })
  if (type === 'core.productFunnel' && Array.isArray(config?.steps)) {
    dashboardAnalyticsConfig.value = {
      ...dashboardAnalyticsConfig.value,
      funnel: {
        steps: config.steps as string[],
        groupBy: typeof config.groupBy === 'string' ? config.groupBy : undefined,
        journeyKey: typeof config.journeyKey === 'string' ? config.journeyKey : undefined,
      },
    }
  }
  if (type === 'core.retention'
    && typeof config?.cohortEvent === 'string'
    && typeof config.returnEvent === 'string'
    && Array.isArray(config.days)) {
    dashboardAnalyticsConfig.value = {
      ...dashboardAnalyticsConfig.value,
      retention: {
        cohortEvent: config.cohortEvent,
        returnEvent: config.returnEvent,
        days: config.days as number[],
      },
    }
  }
  nextTick(() => void refreshAll())
}

const resetWidgetConfigForm = () => {
  Object.assign(widgetConfigForm, {
    title: '',
    width: 6,
    height: 8,
    funnelSteps: [],
    groupBy: '',
    journeyKey: '',
    cohortEvent: '',
    returnEvent: '',
    retentionDaysText: '1, 7, 30',
    overviewMetricKeys: [],
    initialOverviewMetricKeys: [],
    counterKeys: [],
    initialCounterKeys: [],
    metricKey: '',
    metricPresentation: 'total',
  })
}

const prepareOverviewMetricSelection = async (useAvailableDefaults: boolean) => {
  if (!overview.value && filters.projectId) {
    await loadOverview()
  }
  if (useAvailableDefaults && widgetConfigType.value === 'core.overview'
    && widgetConfigForm.overviewMetricKeys.length === 0) {
    widgetConfigForm.overviewMetricKeys = resolveOverviewMetricKeys(
      undefined,
      overview.value?.availableMetricKeys ?? [],
    )
  }
}

const loadCounterConfigurationOptions = async (selectAllWhenUnconfigured: boolean) => {
  const projectId = filters.projectId
  if (!projectId) return
  counterOptionsLoading.value = true
  try {
    const response = await getCounters({ projectId })
    if (filters.projectId !== projectId || widgetConfigType.value !== 'core.counters') return
    counterOptions.value = response.data.data.items
    if (selectAllWhenUnconfigured && widgetConfigForm.counterKeys.length === 0) {
      widgetConfigForm.counterKeys = response.data.data.items.map(counter => counter.key)
    }
  } catch (error) {
    if (filters.projectId === projectId) {
      counterOptions.value = []
      toast.error(getErrorMessage(error, t('errors.countersFailed')))
    }
  } finally {
    if (filters.projectId === projectId) counterOptionsLoading.value = false
  }
}

const canConfigureWidget = (item: DashboardItem) => {
  const type = resolvedWidgetType(item)
  return Boolean(type && !getDashboardWidgetExtension(type))
}

const openWidgetConfig = (item: DashboardItem) => {
  const type = resolvedWidgetType(item)
  if (!type || getDashboardWidgetExtension(type)) return
  resetWidgetConfigForm()
  widgetConfigTargetId.value = item.i
  widgetConfigType.value = type
  widgetConfigForm.title = typeof item.config?.title === 'string' ? item.config.title : ''
  widgetConfigForm.width = item.w
  widgetConfigForm.height = item.h
  if (type === 'core.overview') {
    const configuredKeys = Array.isArray(item.config?.metricKeys)
      ? item.config.metricKeys.filter(isOverviewMetricKey)
      : []
    widgetConfigForm.overviewMetricKeys = configuredKeys
    widgetConfigForm.initialOverviewMetricKeys = [...configuredKeys]
    void prepareOverviewMetricSelection(!Array.isArray(item.config?.metricKeys))
  }
  if (type === 'core.counters') {
    widgetConfigForm.counterKeys = Array.isArray(item.config?.keys)
      ? item.config.keys.filter((key): key is string => typeof key === 'string')
      : []
    widgetConfigForm.initialCounterKeys = [...widgetConfigForm.counterKeys]
    void loadCounterConfigurationOptions(!Array.isArray(item.config?.keys))
  }
  if (type === 'core.productFunnel') {
    widgetConfigForm.funnelSteps = Array.isArray(item.config?.steps)
      ? item.config.steps.filter((step): step is string => typeof step === 'string')
      : []
    widgetConfigForm.groupBy = typeof item.config?.groupBy === 'string' ? item.config.groupBy : ''
    widgetConfigForm.journeyKey = typeof item.config?.journeyKey === 'string' ? item.config.journeyKey : ''
  }
  if (type === 'core.retention') {
    widgetConfigForm.cohortEvent = typeof item.config?.cohortEvent === 'string' ? item.config.cohortEvent : ''
    widgetConfigForm.returnEvent = typeof item.config?.returnEvent === 'string' ? item.config.returnEvent : ''
    widgetConfigForm.retentionDaysText = Array.isArray(item.config?.days)
      ? item.config.days.filter((day): day is number => Number.isInteger(day)).join(', ')
      : '1, 7, 30'
  }
  if (type === 'core.governedMetric') {
    widgetConfigForm.metricKey = typeof item.config?.metricKey === 'string'
      ? item.config.metricKey
      : ''
    widgetConfigForm.metricPresentation = widgetTrendInterval(item) ?? 'total'
    void loadAnalyticsMetricDefinitions()
  }
  widgetConfigDialogVisible.value = true
  if (type === 'core.productFunnel') {
    void Promise.all([loadSemanticDefinitions(), loadAnalyticsProperties()])
  } else if (type === 'core.retention') {
    void loadSemanticDefinitions()
  }
}

const addWidgetType = (type: string) => {
  if (type !== 'core.governedMetric'
    && dashboardLayout.value.some((item) => resolvedWidgetType(item) === type)) return
  if (getDashboardWidgetExtension(type)) {
    appendExtensionWidget(type)
    return
  }
  if (type === 'core.overview' || type === 'core.counters'
    || type === 'core.governedMetric'
    || type === 'core.productFunnel' || type === 'core.retention') {
    resetWidgetConfigForm()
    widgetConfigTargetId.value = ''
    widgetConfigType.value = type
    widgetConfigDialogVisible.value = true
    if (type === 'core.overview') void prepareOverviewMetricSelection(true)
    else if (type === 'core.counters') void loadCounterConfigurationOptions(false)
    else if (type === 'core.governedMetric') void loadAnalyticsMetricDefinitions()
    else if (type === 'core.productFunnel') {
      void Promise.all([loadSemanticDefinitions(), loadAnalyticsProperties()])
    } else {
      void loadSemanticDefinitions()
    }
    return
  }
  appendWidgetType(type)
}

const validAnalyticsKey = (value: string, maxLength = 100) => {
  const normalized = value.trim()
  return normalized.length <= maxLength && /^[A-Za-z0-9_.:-]+$/.test(normalized)
}

const confirmConfiguredWidget = () => {
  if (dashboardSaving.value) return
  const type = widgetConfigType.value
  if (!type) return
  const config = editableWidgetConfig(widgetConfigTarget.value?.config, type, widgetConfigForm.metricKey.trim())
  const title = widgetConfigForm.title.trim()
  if (title) config.title = title

  if (type === 'core.overview') {
    const available = availableOverviewMetricKeySet.value
    const initialKeys = new Set(widgetConfigForm.initialOverviewMetricKeys)
    const metricKeys = [...new Set(widgetConfigForm.overviewMetricKeys)]
      .filter(isOverviewMetricKey)
    const newlyUnavailable = metricKeys.some(key => !available.has(key) && !initialKeys.has(key))
    if (metricKeys.length < 1 || newlyUnavailable) {
      toast.warning(t('metrics.widgetConfig.invalidOverviewMetrics'))
      return
    }
    config.metricKeys = metricKeys
  } else if (type === 'core.counters') {
    const existingKeys = new Set(counterOptions.value.map(counter => counter.key))
    const initialKeys = new Set(widgetConfigForm.initialCounterKeys)
    const keys = [...new Set(widgetConfigForm.counterKeys)]
    const newlyUnavailable = keys.some(key => !existingKeys.has(key) && !initialKeys.has(key))
    if (keys.length < 1 || keys.length > 20 || newlyUnavailable) {
      toast.warning(t('metrics.widgetConfig.invalidCounterKeys'))
      return
    }
    config.keys = keys
  } else if (type === 'core.productFunnel') {
    const steps = [...new Set(widgetConfigForm.funnelSteps.map((step) => step.trim()).filter(Boolean))]
    if (steps.length < 2 || steps.length > 12 || steps.some((step) => !validAnalyticsKey(step))) {
      toast.warning(t('metrics.widgetConfig.invalidFunnelSteps'))
      return
    }
    const groupBy = widgetConfigForm.groupBy.trim()
    if (groupBy && !validAnalyticsKey(groupBy, 80)) {
      toast.warning(t('metrics.widgetConfig.invalidGroupBy'))
      return
    }
    config.steps = steps
    if (groupBy) config.groupBy = groupBy
    const journeyKey = widgetConfigForm.journeyKey.trim()
    if (journeyKey && !validAnalyticsKey(journeyKey, 80)) {
      toast.warning(t('metrics.widgetConfig.invalidJourneyKey'))
      return
    }
    if (journeyKey) config.journeyKey = journeyKey
  } else if (type === 'core.retention') {
    const cohortEvent = widgetConfigForm.cohortEvent.trim()
    const returnEvent = widgetConfigForm.returnEvent.trim()
    const dayValues = widgetConfigForm.retentionDaysText
      .split(/[\s,，]+/)
      .filter(Boolean)
      .map((value) => Number(value))
    const days = [...new Set(dayValues)].sort((left, right) => left - right)
    if (!validAnalyticsKey(cohortEvent) || !validAnalyticsKey(returnEvent)) {
      toast.warning(t('metrics.widgetConfig.invalidRetentionEvents'))
      return
    }
    if (days.length < 1 || days.length > 30
      || days.some((day) => !Number.isInteger(day) || day < 0 || day > 90)) {
      toast.warning(t('metrics.widgetConfig.invalidRetentionDays'))
      return
    }
    config.cohortEvent = cohortEvent
    config.returnEvent = returnEvent
    config.days = days
  } else if (type === 'core.governedMetric') {
    const metricKey = widgetConfigForm.metricKey.trim()
    if (!validAnalyticsKey(metricKey)
      || !activeAnalyticsMetricDefinitions.value.some(metric => metric.metricKey === metricKey)) {
      toast.warning(t('metrics.widgetConfig.invalidGovernedMetric'))
      return
    }
    config.metricKey = metricKey
    if ((widgetConfigForm.metricPresentation === 'week' || widgetConfigForm.metricPresentation === 'day')
      && activeAnalyticsMetricDefinitions.value.some(metric => metric.metricKey === metricKey && metric.metricType === 'UNIQUE_ACTORS')) {
      config.interval = widgetConfigForm.metricPresentation
    }
  }

  if (widgetConfigTargetId.value) {
    const item = dashboardLayout.value.find((candidate) => candidate.i === widgetConfigTargetId.value)
    if (item) {
      const w = Math.min(DASHBOARD_GRID.columns, Math.max(widgetConfigMinWidth.value, widgetConfigForm.width))
      const h = Math.min(DASHBOARD_GRID.maxItemRows, Math.max(widgetConfigMinHeight.value, widgetConfigForm.height))
      const changed = item.w !== w || item.h !== h
      const resized = { ...item, w, h, x: Math.min(item.x, DASHBOARD_GRID.columns - w) }
      if (changed && dashboardGridOverlaps(resized, dashboardLayout.value)) {
        toast.warning(t('metrics.widgetConfig.sizeOverlap'))
        return
      }
      if (changed) {
        layoutMode.value = 'custom'
        dashboardLayout.value = dashboardLayout.value.map(candidate => candidate === item ? { ...resized, config } : candidate)
      } else {
        item.config = config
      }
    }
    widgetConfigDialogVisible.value = false
    syncAnalyticsConfigFromLayout()
    syncAdaptivePageSizes()
    widgetConfigTargetId.value = ''
    void nextTick(() => refreshAll())
    return
  }
  widgetConfigDialogVisible.value = false
  appendWidgetType(type, config)
}

const applyServerDashboard = (dashboard: AdminDashboard) => {
  const widgets = dashboard.definition?.widgets
  if (!Array.isArray(widgets)) return false
  layoutMode.value = dashboard.definition.layoutMode ?? 'legacy'
  dashboardDefaultRange.value = dashboard.definition.defaultRange ?? '7d'
  dashboardLayout.value = widgets.map((widget) => ({
    i: widget.id,
    type: widget.type,
    config: widget.config ? JSON.parse(JSON.stringify(widget.config)) : undefined,
    x: widget.layout.x,
    y: widget.layout.y,
    w: widget.layout.w,
    h: widget.layout.h,
    minW: widget.layout.minW,
    minH: widget.layout.minH,
  }))

  const config: DashboardAnalyticsConfig = {}
  for (const widget of widgets) {
    if (widget.type === 'core.productFunnel' && Array.isArray(widget.config?.steps)) {
      const steps = widget.config.steps.filter((step): step is string => typeof step === 'string')
      if (steps.length >= 2) {
        config.funnel = {
          steps,
          groupBy: typeof widget.config.groupBy === 'string' ? widget.config.groupBy : undefined,
          journeyKey: typeof widget.config.journeyKey === 'string' ? widget.config.journeyKey : undefined,
        }
      }
    }
    if (widget.type === 'core.retention'
      && typeof widget.config?.cohortEvent === 'string'
      && typeof widget.config.returnEvent === 'string'
      && Array.isArray(widget.config.days)) {
      config.retention = {
        cohortEvent: widget.config.cohortEvent,
        returnEvent: widget.config.returnEvent,
        days: widget.config.days.filter((day): day is number => Number.isInteger(day)),
      }
    }
  }
  dashboardAnalyticsConfig.value = config
  return true
}

const syncAnalyticsConfigFromLayout = () => {
  const next: DashboardAnalyticsConfig = { ...dashboardAnalyticsConfig.value }
  const funnel = dashboardLayout.value.find((item) => resolvedWidgetType(item) === 'core.productFunnel')
  if (!funnel) {
    delete next.funnel
  } else if (Array.isArray(funnel.config?.steps)) {
    next.funnel = {
      steps: funnel.config.steps.filter((step): step is string => typeof step === 'string'),
      groupBy: typeof funnel.config.groupBy === 'string' ? funnel.config.groupBy : undefined,
      journeyKey: typeof funnel.config.journeyKey === 'string' ? funnel.config.journeyKey : undefined,
    }
  }
  const retentionWidget = dashboardLayout.value.find((item) => resolvedWidgetType(item) === 'core.retention')
  if (!retentionWidget) {
    delete next.retention
  } else if (typeof retentionWidget.config?.cohortEvent === 'string'
    && typeof retentionWidget.config.returnEvent === 'string'
    && Array.isArray(retentionWidget.config.days)) {
    next.retention = {
      cohortEvent: retentionWidget.config.cohortEvent,
      returnEvent: retentionWidget.config.returnEvent,
      days: retentionWidget.config.days.filter((day): day is number => Number.isInteger(day)),
    }
  }
  dashboardAnalyticsConfig.value = next
}

let layoutLoadGeneration = 0

const loadLayout = async () => {
  const generation = ++layoutLoadGeneration
  const projectId = filters.projectId
  const space = activeSpace.value
  const spaceDefinition = dashboardSpaces.value.find((item) => item.key === space)
  if (!spaceDefinition) return
  dashboardAnalyticsConfig.value = {}
  dashboardDefaultRange.value = '7d'
  if (projectId) {
    try {
      const response = await getProjectDashboards(projectId)
      if (generation !== layoutLoadGeneration
        || filters.projectId !== projectId
        || activeSpace.value !== space) return
      serverDashboards.value = response.data.data
      if (!dashboardSpaces.value.some((candidate) => candidate.key === space)) {
        activeSpace.value = dashboardSpaces.value[0]!.key
        return
      }
      const dashboard = serverDashboards.value.find(
        (item) => item.dashboardKey === space && item.isActive,
      )
      if (dashboard) return applyServerDashboard(dashboard)
    } catch {
      if (generation !== layoutLoadGeneration
        || filters.projectId !== projectId
        || activeSpace.value !== space) return
      return false
    }
  }
  if (generation !== layoutLoadGeneration
    || filters.projectId !== projectId
    || activeSpace.value !== space) return
  dashboardLayout.value = cloneDashboardLayout(spaceDefinition.defaultLayout)
  layoutMode.value = 'automatic'
  syncAnalyticsConfigFromLayout()
  return true
}

const widgetTypeFromId = (id: string) => {
  if (id.startsWith('trafficOverview')) return 'core.trafficOverview'
  if (id.startsWith('trafficTrends')) return 'core.trafficTrends'
  if (id.startsWith('productFunnel')) return 'core.productFunnel'
  if (id.startsWith('topEvents')) return 'core.topEvents'
  if (id.startsWith('rankings')) return 'core.topPages'
  if (id.startsWith('referrers')) return 'core.topReferrers'
  if (id.startsWith('overview')) return 'core.overview'
  if (id.startsWith('trends')) return 'core.trends'
  if (id.startsWith('retention')) return 'core.retention'
  if (id.startsWith('counters')) return 'core.counters'
  if (id.startsWith('events')) return 'core.events'
  if (id.startsWith('devices')) return 'core.devices'
  if (id.startsWith('sessions')) return 'core.sessions'
  if (id.startsWith('traffic')) return 'core.traffic'
  return null
}

const resolvedWidgetType = (item: DashboardItem) => item.type || widgetTypeFromId(item.i)
const isWidgetType = (item: DashboardItem, type: string) => resolvedWidgetType(item) === type
const emptyExtensionConfig = Object.freeze({}) as DashboardExtensionConfig
type ExtensionWidgetBinding = Readonly<{
  extension: DashboardWidgetExtension
  config: DashboardExtensionConfig
}>
type ExtensionWidgetBindingCache = {
  type: string | null
  space: DashboardSpaceKey
  sourceConfig: unknown
  binding?: ExtensionWidgetBinding
}
const extensionWidgetBindingCache = new WeakMap<DashboardItem, ExtensionWidgetBindingCache>()
const extensionBindingForWidget = (item: DashboardItem): ExtensionWidgetBinding | undefined => {
  const type = resolvedWidgetType(item)
  const sourceConfig = item.config
  const cached = extensionWidgetBindingCache.get(item)
  if (cached?.type === type && cached.space === activeSpace.value
    && cached.sourceConfig === sourceConfig) {
    return cached.binding
  }

  const extension = getDashboardWidgetExtension(type)
  let binding: ExtensionWidgetBinding | undefined
  if (extension?.spaces.includes(activeSpace.value)) {
    const normalizedConfig = sourceConfig === undefined
      ? (extension.configRequired ? null : emptyExtensionConfig)
      : normalizeDashboardExtensionConfig(extension, sourceConfig)
    if (normalizedConfig) {
      binding = {
        extension,
        config: normalizedConfig === emptyExtensionConfig
          ? emptyExtensionConfig
          : readonly(normalizedConfig as object) as DashboardExtensionConfig,
      }
    }
  }
  extensionWidgetBindingCache.set(item, {
    type,
    space: activeSpace.value,
    sourceConfig,
    binding,
  })
  return binding
}
const extensionForWidget = (item: DashboardItem) => extensionBindingForWidget(item)?.extension
const extensionComponent = (item: DashboardItem) =>
  extensionForWidget(item)?.component || 'div'
const extensionDisplayName = (extension: DashboardWidgetExtension) => {
  const preferred = locale.value === 'zh'
    ? ['zh-CN', 'zh', 'default', 'en']
    : ['en', 'default', 'zh-CN', 'zh']
  for (const key of preferred) {
    const value = extension.displayName[key]
    if (value) return value
  }
  return Object.values(extension.displayName)[0] || extension.type
}
const extensionConfig = (item: DashboardItem): DashboardExtensionConfig =>
  extensionBindingForWidget(item)?.config || emptyExtensionConfig
const updateExtensionWidgetConfig = (item: DashboardItem, config: unknown) => {
  if (!isLayoutEditable.value || dashboardSaving.value || !dashboardLayout.value.some((candidate) => candidate === item)) return
  const extension = extensionForWidget(item)
  if (!extension) return
  const cloned = normalizeDashboardExtensionConfig(extension, config)
  if (!cloned) {
    toast.warning(t('metrics.extension.invalidConfig'))
    return
  }
  item.config = cloned
}
const configForWidget = (type: string): Record<string, unknown> =>
  dashboardLayout.value.find((item) => resolvedWidgetType(item) === type)?.config || {}

const pageSizeForWidget = (type: string) => {
  const item = dashboardLayout.value.find((candidate) => resolvedWidgetType(candidate) === type)
  return item ? adaptiveWidgetPageSize(type, item.h) : null
}

const syncAdaptivePageSizes = () => {
  const changed: string[] = []
  const sync = (type: string, result: PagedResult<unknown>) => {
    const pageSize = pageSizeForWidget(type)
    if (pageSize === null || result.pageSize === pageSize) return
    result.page = 1
    result.pageSize = pageSize
    changed.push(type)
  }
  sync('core.events', events)
  sync('core.devices', devices)
  sync('core.sessions', sessions)
  sync('core.traffic', traffic)
  return changed
}

const getWidgetLabel = (item: DashboardItem) => {
  if (typeof item.config?.title === 'string' && item.config.title.trim()) {
    return item.config.title.trim()
  }
  const type = resolvedWidgetType(item)
  if (type === 'core.governedMetric') {
    const definition = metricDefinitionForWidget(item)
    if (definition) {
      const name = localizedMetricName(definition)
      const interval = widgetTrendInterval(item)
      return interval ? t(interval === 'week' ? 'metrics.governedMetric.weeklyTitle' : 'metrics.governedMetric.dailyTitle', { name }) : name
    }
  }
  const extension = getDashboardWidgetExtension(type)
  if (extension) return extensionDisplayName(extension)
  return type && widgetLabelKeys[type] ? t(widgetLabelKeys[type]) : item.i
}

const metricDefinitionForWidget = (item: DashboardItem) => {
  const metricKey = typeof item.config?.metricKey === 'string' ? item.config.metricKey : ''
  return analyticsMetricDefinitions.value.find(metric => metric.metricKey === metricKey)
}

const widgetTrendInterval = (item: DashboardItem) => {
  const interval = item.config?.interval
  return interval === 'day' || interval === 'week' ? interval : undefined
}

const isStandaloneSummary = (item: DashboardItem) => {
  if (widgetTrendInterval(item)) return false
  if (isLayoutEditable.value || layoutMode.value !== 'automatic' || item.w !== DASHBOARD_GRID.columns) return false
  const type = metricDefinitionForWidget(item)?.metricType
  return type === 'EVENT_COUNT' || type === 'UNIQUE_ACTORS'
}

const metricEmptyDescription = (item: DashboardItem) => {
  const value = item.config?.emptyState
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return value as Record<string, string>
}

const hasCustomWidgetTitle = (item: DashboardItem) =>
  typeof item.config?.title === 'string' && Boolean(item.config.title.trim())

const widgetConfig = (type: string): Record<string, unknown> | undefined => {
  if (type === 'core.productFunnel' && dashboardAnalyticsConfig.value.funnel) {
    return dashboardAnalyticsConfig.value.funnel
  }
  if (type === 'core.retention' && dashboardAnalyticsConfig.value.retention) {
    return dashboardAnalyticsConfig.value.retention
  }
  return undefined
}

const toServerDefinition = (): DashboardDefinition | null => {
  if (dashboardLayout.value.length > 50) return null
  const widgets: DashboardWidgetDefinition[] = []
  const widgetIds = new Set<string>()
  const widgetTypes = new Set<string>()
  for (const item of dashboardLayout.value) {
    const type = resolvedWidgetType(item)
    if (!type || widgetIds.has(item.i)
      || (type !== 'core.governedMetric' && widgetTypes.has(type))) return null
    const extension = getDashboardWidgetExtension(type)
    if (!widgetLabelKeys[type] && (!extension || !extension.spaces.includes(activeSpace.value))) {
      return null
    }
    let config = item.config ?? widgetConfig(type)
    config = withoutLegacyFixedPageSize(type, config)
    if (extension) {
      if (config === undefined && extension.configRequired) return null
      if (config !== undefined) {
        const cloned = normalizeDashboardExtensionConfig(extension, config)
        if (!cloned) return null
        config = cloned
      }
    }
    widgetIds.add(item.i)
    widgetTypes.add(type)
    widgets.push({
      id: item.i,
      type,
      layout: {
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h,
        minW: item.minW,
        minH: item.minH,
      },
      config,
    })
  }
  return {
    schemaVersion: 2,
    layoutMode: layoutMode.value === 'legacy' ? undefined : layoutMode.value,
    topicOrder: serverDashboards.value.find(item => item.dashboardKey === activeSpace.value)?.definition.topicOrder,
    defaultRange: dashboardDefaultRange.value,
    widgets,
  }
}

const saveServerDashboard = async () => {
  if (!filters.projectId || !layoutVisible.value || dashboardSaving.value) return false
  const projectId = filters.projectId
  const space = activeSpace.value
  const generation = workspaceGeneration
  const definition = toServerDefinition()
  if (!definition) {
    toast.error(t('metrics.dashboardUnsupportedWidget'))
    return false
  }
  const existing = serverDashboards.value.find((item) => item.dashboardKey === space)
  const spaceDefinition = activeSpaceDefinition.value
  dashboardSaving.value = true
  try {
    const response = await upsertProjectDashboard(projectId, space, {
      displayName: spaceDefinition.displayName,
      description: spaceDefinition.description,
      schemaVersion: 2,
      definition,
      expectedRevision: existing?.revision ?? 0,
      isDefault: existing?.isDefault ?? (!serverDashboards.value.some(item => item.isDefault)
        && dashboardSpaces.value[0]?.key === space),
      isActive: true,
    })
    if (generation !== workspaceGeneration || filters.projectId !== projectId || activeSpace.value !== space) return false
    const saved = response.data.data
    applyServerDashboard(saved)
    serverDashboards.value = [
      ...serverDashboards.value.filter((item) => item.dashboardKey !== saved.dashboardKey),
      saved,
    ]
    toast.success(t('metrics.dashboardSaved'))
    return true
  } catch (error) {
    toast.error(getErrorMessage(error, t('metrics.dashboardSaveFailed')))
    return false
  } finally {
    dashboardSaving.value = false
  }
}

const completeLayoutEditing = async () => {
  if (!await saveServerDashboard()) return
  layoutBeforeEditing.value = null
  isLayoutEditable.value = false
}

// --- 5. Formatting & Computation ---
const numberFormatter = computed(() =>
  new Intl.NumberFormat(locale.value === 'zh' ? 'zh-CN' : 'en-US')
)
const formatNumber = (value: number) => numberFormatter.value.format(value)

const formatTimestamp = (value: number | string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : reportTimestampFormatter.value.format(date)
}
const reportTimestampFormatter = computed(() => new Intl.DateTimeFormat(
  locale.value === 'zh' ? 'zh-CN' : 'en-US',
  { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
    timeZone: 'UTC', timeZoneName: 'short' },
))

const identityScopeLabel = (scope: string | null) => {
  if (scope === 'anonymous') return t('metrics.analyticsIdentity.anonymous')
  if (scope === 'cloud_account') return t('metrics.analyticsIdentity.cloudAccount')
  return t('metrics.analyticsIdentity.unknown')
}

const formatDuration = (value: number) => {
  if (!value || value <= 0) return '0s'
  const seconds = Math.floor(value / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`
  return `${seconds}s`
}

const formatPercent = (value: number) => {
  if (!Number.isFinite(value)) return '-'
  return `${(value * 100).toFixed(1)}%`
}

const overviewMetricValues = computed<Partial<Record<OverviewMetricKey, string>>>(() => {
  if (!overview.value) return {}
  const leadingVersion = findTopActiveAppVersion(appVersions.value?.items ?? [])
  const leadingVersionLabel = appVersionsFailed.value
    ? t('metrics.appVersions.unavailable')
    : leadingVersion
      ? `v${leadingVersion.appVersion}`
      : '—'
  return {
    [OVERVIEW_METRIC_KEYS.activeDevices]: formatNumber(overview.value.devicesActive),
    [OVERVIEW_METRIC_KEYS.activeActors]: formatNumber(overview.value.usersActive),
    [OVERVIEW_METRIC_KEYS.eventOccurrences]: formatNumber(overview.value.eventsTotal),
    [OVERVIEW_METRIC_KEYS.topActiveAppVersion]: leadingVersionLabel,
    [OVERVIEW_METRIC_KEYS.accountCreated]: formatNumber(overview.value.cloudAccountsCreated),
    [OVERVIEW_METRIC_KEYS.accountRecreated]: formatNumber(overview.value.cloudAccountsRecreated),
  }
})

const overviewItemsForWidget = (item: DashboardItem) => {
  if (!overview.value) return []
  const metricByKey = new Map(OVERVIEW_METRIC_CATALOG.map(metric => [metric.key, metric]))
  return resolveOverviewMetricKeys(item.config?.metricKeys, overview.value.availableMetricKeys)
    .flatMap(key => {
      const metric = metricByKey.get(key)
      const value = overviewMetricValues.value[key]
      return metric && value !== undefined ? [{
        key,
        label: t(metric.labelKey),
        value,
        help: t(metric.helpKey),
      }] : []
    })
}
const trafficOverviewItems = computed(() => {
  if (!trafficSummary.value) return {}
  const pageViews = trafficSummary.value.pageViews
  const visitors = trafficSummary.value.visitors
  return {
    [t('metrics.trafficOverviewItems.pageViews')]: formatNumber(pageViews),
    [t('metrics.trafficOverviewItems.visitors')]: formatNumber(visitors),
    [t('metrics.trafficOverviewItems.viewsPerVisitor')]: visitors > 0
      ? (pageViews / visitors).toFixed(2)
      : '0.00',
  }
})

const productFunnelRows = computed(() => {
  return (productFunnel.value?.groups || []).flatMap(group =>
    group.steps.map((step, index) => ({
      groupKey: group.groupValue || 'all',
      step: step.eventType,
      users: step.users,
      conversionRate: (group.steps[0]?.users ?? 0) > 0 ? step.conversionRate : null,
      dropOffRate: (group.steps[index - 1]?.users ?? 0) > 0 ? step.dropOffRate : null,
    }))
  )
})

const productFunnelCountLabel = computed(() =>
  productFunnel.value?.countingUnit === 'journeys' ? t('tables.journeys') : t('tables.users'),
)

const funnelGroupLabel = (groupKey: string) => dashboardAnalyticsConfig.value.funnel?.groupBy
  ? groupKey
  : t('tables.allUsers')

// --- 6. Metric Loading Functions ---
const loadOverview = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  overviewLoading.value = true
  try {
    const params = cleanParams({
      projectId: context.projectId,
      propertyFilters: context.snapshot.propertyFilters,
      ...rangeParams(context.snapshot),
    })
    const overviewRes = await getMetricsOverview(params)

    if (!isCurrentProjectContext(context)) return
    overview.value = overviewRes.data.data
    delete reportLoadErrors['core.overview']
  } catch (error) {
    if (isCurrentProjectContext(context)) reportLoadErrors['core.overview'] = getAnalyticsQueryErrorMessage(error, t('errors.overviewFailed'))
  } finally {
    if (isCurrentProjectContext(context)) overviewLoading.value = false
  }
}

const loadAppVersions = async (context: ProjectRequestContext = captureProjectContext(), versionDistribution = isDetailWorkspace.value) => {
  if (!requireProject()) return
  appVersions.value = null
  appVersionsFailed.value = false
  appVersionsLoading.value = true
  try {
    const response = await getAppVersionDistribution(cleanParams({
      projectId: context.projectId,
      propertyFilters: versionDistribution ? context.snapshot.versionPropertyFilters : undefined,
      ...rangeParams(context.snapshot),
    }))
    if (!isCurrentProjectContext(context)) return
    appVersions.value = response.data.data
  } catch (error) {
    if (isCurrentProjectContext(context)) {
      appVersionsFailed.value = true
      toast.error(getAnalyticsQueryErrorMessage(error, t('errors.appVersionsFailed')))
    }
  } finally {
    if (isCurrentProjectContext(context)) appVersionsLoading.value = false
  }
}

const loadTrends = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const configuredGranularity = configForWidget('core.trends').granularity
  const granularity: MetricsGranularity = isTrendGranularity(configuredGranularity)
    ? configuredGranularity
    : context.snapshot.granularity
  trendsLoading.value = true
  try {
    const res = await getMetricsTrends(cleanParams({
      projectId: context.projectId,
      granularity,
      propertyFilters: context.snapshot.propertyFilters,
      ...rangeParams(context.snapshot),
    }))
    if (!isCurrentProjectContext(context)) return
    trends.value = res.data.data
    delete reportLoadErrors['core.trends']
  } catch (error) {
    if (isCurrentProjectContext(context)) {
      releaseTrendChart('core.trends', 'chart-business-')
      reportLoadErrors['core.trends'] = getAnalyticsQueryErrorMessage(error, t('errors.trendsFailed'))
    }
  } finally {
    if (isCurrentProjectContext(context)) trendsLoading.value = false
  }
}

const loadTopEvents = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const config = configForWidget('core.topEvents')
  const configuredLimit = typeof config.limit === 'number' ? config.limit : context.snapshot.topEventsLimit
  const aggregation = config.aggregation === 'raw' ? 'raw' as const : 'semantic' as const
  topEventsLoading.value = true
  try {
    const res = await getTopEvents(cleanParams({
      projectId: context.projectId,
      limit: configuredLimit,
      aggregation,
      propertyFilters: context.snapshot.propertyFilters,
      ...rangeParams(context.snapshot),
    }))
    if (!isCurrentProjectContext(context)) return
    topEvents.value = res.data.data
    delete reportLoadErrors['core.topEvents']
  } catch (error) {
    if (isCurrentProjectContext(context)) reportLoadErrors['core.topEvents'] = getAnalyticsQueryErrorMessage(error, t('errors.topEventsFailed'))
  } finally {
    if (isCurrentProjectContext(context)) topEventsLoading.value = false
  }
}

const loadSemanticEventCatalog = async (context: ProjectRequestContext = captureProjectContext()) => {
  try {
    const response = await getEventCatalog(context.projectId)
    if (!isCurrentProjectContext(context)) return
    semanticEventCatalog.value = response.data.data.items
  } catch {
    // Semantic labels are an enhancement; raw event keys remain a safe fallback.
    if (isCurrentProjectContext(context)) semanticEventCatalog.value = []
  }
}

const loadEvents = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const generation = ++eventRecordsRequestGeneration
  const isCurrent = () => generation === eventRecordsRequestGeneration && isCurrentProjectScope(context)
  const config = configForWidget('core.events')
  const pageSize = pageSizeForWidget('core.events') ?? events.pageSize
  events.pageSize = pageSize
  const selection = context.snapshot.eventType
  const eventType = typeof config.eventType === 'string'
    ? config.eventType
    : selection.startsWith('raw:') ? selection.slice('raw:'.length) : undefined
  const semanticEvent = !eventType && selection.startsWith('semantic:') ? selection.slice('semantic:'.length) : undefined
  eventsLoading.value = true
  try {
    const res = await getEvents(buildEventRecordQuery({
      projectId: context.projectId,
      page: context.snapshot.eventsPage,
      pageSize,
      eventType,
      semanticEvent,
      eventSchemaVersion: context.snapshot.eventSchemaVersion,
      userId: context.snapshot.userId,
      resolvedActorId: context.snapshot.resolvedActorId,
      deviceId: context.snapshot.deviceId,
      ...rangeParams(context.snapshot),
    }))
    if (!isCurrent()) return
    Object.assign(events, res.data.data)
    delete reportLoadErrors['core.events']
  } catch (error) {
    if (isCurrent()) reportLoadErrors['core.events'] = getErrorMessage(error, t('errors.eventsFailed'))
  } finally {
    if (isCurrent()) eventsLoading.value = false
  }
}

const loadDevices = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const generation = ++pageRequests.devices
  const isCurrent = () => generation === pageRequests.devices && isCurrentProjectContext(context)
  const pageSize = pageSizeForWidget('core.devices') ?? devices.pageSize
  devices.pageSize = pageSize
  devicesLoading.value = true
  try {
    const res = await getDevices(cleanParams({ projectId: context.projectId, page: context.snapshot.devicesPage, pageSize, deviceId: context.snapshot.deviceId, apiKey: context.snapshot.apiKey, isBanned: context.snapshot.isBanned === '' ? undefined : context.snapshot.isBanned === 'true', ...rangeParams(context.snapshot) }))
    if (!isCurrent()) return
    Object.assign(devices, res.data.data)
    delete reportLoadErrors['core.devices']
  } catch (error) {
    if (isCurrent()) reportLoadErrors['core.devices'] = getErrorMessage(error, t('errors.devicesFailed'))
  } finally {
    if (isCurrent()) devicesLoading.value = false
  }
}

const loadSessions = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const generation = ++pageRequests.sessions
  const isCurrent = () => generation === pageRequests.sessions && isCurrentProjectContext(context)
  const pageSize = pageSizeForWidget('core.sessions') ?? sessions.pageSize
  sessions.pageSize = pageSize
  sessionsLoading.value = true
  try {
    const res = await getSessions(cleanParams({ projectId: context.projectId, page: context.snapshot.sessionsPage, pageSize, sessionId: context.snapshot.sessionId, userId: context.snapshot.userId, deviceId: context.snapshot.deviceId, ...rangeParams(context.snapshot) }))
    if (!isCurrent()) return
    Object.assign(sessions, res.data.data)
    delete reportLoadErrors['core.sessions']
  } catch (error) {
    if (isCurrent()) reportLoadErrors['core.sessions'] = getErrorMessage(error, t('errors.sessionsFailed'))
  } finally {
    if (isCurrent()) sessionsLoading.value = false
  }
}

const loadTrafficTrends = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const configuredGranularity = configForWidget('core.trafficTrends').granularity
  const granularity: TrafficGranularity = isTrafficGranularity(configuredGranularity)
    ? configuredGranularity
    : context.snapshot.granularity
  trafficTrendsLoading.value = true
  try {
    const res = await getTrafficTrends(cleanParams({ projectId: context.projectId, granularity, ...rangeParams(context.snapshot) }))
    if (!isCurrentProjectContext(context)) return
    trafficTrends.value = res.data.data
    delete reportLoadErrors['core.trafficTrends']
  } catch (error) {
    if (isCurrentProjectContext(context)) {
      releaseTrendChart('core.trafficTrends', 'chart-traffic-')
      reportLoadErrors['core.trafficTrends'] = getErrorMessage(error, t('errors.trafficTrendsFailed'))
    }
  } finally {
    if (isCurrentProjectContext(context)) trafficTrendsLoading.value = false
  }
}

const loadTrafficSummary = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  trafficSummaryLoading.value = true
  try {
    const res = await getTrafficSummary(cleanParams({ projectId: context.projectId, ...rangeParams(context.snapshot) }))
    if (!isCurrentProjectContext(context)) return
    trafficSummary.value = res.data.data
    delete reportLoadErrors['core.trafficOverview']
  } catch (error) {
    if (isCurrentProjectContext(context)) reportLoadErrors['core.trafficOverview'] = getErrorMessage(error, t('errors.trafficSummaryFailed'))
  } finally {
    if (isCurrentProjectContext(context)) trafficSummaryLoading.value = false
  }
}

const loadTopPages = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const configuredLimit = configForWidget('core.topPages').limit
  const limit = typeof configuredLimit === 'number' ? configuredLimit : context.snapshot.topEventsLimit
  topPagesLoading.value = true
  try {
    const res = await getTopPages(cleanParams({ projectId: context.projectId, limit, ...rangeParams(context.snapshot) }))
    if (!isCurrentProjectContext(context)) return
    topPages.value = res.data.data.items
    delete reportLoadErrors['core.topPages']
  } catch (error) {
    if (isCurrentProjectContext(context)) reportLoadErrors['core.topPages'] = getErrorMessage(error, t('errors.topPagesFailed'))
  } finally {
    if (isCurrentProjectContext(context)) topPagesLoading.value = false
  }
}

const loadTopReferrers = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const configuredLimit = configForWidget('core.topReferrers').limit
  const limit = typeof configuredLimit === 'number' ? configuredLimit : context.snapshot.topEventsLimit
  topReferrersLoading.value = true
  try {
    const res = await getTopReferrers(cleanParams({ projectId: context.projectId, limit, ...rangeParams(context.snapshot) }))
    if (!isCurrentProjectContext(context)) return
    topReferrers.value = res.data.data.items
    delete reportLoadErrors['core.topReferrers']
  } catch (error) {
    if (isCurrentProjectContext(context)) reportLoadErrors['core.topReferrers'] = getErrorMessage(error, t('errors.topReferrersFailed'))
  } finally {
    if (isCurrentProjectContext(context)) topReferrersLoading.value = false
  }
}

const loadTraffic = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const generation = ++pageRequests.traffic
  const isCurrent = () => generation === pageRequests.traffic && isCurrentProjectContext(context)
  const pageSize = pageSizeForWidget('core.traffic') ?? traffic.pageSize
  traffic.pageSize = pageSize
  trafficLoading.value = true
  try {
    const res = await getTrafficMetrics(cleanParams({ projectId: context.projectId, page: context.snapshot.trafficPage, pageSize, userId: context.snapshot.userId, deviceId: context.snapshot.deviceId, sessionId: context.snapshot.sessionId, ...rangeParams(context.snapshot) }))
    if (!isCurrent()) return
    Object.assign(traffic, res.data.data)
    delete reportLoadErrors['core.traffic']
  } catch (error) {
    if (isCurrent()) reportLoadErrors['core.traffic'] = getErrorMessage(error, t('errors.trafficFailed'))
  } finally {
    if (isCurrent()) trafficLoading.value = false
  }
}

const loadProductFunnel = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const sourceConfig = dashboardAnalyticsConfig.value.funnel
  const config = sourceConfig ? {
    steps: [...sourceConfig.steps],
    groupBy: sourceConfig.groupBy,
    journeyKey: sourceConfig.journeyKey,
  } : undefined
  if (!config) {
    productFunnel.value = null
    return
  }
  productFunnelLoading.value = true
  try {
    const res = await getProductFunnel(cleanParams({
      projectId: context.projectId,
      steps: config.steps.join(','),
      groupBy: config.groupBy,
      journeyKey: config.journeyKey,
      propertyFilters: context.snapshot.propertyFilters,
      ...rangeParams(context.snapshot),
    }))
    if (!isCurrentProjectContext(context)) return
    productFunnel.value = res.data.data
    delete reportLoadErrors['core.productFunnel']
  } catch (error) {
    if (isCurrentProjectContext(context)) reportLoadErrors['core.productFunnel'] = getAnalyticsQueryErrorMessage(error, t('errors.productFunnelFailed'))
  } finally {
    if (isCurrentProjectContext(context)) productFunnelLoading.value = false
  }
}

const loadRetention = async (context: ProjectRequestContext = captureProjectContext()) => {
  if (!requireProject()) return
  const sourceConfig = dashboardAnalyticsConfig.value.retention
  const config = sourceConfig ? { ...sourceConfig, days: [...sourceConfig.days] } : undefined
  if (!config) {
    retention.value = null
    return
  }
  retentionLoading.value = true
  try {
    const res = await getProductRetention(cleanParams({
      projectId: context.projectId,
      cohortEvent: config.cohortEvent,
      returnEvent: config.returnEvent,
      days: config.days.join(','),
      propertyFilters: context.snapshot.propertyFilters,
      ...rangeParams(context.snapshot),
    }))
    if (!isCurrentProjectContext(context)) return
    retention.value = res.data.data
    delete reportLoadErrors['core.retention']
  } catch (error) {
    if (isCurrentProjectContext(context)) reportLoadErrors['core.retention'] = getAnalyticsQueryErrorMessage(error, t('errors.retentionFailed'))
  } finally {
    if (isCurrentProjectContext(context)) retentionLoading.value = false
  }
}

// --- 7. Action Handlers ---
const loadSemanticDefinitions = async () => {
  const projectId = filters.projectId
  if (!projectId) return
  try {
    const response = await getSemanticDefinitions(projectId)
    if (filters.projectId === projectId) semanticDefinitions.value = response.data.data.items
  } catch {
    if (filters.projectId === projectId) semanticDefinitions.value = []
  }
}

const loadAnalyticsProperties = async () => {
  const projectId = filters.projectId
  if (!projectId) return
  analyticsPropertiesLoading.value = true
  try {
    const response = await getAnalyticsPropertyDefinitions(projectId)
    if (filters.projectId === projectId) analyticsProperties.value = response.data.data.items
  } catch {
    if (filters.projectId === projectId) analyticsProperties.value = []
  } finally {
    if (filters.projectId === projectId) analyticsPropertiesLoading.value = false
  }
}

const loadAnalyticsMetricDefinitions = async () => {
  const projectId = filters.projectId
  if (!projectId) return
  analyticsMetricDefinitionsLoading.value = true
  try {
    const response = await getAnalyticsMetricDefinitions(projectId)
    if (filters.projectId === projectId) analyticsMetricDefinitions.value = response.data.data
  } catch {
    if (filters.projectId === projectId) analyticsMetricDefinitions.value = []
  } finally {
    if (filters.projectId === projectId) analyticsMetricDefinitionsLoading.value = false
  }
}

const loadTrustedSchemaPolicy = async (projectId: string, generation: number) => {
  trustedSchemaPolicy.value = null
  trustedSchemaPolicyLoadFailed.value = false
  if (!projectId) return
  try {
    const response = await getTrustedSchemaPolicy(projectId)
    if (generation !== trustedSchemaPolicyGeneration || projectId !== filters.projectId) return
    trustedSchemaPolicy.value = response.data.data
    filters.propertyFilters = response.data.data ? [trustedSchemaFilter(response.data.data)] : []
    filters.eventSchemaSelection = defaultEventSchemaVersion.value ? 'default' : 'all'
  } catch {
    if (generation !== trustedSchemaPolicyGeneration || projectId !== filters.projectId) return
    trustedSchemaPolicyLoadFailed.value = true
    filters.propertyFilters = []
    filters.versionPropertyFilters = []
  }
}

const resetPages = () => {
  events.page = 1; devices.page = 1; sessions.page = 1; traffic.page = 1
}

const handleEventsPageChange = (page: number) => {
  events.page = page
  void loadEvents()
}
const handleDevicesPageChange = (page: number) => {
  devices.page = page
  void loadDevices()
}
const handleSessionsPageChange = (page: number) => {
  sessions.page = page
  void loadSessions()
}
const handleTrafficPageChange = (page: number) => {
  traffic.page = page
  void loadTraffic()
}

const applyFilters = async (scope: 'records' | 'charts' | 'versions') => {
  if (!layoutVisible.value || refreshing.value || isLayoutEditable.value || !requireProject()) return
  if (scope === 'charts' && analyticsPropertyFiltersRef.value?.commit() === false) return
  if (scope === 'versions' && versionPropertyFiltersRefs.value[0]?.commit() === false) return
  const draft = captureFilterSnapshot()
  appliedFilters.value = {
    ...appliedFilters.value,
    ...(scope === 'charts' ? { granularity: draft.granularity, propertyFilters: draft.propertyFilters }
      : scope === 'versions' ? { versionPropertyFilters: draft.versionPropertyFilters }
        : { userId: draft.userId, resolvedActorId: draft.resolvedActorId, deviceId: draft.deviceId, eventType: draft.eventType }),
  }
  resetPages()
  scopedFiltersOpen.value = false
  versionFiltersOpen.value = false
  await refreshAll()
}

const applyDashboardDate = async (range: string[] | null) => {
  if (!layoutVisible.value || refreshing.value || isLayoutEditable.value || !requireProject()) return
  filters.dateRange = range
  appliedFilters.value = { ...appliedFilters.value, dateRange: range ? [...range] : null }
  resetPages()
  await refreshAll()
}

const applyEventRecordVersion = () => {
  events.page = 1
  events.items = []
  events.total = 0
  appliedFilters.value = {
    ...appliedFilters.value,
    eventSchemaVersion: captureFilterSnapshot().eventSchemaVersion,
  }
  void loadEvents()
}

const refreshAll = async ({ loadMetricDefinitions = false } = {}) => {
  if (!requireProject()) return
  extensionRefreshToken.value += 1
  const context = beginRefreshContext()
  const widgetTypes = dashboardLayout.value.map((item) => resolvedWidgetType(item))
  refreshing.value = true
  try {
    const loadPromises: Promise<void>[] = []
    missingTrustedEventSchema.value = null
    if (!isDetailWorkspace.value && widgetTypes.includes('core.governedMetric') && defaultEventSchemaVersion.value !== undefined) {
      loadPromises.push(inspectTrustedEventCoverage(context, defaultEventSchemaVersion.value))
    }
    if (widgetTypes.some((type) => type === 'core.topEvents' || type === 'core.events')) {
      loadPromises.push(loadSemanticEventCatalog(context))
    }
    if (widgetTypes.some((type) => type === 'core.productFunnel' || type === 'core.retention' || type === 'core.governedMetric')) {
      loadPromises.push(loadSemanticDefinitions())
    }
    if (hasEventFilterCharts.value || hasVersionDistribution.value || widgetTypes.includes('core.events')) {
      loadPromises.push(loadAnalyticsProperties())
    }
    if (loadMetricDefinitions && widgetTypes.includes('core.governedMetric')) {
      loadPromises.push(loadAnalyticsMetricDefinitions())
    }
    if (isProjectOverview.value || widgetTypes.some((type) => type === 'core.overview' || type === 'core.devices')) {
      loadPromises.push(loadAppVersions(context))
    }
    for (const type of widgetTypes) {
      if (type === 'core.overview') loadPromises.push(loadOverview(context))
      else if (type === 'core.trends') loadPromises.push(loadTrends(context))
      else if (type === 'core.topEvents') loadPromises.push(loadTopEvents(context))
      else if (type === 'core.trafficOverview') loadPromises.push(loadTrafficSummary(context))
      else if (type === 'core.trafficTrends') loadPromises.push(loadTrafficTrends(context))
      else if (type === 'core.topPages') loadPromises.push(loadTopPages(context))
      else if (type === 'core.topReferrers') loadPromises.push(loadTopReferrers(context))
      else if (type === 'core.productFunnel') loadPromises.push(loadProductFunnel(context))
      else if (type === 'core.retention') loadPromises.push(loadRetention(context))
      else if (type === 'core.traffic') loadPromises.push(loadTraffic(context))
      else if (type === 'core.events') loadPromises.push(loadEvents(context))
      else if (type === 'core.devices') loadPromises.push(loadDevices(context))
      else if (type === 'core.sessions') loadPromises.push(loadSessions(context))
    }
    await Promise.all(loadPromises)
  } finally {
    if (isCurrentProjectContext(context)) refreshing.value = false
  }
}

const inspectTrustedEventCoverage = async (context: ProjectRequestContext, version: number) => {
  try {
    const response = await getEvents({
      projectId: context.projectId, page: 1, pageSize: 1,
      eventSchemaVersion: version, ...rangeParams(context.snapshot),
    })
    if (isCurrentProjectContext(context) && response.data.data) {
      missingTrustedEventSchema.value = response.data.data.total === 0 ? version : null
    }
  } catch {
    // 查询失败不能当成该日期没有统计数据。
  }
}

const chartInstances: Record<string, ECharts> = {}
let resizeObserver: ResizeObserver | null = null

const releaseTrendChart = (type: string, prefix: string) => {
  const widget = dashboardLayout.value.find(item => isWidgetType(item, type))
  if (!widget) return
  const id = prefix + widget.i
  const chart = chartInstances[id]
  if (!chart) return
  resizeObserver?.unobserve(chart.getDom())
  chart.dispose()
  delete chartInstances[id]
}

const initChart = (id: string, theme: string = 'light') => {
  const el = document.getElementById(id)
  if (!el) return null
  
  if (chartInstances[id]) {
    chartInstances[id].dispose()
  }

  // Create chart
  const chart = init(el, theme)
  chartInstances[id] = chart

  // Setup ResizeObserver to handle fluid layouts perfectly
  if (!resizeObserver) {
    resizeObserver = new ResizeObserver(() => {
      handleResize()
    })
  }
  resizeObserver.observe(el)
  
  return chart
}

const handleResize = () => {
  // Use requestAnimationFrame for smoother rendering during transitions
  requestAnimationFrame(() => {
    Object.values(chartInstances).forEach(chart => {
      if (chart) chart.resize()
    })
  })
}

const handleLayoutUpdated = () => {
  clearDashboardGridPreview()
  handleResize()
  const changedTypes = syncAdaptivePageSizes()
  if (!filters.projectId || changedTypes.length === 0) return
  const context = captureProjectContext()
  for (const type of changedTypes) {
    if (!dashboardLayout.value.some((item) => resolvedWidgetType(item) === type)) continue
    if (type === 'core.events') void loadEvents(context)
    else if (type === 'core.devices') void loadDevices(context)
    else if (type === 'core.sessions') void loadSessions(context)
    else if (type === 'core.traffic') void loadTraffic(context)
  }
}

const formatTrendAxisLabel = (value: string, granularity: TrafficGranularity) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const displayLocale = locale.value === 'zh' ? 'zh-CN' : 'en-US'
  if (granularity === 'hour') {
    return date.toLocaleString(displayLocale, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    })
  }
  if (granularity === 'month') {
    return date.toLocaleDateString(displayLocale, { year: 'numeric', month: '2-digit', timeZone: 'UTC' })
  }
  if (granularity === 'year') return String(date.getUTCFullYear())
  return date.toLocaleDateString(displayLocale, { timeZone: 'UTC' })
}

const updateBusinessTrendsChart = () => {
  const widget = dashboardLayout.value.find(w => isWidgetType(w, 'core.trends'))
  if (!widget) return
  const id = 'chart-business-' + widget.i
  const chart = chartInstances[id] || initChart(id)
  if (!chart || !trends.value) return

  const available = new Set(resolveTrendMetricKeys(trends.value.availableMetricKeys))
  const series = [
    available.has(OVERVIEW_METRIC_KEYS.activeActors) ? {
      name: t('metrics.chart.activeUsers'),
      type: 'line',
      smooth: true,
      data: trends.value.points.map(p => p.activeUsers),
      color: '#0071e3',
      areaStyle: { opacity: 0.1 },
    } : null,
    available.has(OVERVIEW_METRIC_KEYS.activeDevices) ? {
      name: t('metrics.chart.activeDevices'),
      type: 'line',
      smooth: true,
      data: trends.value.points.map(p => p.activeDevices),
      color: '#ff9500',
      areaStyle: { opacity: 0.1 },
    } : null,
    available.has(OVERVIEW_METRIC_KEYS.accountCreated) ? {
      name: t('metrics.chart.cloudAccountsCreated'),
      type: 'line',
      smooth: true,
      yAxisIndex: 1,
      data: trends.value.points.map(p => p.cloudAccountsCreated),
      color: '#34c759',
    } : null,
    available.has(OVERVIEW_METRIC_KEYS.accountRecreated) ? {
      name: t('metrics.chart.cloudAccountsRecreated'),
      type: 'line',
      smooth: true,
      yAxisIndex: 1,
      lineStyle: { type: 'dashed' },
      data: trends.value.points.map(p => p.cloudAccountsRecreated),
      color: '#af52de',
    } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null)
  const hasAccountSeries = series.some(item => item.yAxisIndex === 1)
  const option = {
    tooltip: { trigger: 'axis' },
    legend: {
      data: series.map(item => item.name),
      bottom: 0,
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',
      outerBoundsMode: 'same',
      outerBoundsContain: 'axisLabel',
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trends.value.points.map((point) => formatTrendAxisLabel(point.time, trends.value!.granularity))
    },
    yAxis: hasAccountSeries ? [
      { type: 'value', name: t('metrics.chart.activityAxis') },
      { type: 'value', name: t('metrics.chart.accountAxis'), splitLine: { show: false } },
    ] : { type: 'value', name: t('metrics.chart.activityAxis') },
    series,
  }
  chart.setOption(option)
}

const updateTrafficTrendsChart = () => {
  const widget = dashboardLayout.value.find(w => isWidgetType(w, 'core.trafficTrends'))
  if (!widget) return
  const id = 'chart-traffic-' + widget.i
  const chart = chartInstances[id] || initChart(id)
  if (!chart || !trafficTrends.value) return

  const option = {
    tooltip: { trigger: 'axis' },
    legend: { data: [t('metrics.chart.pageViews'), t('metrics.chart.visitors')], bottom: 0 },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',
      outerBoundsMode: 'same',
      outerBoundsContain: 'axisLabel',
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trafficTrends.value.points.map((point) => formatTrendAxisLabel(point.time, trafficTrends.value!.granularity))
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: t('metrics.chart.pageViews'),
        type: 'line',
        smooth: true,
        data: trafficTrends.value.points.map(p => p.pageViews),
        color: '#34c759',
        areaStyle: { opacity: 0.1 }
      },
      {
        name: t('metrics.chart.visitors'),
        type: 'line',
        smooth: true,
        data: trafficTrends.value.points.map(p => p.visitors),
        color: '#5856d6',
        areaStyle: { opacity: 0.1 }
      }
    ]
  }
  chart.setOption(option)
}



const layoutVisible = ref(false)
const layoutLoadFailed = ref(false)

const clearLoadingStates = () => {
  overviewLoading.value = false
  appVersionsLoading.value = false
  trendsLoading.value = false
  topEventsLoading.value = false
  devicesLoading.value = false
  sessionsLoading.value = false
  trafficLoading.value = false
  trafficSummaryLoading.value = false
  trafficTrendsLoading.value = false
  topPagesLoading.value = false
  topReferrersLoading.value = false
  productFunnelLoading.value = false
  retentionLoading.value = false
  refreshing.value = false
}

const clearProjectScopedState = () => {
  clearUserJourneyProjectState()
  overview.value = null
  appVersions.value = null
  appVersionsFailed.value = false
  trends.value = null
  topEvents.value = null
  trafficSummary.value = null
  trafficTrends.value = null
  topPages.value = []
  topReferrers.value = []
  productFunnel.value = null
  retention.value = null
  semanticEventCatalog.value = []
  semanticDefinitions.value = []
  analyticsProperties.value = []
  analyticsMetricDefinitions.value = []
  widgetConfigDialogVisible.value = false
  widgetConfigType.value = ''
  widgetConfigTargetId.value = ''
  Object.assign(events, { projectId: filters.projectId, rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })
  Object.assign(devices, { projectId: filters.projectId, rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })
  Object.assign(sessions, { projectId: filters.projectId, rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })
  Object.assign(traffic, { projectId: filters.projectId, rangeStart: '', rangeEnd: '', page: 1, pageSize: 10, total: 0, items: [] })
  clearLoadingStates()
}

// --- 8. Watchers & Lifecycle ---
let workspaceGeneration = 0
let bootstrapping = true
let suppressNextSpaceActivation = false

const alignActiveSpaceToAvailableSpaces = () => {
  if (dashboardSpaces.value.some((space) => space.key === activeSpace.value)) return false
  activeSpace.value = dashboardSpaces.value[0]!.key
  return true
}

const disposeWorkspaceCharts = () => {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  for (const [id, chart] of Object.entries(chartInstances)) {
    chart.dispose()
    delete chartInstances[id]
  }
}

watch(isLayoutEditable, () => {
  disposeWorkspaceCharts()
  updateBusinessTrendsChart()
  updateTrafficTrendsChart()
}, { flush: 'post' })

const resetProjectDetailFilters = () => {
  dateRangeInitialized.value = false
  filters.dateRange = null
  filters.granularity = 'day'
  filters.userId = ''
  filters.resolvedActorId = ''
  filters.deviceId = ''
  filters.sessionId = ''
  filters.apiKey = ''
  filters.isBanned = ''
  filters.eventType = ''
  filters.eventSchemaSelection = 'all'
  filters.propertyFilters = []
  filters.versionPropertyFilters = []
}

const activateWorkspace = async (projectChanged: boolean) => {
  const generation = ++workspaceGeneration
  projectContextGeneration += 1
  metricsRequestGeneration += 1
  const projectId = filters.projectId
  const space = activeSpace.value

  layoutVisible.value = false
  for (const type of Object.keys(reportLoadErrors)) delete reportLoadErrors[type]
  scopedFiltersOpen.value = false
  versionFiltersOpen.value = false
  layoutLoadFailed.value = false
  isLayoutEditable.value = false
  layoutBeforeEditing.value = null
  dashboardLayout.value = []
  eventsLoading.value = false
  clearLoadingStates()
  disposeWorkspaceCharts()
  if (projectChanged) {
    serverDashboards.value = []
    clearProjectScopedState()
    trustedSchemaPolicyRequest = loadTrustedSchemaPolicy(projectId, ++trustedSchemaPolicyGeneration)
  }
  await trustedSchemaPolicyRequest
  if (generation !== workspaceGeneration || projectId !== filters.projectId) return

  if (projectId && routeProjectId.value !== projectId) {
    await router.replace(projectRoute(projectId, 'dashboard'))
  }
  if (generation !== workspaceGeneration
    || projectId !== filters.projectId
    || space !== activeSpace.value) return

  await nextTick()
  const loaded = await loadLayout()
  if (generation !== workspaceGeneration
    || projectId !== filters.projectId
    || space !== activeSpace.value) return
  if (!loaded) {
    layoutLoadFailed.value = true
    return
  }
  const needsLayoutDefinitions = layoutMode.value === 'automatic' && dashboardLayout.value.some(item => isWidgetType(item, 'core.governedMetric'))
  if (needsLayoutDefinitions) {
    await loadAnalyticsMetricDefinitions()
    if (generation !== workspaceGeneration || projectId !== filters.projectId || space !== activeSpace.value) return
  }
  if (dateRangeInitialized.value) {
    restoreScopedDraft()
  } else {
    const projectRange = serverDashboards.value.find(dashboard => dashboard.isActive && dashboard.isDefault)?.definition.defaultRange ?? '7d'
    filters.dateRange = dateRangeForDashboardPreset(projectRange) ?? dateRangeForDashboardPreset('7d')
  }
  resetPages()
  syncAdaptivePageSizes()
  commitFilterSnapshot()
  dateRangeInitialized.value = true
  layoutVisible.value = true
  await nextTick()
  if (projectId) await refreshAll({ loadMetricDefinitions: !needsLayoutDefinitions })
  if (generation !== workspaceGeneration
    || projectId !== filters.projectId
    || space !== activeSpace.value) return

  handleResize()
  updateBusinessTrendsChart()
  updateTrafficTrendsChart()
}

watch(activeSpace, () => {
  if (suppressNextSpaceActivation) {
    suppressNextSpaceActivation = false
    return
  }
  if (!bootstrapping) void activateWorkspace(false)
})

watch(() => filters.projectId, () => {
  if (bootstrapping) return
  projectContext.selectProject(filters.projectId)
  resetProjectDetailFilters()
  serverDashboards.value = []
  if (!dashboardSpaces.value.some((space) => space.key === activeSpace.value)) {
    suppressNextSpaceActivation = true
    activeSpace.value = dashboardSpaces.value[0]!.key
  }
  void activateWorkspace(true)
})

watch(selectedProjectId, (projectId) => {
  if (!bootstrapping && projectId && projectId !== filters.projectId) {
    filters.projectId = projectId
  }
})

watch(routeProjectId, (projectId) => {
  if (bootstrapping || !projectId || projectId === filters.projectId) return
  if (projects.value.some((project) => project.projectId === projectId)) {
    filters.projectId = projectId
  }
})

watch(trends, () => nextTick(updateBusinessTrendsChart))
watch(trafficTrends, () => nextTick(updateTrafficTrendsChart))

watch(isLayoutEditable, (val) => {
  if (!val) {
    clearDashboardGridPreview()
    nextTick(handleResize)
  }
})

onMounted(async () => {
  window.addEventListener('resize', handleResize)
  try {
    await projectContext.ensureLoaded(routeProjectId.value)
    filters.projectId = selectedProjectId.value
    alignActiveSpaceToAvailableSpaces()
  } catch (error) {
    toast.error(getErrorMessage(error, t('messages.loadProjectsFailed')))
  }
  // Let the project watcher consume the bootstrapping change before enabling it.
  // This keeps the initial page load to one workspace activation and one request batch.
  await nextTick()
  bootstrapping = false
  await activateWorkspace(true)
})

onUnmounted(() => {
  trustedSchemaPolicyGeneration += 1
  projectContextGeneration += 1
  window.removeEventListener('resize', handleResize)
  disposeWorkspaceCharts()
})
</script>

<style scoped>
.admin-container {
  display: grid;
  grid-template-columns: 10.5rem minmax(0, 1fr);
  gap: 24px;
  max-width: 1400px;
  margin: 0 auto;
  color: var(--foreground);
}
.dashboard-report { min-width: 0; }
.metrics-page-header { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 16px; }
.report-version { margin-bottom: 12px; }
.report-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 10px; }
.report-context { display: flex; gap: 6px; align-items: center; color: var(--muted-foreground); font-size: .8125rem; margin-bottom: 8px; }
.report-sections { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
.scoped-filter-warning { flex-basis: 100%; }
.report-refresh-note { margin: 6px 0; color: var(--muted-foreground); font-size: 12px; }
.applied-scope { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; margin: 0; padding: 0; list-style: none; }
.applied-scope li { max-width: 100%; overflow-wrap: anywhere; border-radius: var(--radius); background: var(--muted); padding: 4px 8px; color: var(--muted-foreground); font-size: 12px; }
@media (max-width: 1100px) {
  .admin-container { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px 8px; }
  .dashboard-report { display: contents; }
  .dashboard-report > :not(.metrics-page-header) { grid-column: 1 / -1; min-width: 0; }
  .metrics-page-header { justify-content: flex-end; max-width: min(54vw, 23rem); margin-bottom: 0; }
  .metrics-page-header :deep(.page-title) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .metrics-page-header :deep(.metric-help-icon) { display: none; }
  .metrics-page-header :deep(.page-actions) { flex-wrap: nowrap; justify-content: flex-end; min-width: 0; }
  .metrics-page-header :deep(.page-actions > button:first-child) { flex-shrink: 1; min-width: 0; height: auto; min-height: 2rem; }
  .report-version { margin-bottom: 0; }
}
@media (max-width: 480px) {
  .metrics-page-header:has(:deep([data-custom-range])) { grid-column: 1 / -1; max-width: 100%; }
}

.widget-size-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.widget-size-fields :deep([data-slot=number-field]) { width: 100%; }

.workspace-area {
  width: 100%;
  min-height: calc(100vh - 300px);
  display: block;
  box-sizing: border-box;
}
.workspace-area.is-editing {
  isolation: isolate;
  overflow-x: auto;
  padding: 10px;
  background: var(--muted);
  border-radius: 12px;
  border: 1px solid var(--border);
  -webkit-user-select: none;
  user-select: none;
}

.empty-dashboard {
  min-height: calc(100vh - 340px);
  display: grid;
  place-items: center;
}

.dashboard-grid {
  transition: all 0.3s ease;
}

.dashboard-grid-reading {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  align-items: start;
  gap: 1rem;
}
.dashboard-grid-reading > .grid-item-card {
  grid-column: var(--dashboard-card-start) / span var(--dashboard-card-span);
  min-width: 0;
  background: var(--card);
  border-color: var(--border);
  border-radius: var(--radius);
}
.dashboard-grid-reading.dashboard-grid-custom {
  grid-auto-rows: 30px;
  gap: 10px;
  align-items: stretch;
}
.dashboard-grid-custom > .grid-item-card {
  grid-row: var(--dashboard-card-top) / span var(--dashboard-card-height);
  min-height: 0;
}
.dashboard-grid-reading.dashboard-grid-custom .widget-inner {
  overflow: auto;
  min-height: 0;
}
.dashboard-grid-reading .widget-inner {
  overflow: visible;
  min-width: 0;
  background: transparent;
}
.dashboard-grid-reading .widget-content {
  height: auto;
}
.dashboard-grid-reading > .standalone-summary {
  justify-self: start;
  max-width: 100%;
}
.standalone-summary :deep(.governed-metric) {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 8px 16px;
}
.standalone-summary :deep(.metric-header) {
  margin-bottom: 0;
}
@media (max-width: 720px) {
  .dashboard-grid-reading > .grid-item-card {
    grid-column: 1 / -1;
    grid-row: auto;
  }
  .dashboard-grid-reading.dashboard-grid-custom {
    grid-auto-rows: auto;
  }
}

.workspace-area.is-editing .dashboard-grid {
  min-width: 760px;
  background-image: radial-gradient(
    circle,
    rgba(0, 113, 227, 0.28) 1px,
    transparent 1.5px
  );
  background-position: var(--dashboard-grid-offset) var(--dashboard-grid-offset);
  background-size:
    var(--dashboard-grid-column-pitch)
    var(--dashboard-grid-row-pitch);
}

.workspace-area.is-editing :deep(.vue-grid-placeholder) {
  display: none !important;
}

.dashboard-grid-drop-preview {
  position: absolute;
  z-index: 110;
  box-sizing: border-box;
  pointer-events: none;
  background: rgba(0, 113, 227, 0.1);
  border: 2px dashed rgba(0, 113, 227, 0.72);
  border-radius: 10px;
}

.grid-item-card {
  scroll-margin-top: 6rem;
  box-sizing: border-box;
  background: var(--card);
  border-radius: 10px;
  border: 1px solid rgba(0, 0, 0, 0.1);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  overflow: hidden;
  transition: all 0.3s ease;
}

.grid-item-card.is-editing {
  overflow: visible !important;
  border-color: #0071e3;
  box-shadow: 0 0 0 1px rgba(0, 113, 227, 0.14), 0 4px 16px rgba(0, 0, 0, 0.08);
  z-index: 100;
  transition: none;
}

.grid-item-card.is-editing.vue-grid-item.no-touch {
  touch-action: auto;
}

:deep(.vue-resizable-handle) {
  z-index: 1000 !important;
  opacity: 0;
  transition: opacity 0.2s;
}

.grid-item-card.is-editing :deep(.vue-resizable-handle) {
  opacity: 1;
  width: 24px;
  height: 24px;
  box-sizing: border-box;
  border: 1px solid rgba(0, 113, 227, 0.45);
  border-radius: 7px;
  background:
    linear-gradient(135deg, transparent 44%, #0071e3 45%, #0071e3 52%, transparent 53%) 5px 5px / 12px 12px no-repeat,
    linear-gradient(135deg, transparent 44%, #0071e3 45%, #0071e3 52%, transparent 53%) 9px 9px / 9px 9px no-repeat,
    #ffffff;
  box-shadow: 0 2px 7px rgba(0, 0, 0, 0.18);
  bottom: -7px;
  right: -7px;
  cursor: nwse-resize;
  touch-action: none;
}


.widget-container {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.widget-header-bar {
  min-height: 34px;
  box-sizing: border-box;
  background: var(--muted);
  padding: 5px 9px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.08);
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: default;
}

.grid-item-card.is-editing .widget-header-bar {
  cursor: grab;
  touch-action: none;
}

.grid-item-card.is-editing .widget-header-bar:active {
  cursor: grabbing;
}

.widget-drag-handle {
  align-self: stretch;
  min-width: 24px;
  justify-content: center;
  cursor: grab;
  color: var(--muted-foreground);
  display: flex;
  align-items: center;
}
.widget-drag-handle:active { cursor: grabbing; }

.widget-label {
  flex: 1;
  font-size: 12px;
  font-weight: 600;
  color: var(--foreground);
}

.widget-inner {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px;
  background: var(--card);
  display: flex;
  flex-direction: column;
}

.widget-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.event-record-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.event-record-version {
  width: 148px;
}

.widget-header {
  min-height: 32px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-weight: 600;
}

.table-header-help {
  margin-left: 5px;
  color: var(--muted-foreground);
  cursor: help;
  vertical-align: middle;
}

.analytics-identity-cell {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
}

.analytics-identity-cell code {
  overflow: hidden;
  color: var(--foreground);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.analytics-identity-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

/* Scrollbar for widgets */
.widget-inner::-webkit-scrollbar {
  width: 4px;
}
.widget-inner::-webkit-scrollbar-thumb {
  background: #e4e7ed;
  border-radius: 2px;
}

.echart-container {
  width: 100%;
  height: 100%;
  min-height: 200px;
  /* Ensure it has a base size for ECharts to bite onto */
  display: block;
}

.widget-footer-mini {
  margin-top: 10px;
  display: flex;
  justify-content: center;
}

/* Overview Widget Styling */
.overview-grid-compact {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
  padding: 4px;
}

.traffic-overview-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.overview-mini-card {
  background: #f5f7fa;
  border-radius: 8px;
  padding: 12px;
  text-align: center;
  transition: all 0.2s;
}

.overview-mini-card:hover {
  background: #e6e8eb;
  transform: translateY(-2px);
}

.mini-label {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  color: var(--muted-foreground);
  margin-bottom: 4px;
}

.mini-value {
  font-size: 18px;
  font-weight: 600;
  color: var(--foreground);
}
</style>
