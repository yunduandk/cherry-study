import { randomUUID } from 'node:crypto'

import type {
  AgentRunEntity,
  AgentRunStatus,
  AgentScheduleEntity,
  AgentScheduleStatus,
  CreateAgentScheduleRequest,
  ListAgentRunsRequest,
  ListAgentSchedulesRequest,
  UpdateAgentScheduleRequest
} from '@types'
import { and, count, desc, eq, lte, type SQL } from 'drizzle-orm'

import { BaseService } from '../BaseService'
import { type InsertRunRow, type InsertScheduleRow, runsTable, schedulesTable } from '../database/schema'
import { computeNextFireAtFromConfig, SchedulerIntervals } from './schedulerUtils'

const normalizeIntervalSeconds = (
  config: { schedule_mode?: 'interval' | 'daily' | 'weekly' } | undefined,
  fallback: number
) => {
  if (config?.schedule_mode === 'daily') return SchedulerIntervals.DAILY
  if (config?.schedule_mode === 'weekly') return SchedulerIntervals.WEEKLY
  return fallback
}

const assertFixedScheduleConfig = (config: {
  schedule_mode?: 'interval' | 'daily' | 'weekly'
  daily_time?: string
  weekly_day?: number
  weekly_time?: string
}) => {
  if (config.schedule_mode === 'daily' && !config.daily_time) {
    throw new Error('daily_time is required for daily schedule')
  }
  if (config.schedule_mode === 'weekly') {
    if (config.weekly_day === undefined || config.weekly_time === undefined) {
      throw new Error('weekly_day and weekly_time are required for weekly schedule')
    }
  }
}

export class AgentScheduleService extends BaseService {
  private static instance: AgentScheduleService | null = null

  protected jsonFields: string[] = ['config', 'metadata']

  static getInstance(): AgentScheduleService {
    if (!AgentScheduleService.instance) {
      AgentScheduleService.instance = new AgentScheduleService()
    }
    return AgentScheduleService.instance
  }

  async createSchedule(req: CreateAgentScheduleRequest): Promise<AgentScheduleEntity> {
    if (!Number.isFinite(req.interval_seconds) || req.interval_seconds <= 0) {
      throw new Error('interval_seconds must be a positive number')
    }
    if (!req.config?.prompt) {
      throw new Error('schedule config.prompt is required')
    }
    assertFixedScheduleConfig(req.config)

    const id = `schedule_${randomUUID()}`
    const nowIso = new Date().toISOString()
    const nowMs = Date.now()
    const status: AgentScheduleStatus = req.status ?? 'active'
    const intervalSeconds = normalizeIntervalSeconds(req.config, Math.floor(req.interval_seconds))
    const nextFireAt = req.next_fire_at ?? computeNextFireAtFromConfig(nowMs, intervalSeconds, req.config)

    const serialized = this.serializeJsonFields({ config: req.config })
    const insertData: InsertScheduleRow = {
      id,
      agent_id: req.agent_id,
      interval_seconds: intervalSeconds,
      status,
      next_fire_at: nextFireAt,
      last_fire_at: null,
      config: serialized.config ?? null,
      created_at: nowIso,
      updated_at: nowIso
    }

    const db = await this.getDatabase()
    await db.insert(schedulesTable).values(insertData)
    const result = await db.select().from(schedulesTable).where(eq(schedulesTable.id, id)).limit(1)

    if (!result[0]) {
      throw new Error('Failed to create schedule')
    }

    return this.deserializeJsonFields(result[0]) as AgentScheduleEntity
  }

  async getSchedule(id: string): Promise<AgentScheduleEntity | null> {
    const db = await this.getDatabase()
    const result = await db.select().from(schedulesTable).where(eq(schedulesTable.id, id)).limit(1)
    if (!result[0]) return null
    return this.deserializeJsonFields(result[0]) as AgentScheduleEntity
  }

  async listSchedules(
    options: ListAgentSchedulesRequest = {}
  ): Promise<{ schedules: AgentScheduleEntity[]; total: number }> {
    const whereConditions: SQL[] = []
    if (options.agent_id) {
      whereConditions.push(eq(schedulesTable.agent_id, options.agent_id))
    }
    if (options.status) {
      whereConditions.push(eq(schedulesTable.status, options.status))
    }

    const whereClause =
      whereConditions.length > 1
        ? and(...whereConditions)
        : whereConditions.length === 1
          ? whereConditions[0]
          : undefined

    const db = await this.getDatabase()
    const totalResult = await db.select({ count: count() }).from(schedulesTable).where(whereClause)
    const total = totalResult[0].count

    const baseQuery = db.select().from(schedulesTable).where(whereClause).orderBy(desc(schedulesTable.updated_at))
    const result =
      options.limit !== undefined
        ? options.offset !== undefined
          ? await baseQuery.limit(options.limit).offset(options.offset)
          : await baseQuery.limit(options.limit)
        : await baseQuery

    const schedules = result.map((row) => this.deserializeJsonFields(row)) as AgentScheduleEntity[]
    return { schedules, total }
  }

  async listDueSchedules(nowMs: number, limit = 50): Promise<AgentScheduleEntity[]> {
    const db = await this.getDatabase()
    const result = await db
      .select()
      .from(schedulesTable)
      .where(and(eq(schedulesTable.status, 'active'), lte(schedulesTable.next_fire_at, nowMs)))
      .orderBy(schedulesTable.next_fire_at)
      .limit(limit)

    return result.map((row) => this.deserializeJsonFields(row)) as AgentScheduleEntity[]
  }

