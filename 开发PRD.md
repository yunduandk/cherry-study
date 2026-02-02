# 开发 PRD（基于现有架构）

> 项目：Cherry Studio（桌面端）  
> 版本：V1（与当前仓库实现对齐）  
> 日期：2026-01-30  
> 产物：本地单机为主的多模型桌面 AI 客户端

---

## 1. 背景与问题

- 用户需要一个统一的桌面端 AI 客户端，支持多模型、多工具、多窗口，并能在本地完成知识库与记忆检索、文件处理与内容生产。
- 当前能力分散：模型调用、工具（MCP）、知识库、记忆、备份、API Server 等均有独立模块，需要系统化产品定义与交付标准。

---

## 2. 目标与成功指标

**目标**
- 提供稳定的多模型对话体验，支持流式消息、工具调用、引用、图片/代码块渲染。
- 支持本地知识库（RAG）与记忆系统（向量检索）。
- 提供内置工具（MCP）与本地 API Server。
- 提供多窗口（主窗/mini/selection/trace）与系统级体验（托盘/快捷键/更新）。

**成功指标**
- 冷启动可用时间 < 6s（主窗口可交互）。
- 流式响应首 token 时间 < 2s（本地/网络模型除外）。
- 崩溃率 < 0.5%。
- 关键功能（对话、模型设置、知识库、MCP、文件）可用率 > 99%。

---

## 3. 范围（Scope）

**In Scope（当前架构已覆盖）**
- 多模型对话、流式渲染与消息块系统
- MCP 工具系统与 Hub 自动模式
- 知识库（RAG）与记忆系统
- 文件管理、导入、预览、导出
- 代码执行（Pyodide）
- 备份（WebDAV / S3 / Local / LAN）
- 本地 API Server（Express）
- 多窗口（主窗/mini/selection/trace）
- 日志与追踪（mcp-trace）
- 自动更新
- Agents / Sessions（Claude Code 代理）与插件管理

**Out of Scope（本阶段不做）**
- 企业级统一后台（多租户、SSO、权限审计）
- SaaS 形态服务端
- 移动端 App

---

## 4. 用户画像与关键场景

**用户画像**
- 高级知识工作者（研发、产品、设计、运营）
- AI 高度使用者（多模型、多工具）
- 本地隐私要求高的用户

**关键场景**
- 多模型同时对话对比
- 文件/网页/知识库资料的检索增强
- 代码解释与执行
- MCP 工具调用（浏览器抓取、系统工具、第三方工具）
- 本地 API Server 对外提供聊天能力

---

## 5. 功能分阶段（可交付的增量）

**阶段 1：基础对话与设置（MVP）**
- 对话、消息块渲染、流式输出、基础设置
- Provider 管理与模型选择、API Key 管理
- 主窗口 + 基础托盘 + 全局快捷键
- 数据落盘与日志

**阶段 2：工具与交互增强**
- MCP Server 管理、工具调用、权限校验
- 文件管理、拖拽/导入/预览/导出
- 多窗口：mini / selection / trace
- Pyodide 代码执行

**阶段 3：知识与记忆**
- 知识库导入、向量检索、重排、引用
- 记忆管理与用户隔离

**阶段 4：运维与集成**
- 本地 API Server + OpenAPI 文档
- 备份与恢复（WebDAV / S3 / Local / LAN）
- 自动更新与异常追踪
- Agents / Sessions API + Claude Code 插件管理

---

## 6. 功能需求（模块化）

### 6.1 应用基础
- 启动/退出、托盘、快捷键、全局设置
- 多窗口管理（主窗、mini、selection、trace）
- 国际化、多主题

### 6.2 对话与消息系统
- 多模型对话与消息队列
- 流式响应与 MessageBlock 渲染
- 支持块类型：文本、思考、工具、引用、图像、错误、翻译、音频
- 消息管理：重发/再生成/追加/删除/克隆

### 6.3 Provider 与模型管理
- 支持多 Provider（OpenAI/Anthropic/Gemini/本地）
- 模型能力标记（vision/tooluse/reasoning/websearch）
- API Key 管理、轮换

