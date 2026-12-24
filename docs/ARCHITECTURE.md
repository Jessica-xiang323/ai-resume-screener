# 架构与后端

FastAPI + SQLAlchemy 2 的单体后端，SQLite 默认、可切 Postgres；前端通过 `/api` 访问。后端按 `api`（薄路由）→ `services`（业务）→ `plugins`（外部集成）分层。

## 目录

```text
backend/app/
├── main.py              FastAPI 工厂、CORS、启动建表与配置 seed
├── models.py            ORM 模型
├── api/
│   ├── health.py        GET /api/health
│   └── routes.py        全部业务路由与请求模型
├── api/auth.py          首次初始化状态、创建管理员、邀请码注册
├── api/invites.py       超管邀请码管理（生成 / 列表 / 撤销）
├── core/
│   ├── auth.py          fastapi-users：UserManager / JWT Cookie / /users/me
│   ├── migrations.py    旧 users 表迁移
│   ├── security.py      限流中间件与请求体大小限制
│   ├── seed.py          `.env` 管理员种子
│   ├── config.py        Settings、厂商 Key 解析优先级
│   └── credentials.py   Fernet 加密凭据读写（0600）
├── services/
│   ├── resumes.py       提取、OCR 回退、Markdown、本地结构化、去重入库
│   ├── ocr.py           tesseract CLI + pypdfium2 本地 OCR
│   ├── screening.py     硬筛 DSL、维度评分、质量/标签、运行、审核、outbox
│   ├── matcher.py       JD 解析与旧版匹配
│   ├── interviewer.py   面试追问
│   ├── llm.py           OpenAI 兼容客户端、重试、缓存
│   ├── config_store.py  版本化配置（草稿 / 发布 / 回滚 / 快照）
│   ├── feishu.py        lark-cli 封装、建表、outbox 同步
│   ├── mcp_oauth.py     Moka / 北森 OAuth（DCR + PKCE + 刷新 + tools）
│   ├── mcp_sync.py      ATS 职位 / 候选人映射与幂等导入
│   └── connectors.py    兼容旧 /api/connectors 的插件摘要
├── plugins/
│   ├── registry.py      plugin.json 扫描、状态聚合、动作分发
│   ├── feishu/          飞书插件
│   ├── mcp_plugin.py    MCP 插件通用状态与动作
│   ├── moka/ · beisen/  MCP 插件清单与包装
└── prompts/             Prompt 模板（Markdown）
```

## 数据模型

| 模型 | 作用 |
| --- | --- |
| `Candidate` / `ResumeDocument` | 候选人（手机号/邮箱去重）与简历原文、结构化 JSON、解析版本 |
| `ImportJob` | 上传后台任务状态、错误、重复标记 |
| `JobRequirement` | 岗位、业务方背景、用人偏好、内部备注、结构化要求（保留未知 keys） |
| `KnowledgeAsset` | 岗位知识资料，按标题版本递增 |
| `ConfigVersion` / `ConfigAudit` | 配置版本与审计；运行锁定 `config_snapshot` |
| `ScreeningRun` / `Evaluation` | 一次筛选、每候选人的硬筛/软筛/质量/标签/追问与审核状态 |
| `TalentPoolEntry` | 人工确认的人才池记录 |
| `SyncOutbox` | 审核通过/入池后的幂等同步队列（`evaluation_id + target_table` 唯一） |
| `ConnectorState` | 插件授权与同步元数据（不存明文令牌之外的信息） |
| `User` | fastapi-users 用户：邮箱、Argon2 密码哈希、显示名称、头像版本、启用/超管/验证状态、创建与最近登录时间 |
| `InviteCode` | 邀请码：SHA-256 哈希、尾号提示、标签、最大次数、已用次数、过期与撤销时间 |
| `ChatConversation` / `ChatMessage` | 按用户保存 AI 助手对话：标题、消息角色/内容、思考耗时、usage 明细 |

## 核心流程

### 1. 简历导入

