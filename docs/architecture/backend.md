---
kind: architecture
id: architecture:backend
status: current
owner: backend
verified_by:
  [backend/tests/test_workflow.py, backend/tests/test_parser.py, backend/tests/test_matcher.py]
---

# 后端

FastAPI + SQLAlchemy 2 的分层单体：`api/` 薄路由 → `services/` 业务 → `plugins/` 外部集成。路由只做校验、事务边界与 HTTP 映射。

## 目录

| 路径 | 职责 |
| --- | --- |
| `app/main.py` | 应用工厂、CORS（携带 Cookie）、启动建表、旧表迁移、配置 seed、管理员种子 |
| `app/api/health.py` | 公开健康检查 |
| `app/api/auth.py` | `/auth/state`、首次管理员 `/auth/setup`、邀请码注册 `/auth/register` |
| `app/api/invites.py` | 超管邀请码列表 / 创建 / 撤销 |
| `app/api/profile.py` | 显示名称、头像上传/读取/移除、筛选活动统计 |
| `app/api/chat.py` | 助手会话 CRUD、对话完成、工作台上下文注入、token 用量 |
| `app/api/routes.py` | 工作台、简历、配置、岗位、筛选、审核、模型 Key、插件与 OAuth 回调 |
| `app/core/auth.py` | fastapi-users 配置：UserManager、CookieTransport、JWTStrategy、序列化 |
| `app/core/security.py` | 限流与请求体大小中间件 |
| `app/core/seed.py` | `.env` 管理员种子（仅创建、不重置） |
| `app/core/migrations.py` | 旧 users 表迁移与 `display_name` / `avatar_version` 补列 |
| `app/core/config.py` | Settings、`PROVIDER_ENV_KEYS`、Key 解析优先级 |
| `app/core/credentials.py` | Fernet 加密凭据读写（`0600`） |
| `app/services/resumes.py` | 文本提取、OCR 回退、Markdown、本地证据化抽取、去重入库 |
| `app/services/ocr.py` | tesseract CLI + pypdfium2 本地 OCR（最多 10 页） |
| `app/services/screening.py` | 硬筛 DSL、维度评分、质量 / 标签、决策、运行、审核、outbox |
| `app/services/config_store.py` | 默认配置、校验 / 规范化、draft → publish → snapshot → rollback |
| `app/services/llm.py` | OpenAI 兼容客户端、`chat_json` / `chat_text` / `chat_text_with_usage`、重试与缓存 |
| `app/services/feishu.py` | `lark-cli` 封装、Bitable 建表与 outbox 同步 |
| `app/services/mcp_oauth.py` · `mcp_sync.py` | Moka / 北森 OAuth 与幂等职位 / 候选人同步 |
| `app/services/invites.py` | 邀请码生成（SHA-256 哈希存储）、原子消费与回退 |
| `app/services/avatars.py` | 头像校验、256px PNG 裁切与存储 |
| `app/plugins/` | `plugin.json` 清单 + `plugin.py` 状态 / 动作；`registry.py` 动态加载 |
| `app/prompts/*.md` | 全部 AI prompt 模板，经 `load_prompt` / `render_prompt` 加载 |

## 数据模型

| 模型 | 关键字段与约束 |
| --- | --- |
| `User` | fastapi-users 用户；邮箱唯一、Argon2 密码哈希、`display_name`、`avatar_version`、启用/超管/验证状态 |
| `InviteCode` | `code_hash` 唯一、尾号提示、`max_uses`、`used_count`、`expires_at`、`revoked_at` |
| `ChatConversation` / `ChatMessage` | 按用户保存助手会话；消息含角色、内容、`thought_seconds`、`usage_json` |
| `Candidate` / `ResumeDocument` | 候选人（规范化手机号 / 小写邮箱去重）与简历原文、结构化 JSON、解析版本 |
| `ImportJob` | 上传后台任务状态、错误、重复标记 |
| `JobRequirement` | 岗位与业务方需求；`structured_json` 保留未知 keys；`internal_notes` 仅评分上下文 |
| `KnowledgeAsset` | 岗位知识资料，按标题版本递增 |
| `ConfigVersion` / `ConfigAudit` | 配置版本与审计；运行冻结 `config_snapshot` |
| `ScreeningRun` / `Evaluation` | 一次筛选与每候选人硬筛/软筛/质量/标签/追问/审核状态 |
| `TalentPoolEntry` | 人工确认的人才池记录 |
| `SyncOutbox` | `(evaluation_id, target_table)` 幂等同步队列，最多重试 5 次 |
| `ConnectorState` | 插件授权与同步元数据 |