### 6.4 MCP 工具系统
- MCP Server 管理（stdio/http/inmemory）
- Hub 自动模式（search/exec）
- 工具调用与权限控制
- 内置 MCP Servers（browser/fetch/python/filesystem 等）

### 6.5 知识库（RAG）
- 资料导入：文件/目录/URL/sitemap/笔记
- 向量检索 + 重排
- 搜索结果引用

### 6.6 记忆系统
- 自动提取/存储记忆
- 向量检索
- 用户维度隔离

### 6.7 文件与文档
- 文件管理、读取、导出
- 预览：图片、PDF、代码块、表格

### 6.8 代码执行
- Pyodide Worker 执行
- 输出：文本 + 图像

### 6.9 备份与传输
- WebDAV / S3 / Local
- LAN 传输协议

### 6.10 本地 API Server
- Express 服务 `/v1` 相关路由
- API Key 鉴权

### 6.11 更新与运维
- 自动更新（latest/rc/beta）
- 日志/追踪

### 6.12 Agents / Sessions / Claude Code 插件
- Agents 与 Sessions 管理
- Claude Code 代理能力与插件管理

---

## 7. 非功能需求

- **性能**：流式渲染不卡顿；文件/知识库导入支持大文件并发控制。
- **稳定性**：主窗口崩溃可自动恢复。
- **安全**：IPC 权限隔离；API Key 存储安全。
- **可维护性**：模块化服务层；统一日志；统一配置。
- **可观测性**：关键链路有 trace 与错误日志。

---

## 8. 详细验收标准（模块级）

**应用基础**
- 冷启动 < 6s、主窗口可交互；托盘菜单可用；快捷键可切换窗口。
- 设置项（语言/主题/启动方式）重启后保持一致。

**对话与消息系统**
- 支持流式/非流式输出；中断后能继续对话。
- 消息块渲染正确（文本/工具/引用/图片/代码/错误）。
- 消息操作（重发/追加/删除/克隆）不会破坏上下文。

**Provider 与模型**
- API Key 校验失败提示明确；可禁用/启用 provider。
- 模型列表可加载，能力标记在 UI 可见。

**MCP 工具**
- MCP Server 可新增/删除/重启/停止；工具列表可加载。
- 工具调用结果可回写到对话；权限拒绝有明确提示。

**知识库（RAG）**
- 文件/目录/URL 导入成功率 > 99%；失败项可重试。
- 搜索可返回引用；空结果可提示。

**记忆系统**
- 自动提取记忆可配置；按用户隔离。
- 搜索/删除操作生效且可追溯。

**文件与文档**
- 打开/保存/导出/预览工作流可用。
- 大文件导入有进度与失败提示。

**代码执行**
- Pyodide 执行可返回 stdout/stderr；支持文本/图像结果。
- 运行超时可中断；异常不崩溃主进程。

**备份与传输**
- WebDAV/S3/Local 备份与恢复流程可用。
- LAN 传输可发现服务并完成传输；失败时可重试。

**API Server**
- 可启动/停止/重启；鉴权失败返回 401。
- `/health` 与 OpenAPI 文档可访问。

**更新与运维**
- 可切换 latest/rc/beta；有更新时提示并能下载。
- 日志与 trace 可定位 MCP/Agent/对话异常。

**Agents / Sessions / Claude Code 插件**
- Agent CRUD 与 Session CRUD 全流程可用。
- Claude Code 插件可安装/卸载/列出；缓存可刷新。

---

## 9. 数据与存储

**数据路径**
- `userData/Data/Files`
- `userData/Data/Notes`
- `userData/Data/KnowledgeBase`
- `userData/Data/Memory`
- `~/.cherrystudio/config`

**Dexie 数据表**
- `files`, `topics`, `settings`, `knowledge_notes`, `translate_history`, `message_blocks`, `translate_languages`

---

## 10. 接口与通信（概览）

- IPC 通道统一在 `packages/shared/IpcChannel.ts`。
- `window.api` 作为预加载暴露接口。
- 本地 API Server 使用 Express + Bearer Auth。
- OpenAPI 文档：`/api-docs` 与 `/api-docs.json`。

