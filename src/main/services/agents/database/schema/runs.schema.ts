/**
 * Drizzle ORM schema for agent schedule runs
 */

import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const runsTable = sqliteTable('runs', {
  id: text('id').primaryKey(),
  schedule_id: text('schedule_id').notNull(),
  agent_id: text('agent_id').notNull(),
  status: text('status').notNull(),
  started_at: integer('started_at').notNull(),
  ended_at: integer('ended_at'),
  error: text('error'),
  session_id: text('session_id'),
  metadata: text('metadata'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
})

export const runsScheduleIdIdx = index('idx_runs_schedule_id').on(runsTable.schedule_id)
export const runsAgentIdIdx = index('idx_runs_agent_id').on(runsTable.agent_id)
export const runsStatusIdx = index('idx_runs_status').on(runsTable.status)
export const runsStartedAtIdx = index('idx_runs_started_at').on(runsTable.started_at)

export type RunRow = typeof runsTable.$inferSelect
export type InsertRunRow = typeof runsTable.$inferInsert
