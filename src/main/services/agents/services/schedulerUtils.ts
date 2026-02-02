const DAY_SECONDS = 24 * 60 * 60
const WEEK_SECONDS = 7 * DAY_SECONDS

const parseTimeParts = (value: string) => {
  const [hourRaw, minuteRaw, secondRaw] = value.split(':')
  const hour = Number.parseInt(hourRaw ?? '', 10)
  const minute = Number.parseInt(minuteRaw ?? '', 10)
  const second = Number.parseInt(secondRaw ?? '', 10)
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || !Number.isFinite(second)) {
    return null
  }
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null
  }
  return { hour, minute, second }
}

export const computeNextFireAt = (nowMs: number, intervalSeconds: number): number =>
  nowMs + Math.floor(intervalSeconds * 1000)

export const computeNextDailyFireAt = (nowMs: number, timeValue: string): number => {
  const parsed = parseTimeParts(timeValue)
  if (!parsed) {
    return computeNextFireAt(nowMs, DAY_SECONDS)
  }
  const now = new Date(nowMs)
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    parsed.hour,
    parsed.minute,
    parsed.second,
    0
  )
  if (candidate.getTime() <= nowMs) {
    candidate.setDate(candidate.getDate() + 1)
  }
  return candidate.getTime()
}

export const computeNextWeeklyFireAt = (nowMs: number, weekday: number, timeValue: string): number => {
  const parsed = parseTimeParts(timeValue)
  if (!parsed || !Number.isFinite(weekday)) {
    return computeNextFireAt(nowMs, WEEK_SECONDS)
  }
  const now = new Date(nowMs)
  const currentDay = now.getDay()
  let delta = (weekday - currentDay + 7) % 7
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    parsed.hour,
    parsed.minute,
    parsed.second,
    0
  )
  if (delta === 0 && candidate.getTime() <= nowMs) {
    delta = 7
  }
  if (delta > 0) {
    candidate.setDate(candidate.getDate() + delta)
  }
  return candidate.getTime()
}

export const computeNextFireAtFromConfig = (
  nowMs: number,
  intervalSeconds: number,
  config?: {
    schedule_mode?: 'interval' | 'daily' | 'weekly'
    daily_time?: string
    weekly_day?: number
    weekly_time?: string
  }
): number => {
  if (config?.schedule_mode === 'daily' && config.daily_time) {
    return computeNextDailyFireAt(nowMs, config.daily_time)
  }
  if (config?.schedule_mode === 'weekly' && config.weekly_time !== undefined && config.weekly_day !== undefined) {
    return computeNextWeeklyFireAt(nowMs, config.weekly_day, config.weekly_time)
  }
  return computeNextFireAt(nowMs, intervalSeconds)
}

export const isMissedFire = (nextFireAt: number, nowMs: number, intervalMs: number): boolean =>
  nowMs - nextFireAt >= intervalMs

export const SchedulerIntervals = {
  DAILY: DAY_SECONDS,
  WEEKLY: WEEK_SECONDS
}