---

## 11. 具体接口清单

### 11.1 本地 HTTP API（Express）

**公共**
- `GET /health`：健康检查（无鉴权）
- `GET /`：API 基本信息（无鉴权）
- `GET /api-docs`：Swagger UI
- `GET /api-docs.json`：OpenAPI JSON

**聊天与消息**
- `POST /v1/chat/completions`：OpenAI 兼容聊天接口（支持 SSE）
- `POST /v1/messages`：Anthropic 兼容消息接口（支持 SSE）
- `POST /:provider/v1/messages`：指定 provider 的消息接口

**模型**
- `GET /v1/models`：模型列表（支持 providerType/offset/limit）

**MCP**
- `GET /v1/mcps`：列出 MCP servers
- `GET /v1/mcps/:server_id`：获取 MCP server 详情
- `ALL /v1/mcps/:server_id/mcp`：透传到 MCP server

**Agents / Sessions**
- `POST /v1/agents`：创建 Agent
- `GET /v1/agents`：列出 Agents
- `GET /v1/agents/:agentId`：获取 Agent
- `PUT /v1/agents/:agentId`：替换 Agent
- `PATCH /v1/agents/:agentId`：更新 Agent
- `DELETE /v1/agents/:agentId`：删除 Agent

- `POST /v1/agents/:agentId/sessions`：创建 Session
- `GET /v1/agents/:agentId/sessions`：列出 Sessions
- `GET /v1/agents/:agentId/sessions/:sessionId`：获取 Session
- `PUT /v1/agents/:agentId/sessions/:sessionId`：替换 Session
- `PATCH /v1/agents/:agentId/sessions/:sessionId`：更新 Session
- `DELETE /v1/agents/:agentId/sessions/:sessionId`：删除 Session

- `POST /v1/agents/:agentId/sessions/:sessionId/messages`：创建 Session Message
- `DELETE /v1/agents/:agentId/sessions/:sessionId/messages/:messageId`：删除 Session Message

### 11.2 IPC 通道清单（按功能分组）

**App**
- `app:get-cache-size`, `app:clear-cache`, `app:set-launch-on-boot`, `app:set-language`, `app:set-enable-spell-check`, `app:set-spell-check-languages`, `app:check-for-update`, `app:quit-and-install`, `app:reload`, `app:quit`, `app:info`, `app:proxy`, `app:set-launch-to-tray`, `app:set-tray`, `app:set-tray-on-close`, `app:set-theme`, `app:set-auto-update`, `app:set-test-plan`, `app:set-test-channel`, `app:handle-zoom-factor`, `app:select`, `app:has-write-permission`, `app:resolve-path`, `app:is-path-inside`, `app:copy`, `app:set-stop-quit-app`, `app:set-app-data-path`, `app:get-data-path-from-args`, `app:flush-app-data`, `app:is-not-empty-dir`, `app:relaunch-app`, `app:is-binary-exist`, `app:get-binary-path`, `app:install-uv-binary`, `app:install-bun-binary`, `app:install-ovms-binary`, `app:log-to-main`, `app:save-data`, `app:get-disk-info`, `app:set-full-screen`, `app:is-full-screen`, `app:get-system-fonts`, `app:crash-render-process`, `app:mac-is-process-trusted`, `app:mac-request-process-trust`, `app:quote-to-main`, `app:set-disable-hardware-acceleration`, `app:set-use-system-title-bar`

**Notification / Webview / Open / Config / MiniWindow**
- `notification:send`, `notification:on-click`
- `webview:set-open-link-external`, `webview:set-spell-check-enabled`, `webview:search-hotkey`, `webview:print-to-pdf`, `webview:save-as-html`
- `open:path`, `open:website`
- `config:set`, `config:get`
- `miniwindow:show`, `miniwindow:hide`, `miniwindow:close`, `miniwindow:toggle`, `miniwindow:set-pin`

