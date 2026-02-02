import fs from 'node:fs'
import path from 'node:path'

import { loggerService } from '@logger'
import { getDataPath } from '@main/utils'

const logger = loggerService.withContext('PluginPaths')

export const getAgentPluginWorkdir = (agentId: string): string => {
  return path.join(getDataPath(), 'agents', agentId)
}

const hasDirectoryContent = async (dirPath: string): Promise<boolean> => {
  try {
    const entries = await fs.promises.readdir(dirPath)
    return entries.some((entry) => !entry.startsWith('.'))
  } catch {
    return false
  }
}

const migrateLegacyClaudeDir = async (
  agentId: string,
  legacyWorkdir: string | undefined,
  targetWorkdir: string
): Promise<void> => {
  if (!legacyWorkdir) {
    return
  }

  const legacyClaudePath = path.join(legacyWorkdir, '.claude')
  const targetClaudePath = path.join(targetWorkdir, '.claude')

  if (path.resolve(legacyClaudePath) === path.resolve(targetClaudePath)) {
    return
  }

  const legacyHasContent = await hasDirectoryContent(legacyClaudePath)
  if (!legacyHasContent) {
    return
  }

  const targetHasContent = await hasDirectoryContent(targetClaudePath)
  if (targetHasContent) {
    return
  }

  try {
    await fs.promises.mkdir(targetClaudePath, { recursive: true })
    await fs.promises.cp(legacyClaudePath, targetClaudePath, { recursive: true, force: true })
    logger.info('Migrated legacy Claude config directory', {
      agentId,
      legacyClaudePath,
      targetClaudePath
    })
  } catch (error) {
    logger.warn('Failed to migrate legacy Claude config directory', {
      agentId,
      legacyClaudePath,
      targetClaudePath,
      error: error instanceof Error ? error.message : String(error)
    })
  }
}

export const resolveAgentPluginWorkdir = async (agentId: string, legacyWorkdir?: string): Promise<string> => {
  const workdir = getAgentPluginWorkdir(agentId)

  try {
    await fs.promises.mkdir(workdir, { recursive: true })
    await fs.promises.access(workdir, fs.constants.R_OK | fs.constants.W_OK)
  } catch (error) {
    logger.error('Failed to access agent plugin workdir', {
      agentId,
      workdir,
      error: error instanceof Error ? error.message : String(error)
    })
    throw error
  }

  await migrateLegacyClaudeDir(agentId, legacyWorkdir, workdir)
  return workdir
}

export const resolveAgentClaudeConfigDir = async (agentId: string, legacyWorkdir?: string): Promise<string> => {
  const workdir = await resolveAgentPluginWorkdir(agentId, legacyWorkdir)
  const claudePath = path.join(workdir, '.claude')
  await fs.promises.mkdir(claudePath, { recursive: true })
  return claudePath
}