1. `POST /api/resumes/upload`（多文件）或 `POST /api/resumes/paste`。
2. 单文件校验：非空、≤ 10MB；粘贴正文 1–200,000 字符。
3. 上传写入 `ImportJob`，后台任务调用 `ingest_resume`。
4. `extract_text`：TXT 直读；PDF 先 `pypdf` 抽文字，抽不到则 OCR；DOCX 读段落与表格；图片直接 OCR。
5. `to_markdown` 规范化 → `extract_structured_local` 本地规则抽取（不调用模型）→ 手机号/邮箱合并候选人或新建 → 哈希重复则复用原文档。

### 2. 岗位与配置

- 岗位写入 `JobRequirement`；AI 解析 JD 走 `POST /api/jobs/parse-jd`。
- 设置页保存 = `PUT /api/config/draft` + `POST /api/config/publish`；`config_store` 校验并规范化配置。
- 运行创建时把 `effective_config(published, job.config_overrides)` 冻结进 `config_snapshot`。

### 3. 筛选

`POST /api/jobs/{id}/runs` 创建任务并在后台执行：

1. 硬筛 DSL：支持字段/操作符/组逻辑；缺数据进入人工复核。
2. 软筛：按配置维度调用模型 1–5 分 + 证据 + 置信度，代码加权成 0–100。
3. 质量 Rubric 与受约束标签；生成亮点深挖 / 风险核验追问。
4. 决策阈值判定 → 写入 `Evaluation`；运行错误按候选人记录到 `stats.errors`。

### 4. 审核与同步

- `POST /api/evaluations/{id}/review` 接受 `approve / reject / talent_pool`。
- 通过或入池写入/复用 `SyncOutbox`，载荷按 `field_mapping.feishu` 映射；`internal_notes` 永不进入载荷。
- 飞书开启时审核响应内触发一次同步；失败保留 `pending` 并记录 `last_error`，重试上限 5 次。

## API 一览

| 分组 | 路径 |
| --- | --- |
| 健康 | `GET /api/health`（公开） |
| 登录 | `GET /api/auth/state`、`POST /api/auth/setup`、`POST /api/auth/login`、`POST /api/auth/logout`、`POST /api/auth/register`（需邀请码） |
| 邀请码 | `GET /api/invites`、`POST /api/invites`、`POST /api/invites/{id}/revoke`（仅超管） |
| 个人 | `GET /api/users/me`、`PATCH /api/users/me`（邮箱 / 密码）；`PATCH /api/users/me/profile`（显示名称）；`GET/POST/DELETE /api/users/me/avatar`（头像，≤2MB，统一裁切 256px PNG 存 `backend/data/avatars/`）；`GET /api/profile/activity`（近一年每日筛选评估数） |
| 工作台 | `GET /api/dashboard`（含候选人 / 岗位 / 简历 / 待审核 / 人才池 / 飞书同步数） |
| 简历 | `POST /api/resumes/upload`、`POST /api/resumes/paste`、`GET /api/imports`、`GET /api/resumes`、`GET /api/resumes/{id}` |
| 配置 | `GET /api/config`、`PUT /api/config/draft`、`POST /api/config/publish`、`POST /api/config/rollback/{id}` |
| 岗位 | `GET/POST /api/jobs`、`GET/PUT /api/jobs/{id}`、`POST /api/jobs/parse-jd`、`GET/POST /api/jobs/{id}/knowledge` |
| 筛选 | `POST /api/jobs/{id}/runs`、`GET /api/runs`、`GET /api/runs/{id}`、`GET /api/evaluations`、`GET /api/evaluations/{id}` |
| 审核 / 候选人 | `POST /api/evaluations/{id}/review`、`GET /api/candidates`、`GET /api/candidates/{id}` |
| 模型 | `PUT /api/llm/key`、`DELETE /api/llm/key/{provider}`、`POST /api/llm/test` |
| AI 助手 | `POST /api/chat`（支持 `conversation_id`；自动创建/续写会话；可选 `model` / `effort` 覆盖；返回 `{reply, model, usage, conversation_id, thought_seconds}`）；`GET/DELETE /api/chat/conversations[/{id}]`、`PATCH /api/chat/conversations/{id}` 重命名 |
| 插件 | `GET /api/plugins`、`POST /api/plugins/{id}/actions/{action}`、`GET /api/plugins/{id}/oauth/callback` |
| 兼容旧接口 | `/api/feishu/*`、`GET /api/connectors` |

