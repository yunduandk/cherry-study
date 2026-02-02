import { randomUUID } from 'node:crypto'

import { loggerService } from '@logger'
import type { AgentPersistedMessage, AgentRunStatus, AgentScheduleEntity } from '@types'

import { agentMessageRepository } from '../database/sessionMessageRepository'
import { AgentScheduleService } from './AgentScheduleService'
import { computeNextFireAtFromConfig, isMissedFire } from './schedulerUtils'
import { SessionMessageService } from './SessionMessageService'
import { SessionService } from './SessionService'

const logger = loggerService.withContext('AgentSchedulerService')

const TICK_INTERVAL_MS = 1000
const RUN_TIMEOUT_MS = 10 * 60 * 1000
const GLOBAL_MAX_CONCURRENCY = 3

type RunContext = {
  runId: string
  scheduleId: string
  abortController: AbortController
  timeoutId: NodeJS.Timeout
  startedAt: number
  status: AgentRunStatus
  timedOut: boolean
}

export class AgentSchedulerService {
  private static instance: AgentSchedulerService | null = null
  private scheduleService = AgentScheduleService.getInstance()
  private sessionService = SessionService.getInstance()
  private sessionMessageService = SessionMessageService.getInstance()

  private timer: NodeJS.Timeout | null = null
  private running = false
  private processing = false
  private activeRuns = new Map<string, RunContext>()
  private scheduleLeases = new Map<string, number>()

  static getInstance(): AgentSchedulerService {
    if (!AgentSchedulerService.instance) {
      AgentSchedulerService.instance = new AgentSchedulerService()
    }
    return AgentSchedulerService.instance
  }

  start(): void {
    if (this.running) {
      logger.warn('Scheduler already running')
      return
    }
    this.running = true
    this.timer = setInterval(() => {
      this.tick().catch((error) => {
        logger.error('Scheduler tick failed', error as Error)
      })
    }, TICK_INTERVAL_MS)
    logger.info('Scheduler started', { tickIntervalMs: TICK_INTERVAL_MS })
  }

  async stop(): Promise<void> {
    if (!this.running) return
    this.running = false
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }

    const active = Array.from(this.activeRuns.values())
    for (const run of active) {
      run.status = 'cancelled'
      run.abortController.abort('scheduler stopped')
      clearTimeout(run.timeoutId)
      await this.scheduleService.updateRun(run.runId, {
        status: 'cancelled',
        ended_at: Date.now(),
        error: 'Scheduler stopped'
      })
      this.releaseLease(run.scheduleId)
      this.activeRuns.delete(run.runId)
    }

