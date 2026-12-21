# AGENTS.md — 仓库开发指南（面向 AI 编程代理）

本文件写给在本仓库工作的 AI 编程代理与自动化工具。开始修改前先读本文件与 `docs/` 下相关说明。

## 1. 项目一句话

个人 HR 使用的配置驱动简历初筛工作台：简历解析 → 岗位/业务方需求 → 硬筛 + 软筛 + 质量/标签 → 人工审核 → 飞书插件同步。

- 后端：`backend/`（FastAPI、SQLAlchemy 2、SQLite/Postgres、OpenAI 兼容接口）
- 前端：`frontend/`（Vite 6、React 19、TypeScript strict、自研 Apple HIG × Linear UI、HashRouter）
- 数据/凭据：`backend/data/`（已 gitignore）

## 2. 常用命令

```bash
# 后端测试（当前 34 passed）
cd backend && .venv/bin/pytest -q

# 启动后端
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

# 前端类型检查 + 构建
cd frontend && npm run typecheck && npm run build

# 前端开发（默认请求 http://localhost:8000）
cd frontend && npm run dev
# 指定后端：VITE_API_BASE_URL=http://localhost:8000 npm run dev

# 依赖安装
cd backend && .venv/bin/pip install -r requirements.txt
cd frontend && npm install
```

完成任何改动前至少运行：受影响端的测试（后端 `pytest`，前端 `typecheck` + `build`）。

## 3. 不可协商的约束

1. **禁止提交真实密钥 / 候选人数据**：`.env`、`backend/data/`、`*.db`、测试凭据文件均已忽略。不要解除忽略或把 key 写进代码/文档/测试。
2. **API Key 必须加密存储**：通过 `app/core/credentials.py`（Fernet）写入 `backend/data/llm_credentials.json`，权限 0600；API 只返回 `configured` 布尔状态，绝不回显明文。新增厂商 Key 同样走加密存储或环境变量。
3. **飞书只走官方 `lark-cli`**：凭据由 CLI 保存在系统钥匙串；不要自己保存飞书 token；不要绕过 `feishu.py` 的 CLI 封装。
4. **飞书/ATS 采用插件结构**：新增集成必须在 `backend/app/plugins/<id>/` 提供 `plugin.json`（含官方 CDN `icon`、`actions`）与 `plugin.py`（`build_state`、`run_action`），通过 `/api/plugins` 暴露。不要在前端写死某插件的专用 API 调用（飞书旧路径仅作兼容）。
5. **配置版本不暴露给用户**：后端保留 `ConfigVersion` 机制，但前端设置页只有「保存设置」（内部 draft → publish），不展示版本、草稿、发布、回滚、审计、硬筛 DSL、字段映射。
6. **内部备注不进入同步**：`internal_notes` 仅作评分上下文，不能出现在飞书 payload。
7. **前端依赖保持精简**：运行时依赖仅 `react`、`react-dom`、`react-router-dom`、`gsap`、`@gsap/react`。不要引入第三方 UI 框架；样式只保留 `src/styles/app.css`（token + 组件）与 `workspace.css`（页面/外壳）。
8. **下拉菜单必须 Portal**：`src/ui/Select.tsx` 使用 `createPortal` + fixed 定位，避免被卡片或 backdrop 层遮挡。不要改回 absolute。
9. **图标/厂商图标使用指定来源**：飞书 `https://www.feishu.cn/favicon.ico`；模型厂商图标使用 `@lobehub/icons-static-svg@1.107.0` CDN；Moka/北森使用官方 favicon CDN。
10. **Moka / 北森走官方远程 MCP + OAuth + 同步**：实现位于 `app/services/mcp_oauth.py`、`app/services/mcp_sync.py` 与 `app/plugins/{moka,beisen}/`；令牌只能通过 `app/core/credentials.py` 加密存储，接口不得返回令牌；同步按 `source + external_id` 幂等去重。
11. **Prompt 统一放 `backend/app/prompts/*.md`**：不要在 service 中新增内联长 prompt；通过 `load_prompt` / `render_prompt` 加载并更新 `docs/PROMPTS.md`。
12. **简历导入默认不调用 AI**：`extract_structured` 默认走 `extract_structured_local`，只有显式传入 `chat_fn` 才使用 `resume_extract.md`。