**MCP / Python / Agent**
- `mcp:add-server`, `mcp:remove-server`, `mcp:restart-server`, `mcp:stop-server`, `mcp:list-tools`, `mcp:call-tool`, `mcp:list-prompts`, `mcp:get-prompt`, `mcp:list-resources`, `mcp:get-resource`, `mcp:get-install-info`, `mcp:servers-changed`, `mcp:servers-updated`, `mcp:check-connectivity`, `mcp:upload-dxt`, `mcp:abort-tool`, `mcp:get-server-version`, `mcp:progress`, `mcp:get-server-logs`, `mcp:server-log`
- `python:execute`
- `agent-message:persist-exchange`, `agent-message:get-history`, `agent-tool-permission:request`, `agent-tool-permission:response`, `agent-tool-permission:result`

**Provider / OAuth / CodeTools**
- `provider:add-key`
- `anthropic:start-oauth-flow`, `anthropic:complete-oauth-with-code`, `anthropic:cancel-oauth-flow`, `anthropic:get-access-token`, `anthropic:has-credentials`, `anthropic:clear-credentials`
- `code-tools:run`, `code-tools:get-available-terminals`, `code-tools:set-custom-terminal-path`, `code-tools:get-custom-terminal-path`, `code-tools:remove-custom-terminal-path`

**Files / FileService / Export / Shortcuts**
- `file:open`, `file:openPath`, `file:save`, `file:select`, `file:upload`, `file:clear`, `file:read`, `file:readExternal`, `file:delete`, `file:deleteDir`, `file:deleteExternalFile`, `file:deleteExternalDir`, `file:move`, `file:moveDir`, `file:rename`, `file:renameDir`, `file:get`, `file:selectFolder`, `file:createTempFile`, `file:mkdir`, `file:write`, `file:writeWithId`, `file:saveImage`, `file:base64Image`, `file:saveBase64Image`, `file:savePastedImage`, `file:download`, `file:copy`, `file:binaryImage`, `file:base64File`, `file:getPdfInfo`, `fs:read`, `fs:readText`, `file:openWithRelativePath`, `file:isTextFile`, `file:listDirectory`, `file:getDirectoryStructure`, `file:checkFileName`, `file:validateNotesDirectory`, `file:startWatcher`, `file:stopWatcher`, `file:pauseWatcher`, `file:resumeWatcher`, `file:batchUploadMarkdown`, `file:showInFolder`
- `file-service:upload`, `file-service:list`, `file-service:delete`, `file-service:retrieve`
- `export:word`
- `shortcuts:update`

**Backup / Zip / Local Transfer**
- `backup:backup`, `backup:restore`, `backup:backupToWebdav`, `backup:restoreFromWebdav`, `backup:listWebdavFiles`, `backup:checkConnection`, `backup:createDirectory`, `backup:deleteWebdavFile`, `backup:backupToLocalDir`, `backup:restoreFromLocalBackup`, `backup:listLocalBackupFiles`, `backup:deleteLocalBackupFile`, `backup:backupToS3`, `backup:restoreFromS3`, `backup:listS3Files`, `backup:deleteS3File`, `backup:checkS3Connection`, `backup:createLanTransferBackup`, `backup:deleteTempBackup`
- `zip:compress`, `zip:decompress`
- `local-transfer:list`, `local-transfer:start-scan`, `local-transfer:stop-scan`, `local-transfer:services-updated`, `local-transfer:connect`, `local-transfer:disconnect`, `local-transfer:client-event`, `local-transfer:send-file`, `local-transfer:cancel-transfer`

**System / DevTools / Window / SearchWindow / StoreSync**
- `system:getDeviceType`, `system:getHostname`, `system:getCpuName`, `system:checkGitBash`, `system:getGitBashPath`, `system:getGitBashPathInfo`, `system:setGitBashPath`, `system:toggleDevTools`
- `window:reset-minimum-size`, `window:set-minimum-size`, `window:resize`, `window:get-size`, `window:minimize`, `window:maximize`, `window:unmaximize`, `window:close`, `window:is-maximized`, `window:maximized-changed`, `window:navigate-to-about`
- `search-window:open`, `search-window:close`, `search-window:open-url`
- `store-sync:subscribe`, `store-sync:unsubscribe`, `store-sync:on-update`, `store-sync:broadcast-sync`

