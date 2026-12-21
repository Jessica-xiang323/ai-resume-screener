# AI 简历初筛工作台 · ai-resume-screener

> 面向个人 HR 的配置驱动简历初筛与画像标签工作台：导入简历 → 维护岗位与业务方需求 → 一键运行筛选 → 审核候选人 → 飞书多维表格同步。

前端采用 **Apple HIG × Linear** 设计语言，后端为 **FastAPI + SQLAlchemy + OpenAI 兼容接口**，飞书集成以 **可安装插件** 形式打包，云端模型支持厂商预设与加密 API Key 管理。

---

## 目录

- [核心能力](#核心能力)
- [系统架构](#系统架构)
- [完整工作流](#完整工作流)
- [云端模型与 API Key](#云端模型与-api-key)
- [飞书插件](#飞书插件)
- [快速开始](#快速开始)
- [测试与质量](#测试与质量)
- [目录结构](#目录结构)
- [API 速查](#api-速查)
- [安全与隐私](#安全与隐私)
- [已知边界与后续计划](#已知边界与后续计划)
- [文档索引](#文档索引)

---

## 核心能力

| 模块 | 能力 |
| --- | --- |
| 简历导入 | PDF（文字版）/ DOCX / TXT → Markdown 规范全文 + 带 `evidence` / `confidence` 的结构化 JSON；**本地离线规则解析，无需 AI/API Key**；SHA-256 / 手机号 / 邮箱去重；后台异步解析与轮询；上传文件或粘贴文本二选一 |
| 岗位与业务方需求 | 岗位名称、部门、城市、状态、招聘人数、紧急程度；JD 原文 + AI 解析直接回填必备要求、核心要求、加分项；结构化字段包含必备要求 / 核心职责 / 核心要求 / 加分项；业务背景、用人偏好、内部备注；岗位知识资料（文档 / FAQ / 面试要点） |
| 三步筛选引擎 | 硬筛规则 DSL（缺失字段标记待确认，不误杀）→ LLM 岗位匹配评分（1–5 分 + 原文证据）加权 0–100 → 岗位无关质量 Rubric + 受 schema 约束的画像标签 + 面试追问 |
| 候选人审核 | 待审核 / 全部 / 已通过 / 人才池视图；候选人详情抽屉展示评分、标签、硬筛结果、匹配/质量维度证据、面试追问、简历原文；通过 / 加入人才池 / 淘汰均需人工确认 |
| 云端模型配置 | 智谱 AI、DeepSeek、OpenAI、通义千问、Kimi 厂商预设 + CDN 图标 + 模型下拉；API Key 可在设置页填写，Fernet 加密保存；一键测试连接 |
| 飞书插件 | 官方 `lark-cli` 浏览器授权、一键创建「初筛通过跟进 / 人才池」多维表格、审核后幂等写入 SyncOutbox 并自动同步；官方 CDN 图标；插件清单 + 通用 Action API |
| ATS 插件（Moka / 北森） | 接入官方远程 MCP 服务与 OAuth（PKCE + 动态客户端注册），令牌加密存储、自动刷新、MCP 工具发现；官方 CDN 图标；业务数据同步映射待扩展 |
| 前端体验 | Apple HIG × Linear 风格；顶部 3 个入口（工作台 / 候选人 / 设置）；⌘K 命令面板；Select Portal 定位；GSAP 微动效 + reduced-motion 降级；桌面与移动自适应 |

---

## 系统架构

```mermaid
flowchart LR
    subgraph Frontend["Frontend · Vite + React 19 + TS"]
      UI[自研 Apple HIG × Linear UI]
      Pages[工作台 / 候选人 / 设置 / 导入 / 任务]
      API[src/lib/api.ts]
    end

    subgraph Backend["Backend · FastAPI + SQLAlchemy"]
      Routes[API Routes /api]
      Screening[筛选引擎 screening.py]
      Resumes[简历解析 resumes.py]
      Config[配置存储 config_store.py]
      LLM[LLM 客户端 + 厂商 Key 解析]
      Creds[Fernet 加密凭据存储]
      Plugins[插件注册表]
      FeishuPlugin[feishu 插件]
      AtsPlugins[moka / beisen MCP OAuth 插件]
    end

    DB[(SQLite / Postgres)]
    LarkCLI[lark-cli 官方 CLI]
    ModelAPI[OpenAI 兼容云端模型 API]

    Pages --> API --> Routes
    Routes --> Resumes
    Routes --> Screening
    Routes --> Config
    Routes --> Plugins
    Routes --> Creds
    Screening --> LLM
    Resumes --> LLM
    LLM --> Creds
    LLM --> ModelAPI
    Plugins --> FeishuPlugin
    Plugins --> AtsPlugins
    FeishuPlugin --> LarkCLI
    Backend --> DB
```

- **配置中心**：数据库按版本存储配置（界面不暴露版本号），设置页点击「保存设置」直接保存并发布；筛选任务锁定配置快照。
- **后台任务**：上传解析与筛选运行使用 FastAPI BackgroundTasks；任务状态、统计与评估结果持久化，前端轮询更新。
- **插件协议**：`backend/app/plugins/<id>/plugin.json` + `plugin.py`，注册表动态发现并提供统一状态/动作接口。

---

## 完整工作流

1. **导入简历**：工作台「导入简历」→ 上传或粘贴 → 后台解析 Markdown 与结构化档案。
2. **维护岗位**：工作台「新建岗位」或点击现有岗位卡片 → 填写基本信息、JD 原文、AI 解析、必备/核心/加分项与业务方需求 → 保存。
3. **开始筛选**：岗位卡片点「开始筛选」→ 后台按最新已发布配置评估全部候选人 → 进入任务详情查看统计与评估明细。
4. **审核候选人**：工作台待审核列表或「候选人 → 待审核」→ 点击行打开抽屉 → 查看证据与追问 → 通过 / 人才池 / 淘汰。
5. **同步飞书**：审核通过或加入人才池生成 SyncOutbox；飞书插件已授权并建表时自动写入，失败记录可在设置页插件状态或同步动作中重试。

---

## 云端模型与 API Key

| 厂商 | CDN 图标 | API Key 环境变量 | 示例模型 |
| --- | --- | --- | --- |
| 智谱 AI | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/zhipu-color.svg` | `ZHIPU_API_KEY` | `glm-5.3-flash` / `glm-5.3` / `glm-4-flash` |
| DeepSeek | `.../deepseek-color.svg` | `DEEPSEEK_API_KEY` | `deepseek-v4-flash` / `deepseek-v4-pro` |
| OpenAI | `.../openai.svg` | `OPENAI_API_KEY` | `gpt-5` / `gpt-5-mini` / `gpt-4.1` |
| 通义千问 | `.../qwen-color.svg` | `DASHSCOPE_API_KEY` | `qwen3.7-max` / `qwen3.7-plus` / `qwen-plus` |
| Kimi | `.../moonshot.svg` | `MOONSHOT_API_KEY` | `kimi-k3.1-pro` / `kimi-k3` |

- 设置页直接点选厂商卡片与模型下拉；输入 API Key →「保存 Key」→「测试连接」。
- 保存的 Key 使用 Fernet（AES-CBC + HMAC）加密写入 `backend/data/llm_credentials.json`，密钥文件权限 `0600`；接口从不返回明文，只返回各厂商是否已配置。
- 解析优先级：设置页加密凭据 → `.env` 对应厂商变量 → 通用 `LLM_API_KEY`。
- 详见 [`docs/MODEL_PROVIDERS.md`](docs/MODEL_PROVIDERS.md)。

---

## 飞书插件

```text
backend/app/plugins/
├── registry.py              # 读取 */plugin.json、动态加载、动作分发
├── feishu/
│   ├── plugin.json          # 官方 CDN 图标 / 版本 / 动作声明
│   └── plugin.py            # build_state + connect / create_table / sync
├── moka/                    # Moka 官方 MCP OAuth 插件
└── beisen/                  # 北森官方 MCP OAuth 插件
```

- **官方图标**：`https://www.feishu.cn/favicon.ico`（来自插件清单，由前端直接加载）。
- **前置条件**：已安装官方 `lark-cli`（`npx @larksuite/cli@latest install`）并完成浏览器授权。
- **插件状态机**：
  `未安装 → 连接飞书（auth/start）→ 创建同步表格（bitable）→ 同步到飞书（sync）`
- 设置页只显示一个主动作按钮，并展示待同步 / 已同步 / 失败统计；授权完成后自动轮询状态。
- 审核确认即触发同步队列：`SyncOutbox` 按 `(evaluation_id, target_table)` 复用记录，幂等 create/update，单条最多尝试 5 次。
- 详见 [`docs/FEISHU_PLUGIN.md`](docs/FEISHU_PLUGIN.md)。

---

## 快速开始

### 1. 后端

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp ../.env.example ../.env         # 可选：配置云端模型 API Key
.venv/bin/uvicorn app.main:app --reload --port 8000
```

- 首次启动自动创建 `backend/data/app.db` 与默认配置。
- API Key 也可以启动后在设置页填写并加密保存，无需重启。
- 飞书需本机安装并登录 `lark-cli`。

### 2. 前端

```bash
cd frontend
npm install
npm run dev                         # http://localhost:5173
# 后端不在 8000 端口：
VITE_API_BASE_URL=http://localhost:8001 npm run dev
npm run build                       # 产物输出 dist/，支持 GitHub Pages 子路径
```

后端默认允许 `localhost` / `127.0.0.1` 任意端口本地开发 CORS。

---

## 测试与质量

```bash
cd backend  && .venv/bin/pytest -q             # 后端测试
cd frontend && npm run typecheck && npm run build
```

当前验证结果：后端 **34 passed**；前端类型检查与生产构建通过（CSS 约 34 KB / gzip 7 KB，JS 约 447 KB / gzip 148 KB）。

---

## 目录结构

```text
.
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI 路由
│   │   ├── core/           # 配置、加密凭据存储
│   │   ├── plugins/        # 插件注册表 + feishu / moka / beisen
│   │   ├── services/       # Resume / Screening / Config / Feishu / LLM
│   │   ├── models.py       # SQLAlchemy 模型
│   │   └── main.py
│   ├── tests/              # pytest（fixtures + golden）
│   ├── alembic/            # 迁移配置
│   └── requirements.txt
├── frontend/
│   ├── public/logo.png     # 压缩后的品牌图标
│   ├── src/
│   │   ├── ui/             # 自研组件（Button / Tag / TextField / Select / Table…）
│   │   ├── components/     # AppShell / Drawer / CandidateDrawer / JobEditorDrawer / CommandPalette
│   │   ├── pages/          # 工作台 / 候选人 / 设置 / 导入 / 任务
│   │   ├── lib/            # api.ts / providers.ts / format.ts / gsap.ts
│   │   └── styles/         # app.css + workspace.css
│   └── vite.config.ts
├── docs/                   # 开发、前端、飞书插件、模型厂商文档
├── AGENTS.md               # AI 编程代理仓库指南
├── CLAUDE.md               # Claude Code 项目说明
├── .env.example
└── LICENSE
```

---

## API 速查

| 领域 | 关键接口 |
| --- | --- |
| 简历 | `POST /api/resumes/upload`、`POST /api/resumes/paste`、`GET /api/imports`、`GET /api/resumes`、`GET /api/resumes/{id}` |
| 岗位 | `GET/POST /api/jobs`、`GET/PUT /api/jobs/{id}`、`POST /api/jobs/parse-jd`、`GET/POST /api/jobs/{id}/knowledge` |
| 筛选 | `POST /api/jobs/{id}/runs`、`GET /api/runs`、`GET /api/runs/{id}`、`GET /api/evaluations` |
| 审核与候选人 | `POST /api/evaluations/{id}/review`、`GET /api/candidates?view=review\|passed\|talent_pool\|all`、`GET /api/candidates/{id}`、`GET /api/dashboard` |
| 配置 | `GET /api/config`、`PUT /api/config/draft`、`POST /api/config/publish`（界面合并为一次保存） |
| 模型与 Key | `PUT /api/llm/key`、`DELETE /api/llm/key/{provider}`、`POST /api/llm/test` |
| 插件 | `GET /api/plugins`、`POST /api/plugins/{plugin_id}/actions/{action}` |
| 飞书兼容接口 | `GET /api/feishu/status`、`POST /api/feishu/bitable`、`POST /api/feishu/sync`、`GET /api/feishu/outbox` |

---

## 安全与隐私

- `.env`、`backend/data/`、数据库文件、测试凭据文件均在 `.gitignore` 中；不要提交真实密钥或候选人资料。
- API Key 使用 Fernet 加密落盘，权限 0600，接口只返回配置状态；日志与响应不包含明文。
- 飞书凭据由官方 `lark-cli` 保存在系统钥匙串，本系统不存储飞书 token。
- 内部备注字段仅作岗位匹配上下文，不进入飞书同步 payload。
- 无内置账号系统（个人工具定位）；部署到公网时请在反向代理层增加访问控制。

---

## 已知边界与后续计划

- Moka / 北森已完成官方远程 MCP OAuth 连接与「同步职位与候选人」动作（动态读取工具 schema、映射岗位/候选人并去重）；实际返回字段受企业账号权限与 MCP 工具 schema 影响，如遇字段差异会在同步结果/错误中提示。
- 简历导入不依赖 AI；JD 解析、筛选评分、标签与面试追问依赖已配置的云端模型。
- 扫描版 PDF / 图片简历暂不支持 OCR；会明确提示。
- 高级筛选配置（软筛权重、质量 Rubric、标签维度、字段映射等）保留在后端配置中，界面不暴露。
- 真实云端模型与飞书写入依赖本机凭据；未配置时界面展示明确错误与重试入口。

---

## 文档索引

- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — 架构、API、功能映射、验证记录与限制
- [`docs/FRONTEND_REDESIGN.md`](docs/FRONTEND_REDESIGN.md) — Apple HIG × Linear 界面、组件与路由说明
- [`docs/FEISHU_PLUGIN.md`](docs/FEISHU_PLUGIN.md) — 飞书插件协议、授权、建表、同步与排障
- [`docs/MODEL_PROVIDERS.md`](docs/MODEL_PROVIDERS.md) — 云端模型厂商预设、CDN 图标与加密 Key 管理
- [`docs/MCP_CONNECTORS.md`](docs/MCP_CONNECTORS.md) — Moka / 北森官方 MCP OAuth 连接器与职位/候选人同步
- [`docs/PROMPTS.md`](docs/PROMPTS.md) — 所有 Prompt 模板位置、变量与修改说明
- [`AGENTS.md`](AGENTS.md) — AI 编程代理仓库指南
- [`CLAUDE.md`](CLAUDE.md) — Claude Code 项目工作约定

## 许可证

[MIT License](LICENSE)