## 登录与账号

实现基于成熟仓库 **[fastapi-users](https://github.com/fastapi-users/fastapi-users)**（MIT，15.x，6k+ stars）：
- 用户模型 `User(SQLAlchemyBaseUserTable[int], Base)`；数据库适配官方 `SQLAlchemyUserDatabase`（异步 `aiosqlite` / `asyncpg` 会话仅用于认证库，业务仍用同步 Session）。
- `UserManager` 使用库默认 `PasswordHelper`（Argon2id 优先，兼容 bcrypt）；密码校验、哈希、更新全部走库。
- 登录 / 退出：`fastapi_users.get_auth_router(auth_backend)`，`/api/auth/login` 接收 OAuth2 表单（`username` 为邮箱），返回 204 并写入 `HttpOnly`、`SameSite=Lax` Cookie（`cookie_secure` 可配）。
- 个人中心：`fastapi_users.get_users_router(UserRead, UserUpdate)` 暴露 `/api/users/me` GET / PATCH（更新邮箱或密码）与超管用户管理接口。
- 首次初始化：本地 `POST /api/auth/setup` 仅在无用户时允许创建第一个超管账号（调用 `UserManager.create`），之后关闭；`GET /api/auth/state` 供前端判断初始化/登录状态。
- 管理员种子：`ADMIN_EMAIL` / `ADMIN_PASSWORD` 配置后，启动时若该邮箱不存在则创建超管（已存在不重置密码）；本地 `.env` 已配置初始管理员。
- 邀请码注册：`POST /api/auth/register` 必须携带有效邀请码；邀请码用 `secrets` 生成 `HR-XXXX-XXXX-XXXX`，只存 SHA-256 哈希与尾号；消费时经条件更新原子扣减次数，创建失败自动回滚次数；超管可在个人中心生成/撤销、设置次数与有效期，完整邀请码只在生成时显示一次。
- 滥用防护：`SecurityMiddleware` 使用 `limits` 滑动窗口按 IP + 路径限流（登录 10/分钟、注册 5/小时、初始化 3/分钟、创建邀请码 30/小时），并提前拒绝超大请求体（普通 JSON 512KB，简历上传 60MB）；限流响应 429 带 `Retry-After`。
- `AUTH_SECRET` 未配置时自动生成并写入 `backend/data/auth_secret`（0600）；JWT 有效期 7 天。
- 除 `/api/health` 与 `/api/auth/*`（state/setup/login）外，`/api/*` 路由统一挂载 `current_active_user` 依赖。
- 旧版自定义 users 表在启动时自动迁移（用户名映射为邮箱，Argon2 哈希保留）。

## 配置与安全

- `GET /api/config` 返回 `llm.provider`、`llm.api_keys`（布尔）、`api_key_configured`，不回显明文。
- Key 解析顺序：加密凭据 → 厂商环境变量 → `LLM_API_KEY`。
- CORS 仅允许配置来源与本机任意端口，`allow_credentials=True` 以携带会话 Cookie。
- 客户端错误统一返回中文 `detail`；写操作失败会 `rollback` 并标记任务失败。

## 测试

```bash
cd backend && .venv/bin/pytest -q
```

覆盖：本地解析与去重、OCR（图片与扫描 PDF）、硬筛 DSL、加权评分与标签、决策阈值、审核与 outbox 幂等、飞书建表/同步 mock、MCP OAuth 与同步 mock、加密 Key、配置校验、上传后台任务、输入边界。
