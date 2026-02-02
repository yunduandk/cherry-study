/**
 * Drizzle ORM schema for agent schedules
 */

import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const schedulesTable = sqliteTable('schedules', {
  id: text('id').primaryKey(),
  agent_id: text('agent_id').notNull(),
  interval_seconds: integer('interval_seconds').notNull(),
  status: text('status').notNull(),
  next_fire_at: integer('next_fire_at').notNull(),
  last_fire_at: integer('last_fire_at'),
  config: text('config'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
})

export const schedulesAgentIdIdx = index('idx_schedules_agent_id').on(schedulesTable.agent_id)
export const schedulesStatusIdx = index('idx_schedules_status').on(schedulesTable.status)
export const schedulesNextFireAtIdx = index('idx_schedules_next_fire_at').on(schedulesTable.next_fire_at)

export type ScheduleRow = typeof schedulesTable.$inferSelect
export type InsertScheduleRow = typeof schedulesTable.$inferInsert
