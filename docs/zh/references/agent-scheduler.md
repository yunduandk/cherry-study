# Agent 定时/循环运行机制（严格版）

> 适用范围：固定间隔（Interval）调度；运行环境允许后台托盘/开机启动；错过任务不补跑；全局并发上限 3。

## 1. 目标与非目标

### 目标

- **固定间隔调度**：以秒/分钟/小时为单位，稳定触发 agent 执行。
- **严格/可预期**：定义清晰的状态机、并发、锁、失败与恢复策略。
- **后台运行**：支持托盘/开机启动场景持续调度。
- **可观测**：完整日志与执行历史。
- **安全**：继承 agent 既有权限模型（可用工具、可访问路径等）。

### 非目标

- **不支持 Cron** 或自然语言调度。
- **不支持“补跑缺失任务”**，错过直接跳过。
- 不在本文中实现 UI，仅描述接口/数据结构与流程。

## 2. 概念与术语

- **Schedule（计划）**：一个固定间隔的定时配置。
- **Run（运行）**：一次具体的执行实例，绑定 schedule。
- **Interval**：固定间隔（单位秒）。
- **NextFireAt**：下一次计划触发时间戳。
- **Lease Lock**：运行租约锁，防止重复执行。

## 3. 状态机

### 3.1 Schedule 状态

- **ACTIVE**：正常调度。
- **PAUSED**：暂停，不触发。
- **DISABLED**：禁用（不可执行，通常用于逻辑删除或系统保留）。

### 3.2 Run 状态

- **PENDING**：已创建，待执行。
- **RUNNING**：执行中。
- **SUCCEEDED**：执行成功。
- **FAILED**：执行失败（带错误信息）。
- **CANCELLED**：被用户或系统取消。
- **TIMEOUT**：执行超时（强制终止）。

## 4. 数据模型（建议）

> 说明：实际表结构可按项目 Drizzle 规范落地。

### 4.1 schedules 表

- `id`：主键
- `agent_id`：关联 agent
- `interval_seconds`：固定间隔（秒）
- `status`：ACTIVE / PAUSED / DISABLED
- `next_fire_at`：下一次触发时间（UTC ISO 或 ms）
- `last_fire_at`：上次触发时间
- `max_concurrency`：可选，默认继承全局（不建议单独开放）
- `config`：JSON，附加参数（如自定义 prompt、变量）
- `created_at` / `updated_at`

### 4.2 runs 表

- `id`：主键
- `schedule_id`
- `agent_id`
- `status`
- `started_at` / `ended_at`
- `error`：错误信息
- `session_id`：对应 agent session（如有）
- `metadata`：JSON（执行参数、运行上下文）

### 4.3 locks 表（或内存锁）

- `key`：例如 `schedule:{id}`
- `lease_until`：租约过期时间
- `holder_id`：持有者标识（app instance）

## 5. 调度算法（固定间隔）

### 5.1 基本规则

- `next_fire_at = last_fire_at + interval_seconds`。
- **错过任务不补跑**：如果当前时间 `now > next_fire_at`，则直接计算下一次 `next_fire_at`，不生成 run。
- **时钟漂移校正**：以系统 `Date.now()` 为准，每次触发后重算下一次。

### 5.2 触发循环（伪代码）

```ts
while (appRunning) {
  if (!isActive || isPaused) sleep()
  const dueSchedules = select where status=ACTIVE and next_fire_at <= now
  for each schedule in dueSchedules:
    if canAcquireLease(schedule) and underConcurrencyLimit():
      createRun(schedule)
      update schedule.last_fire_at = now
      update schedule.next_fire_at = now + interval
      dispatchRun(run)
    else
      // 未取得锁或并发不足 => 直接跳过本次触发
      update schedule.next_fire_at = now + interval
  sleep(nextTick)
}
```

## 6. 并发与锁

- **全局并发上限**：3（可配置）。
- **单 Schedule 不允许并发**：同一 schedule 同一时间只跑一个 run。
- **租约锁**：用于防止重复触发；超时自动释放（如 2×interval 或固定 10 分钟）。
- **幂等**：同一 `schedule_id + fire_at` 组合不重复创建 run。

## 7. 失败处理策略

- **立即失败**：run 标记 FAILED 并记录 error。
- **不自动重试**：严格固定间隔，不做补偿重试。
- **超时**：每次 run 设定 `timeout`（例如 10 分钟），超时强制终止。

## 8. 权限与安全

- 运行时使用该 agent 的 `allowed_tools`、`accessible_paths`、`instructions`。
- schedule 不得提升权限；仅允许“附加 prompt”或“输入变量”。
- 记录所有执行日志，便于审计。

## 9. 执行链路（建议）

- SchedulerService 负责扫描 due schedules。
- RunService 负责创建/状态更新。
- SessionMessageService 负责发送消息流并落库。
- ClaudeCodeService 执行实际 agent 调用。

## 10. IPC / API 设计（建议）

- `Scheduler_CreateSchedule`
- `Scheduler_UpdateSchedule`
- `Scheduler_PauseSchedule`
- `Scheduler_ResumeSchedule`
- `Scheduler_DeleteSchedule`
- `Scheduler_ListSchedules`
- `Scheduler_ListRuns`
- `Scheduler_TriggerOnce`

## 11. 启动/退出语义

- App 启动 -> 初始化 SchedulerService -> 扫描所有 ACTIVE schedules。
- App 睡眠/挂起 -> 不补跑；恢复后直接跳过缺失窗口。
- 托盘运行时继续调度；退出主进程则停止。

## 12. 可观测性与日志

- 所有日志统一通过 `loggerService.withContext('SchedulerService')`。
- 每次触发、跳过、失败、超时均有日志事件。
- runs 表用于展示历史记录。

## 13. 测试策略（建议）

- **单元测试**：调度算法（错过跳过、间隔计算）。
- **并发测试**：全局并发上限 3，4th 任务被跳过。
- **恢复测试**：睡眠/恢复后不补跑。
- **超时测试**：超时强制终止并写 TIMEOUT。

---

> 本文仅描述严格机制与架构，不涉及 UI 细节或具体实现代码。