    logger.info('Scheduler stopped')
  }

  async triggerSchedule(scheduleId: string): Promise<void> {
    const schedule = await this.scheduleService.getSchedule(scheduleId)
    if (!schedule) {
      throw new Error('Schedule not found')
    }
    await this.runSchedule(schedule, { reason: 'manual', force: true })
  }

  private async tick(): Promise<void> {
    if (!this.running || this.processing) {
      return
    }
    this.processing = true
    const now = Date.now()

    try {
      this.cleanupLeases(now)
      const dueSchedules = await this.scheduleService.listDueSchedules(now)
      if (dueSchedules.length === 0) {
        return
      }

      for (const schedule of dueSchedules) {
        await this.handleDueSchedule(schedule, now)
      }
    } finally {
      this.processing = false
    }
  }

  private async handleDueSchedule(schedule: AgentScheduleEntity, nowMs: number): Promise<void> {
    const intervalMs = schedule.interval_seconds * 1000
    if (this.isMissed(schedule, nowMs, intervalMs)) {
      logger.info('Skipping missed schedule', { scheduleId: schedule.id })
      await this.scheduleService.touchScheduleNextFireAt(
        schedule.id,
        computeNextFireAtFromConfig(nowMs, schedule.interval_seconds, schedule.config)
      )
      return
    }

    if (!this.acquireLease(schedule.id, nowMs, intervalMs)) {
      logger.info('Skipping schedule due to active lease', { scheduleId: schedule.id })
      await this.scheduleService.touchScheduleNextFireAt(
        schedule.id,
        computeNextFireAtFromConfig(nowMs, schedule.interval_seconds, schedule.config)
      )
      return
    }

    if (this.activeRuns.size >= GLOBAL_MAX_CONCURRENCY) {
      logger.info('Skipping schedule due to concurrency limit', {
        scheduleId: schedule.id,
        activeRuns: this.activeRuns.size
      })
      this.releaseLease(schedule.id)
      await this.scheduleService.touchScheduleNextFireAt(
        schedule.id,
        computeNextFireAtFromConfig(nowMs, schedule.interval_seconds, schedule.config)
      )
      return
    }

    await this.runSchedule(schedule, { reason: 'schedule' })
  }

  private async runSchedule(
    schedule: AgentScheduleEntity,
    options: { reason: 'schedule' | 'manual'; force?: boolean }
  ): Promise<void> {
    if (!options.force && schedule.status !== 'active') {
      return
    }

    const nowMs = Date.now()
    await this.scheduleService.touchScheduleNextFireAt(
      schedule.id,
      computeNextFireAtFromConfig(nowMs, schedule.interval_seconds, schedule.config),
      nowMs
    )

    if (!schedule.config?.prompt) {
      logger.error('Schedule missing prompt, cannot execute', { scheduleId: schedule.id })
      this.releaseLease(schedule.id)
      return
    }

    const session = await this.resolveSession(schedule)
    if (!session) {
      logger.error('Failed to resolve session for schedule', { scheduleId: schedule.id })
      this.releaseLease(schedule.id)
      return
    }

    const run = await this.scheduleService.createRun({
      schedule_id: schedule.id,
      agent_id: schedule.agent_id,
      status: 'running',
      started_at: nowMs,
      session_id: session.id,
      metadata: {
        trigger: options.reason,
        prompt: schedule.config.prompt
      }
    })

    const abortController = new AbortController()
    const runContext: RunContext = {
      runId: run.id,
      scheduleId: schedule.id,
      abortController,
      startedAt: nowMs,
      timeoutId: setTimeout(() => {
        runContext.timedOut = true
        runContext.status = 'timeout'
        abortController.abort('timeout')
      }, RUN_TIMEOUT_MS),
      status: 'running',
      timedOut: false
    }

    this.activeRuns.set(run.id, runContext)

    try {
      const { stream, completion } = await this.sessionMessageService.createSessionMessage(
        session,
        { content: schedule.config.prompt },
        abortController,
        {
          persist: true,
          persistMetadata: {
            source: 'scheduler',
            scheduleId: schedule.id
          }
        }
      )

      const [completionResult] = await Promise.all([completion, this.drainStream(stream)])
      logger.info('Scheduler completion resolved', {
        scheduleId: schedule.id,
        sessionId: session.id,
        hasUserMessage: Boolean(completionResult?.userMessage),
        hasAssistantMessage: Boolean(completionResult?.assistantMessage),
        assistantTextLength: completionResult?.assistantText?.length ?? 0,
        userTextLength: completionResult?.userText?.length ?? 0
      })
      await this.ensurePersistedOutput(schedule, session.id, completionResult)
      if (runContext.timedOut) {
        await this.finishRun(runContext, 'timeout', 'Run timed out')
      } else {
        await this.finishRun(runContext, 'succeeded')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (runContext.timedOut) {
        await this.finishRun(runContext, 'timeout', message)
      } else if (abortController.signal.aborted) {
        await this.finishRun(runContext, 'cancelled', message)
      } else {
        await this.finishRun(runContext, 'failed', message)
      }
    } finally {
      clearTimeout(runContext.timeoutId)
      this.releaseLease(schedule.id)
      this.activeRuns.delete(run.id)
    }
  }

  private async finishRun(run: RunContext, status: AgentRunStatus, error?: string): Promise<void> {
    run.status = status
    await this.scheduleService.updateRun(run.runId, {
      status,
      ended_at: Date.now(),
      error: error ?? null
    })
  }

  private async ensurePersistedOutput(
    schedule: AgentScheduleEntity,
    sessionId: string,
    completionResult: {
      userMessage?: unknown
      assistantMessage?: unknown
      assistantText?: string
      userText?: string
    } | null
  ): Promise<void> {
    logger.info('Scheduler ensurePersistedOutput invoked', {
      scheduleId: schedule.id,
      sessionId,
      hasUserMessage: Boolean(completionResult?.userMessage),
      hasAssistantMessage: Boolean(completionResult?.assistantMessage),
      assistantTextLength: completionResult?.assistantText?.length ?? 0,
      userTextLength: completionResult?.userText?.length ?? 0
    })
    if (completionResult?.assistantMessage || completionResult?.userMessage) {
      return
    }

    const userText = completionResult?.userText ?? schedule.config?.prompt ?? ''
    const assistantText = completionResult?.assistantText ?? ''
    if (!userText && !assistantText) {
      return
    }

    const now = new Date().toISOString()
    const topicId = `agent-session:${sessionId}`
    const agentSessionId = sessionId

    const buildMessage = (role: 'user' | 'assistant', content: string, askId?: string): AgentPersistedMessage => {
      const messageId = randomUUID()
      const blockId = randomUUID()
      const status = 'success' as AgentPersistedMessage['message']['status']
      return {
        message: {
          id: messageId,
          role,
          topicId,
          assistantId: schedule.agent_id,
          createdAt: now,
          status,
          blocks: [blockId],
          askId,
          agentSessionId
        },
        blocks: [
          {
            id: blockId,
            messageId,
            type: 'main_text',
            content,
            createdAt: now,
            status: 'success'
          } as AgentPersistedMessage['blocks'][number]
        ]
      }
    }

    const userPayload = buildMessage('user', userText)
    const assistantPayload = buildMessage('assistant', assistantText || '（无文本输出）', userPayload.message.id)

    try {
      await agentMessageRepository.persistExchange({
        sessionId,
        agentSessionId,
        user: { payload: userPayload, metadata: { source: 'scheduler', scheduleId: schedule.id } },
        assistant: { payload: assistantPayload, metadata: { source: 'scheduler', scheduleId: schedule.id } }
      })
      logger.info('Scheduler output persisted via fallback', {
        scheduleId: schedule.id,
        sessionId,
        agentId: schedule.agent_id
      })
    } catch (error) {
      logger.error('Failed to persist scheduler output', error as Error)
    }
  }

  private async resolveSession(schedule: AgentScheduleEntity) {
    if (schedule.config?.session_id) {
      const existing = await this.sessionService.getSession(schedule.agent_id, schedule.config.session_id)
      if (existing) {
        return existing
      }
      logger.warn('Configured session not found, creating a new session', {
        scheduleId: schedule.id,
        sessionId: schedule.config.session_id
      })
    }
    return await this.sessionService.createSession(schedule.agent_id)
  }

  private isMissed(schedule: AgentScheduleEntity, nowMs: number, intervalMs: number): boolean {
    if (schedule.next_fire_at === undefined || schedule.next_fire_at === null) {
      return false
    }
    return isMissedFire(schedule.next_fire_at, nowMs, intervalMs)
  }

  private acquireLease(scheduleId: string, nowMs: number, intervalMs: number): boolean {
    const leaseUntil = this.scheduleLeases.get(scheduleId)
    if (leaseUntil && leaseUntil > nowMs) {
      return false
    }
    const leaseMs = Math.max(intervalMs, RUN_TIMEOUT_MS)
    this.scheduleLeases.set(scheduleId, nowMs + leaseMs)
    return true
  }

  private releaseLease(scheduleId: string): void {
    this.scheduleLeases.delete(scheduleId)
  }

  private cleanupLeases(nowMs: number): void {
    for (const [scheduleId, leaseUntil] of this.scheduleLeases.entries()) {
      if (leaseUntil <= nowMs) {
        this.scheduleLeases.delete(scheduleId)
      }
    }
  }

  private async drainStream(stream: ReadableStream<any>): Promise<void> {
    const reader = stream.getReader()
    try {
      while (true) {
        const { done } = await reader.read()
        if (done) break
      }
    } catch (error) {
      logger.warn('Failed to drain schedule stream', { error: error as Error })
    } finally {
      reader.releaseLock()
    }
  }
}

export const agentSchedulerService = AgentSchedulerService.getInstance()