## 4. 后端结构与改动地图

| 路径 | 职责 |
| --- | --- |
| `app/main.py` | FastAPI app、CORS（允许本地 localhost 任意端口）、路由挂载 |
| `app/api/routes.py` | 所有 `/api` 路由；请求/响应模型；插件/LLM Key/测试连接接口 |
| `app/models.py` | ORM 模型：Candidate、ResumeDocument、ImportJob、JobRequirement、KnowledgeAsset、ConfigVersion、ConfigAudit、ScreeningRun、Evaluation、TalentPoolEntry、SyncOutbox、ConnectorState |
| `app/services/config_store.py` | 默认配置、配置校验/规范化、草稿/发布/回滚、effective config |
| `app/services/resumes.py` | 文件提取、Markdown、证据化结构化抽取、去重 |
| `app/services/screening.py` | 硬筛 DSL、软筛/质量/标签评估、决策、运行、审核、outbox |
| `app/services/llm.py` | OpenAI SDK 封装、重试、客户端缓存；按 provider 解析 Key |
| `app/core/config.py` | Pydantic Settings、`PROVIDER_ENV_KEYS`、Key 解析优先级 |
| `app/core/credentials.py` | Fernet 加密凭据读写（`LLM_CREDENTIALS_FILE` 可覆盖路径） |
| `app/plugins/registry.py` | 扫描 `*/plugin.json`、动态 import、分发 action |
| `app/plugins/feishu/` | 飞书插件：状态构建与 connect / create_table / sync |
| `app/services/feishu.py` | 官方 lark-cli 封装、建表、outbox upsert、同步重试 |
| `app/services/mcp_oauth.py` | Moka/北森远程 MCP OAuth（DCR + PKCE + 令牌刷新 + tools/list + tools/call） |
| `app/services/mcp_sync.py` | Moka/北森职位与候选人同步映射、去重 |
| `app/plugins/mcp_plugin.py` | MCP 插件通用状态与 connect / sync / check 动作 |
| `app/plugins/moka|beisen/` | MCP 插件清单与包装 |
| `app/prompts/*.md` | 全部 AI prompt 模板（集中管理） |

### 后端约定

- 路由保持薄；业务逻辑放 `services/` 或插件；使用 `Depends(get_db)`。
- 输入边界用 Pydantic 校验；错误用 `HTTPException` 给出中文可读 `detail`。
- 写操作注意事务与 `db.commit()`；测试使用独立 SQLite 与独立 `LLM_CREDENTIALS_FILE`。
- 新增配置字段：更新 `DEFAULT_CONFIG`、`normalize_config`（如需要）、测试；确认前端若需展示才加入设置页。
- 新数据库迁移：项目目前启动调用 `Base.metadata.create_all`；对已有 SQLite 增加列需提供迁移或复用现有字段/JSON，不要假设旧库会自动加列。
- 反馈问题修复要查所有调用方；相同行为在共享函数修复。
- 测试放在 `backend/tests/`，fixture 与 golden 数据使用虚构内容。

## 5. 前端结构与改动地图