  async updateSchedule(id: string, updates: UpdateAgentScheduleRequest): Promise<AgentScheduleEntity | null> {
    if (updates.interval_seconds !== undefined) {
      if (!Number.isFinite(updates.interval_seconds) || updates.interval_seconds <= 0) {
        throw new Error('interval_seconds must be a positive number')
      }
    }
    if (updates.config && !updates.config.prompt) {
      throw new Error('schedule config.prompt is required')
    }
    if (updates.config) {
      assertFixedScheduleConfig(updates.config)
    }

    const existing =
      updates.config?.schedule_mode !== undefined || updates.interval_seconds !== undefined
        ? await this.getSchedule(id)
        : null
    const mergedConfig = existing?.config ? { ...existing.config, ...updates.config } : updates.config
    const mergedIntervalCandidate = updates.interval_seconds ?? existing?.interval_seconds ?? 0
    const mergedIntervalSeconds =
      mergedIntervalCandidate > 0 ? normalizeIntervalSeconds(mergedConfig, mergedIntervalCandidate) : 0
    const nextFireAt =
      updates.next_fire_at ??
      (mergedIntervalSeconds > 0 && mergedConfig
        ? computeNextFireAtFromConfig(Date.now(), mergedIntervalSeconds, mergedConfig)
        : undefined)

    const serialized = this.serializeJsonFields(updates)
    const updateData = {
      ...serialized,
      interval_seconds:
        updates.interval_seconds !== undefined || mergedIntervalSeconds > 0
          ? Math.floor(mergedIntervalSeconds)
          : serialized.interval_seconds,
      next_fire_at: nextFireAt ?? serialized.next_fire_at,
      updated_at: new Date().toISOString()
    }

    const db = await this.getDatabase()
    await db.update(schedulesTable).set(updateData).where(eq(schedulesTable.id, id))

    const result = await db.select().from(schedulesTable).where(eq(schedulesTable.id, id)).limit(1)
    if (!result[0]) return null

    return this.deserializeJsonFields(result[0]) as AgentScheduleEntity
  }

  async deleteSchedule(id: string): Promise<boolean> {
    const db = await this.getDatabase()
    await db.delete(runsTable).where(eq(runsTable.schedule_id, id))
    const result = await db.delete(schedulesTable).where(eq(schedulesTable.id, id))
    return result.rowsAffected > 0
  }

  async createRun(data: {
    schedule_id: string
    agent_id: string
    status: AgentRunStatus
    started_at: number
    session_id?: string
    metadata?: Record<string, unknown>
  }): Promise<AgentRunEntity> {
    const id = `run_${randomUUID()}`
    const nowIso = new Date().toISOString()
    const serialized = this.serializeJsonFields({ metadata: data.metadata })

    const insertData: InsertRunRow = {
      id,
      schedule_id: data.schedule_id,
      agent_id: data.agent_id,
      status: data.status,
      started_at: data.started_at,
      ended_at: null,
      error: null,
      session_id: data.session_id ?? null,
      metadata: serialized.metadata ?? null,
      created_at: nowIso,
      updated_at: nowIso
    }

    const db = await this.getDatabase()
    await db.insert(runsTable).values(insertData)
    const result = await db.select().from(runsTable).where(eq(runsTable.id, id)).limit(1)

    if (!result[0]) {
      throw new Error('Failed to create run')
    }

    return this.deserializeJsonFields(result[0]) as AgentRunEntity
  }

  async updateRun(
    id: string,
    updates: Partial<{
      status: AgentRunStatus
      ended_at: number
      error: string | null
      metadata: Record<string, unknown>
    }>
  ): Promise<AgentRunEntity | null> {
    const serialized = this.serializeJsonFields(updates)
    const updateData = {
      ...serialized,
      updated_at: new Date().toISOString()
    }

    const db = await this.getDatabase()
    await db.update(runsTable).set(updateData).where(eq(runsTable.id, id))
    const result = await db.select().from(runsTable).where(eq(runsTable.id, id)).limit(1)
    if (!result[0]) return null

    return this.deserializeJsonFields(result[0]) as AgentRunEntity
  }

  async listRuns(options: ListAgentRunsRequest = {}): Promise<{ runs: AgentRunEntity[]; total: number }> {
    const whereConditions: SQL[] = []
    if (options.schedule_id) {
      whereConditions.push(eq(runsTable.schedule_id, options.schedule_id))
    }
    if (options.agent_id) {
      whereConditions.push(eq(runsTable.agent_id, options.agent_id))
    }
    if (options.status) {
      whereConditions.push(eq(runsTable.status, options.status))
    }

    const whereClause =
      whereConditions.length > 1
        ? and(...whereConditions)
        : whereConditions.length === 1
          ? whereConditions[0]
          : undefined

    const db = await this.getDatabase()
    const totalResult = await db.select({ count: count() }).from(runsTable).where(whereClause)
    const total = totalResult[0].count

    const baseQuery = db.select().from(runsTable).where(whereClause).orderBy(desc(runsTable.started_at))
    const result =
      options.limit !== undefined
        ? options.offset !== undefined
          ? await baseQuery.limit(options.limit).offset(options.offset)
          : await baseQuery.limit(options.limit)
        : await baseQuery

    const runs = result.map((row) => this.deserializeJsonFields(row)) as AgentRunEntity[]
    return { runs, total }
  }

  async setScheduleStatus(id: string, status: AgentScheduleStatus): Promise<AgentScheduleEntity | null> {
    return this.updateSchedule(id, { status })
  }

  async touchScheduleNextFireAt(
    id: string,
    next_fire_at: number,
    last_fire_at?: number
  ): Promise<AgentScheduleEntity | null> {
    return this.updateSchedule(id, { next_fire_at, last_fire_at })
  }
}

export const agentScheduleService = AgentScheduleService.getInstance()
