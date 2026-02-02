import { describe, expect, it } from 'vitest'

import {
  computeNextDailyFireAt,
  computeNextFireAt,
  computeNextWeeklyFireAt,
  isMissedFire
} from '../services/schedulerUtils'

describe('schedulerUtils', () => {
  it('computes next fire time based on interval seconds', () => {
    expect(computeNextFireAt(1000, 10)).toBe(11000)
    expect(computeNextFireAt(0, 1)).toBe(1000)
  })

  it('detects missed fires based on full interval elapsed', () => {
    const nextFireAt = 10_000
    const intervalMs = 5_000

    expect(isMissedFire(nextFireAt, 14_999, intervalMs)).toBe(false)
    expect(isMissedFire(nextFireAt, 15_000, intervalMs)).toBe(true)
    expect(isMissedFire(nextFireAt, 20_000, intervalMs)).toBe(true)
  })

  it('computes next daily fire time based on HH:mm:ss', () => {
    const now = new Date(2026, 0, 1, 10, 0, 0, 0).getTime()
    const sameDay = computeNextDailyFireAt(now, '12:00:00')
    expect(sameDay).toBe(new Date(2026, 0, 1, 12, 0, 0, 0).getTime())

    const nextDay = computeNextDailyFireAt(now, '09:00:00')
    expect(nextDay).toBe(new Date(2026, 0, 2, 9, 0, 0, 0).getTime())
  })

  it('computes next weekly fire time based on weekday and HH:mm:ss', () => {
    const now = new Date(2026, 0, 1, 10, 0, 0, 0).getTime()
    const sameDay = computeNextWeeklyFireAt(now, 4, '11:00:00')
    expect(sameDay).toBe(new Date(2026, 0, 1, 11, 0, 0, 0).getTime())

    const nextWeek = computeNextWeeklyFireAt(now, 4, '09:00:00')
    expect(nextWeek).toBe(new Date(2026, 0, 8, 9, 0, 0, 0).getTime())
  })
})