| 路径 | 职责 |
| --- | --- |
| `src/App.tsx` | 路由：`/`、`/candidates`、`/settings`、`/import`、`/runs`；`/jobs`→`/`，`/review`→`/candidates?view=review` |
| `src/components/AppShell.tsx` | 顶栏、分段式主导航（带图标）、⌘K 搜索入口、离开确认 |
| `src/ui/` | 自研组件：Button、Tag、TextField/TextArea、NumberField、Switch、Select（Portal）、SegmentedControl、Table、toast |
| `src/components/JobEditorDrawer.tsx` | 岗位与业务方需求表单：基本信息、JD、结构化要求、业务方背景、知识资料 |
| `src/components/CandidateDrawer.tsx` | 候选人画像、评分证据（折叠）、面试追问、审核操作 |
| `src/pages/SettingsPage.tsx` | 筛选标准、人才池、模型厂商预设 + 加密 API Key + 测试连接、插件列表 |
| `src/lib/api.ts` | 所有后端 API 类型与请求方法 |
| `src/lib/providers.ts` | 云端厂商预设、CDN 图标与模型列表 |
| `src/lib/format.ts` | 状态/分数/标签工具函数 |
| `src/styles/app.css` | Apple HIG × Linear token 与 UI 组件 |
| `src/styles/workspace.css` | 顶栏、页面布局、卡片、抽屉、响应式 |

### 前端约定

- Apple HIG × Linear：`#f5f5f7` 画布、白色 `#fff` 卡片、`#e5e5ea` 1px 边框、12px 圆角、系统蓝 `#0071e3`、SF Pro/苹方字体；不要恢复彩色环境壁纸或玻璃堆叠。
- 间距使用 4pt 网格；卡片间 16px；页面标题 28px/650；按钮 28/34/38px（sm/md/lg），圆角 8px。
- 逻辑交互以点击整行/整卡为主，避免堆叠大量按钮。
- 表单校验失败用 toast + 字段提示；加载/空/错误/重试状态齐全；轮询在卸载时清理。
- 不新增全局状态库；局部 state + 明确派生。保持函数 <50 行、文件可读。
- 修改 UI 组件时检查所有调用方；所有 `className` 需在样式文件中定义（不要留下死 CSS）。
- 依赖精简；不要引入 UI/CSS 框架、图标库或状态库。

## 6. 插件与模型扩展配方

### 新增 ATS/连接器插件

1. 新建 `backend/app/plugins/<id>/plugin.json`：`id`、`name`、`version`、`vendor`、`description`、官方 `icon` URL、`actions` 数组。
2. 新建 `plugin.py`：实现 `build_state(db)`（返回 `enabled/installed/connected/configured/stats/primary_action/primary_label/primary_disabled/last_error` 等）与 `run_action(db, action, payload)`。
3. 凭据需要存储时复用 `app/core/credentials.py` 或指定安全方案；不存明文。
4. 前端 `SettingsPage` 自动展示 `/api/plugins` 返回的插件卡片，无需硬编码。
5. 增加后端测试（状态、动作分发、错误分支）。

### 新增云端模型厂商

1. `backend/app/core/config.py`：`PROVIDER_ENV_KEYS` 添加厂商 id 与环境变量名；`Settings` 添加对应字段。
2. `frontend/src/lib/providers.ts`：添加名称、描述、Base URL、CDN 图标与模型列表。
3. 更新 `.env.example`、`docs/MODEL_PROVIDERS.md`、`README.md`。
4. 添加 Key 解析与加密状态测试。

## 7. 提交前检查清单

- [ ] 后端 `pytest` 通过（新增逻辑有测试，尤其安全/数据写入/解析分支）
- [ ] 前端 `npm run typecheck`、`npm run build` 通过
- [ ] 未提交 `.env`、数据库、凭据、候选人数据或无关缓存
- [ ] 新增/修改 API 已同步 `frontend/src/lib/api.ts` 类型
- [ ] 文档（README / docs / AGENTS / CLAUDE）与实际行为一致
- [ ] CSS 无未使用类，组件无失效 import 或 `console.log`
- [ ] 界面改动核对空/加载/错误状态与移动端布局

## 8. 文档索引

- `README.md` — 产品总览、快速开始、架构
- `docs/DEVELOPMENT.md` — 后端开发与验证记录
- `docs/FRONTEND_REDESIGN.md` — 前端设计、路由、组件
- `docs/FEISHU_PLUGIN.md` — 飞书插件协议与排障
- `docs/MODEL_PROVIDERS.md` — 云端模型与加密 Key
- `CLAUDE.md` — Claude Code 工作约定
