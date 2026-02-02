import { loggerService } from '@logger'
import { TopView } from '@renderer/components/TopView'
import { SettingsContainer, SettingsItem, SettingsTitle } from '@renderer/pages/settings/AgentSettings/shared'
import { useAppDispatch } from '@renderer/store'
import { setActiveAgentId, setActiveSessionIdAction, setActiveTopicOrSessionAction } from '@renderer/store/runtime'
import { loadTopicMessagesThunk } from '@renderer/store/thunk/messageThunk'
import type { AgentRunEntity, AgentScheduleEntity, AgentScheduleStatus } from '@renderer/types'
import { buildAgentSessionTopicId } from '@renderer/utils/agentSession'
import { Button, Form, Input, InputNumber, Modal, Select, Space, Spin, Tag, TimePicker } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import type { FC } from 'react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

type AgentScheduleSettingsProps = {
  agentId: string
}

type ScheduleFormState = {
  interval_seconds: number
  status: AgentScheduleStatus
  prompt: string
  session_id?: string
  schedule_mode?: 'interval' | 'daily' | 'weekly'
  daily_time?: Dayjs
  weekly_day?: number
  weekly_time?: Dayjs
}

const logger = loggerService.withContext('AgentScheduleSettings')

const DAILY_INTERVAL_SECONDS = 24 * 60 * 60
const WEEKLY_INTERVAL_SECONDS = 7 * 24 * 60 * 60
const TIME_FORMAT = 'HH:mm:ss'

const weekDayOptions = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' }
]

const formatTime = (value?: number | null) => {
  if (!value) return '-'
  return new Date(value).toLocaleString()
}

const statusColor = (status: AgentScheduleStatus) => {
  switch (status) {
    case 'active':
      return 'green'
    case 'paused':
      return 'orange'
    default:
      return 'default'
  }
}

const scheduleSummary = (schedule: AgentScheduleEntity) => {
  const mode = schedule.config?.schedule_mode ?? 'interval'
  if (mode === 'daily' && schedule.config?.daily_time) {
    return `每天 ${schedule.config.daily_time}`
  }
  if (mode === 'weekly' && schedule.config?.weekly_time !== undefined && schedule.config?.weekly_day !== undefined) {
    const label = weekDayOptions.find((option) => option.value === schedule.config?.weekly_day)?.label ?? '每周'
    return `${label} ${schedule.config.weekly_time}`
  }
  return null
}