**KnowledgeBase / Memory / Trace / OCR / OVMS**
- `knowledge-base:create`, `knowledge-base:reset`, `knowledge-base:delete`, `knowledge-base:add`, `knowledge-base:remove`, `knowledge-base:search`, `knowledge-base:rerank`, `knowledge-base:check-quota`
- `memory:add`, `memory:search`, `memory:list`, `memory:delete`, `memory:update`, `memory:get`, `memory:set-config`, `memory:delete-user`, `memory:delete-all-memories-for-user`, `memory:get-users-list`, `memory:migrate-memory-db`
- `trace:saveData`, `trace:getData`, `trace:saveEntity`, `trace:getEntity`, `trace:bindTopic`, `trace:cleanTopic`, `trace:tokenUsage`, `trace:cleanHistory`, `trace:openWindow`, `trace:setTitle`, `trace:addEndMessage`, `trace:cleanLocalData`, `trace:addStreamMessage`
- `ocr:ocr`, `ocr:list-providers`
- `ovms:is-supported`, `ovms:add-model`, `ovms:stop-addmodel`, `ovms:get-models`, `ovms:is-running`, `ovms:get-status`, `ovms:run-ovms`, `ovms:stop-ovms`

**Third-party / Plugins / Selection / Misc**
- `copilot:get-auth-message`, `copilot:get-copilot-token`, `copilot:save-copilot-token`, `copilot:get-token`, `copilot:logout`, `copilot:get-user`
- `obsidian:get-vaults`, `obsidian:get-files`
- `nutstore:get-sso-url`, `nutstore:decrypt-token`, `nutstore:get-directory-contents`
- `aes:encrypt`, `aes:decrypt`
- `gemini:upload-file`, `gemini:base64-file`, `gemini:retrieve-file`, `gemini:list-files`, `gemini:delete-file`
- `vertexai:get-auth-headers`, `vertexai:get-access-token`, `vertexai:clear-auth-cache`
- `claudeCodePlugin:list-available`, `claudeCodePlugin:install`, `claudeCodePlugin:uninstall`, `claudeCodePlugin:list-installed`, `claudeCodePlugin:invalidate-cache`, `claudeCodePlugin:read-content`, `claudeCodePlugin:write-content`
- `selection:text-selected`, `selection:toolbar-hide`, `selection:toolbar-visibility-change`, `selection:toolbar-determine-size`, `selection:write-to-clipboard`, `selection:set-enabled`, `selection:set-trigger-mode`, `selection:set-filter-mode`, `selection:set-filter-list`, `selection:set-follow-toolbar`, `selection:set-remeber-win-size`, `selection:action-window-close`, `selection:action-window-minimize`, `selection:action-window-pin`, `selection:action-window-resize`, `selection:process-action`, `selection:update-action-data`
- `cherryai:get-signature`

**事件通道（发布/订阅）**
- `backup-progress`, `restore-progress`, `theme:updated`, `update-error`, `update-available`, `update-not-available`, `download-progress`, `update-downloaded`, `download-update`, `directory-processing-percent`, `fullscreen-status-changed`, `hide-mini-window`, `show-mini-window`, `redux-state-change`, `redux-store-ready`

---

## 12. 风险与依赖

- MCP 工具与外部依赖复杂（二进制、网络环境、权限）。
- OCR / Pyodide / OVMS 等引擎体积与启动时延。
- 本地 API Server 需要清晰安全边界与鉴权策略。

---

## 13. 里程碑

1. M1：对话 + Provider + 消息块
2. M2：MCP + 工具调用 + 文件/多窗口
3. M3：知识库 + 记忆
4. M4：本地 API + 备份/传输 + 运维

---

## 14. 质量保障

- 单元测试：Vitest
- E2E：Playwright
- lint + format + typecheck

---

## 15. 版本策略

- latest / rc / beta
- 通过 UpdateConfig 远端控制
