import { describe, expect, it } from 'vitest'
import { findTopActiveAppVersion, newestObservedVersionAdoption } from './appVersionDistribution'
import type { AppVersionDistribution } from '@/api/metrics'

describe('findTopActiveAppVersion', () => {
  it('combines builds before selecting the leading public App version', () => {
    const result = findTopActiveAppVersion([
      { appVersion: '1.1.6', buildNumber: '116', activeDevices: 3, share: 0.3, lastObservedAt: '2026-08-15T00:00:00Z' },
      { appVersion: '1.1.6', buildNumber: '117', activeDevices: 3, share: 0.3, lastObservedAt: '2026-08-16T00:00:00Z' },
      { appVersion: '1.1.5', buildNumber: '115', activeDevices: 5, share: 0.5, lastObservedAt: '2026-08-17T00:00:00Z' },
      { appVersion: 'unknown', buildNumber: 'unknown', activeDevices: 20, share: 0.2, lastObservedAt: '2026-08-17T00:00:00Z' },
    ])

    expect(result).toEqual({
      appVersion: '1.1.6',
      activeDevices: 6,
      lastObservedAt: '2026-08-16T00:00:00Z',
    })
  })

  it('returns no leading version when all active devices have unknown version metadata', () => {
    expect(findTopActiveAppVersion([
      { appVersion: 'unknown', buildNumber: 'unknown', activeDevices: 2, share: 1, lastObservedAt: '2026-08-17T00:00:00Z' },
    ])).toBeNull()
  })
})

describe('newestObservedVersionAdoption', () => {
  const distribution = (activeDevices: number, counts: Array<[string, string, number]>): AppVersionDistribution => ({
    projectId: 'preview',
    rangeStart: '2026-11-18T00:00:00Z',
    rangeEnd: '2026-11-25T00:00:00Z',
    measurement: 'latest_occurred_event_per_device',
    activeDevices,
    versionKnownDevices: counts.filter(([version]) => version !== 'unknown').reduce((sum, [, , count]) => sum + count, 0),
    coverageRate: 0,
    items: counts.map(([appVersion, buildNumber, count]) => ({
      appVersion, buildNumber, activeDevices: count, share: count / activeDevices,
      lastObservedAt: '2026-11-24T00:00:00Z',
    })),
  })

  it('uses the newest version, merges its builds and keeps unknown devices in the denominator', () => {
    expect(newestObservedVersionAdoption(distribution(10, [
      ['1.2.9', '90', 5], ['1.2.10', '100', 2], ['1.2.10', '101', 1], ['unknown', 'unknown', 2],
    ]))).toEqual({ appVersion: '1.2.10', activeDevices: 3, totalDevices: 10, share: 0.3 })
  })

  it('does not turn an unknown version or an empty range into zero adoption', () => {
    expect(newestObservedVersionAdoption(distribution(2, [['unknown', 'unknown', 2]]))).toBeNull()
    expect(newestObservedVersionAdoption(distribution(0, []))).toBeNull()
  })
})
