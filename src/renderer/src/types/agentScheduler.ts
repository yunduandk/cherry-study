import * as z from 'zod'

export const AgentScheduleStatusSchema = z.enum(['active', 'paused', 'disabled'])
export type AgentScheduleStatus = z.infer<typeof AgentScheduleStatusSchema>

export const AgentRunStatusSchema = z.enum(['pending', 'running', 'succeeded', 'failed', 'cancelled', 'timeout'])
export type AgentRunStatus = z.infer<typeof AgentRunStatusSchema>

export const AgentScheduleConfigSchema = z
  .object({
    prompt: z.string().min(1),
    session_id: z.string().optional(),
    schedule_mode: z.enum(['interval', 'daily', 'weekly']).optional(),
    daily_time: z.string().optional(),
    weekly_day: z.number().int().min(0).max(6).optional(),
    weekly_time: z.string().optional(),
    metadata: z.record(z.string(), z.any()).optional()
  })
  .loose()

export type AgentScheduleConfig = z.infer<typeof AgentScheduleConfigSchema>

export const AgentScheduleEntitySchema = z.object({
  id: z.string(),
  agent_id: z.string(),
  interval_seconds: z.number().int().positive(),
  status: AgentScheduleStatusSchema,
  next_fire_at: z.number().int(),
  last_fire_at: z.number().int().optional(),
  config: AgentScheduleConfigSchema.optional(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime()
})

export type AgentScheduleEntity = z.infer<typeof AgentScheduleEntitySchema>

export const AgentRunEntitySchema = z.object({
  id: z.string(),
  schedule_id: z.string(),
  agent_id: z.string(),
  status: AgentRunStatusSchema,
  started_at: z.number().int(),
  ended_at: z.number().int().optional(),
  error: z.string().optional(),
  session_id: z.string().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime()
})

export type AgentRunEntity = z.infer<typeof AgentRunEntitySchema>

export type CreateAgentScheduleRequest = {
  agent_id: string
  interval_seconds: number
  status?: AgentScheduleStatus
  next_fire_at?: number
  config?: AgentScheduleConfig
}

export type UpdateAgentScheduleRequest = Partial<{
  interval_seconds: number
  status: AgentScheduleStatus
  next_fire_at: number
  last_fire_at: number
  config: AgentScheduleConfig
}>

export type ListAgentSchedulesRequest = {
  agent_id?: string
  status?: AgentScheduleStatus
  limit?: number
  offset?: number
}

export type ListAgentSchedulesResponse = {
  schedules: AgentScheduleEntity[]
  total: number
}

export type ListAgentRunsRequest = {
  schedule_id?: string
  agent_id?: string
  status?: AgentRunStatus
  limit?: number
  offset?: number
}

export type ListAgentRunsResponse = {
  runs: AgentRunEntity[]
  total: number
}

export type TriggerAgentScheduleRequest = {
  schedule_id: string
}