const AgentScheduleSettings: FC<AgentScheduleSettingsProps> = ({ agentId }) => {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [schedules, setSchedules] = useState<AgentScheduleEntity[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AgentScheduleEntity | null>(null)
  const [runsModalOpen, setRunsModalOpen] = useState(false)
  const [runsLoading, setRunsLoading] = useState(false)
  const [runs, setRuns] = useState<AgentRunEntity[]>([])
  const [form] = Form.useForm<ScheduleFormState>()
  const scheduleMode = Form.useWatch('schedule_mode', form) ?? 'interval'
  const dispatch = useAppDispatch()

  const loadSchedules = useCallback(async () => {
    if (!agentId) return
    setLoading(true)
    try {
      const result = await window.api.agentScheduler.listSchedules({ agent_id: agentId })
      setSchedules(result.schedules ?? [])
    } catch (error) {
      logger.error('Failed to load schedules', error as Error)
      window.toast.error(t('agent.scheduler.load.error', '加载调度失败'))
    } finally {
      setLoading(false)
    }
  }, [agentId, t])

  useEffect(() => {
    loadSchedules()
  }, [loadSchedules])

  const openCreate = useCallback(() => {
    setEditing(null)
    form.setFieldsValue({
      interval_seconds: 300,
      status: 'active',
      prompt: '',
      session_id: undefined,
      schedule_mode: 'interval',
      daily_time: undefined,
      weekly_day: undefined,
      weekly_time: undefined
    })
    setModalOpen(true)
  }, [form])

  const openEdit = useCallback(
    (schedule: AgentScheduleEntity) => {
      setEditing(schedule)
      form.setFieldsValue({
        interval_seconds: schedule.interval_seconds,
        status: schedule.status,
        prompt: schedule.config?.prompt ?? '',
        session_id: schedule.config?.session_id,
        schedule_mode: schedule.config?.schedule_mode ?? 'interval',
        daily_time: schedule.config?.daily_time ? dayjs(schedule.config.daily_time, TIME_FORMAT) : undefined,
        weekly_day: schedule.config?.weekly_day,
        weekly_time: schedule.config?.weekly_time ? dayjs(schedule.config.weekly_time, TIME_FORMAT) : undefined
      })
      setModalOpen(true)
    },
    [form]
  )

  useEffect(() => {
    if (scheduleMode === 'daily') {
      form.setFieldValue('interval_seconds', DAILY_INTERVAL_SECONDS)
    } else if (scheduleMode === 'weekly') {
      form.setFieldValue('interval_seconds', WEEKLY_INTERVAL_SECONDS)
    }
  }, [form, scheduleMode])

  const submitForm = useCallback(async () => {
    try {
      const values = await form.validateFields()
      const intervalSeconds =
        values.schedule_mode === 'daily'
          ? DAILY_INTERVAL_SECONDS
          : values.schedule_mode === 'weekly'
            ? WEEKLY_INTERVAL_SECONDS
            : values.interval_seconds
      const payload = {
        interval_seconds: intervalSeconds,
        status: values.status,
        config: {
          prompt: values.prompt,
          session_id: values.session_id?.trim() || undefined,
          schedule_mode: values.schedule_mode ?? 'interval',
          daily_time: values.daily_time ? values.daily_time.format(TIME_FORMAT) : undefined,
          weekly_day: values.weekly_day,
          weekly_time: values.weekly_time ? values.weekly_time.format(TIME_FORMAT) : undefined
        }
      }

      if (editing) {
        await window.api.agentScheduler.updateSchedule(editing.id, payload)
        window.toast.success(t('agent.scheduler.update.success', '调度已更新'))
      } else {
        await window.api.agentScheduler.createSchedule({
          agent_id: agentId,
          interval_seconds: payload.interval_seconds,
          status: payload.status,
          config: payload.config
        })
        window.toast.success(t('agent.scheduler.create.success', '调度已创建'))
      }

      setModalOpen(false)
      await loadSchedules()
    } catch (error) {
      if (error instanceof Error) {
        logger.error('Failed to save schedule', error)
      }
      if ((error as { errorFields?: unknown[] })?.errorFields) {
        return
      }
      window.toast.error(t('agent.scheduler.save.error', '保存调度失败'))
    }
  }, [agentId, editing, form, loadSchedules, t])

  const handleDelete = useCallback(
    async (schedule: AgentScheduleEntity) => {
      Modal.confirm({
        title: t('agent.scheduler.delete.title', '删除调度'),
        content: t('agent.scheduler.delete.content', '确认删除该调度？'),
        okText: t('common.delete', '删除'),
        cancelText: t('common.cancel', '取消'),
        onOk: async () => {
          try {
            await window.api.agentScheduler.deleteSchedule(schedule.id)
            window.toast.success(t('agent.scheduler.delete.success', '调度已删除'))
            await loadSchedules()
          } catch (error) {
            logger.error('Failed to delete schedule', error as Error)
            window.toast.error(t('agent.scheduler.delete.error', '删除调度失败'))
          }
        }
      })
    },
    [loadSchedules, t]
  )

  const handlePauseResume = useCallback(
    async (schedule: AgentScheduleEntity) => {
      try {
        if (schedule.status === 'active') {
          await window.api.agentScheduler.pauseSchedule(schedule.id)
          window.toast.success(t('agent.scheduler.pause.success', '调度已暂停'))
        } else {
          await window.api.agentScheduler.resumeSchedule(schedule.id)
          window.toast.success(t('agent.scheduler.resume.success', '调度已恢复'))
        }
        await loadSchedules()
      } catch (error) {
        logger.error('Failed to update schedule status', error as Error)
        window.toast.error(t('agent.scheduler.status.error', '更新调度状态失败'))
      }
    },
    [loadSchedules, t]
  )

  const handleTrigger = useCallback(
    async (schedule: AgentScheduleEntity) => {
      try {
        const result = await window.api.agentScheduler.trigger({ schedule_id: schedule.id })
        if (result.success) {
          window.toast.success(t('agent.scheduler.trigger.success', '已触发运行'))
        } else {
          window.toast.error(result.error || t('agent.scheduler.trigger.error', '触发失败'))
        }
      } catch (error) {
        logger.error('Failed to trigger schedule', error as Error)
        window.toast.error(t('agent.scheduler.trigger.error', '触发失败'))
      }
    },
    [t]
  )

  const openRuns = useCallback(
    async (schedule: AgentScheduleEntity) => {
      setRunsModalOpen(true)
      setRunsLoading(true)
      try {
        const result = await window.api.agentScheduler.listRuns({ schedule_id: schedule.id, limit: 20, offset: 0 })
        setRuns(result.runs ?? [])
      } catch (error) {
        logger.error('Failed to load runs', error as Error)
        window.toast.error(t('agent.scheduler.runs.error', '加载运行记录失败'))
      } finally {
        setRunsLoading(false)
      }
    },
    [t]
  )

  const handleOpenLogsDir = useCallback(async () => {
    try {
      const appInfo = await window.api.getAppInfo()
      if (!appInfo?.logsPath) {
        window.toast.error(t('agent.scheduler.logs.error', '打开日志目录失败'))
        return
      }
      await window.api.openPath(appInfo.logsPath)
    } catch (error) {
      logger.error('Failed to open logs directory', error as Error)
      window.toast.error(t('agent.scheduler.logs.error', '打开日志目录失败'))
    }
  }, [t])

  const handleViewOutput = useCallback(
    (sessionId?: string | null) => {
      if (!sessionId) {
        window.toast.warning(t('agent.scheduler.runs.view.missing', '暂无可查看的输出'))
        return
      }
      dispatch(setActiveAgentId(agentId))
      dispatch(setActiveSessionIdAction({ agentId, sessionId }))
      dispatch(setActiveTopicOrSessionAction('session'))
      dispatch(loadTopicMessagesThunk(buildAgentSessionTopicId(sessionId), true))
      TopView.hide('AgentSettingsPopup')
    },
    [agentId, dispatch, t]
  )

  const listContent = () => {
    if (loading) {
      return (
        <div className="flex justify-center py-6">
          <Spin />
        </div>
      )
    }
    if (schedules.length === 0) {
      return <div className="text-[var(--color-text-3)] text-sm">{t('agent.scheduler.empty', '暂无调度')}</div>
    }
    return (
      <div className="flex flex-col gap-3">
        {schedules.map((schedule) => (
          <div
            key={schedule.id}
            className="overflow-hidden rounded-md border border-[var(--color-border)] p-3 text-[var(--color-text)] text-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{t('agent.scheduler.interval.label', '间隔')}</span>
                  <span>{schedule.interval_seconds}s</span>
                  <Tag color={statusColor(schedule.status)}>{schedule.status}</Tag>
                </div>
                {scheduleSummary(schedule) && (
                  <div className="text-[var(--color-text-2)] text-xs">
                    {t('agent.scheduler.fixed.label', '定点时间')}：{scheduleSummary(schedule)}
                  </div>
                )}
                <div className="text-[var(--color-text-3)] text-xs">
                  {t('agent.scheduler.next', '下次')}：{formatTime(schedule.next_fire_at)} ·{' '}
                  {t('agent.scheduler.last', '上次')}：{formatTime(schedule.last_fire_at)}
                </div>
                <div className="text-[var(--color-text-2)] text-xs">
                  {t('agent.scheduler.prompt.label', '提示词')}：{schedule.config?.prompt?.slice(0, 120) || '-'}
                </div>
              </div>
              <Space wrap className="justify-end sm:max-w-[60%]">
                <Button size="small" onClick={() => openEdit(schedule)}>
                  {t('common.edit', '编辑')}
                </Button>
                <Button size="small" onClick={() => handlePauseResume(schedule)}>
                  {schedule.status === 'active'
                    ? t('agent.scheduler.pause.label', '暂停')
                    : t('agent.scheduler.resume.label', '恢复')}
                </Button>
                <Button size="small" onClick={() => handleTrigger(schedule)}>
                  {t('agent.scheduler.trigger.label', '触发')}
                </Button>
                <Button size="small" onClick={() => openRuns(schedule)}>
                  {t('agent.scheduler.runs.label', '运行记录')}
                </Button>
                <Button danger size="small" onClick={() => handleDelete(schedule)}>
                  {t('common.delete', '删除')}
                </Button>
              </Space>
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <SettingsContainer>
      <SettingsItem divider={false}>
        <SettingsTitle
          contentAfter={
            <Button size="small" type="primary" onClick={openCreate}>
              {t('agent.scheduler.create.label', '新增调度')}
            </Button>
          }>
          {t('agent.scheduler.title', '定时运行')}
        </SettingsTitle>
        {listContent()}
      </SettingsItem>

      <Modal
        title={editing ? t('agent.scheduler.edit', '编辑调度') : t('agent.scheduler.create.label', '新增调度')}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={submitForm}
        okText={t('common.save', '保存')}
        cancelText={t('common.cancel', '取消')}>
        <Form form={form} layout="vertical">
          <Form.Item label={t('agent.scheduler.interval.label', '间隔(秒)')} required>
            <Space className="w-full" align="start" wrap>
              <Form.Item
                name="interval_seconds"
                noStyle
                rules={[
                  { required: true, message: t('agent.scheduler.interval.required', '请输入间隔') },
                  { type: 'number', min: 1, message: t('agent.scheduler.interval.min', '间隔必须大于 0') }
                ]}>
                <InputNumber min={1} className="w-[140px]" disabled={scheduleMode !== 'interval'} />
              </Form.Item>
              <Form.Item name="schedule_mode" noStyle>
                <Select
                  className="min-w-[120px]"
                  options={[
                    { value: 'interval', label: t('agent.scheduler.mode.interval', '间隔') },
                    { value: 'daily', label: t('agent.scheduler.mode.daily', '每天') },
                    { value: 'weekly', label: t('agent.scheduler.mode.weekly', '每周') }
                  ]}
                />
              </Form.Item>
              {scheduleMode === 'daily' && (
                <Form.Item
                  name="daily_time"
                  noStyle
                  rules={[{ required: true, message: t('agent.scheduler.daily.required', '请选择时间') }]}>
                  <TimePicker format={TIME_FORMAT} className="min-w-[140px]" />
                </Form.Item>
              )}
              {scheduleMode === 'weekly' && (
                <>
                  <Form.Item
                    name="weekly_day"
                    noStyle
                    rules={[{ required: true, message: t('agent.scheduler.weekly.day.required', '请选择星期') }]}>
                    <Select className="min-w-[120px]" options={weekDayOptions} />
                  </Form.Item>
                  <Form.Item
                    name="weekly_time"
                    noStyle
                    rules={[{ required: true, message: t('agent.scheduler.weekly.time.required', '请选择时间') }]}>
                    <TimePicker format={TIME_FORMAT} className="min-w-[140px]" />
                  </Form.Item>
                </>
              )}
            </Space>
          </Form.Item>
          <Form.Item label={t('agent.scheduler.status.label', '状态')} name="status">
            <Select
              options={[
                { value: 'active', label: t('agent.scheduler.status.active', '启用') },
                { value: 'paused', label: t('agent.scheduler.status.paused', '暂停') },
                { value: 'disabled', label: t('agent.scheduler.status.disabled', '禁用') }
              ]}
            />
          </Form.Item>
          <Form.Item
            label={t('agent.scheduler.prompt.label', '提示词')}
            name="prompt"
            rules={[{ required: true, message: t('agent.scheduler.prompt.required', '请输入提示词') }]}>
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} />
          </Form.Item>
          <Form.Item label={t('agent.scheduler.session.label', '会话ID(可选)')} name="session_id">
            <Input placeholder={t('agent.scheduler.session.placeholder', '留空则自动创建新会话')} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          <div className="flex items-center justify-between gap-2 pr-10">
            <span>{t('agent.scheduler.runs.label', '运行记录')}</span>
            <Button size="small" onClick={handleOpenLogsDir}>
              {t('agent.scheduler.logs.open', '打开日志目录')}
            </Button>
          </div>
        }
        open={runsModalOpen}
        onCancel={() => setRunsModalOpen(false)}
        footer={null}>
        {runsLoading ? (
          <div className="flex justify-center py-6">
            <Spin />
          </div>
        ) : runs.length === 0 ? (
          <div className="text-[var(--color-text-3)] text-sm">{t('agent.scheduler.runs.empty', '暂无运行记录')}</div>
        ) : (
          <div className="flex flex-col gap-2">
            {runs.map((run) => (
              <div
                key={run.id}
                className="rounded-md border border-[var(--color-border)] p-2 text-[var(--color-text)] text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Tag>{run.status}</Tag>
                    <span>{formatTime(run.started_at)}</span>
                  </div>
                  <span>{run.ended_at ? formatTime(run.ended_at) : '-'}</span>
                </div>
                <div className="mt-2 flex justify-end">
                  <Button size="small" onClick={() => handleViewOutput(run.session_id)}>
                    {t('agent.scheduler.runs.view.label', '查看输出')}
                  </Button>
                </div>
                {run.error && <div className="text-[var(--color-text-3)]">{run.error}</div>}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </SettingsContainer>
  )
}

export default AgentScheduleSettings
