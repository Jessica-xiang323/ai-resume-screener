# AGENTS.md — 仓库开发指南

本文件是仓库唯一的通用代理规则源；`CLAUDE.md` 只补充 Claude Code 必要上下文，不重复本文件。`frontend/AGENTS.md` 是 Astryx CLI 生成的组件使用指南。

## 1. 项目一句话

个人 HR 使用的配置驱动简历初筛工作台：简历解析 → 岗位 / 业务方需求 → 硬筛 + 软筛 + 质量 / 标签 → 人工审核 → 飞书 / Moka / 北森插件同步。

- 后端：`backend/`（FastAPI、SQLAlchemy 2、SQLite / Postgres、OpenAI 兼容接口）
- 前端：`frontend/`（Vite 6、React 19、TypeScript strict、Astryx + Apple HIG 主题、HashRouter）
- 数据 / 凭据：`backend/data/`（已 gitignore）

## 2. 常用命令

```bash
# 后端测试（当前 46 passed）
cd backend && .venv/bin/pytest -q

# 启动后端
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

# 前端类型检查 + 构建
cd frontend && npm run typecheck && npm run build

# 前端开发
cd frontend && npm run dev

# Astryx：改主题后重建；交付前检查
cd frontend && npx astryx theme build src/themes/apple/appleTheme.ts
cd frontend && npx astryx doctor --built dist

# 依赖
cd backend && .venv/bin/pip install -r requirements.txt
cd frontend && npm install
```

完成任何改动前至少运行：受影响端测试（后端 `pytest`，前端 `typecheck` + `build`）；涉及界面时做浏览器核对。

## 3. 不可协商约束

1. **禁止提交真实密钥 / 候选人数据**：`.env`、`backend/data/`、`*.db`、凭据文件均已忽略。不要解除忽略或把 key 写进代码、文档、测试。
2. **API Key / OAuth token 必须加密存储**：走 `app/core/credentials.py`（Fernet，`0600`）；API 只返回布尔状态或连接状态，绝不回显明文、不写日志。
3. **飞书只走官方 `lark-cli`**：token 由 CLI 存在系统钥匙串；不要绕过 `services/feishu.py` 的 CLI 封装。
4. **外部集成统一走插件**：`backend/app/plugins/<id>/plugin.json`（官方 CDN 图标、`actions` 白名单）+ `plugin.py`（`build_state` / `run_action`），通过 `/api/plugins` 暴露；前端不写死某插件专用请求。`/api/feishu/*`、`/api/connectors` 只做兼容。
5. **配置版本不暴露给用户**：后端保留 `ConfigVersion`，设置页只有「保存设置」（内部 draft → publish），不展示版本 / 草稿 / 发布 / 回滚 / 审计 / 硬筛 DSL / 字段映射。
6. **内部备注不进入同步**：`internal_notes` 只用于评分上下文，不得出现在任何同步载荷。
7. **简历导入默认不调用 AI**：`extract_structured_local` 本地解析；图片 / 扫描版 PDF 走本地 `tesseract` OCR；只有显式传入 `chat_fn` 才使用 `resume_extract.md`。
8. **上传边界**：单文件非空且 ≤ 10MB，粘贴正文 1–200,000 字符；新增入口保持相同校验。
9. **前端 UI 统一使用 Astryx（`@astryxdesign/core`）**：业务表单/控件优先走 `src/ui` 封装并保持旧 API 稳定；登录门（`AuthGate`）、个人中心（`ProfilePage`）、AI 助手（`ChatPage`）直接组合 Astryx 组件。AI 助手的输入栏 / 上下文仪表 / 思考态使用 vendored React Bits 组件（`src/components/react-bits/`），仅这些组件允许使用 Tailwind utilities；禁止在其他页面混用 Tailwind 或引入其他 UI 库。
10. **主题与样式**：视觉 token 改 `src/themes/apple/appleTheme.ts` 并 `astryx theme build`；不要用 `:root` 覆盖 Astryx token；样式只有 `src/styles/app.css` 与 `workspace.css` 两份；改样式前先搜已有类，删除死 CSS。
11. **下拉菜单保持浮层**：`Select` 使用 Astryx Selector / MultiSelector（Portal + fixed），不要改回 absolute。
12. **Prompt 集中在 `backend/app/prompts/*.md`**：不新增内联长 prompt；改模板同步 `docs/guides/prompts.md`。
13. **Moka / 北森走官方远程 MCP + OAuth + 幂等同步**：实现位于 `app/services/mcp_oauth.py`、`mcp_sync.py` 与 `app/plugins/{moka,beisen}/`；按 `source + external_id` 幂等。
14. **登录必须真实可用**：使用 `fastapi-users` 15 + SQLAlchemy 适配器（`app/core/auth.py` 提供 UserManager、Cookie JWT 后端、`/api/users/me`）；除 `/api/health`、`/api/auth/*` 外所有 `/api/*` 路由必须要求登录；不得用假登录、明文密码或绕过鉴权。前端请求需 `credentials: "include"`。
15. **注册必须凭邀请码**：`/api/auth/register` 只能通过有效邀请码创建普通账号，邀请码只存 SHA-256 哈希、原子扣减次数、支持过期与撤销；`/api/invites` 仅超级管理员可管理。禁止开放无邀请码的公开注册。
16. **滥用防护不可移除**：`SecurityMiddleware` 对登录/注册/初始化/创建邀请码限流，并拒绝超限请求体（JSON 512KB、上传 60MB）；不要把限流或大小校验改成空实现。管理员由 `.env` 的 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 仅首次创建，绝不提交 `.env`。
17. **文档即代码**：行为变化同步更新拥有该行为的 `docs/` 记录与组件同名 `.doc.mjs`；新文档必须有 front matter（`kind/id/status/owner/verified_by`）、使用现在时、只链接不复制规则；改后运行 `cd backend && .venv/bin/pytest tests/test_docs.py -q`。