## 核心流程

### 简历导入

1. `POST /api/resumes/upload`（多文件）或 `POST /api/resumes/paste`。
2. 边界：单文件非空且 ≤ 10MB（上传整体先校验再建任务），粘贴正文 1–200,000 字符。
3. 上传写入 `ImportJob`，后台任务调用 `ingest_resume`。
4. `extract_text`：TXT 直读；PDF 先 `pypdf`，无文本则 OCR；DOCX 读段落与表格；图片直接 OCR。
5. `to_markdown` → `extract_structured_local`（不调用模型）→ 手机号/邮箱合并候选人或新建 → 哈希重复复用原文档。

### 筛选与审核

- 创建任务冻结 `effective_config(published, job.config_overrides)` 到 `ScreeningRun.config_snapshot`。
- 执行顺序：硬筛 DSL（缺数据 `unverified` → 人工）→ 模型维度 1–5 分（证据 + 置信度）→ 代码加权 0–100 → 质量 Rubric + 受约束标签 + 面试追问 → 阈值决策。
- 审核 `approve / reject / talent_pool`：通过或入池写入/复用 `SyncOutbox`；`internal_notes` 永不进入同步载荷。
- 重复审核复用同一 outbox 行以更新同一条飞书记录，不产生重复行。

## API 一览

| 分组 | 路径 |
| --- | --- |
| 健康 | `GET /api/health`（公开） |
| 登录 / 注册 | `GET /api/auth/state`、`POST /api/auth/setup`、`POST /api/auth/login`、`POST /api/auth/logout`、`POST /api/auth/register` |
| 邀请码 | `GET/POST /api/invites`、`POST /api/invites/{id}/revoke`（仅超管） |
| 个人 | `GET/PATCH /api/users/me`、`PATCH /api/users/me/profile`、`GET/POST/DELETE /api/users/me/avatar`、`GET /api/profile/activity` |
| 助手 | `POST /api/chat`、`GET /api/chat/conversations`、`GET/PATCH/DELETE /api/chat/conversations/{id}` |
| 工作台 | `GET /api/dashboard`（候选人数 / 岗位数 / 简历数 / 待审核 / 人才池 / 已同步 / 运行中） |
| 简历 | `POST /api/resumes/upload`、`POST /api/resumes/paste`、`GET /api/imports`、`GET /api/resumes`、`GET /api/resumes/{id}` |
| 配置 | `GET /api/config`、`PUT /api/config/draft`、`POST /api/config/publish`、`POST /api/config/rollback/{id}` |
| 岗位 | `GET/POST /api/jobs`、`GET/PUT /api/jobs/{id}`、`POST /api/jobs/parse-jd`、`GET/POST /api/jobs/{id}/knowledge` |
| 筛选 | `POST /api/jobs/{id}/runs`、`GET /api/runs`、`GET /api/runs/{id}`、`GET /api/evaluations`、`GET /api/evaluations/{id}` |
| 审核 / 候选人 | `POST /api/evaluations/{id}/review`、`GET /api/candidates`、`GET /api/candidates/{id}` |
| 模型 | `PUT /api/llm/key`、`DELETE /api/llm/key/{provider}`、`POST /api/llm/test` |
| 插件 | `GET /api/plugins`、`POST /api/plugins/{id}/actions/{action}`、`GET /api/plugins/{id}/oauth/callback` |
| 兼容旧接口 | `/api/feishu/*`、`GET /api/connectors` |

## 不变量

- **INV-B1 — 凭据只加密落盘。** API Key / OAuth token 经 Fernet 加密存于 `backend/data/`（`0600`）；接口只返回布尔或连接状态；日志不输出明文。
- **INV-B2 — 内部备注不外发。** `JobRequirement.internal_notes` 可进入模型评分上下文，但被 `build_sync_payload` 与 MCP 同步排除。
- **INV-B3 — 本地解析优先。** `extract_structured` 只有显式传入 `chat_fn` 才调用模型；默认路径不依赖 API Key。
- **INV-B4 — 运行配置不可变。** 任务执行只读 `ScreeningRun.config_snapshot`，不读取实时配置。
- **INV-B5 — 同步幂等。** `SyncOutbox` 唯一约束 `(evaluation_id, target_table)`；MCP 导入按 `source + external_id` 去重。
- **INV-B6 — 错误可追踪。** 后台任务逐条捕获候选人错误写入 `stats.errors`；上传任务失败写入 `ImportJob.error` 并保留已成功文件。
- **INV-B7 — 输入边界。** 业务输入由 Pydantic 约束；上传与 OCR 页数、请求体大小在服务层与中间件双重限制。