## 4. 后端地图

| 路径 | 职责 |
| --- | --- |
| `app/main.py` | FastAPI 工厂、CORS（本机任意端口）、启动建表与 seed |
| `app/api/routes.py` | 全部 `/api` 路由、请求模型、输入边界校验 |
| `app/models.py` | ORM：Candidate、ResumeDocument、ImportJob、JobRequirement、KnowledgeAsset、ConfigVersion、ConfigAudit、ScreeningRun、Evaluation、TalentPoolEntry、SyncOutbox、ConnectorState |
| `app/services/resumes.py` | 文本提取、OCR 回退、Markdown、本地结构化、去重入库 |
| `app/services/ocr.py` | tesseract CLI + pypdfium2 本地 OCR（最多 10 页） |
| `app/core/auth.py` · `app/api/auth.py` | fastapi-users 配置、注册邀请码校验、首次初始化 |
| `app/core/security.py` · `app/core/seed.py` | 限流与请求体大小防护、`.env` 管理员种子 |
| `app/api/invites.py` · `app/services/invites.py` | 邀请码生成（哈希存储）、校验、原子消费、撤销 |
| `app/api/profile.py` · `app/services/avatars.py` | 显示名称、头像上传/移除（256px PNG，`backend/data/avatars`）、筛选活动统计 |
| `app/api/chat.py` | AI 助手：对话会话历史 CRUD、工作台上下文注入、chat 用量统计 |
| `app/services/screening.py` | 硬筛 DSL、维度评分、质量 / 标签、决策、运行、审核、outbox |
| `app/services/config_store.py` | 默认配置、校验 / 规范化、草稿 / 发布 / 回滚、effective config |
| `app/services/llm.py` | OpenAI 兼容客户端、重试、缓存、provider Key 解析 |
| `app/services/feishu.py` | lark-cli 封装、建表、outbox 同步 |
| `app/services/mcp_oauth.py` · `mcp_sync.py` | MCP OAuth 与职位 / 候选人同步 |
| `app/services/connectors.py` | 兼容旧 `/api/connectors`，从插件注册表派生 |
| `app/plugins/registry.py` | 扫描清单、动态 import、分发动作、OAuth 回调 |
| `app/prompts/*.md` | 全部 AI prompt 模板 |

后端约定：

- 路由保持薄，业务放 `services/` 或插件；使用 `Depends(get_db)`。
- 输入边界用 Pydantic 约束；错误用 `HTTPException` 给出中文可读 `detail`；写操作注意事务与 `rollback`。
- 新增配置字段：更新 `DEFAULT_CONFIG`、`normalize_config`（如需）、测试；确认前端需要展示才加入设置页。
- 新数据库列：当前启动调用 `Base.metadata.create_all`，已有 SQLite 需要显式迁移或复用 JSON 字段。
- 修复共享行为时查所有调用方，在共享函数修一次；测试放 `backend/tests/`，数据用虚构内容。

## 5. 前端地图

| 路径 | 职责 |
| --- | --- |
| `src/main.tsx` | 引入 Astryx reset / astryx CSS、用 `Theme` 包裹应用 |
| `src/astryx-themes.ts` | `astryx theme` 生成，勿手改 |
| `src/themes/apple/` | 本地苹果主题源码、descriptor、构建产物 |
| `src/App.tsx` | 路由：`/`、`/candidates`、`/assistant`、`/profile`、`/settings`、`/import`、`/runs`；`/jobs`→`/`，`/review`→`/candidates?view=review` |
| `src/ui/` | 业务组件封装与组件文档（见 `src/ui/README.md`） |
| `src/components/` | AppShell、Drawer、CandidateDrawer、JobEditorDrawer、CommandPalette、AuthGate、react-bits（PromptBar / ContextMeter / ThoughtLine） |
| `src/pages/` | Dashboard、Candidates、Settings、Import、Runs、Assistant（左侧会话历史 + 消息区 + PromptBar）、Profile（头像上传 / 统计 / 精选岗位 / 活动热力图 / 账号设置） |
| `src/lib/api.ts` | 后端 API 类型与请求方法 |
| `src/lib/providers.ts` | 云端厂商预设、CDN 图标与模型列表 |
| `src/lib/format.ts` | 状态 / 分数 / 标签工具 |
| `src/styles/app.css` | token + 布局 + 自研组件（NumberField / Table / toast） |
| `src/styles/workspace.css` | 顶栏、页面布局、卡片、抽屉、响应式 |

前端约定：

- `src/ui` 导出 API 保持稳定；页面只 import `src/ui`，不直接用 Astryx 子路径。
- Astryx 主题覆盖集中在 `appleTheme.ts`；使用 `npx astryx component <Name>` 查 props，不靠记忆。
- 视觉基线：`#f5f5f7` 画布、白色描边卡片、`#0071e3` 系统蓝、8px 控件圆角 / 12px 卡片圆角、13px 基准字号。
- 表单字段必须有可访问名称；加载 / 空 / 错误 / 重试状态齐全；卸载清理轮询。
- 不新增全局状态库；局部 state + 派生值；函数尽量 < 50 行。
- `className` 必须在样式文件中有定义；修改封装时核对所有调用方布局类（`.ui-field` / `.ui-select` / `.ui-textarea` / `.ui-segmented`）。

## 6. 扩展配方

### 新增 ATS / 连接器插件

1. 新建 `backend/app/plugins/<id>/plugin.json`：`id`、`name`、`version`、`vendor`、`description`、官方 `icon`、`actions`。
2. 新建 `plugin.py`：`build_state(db)` 返回 `enabled/installed/connected/configured/status/connector_status/stats/primary_action/primary_label/primary_disabled/last_error`，并实现 `run_action`。
3. 凭据复用 `app/core/credentials.py` 或官方 CLI / OAuth；不存明文。
4. 设置页自动展示 `/api/plugins`，无需硬编码；补后端测试（状态、动作、错误分支）。

### 新增云端模型厂商

1. `backend/app/core/config.py`：`PROVIDER_ENV_KEYS` 添加厂商与环境变量；`Settings` 添加字段。
2. `frontend/src/lib/providers.ts`：名称、描述、Base URL、CDN 图标、模型列表。
3. 更新 `.env.example`、`docs/guides/integrations.md`、`README.md` 与测试。

### 新增 / 替换 UI 组件

1. `npx astryx component <Name>` 查文档；在 `src/ui` 内封装并保持导出 API 兼容。
2. 若组件带布局容器类，沿用现有类名或同步更新 `workspace.css`。
3. 更新 `frontend/src/ui/README.md` 与 `docs/design/README.md`；运行 typecheck + build + 浏览器核对。

## 7. 提交前检查清单

- [ ] 后端 `pytest` 通过；新增逻辑有测试（安全 / 数据写入 / 解析 / 状态分支 / 输入边界）
- [ ] 前端 `typecheck`、`build` 通过；界面改动已浏览器核对
- [ ] 未提交 `.env`、数据库、凭据、候选人数据或无关缓存
- [ ] API 改动已同步 `frontend/src/lib/api.ts`
- [ ] 文档与测试计数已更新，无失效链接
- [ ] CSS 无未使用类，无 `console.log` / 失效 import
- [ ] 主题改动后已重新 `astryx theme build` 且 `apple.css` 已提交

## 8. 文档索引

文档按 Astryx 知识组织法分为 `architecture/`、`design/`、`families/`、`specs/`、`guides/`；每篇有 front matter，链接由 `backend/tests/test_docs.py` 校验。

- [README.md](README.md) — 产品总览、快速开始、技术栈、文档入口
- [docs/README.md](docs/README.md) — 知识地图、放置规则、权威与写法
- [docs/architecture/README.md](docs/architecture/README.md) — 后端、安全、助手、前端架构与不变量
- [docs/design/README.md](docs/design/README.md) — 视觉语言、状态、动效、无障碍
- [docs/families/README.md](docs/families/README.md) — 动作与输入、助手与个人中心组件族契约
- [docs/specs/README.md](docs/specs/README.md) — ADR：Astryx、账号安全、助手工作区、个人中心
- [docs/guides/development.md](docs/guides/development.md) — 开发命令与验证记录
- [docs/guides/integrations.md](docs/guides/integrations.md) — 飞书、Moka / 北森、模型厂商
- [docs/guides/prompts.md](docs/guides/prompts.md) — Prompt 模板与设计依据
- 组件文档：[frontend/src/ui/README.md](frontend/src/ui/README.md) · `frontend/src/ui/*.doc.mjs` · [frontend/src/components/react-bits/README.md](frontend/src/components/react-bits/README.md)
