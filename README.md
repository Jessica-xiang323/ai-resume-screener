<!-- SYNC CONTRACT: 架构、行为或设计变化需要同步更新本文件与 docs/ 对应记录。 -->

<div align="center">

<img src="docs/assets/banner.svg" alt="AI 简历初筛工作台" width="100%" />

# AI 简历初筛工作台

面向个人 HR 的配置驱动简历初筛工具：导入简历、维护岗位与业务方需求、运行硬筛与模型评分、人工审核，并把通过结果同步到飞书、Moka、北森。

**当前状态** · 本地个人工作台 · 后端 46 项测试通过 · 前端 Vite 6 + React 19 + Astryx

[![license MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![tests passing](https://img.shields.io/badge/tests-46%20passed-brightgreen.svg)](backend/tests)
[![React 19](https://img.shields.io/badge/React-19-149eca.svg)](frontend/package.json)
[![Astryx 0.7.33](https://img.shields.io/badge/Astryx-0.7.33-000000.svg)](frontend/src/themes/apple/appleTheme.ts)

[文档](docs/README.md) · [架构](docs/architecture/README.md) · [设计规范](docs/design/README.md) · [组件族](docs/families/README.md) · [决策记录](docs/specs/README.md) · [开发指南](docs/guides/development.md)

</div>

---

## Overview

本仓库是一个为个人 HR 设计的完整简历初筛工作台，覆盖从简历进入系统到审核结果外发同步的全流程：

- **简历进入**：PDF / DOCX / TXT / 图片 / 扫描版 PDF 在本地完成文本提取、OCR、Markdown 规范化与证据化结构化抽取，不依赖模型 API Key。
- **岗位与筛选**：维护岗位 JD、业务方背景、用人偏好与内部备注；硬筛 DSL、模型维度评分、质量 Rubric、受约束标签与面试追问共同给出可解释建议。
- **人工审核与同步**：通过 / 淘汰 / 人才池留痕，审核结果进入幂等同步队列并推送到飞书多维表格或 ATS。
- **账号与助手**：fastapi-users 账号体系、邀请码注册、可折叠的 AI 助手工作区与个人中心。

### 与其他方案不同的地方

- **文档即系统的一部分。** 采用与 Meta Astryx 相同的知识组织方式：`architecture/` 记录边界与不变量，`design/` 记录交互与视觉意图，`families/` 记录共享契约，`specs/` 记录关键决策；组件语法放在组件旁边的 `.doc.mjs`，可验证声明链接到测试。
- **不绑定模型。** 任何 OpenAI 兼容接口都可通过设置页配置厂商、模型、Base URL 与加密 API Key；简历导入默认本地解析。
- **不隐藏安全边界。** API Key 与 OAuth token 使用 Fernet 加密、接口不回显；内部备注永不出现在同步载荷；除健康检查和登录接口外全部 API 需要认证。
- **可组合的 UI 基础。** 使用 Astryx 组件与本地 Apple HIG × Linear 主题；业务控件统一经 `src/ui` 封装，React Bits 仅用于助手输入、上下文与思考态。

## 能力

| 模块 | 说明 |
| --- | --- |
| 简历导入 | PDF / DOCX / TXT / PNG / JPG / WEBP / BMP → Markdown + 证据化结构化档案；图片与扫描版 PDF 本地 OCR；哈希 / 手机号 / 邮箱去重 |
| 岗位需求 | 基本信息、JD 原文、AI 一键解析（岗位名称 / 必备 / 核心 / 加分 / 核心职责）、业务方背景、用人偏好、内部备注、岗位知识资料 |
| 三步筛选 | 硬筛 DSL → 模型维度评分（证据 + 置信度 + 代码加权）→ 质量 Rubric + 受约束标签 + 面试追问 |
| 审核与人才池 | 待审核 / 通过 / 淘汰 / 人才池；审核留痕并进入幂等同步队列；重复审核复用同一 outbox 行 |
| AI 助手 | 对话历史持久化、新建 / 重命名 / 删除、上下文窗口用量、模型 / 推理强度切换、@来源与 /指令、思考耗时、停止请求 |
| 个人中心 | 头像上传 / 移除、显示名称、工作台统计、精选岗位、筛选活动热力图、邮箱 / 密码 / 邀请码 / 退出 |
| 账号与安全 | fastapi-users 15、Argon2id、HttpOnly Cookie JWT、管理员种子、邀请码注册、滑动窗口限流、请求体大小防护 |
| 插件 | 飞书（官方 `lark-cli`）、Moka / 北森（官方远程 MCP + OAuth），设置页按 `/api/plugins` 状态动态渲染 |

## 快速开始

```bash
# 1. 后端
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp ../.env.example ../.env          # 可选：填写 ADMIN_EMAIL / ADMIN_PASSWORD 自动创建管理员
.venv/bin/uvicorn app.main:app --reload --port 8000

# 2. 前端（Node >= 22.13）
cd frontend
npm install
npm run dev                         # http://localhost:5173
```

- 首次启动若无用户，登录页会引导创建管理员；也可通过 `.env` 的 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 自动创建（只创建、不重置已有账号）。
- 新成员账号必须由管理员在「个人中心 → 邀请码」生成邀请码后注册。
- API Key 在「设置 → 模型配置」填写并测试连接；也可使用 `.env` 环境变量。
- 图片 / 扫描版 PDF 的 OCR 依赖本机 `tesseract` 与中文语言包（macOS：`brew install tesseract tesseract-lang`）。
- 飞书依赖本机 `lark-cli`；Moka / 北森通过浏览器 OAuth 授权。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 后端 | FastAPI、SQLAlchemy 2、SQLite / Postgres、Pydantic v2、OpenAI 兼容 SDK、cryptography（Fernet） |
| 认证与防护 | fastapi-users 15 + SQLAlchemy 适配器、pwdlib Argon2id、PyJWT、limits 滑动窗口限流 |
| 前端 | Vite 6、React 19、TypeScript strict、React Router（HashRouter）、GSAP |
| UI | Astryx `@astryxdesign/core` + 本地 Apple 主题；React Bits `PromptBar` / `ContextMeter` / `ThoughtLine`；`src/ui` 业务封装 |
| 测试 | 后端 pytest（46 passed）；前端 `typecheck` + `build` + 浏览器核对；文档链接与组件文档测试 |

## 项目结构

```text
ai-resume-screener/
├── backend/
│   ├── app/
│   │   ├── api/        auth · invites · profile · chat · routes · health
│   │   ├── core/       auth · config · credentials · migrations · security · seed
│   │   ├── services/   resumes · ocr · screening · config_store · llm · feishu · mcp_oauth · mcp_sync · invites · avatars
│   │   ├── plugins/    feishu · moka · beisen · registry
│   │   └── prompts/    全部 Prompt 模板（*.md）
│   └── tests/          后端端到端与文档校验测试
├── frontend/
│   └── src/
│       ├── pages/        Dashboard · Candidates · Import · Runs · Settings · ChatPage · ProfilePage
│       ├── components/   AppShell · AuthGate · Drawers · CommandPalette · react-bits/
│       ├── ui/           业务组件封装 + 同名 `.doc.mjs` 组件文档
│       ├── themes/apple/ 本地 Astryx 主题源码与构建产物
│       ├── styles/       app.css（token + 基础 + 布局）· workspace.css（壳层 / 页面）
│       └── lib/          api.ts · providers.ts · format.ts · gsap.ts
├── docs/               知识地图：architecture · design · families · specs · guides
├── AGENTS.md           唯一通用代理规则源
└── CLAUDE.md           Claude Code 精简上下文
```

## 界面

| 路由 | 页面 |
| --- | --- |
| `/` | 工作台：待审核、岗位与筛选入口；支持 `?new=1` / `?edit=<id>` |
| `/candidates` | 候选人：待审核 / 全部 / 已通过 / 人才池 |
| `/assistant` | AI 助手：可折叠会话栏、上下文仪表、消息区与 PromptBar |
| `/profile` | 个人中心：头像、名称、统计、精选岗位、筛选活动、账号与邀请码 |
| `/settings` | 设置：筛选标准、人才池、模型配置、插件 |
| `/import` | 简历导入与解析结果 |
| `/runs` | 筛选任务与评估明细 |

## 核心流程

```text
导入简历（本地解析 / OCR）→ 维护岗位需求 → 创建筛选任务
  → 硬筛 DSL → 模型维度评分 / 质量 / 标签 / 追问 → 人工审核
  → SyncOutbox → 飞书多维表格 / Moka / 北森
```

## 安全模型

- `.env`、`backend/data/`、`*.db`、测试凭据、`dist/`、`node_modules/` 均已忽略，不提交密钥、OAuth token 或候选人数据。
- API Key 与 OAuth token 使用 Fernet 加密保存（`0600`），接口只返回是否已配置；日志不输出明文。
- 登录使用 fastapi-users：密码 Argon2id 哈希，会话为 `HttpOnly` + `SameSite=Lax` Cookie JWT；除 `/api/health`、`/api/auth/*` 外全部 API 需要登录。
- 注册必须持有效邀请码（仅存 SHA-256 哈希、原子消费、可撤销与过期）；登录 10 次/分钟、注册 5 次/小时、初始化 3 次/分钟、创建邀请码 30 次/小时限流。
- 请求体限制：普通 JSON 512KB、简历上传 60MB、单个简历文件 10MB；头像 ≤ 2MB。
- 飞书 token 由 `lark-cli` 系统钥匙串管理；`internal_notes` 永不进入同步载荷。

## 文档

从 [docs/README.md](docs/README.md) 开始。文档按 Astryx 的知识组织方式拆分：

| 目录 | 内容 |
| --- | --- |
| [docs/architecture](docs/architecture/README.md) | 后端、登录与安全、AI 助手、前端架构与不变量 |
| [docs/design](docs/design/README.md) | 视觉语言、用户/系统/代理状态、动效、无障碍 |
| [docs/families](docs/families/README.md) | 动作与输入控件族、助手与个人中心族契约 |
| [docs/specs](docs/specs/README.md) | ADR：Astryx 接入、账号安全、助手工作区、个人中心 |
| [docs/guides](docs/guides/development.md) | 开发与验证、外部集成、Prompt 模板 |
| 组件文档 | [frontend/src/ui/README.md](frontend/src/ui/README.md) · `frontend/src/ui/*.doc.mjs` · [React Bits 接入说明](frontend/src/components/react-bits/README.md) |

代理入口：[AGENTS.md](AGENTS.md)（唯一通用规则源）· [CLAUDE.md](CLAUDE.md)（Claude Code 精简上下文）· [frontend/AGENTS.md](frontend/AGENTS.md)（Astryx 组件指南）。

## 已知边界

- OCR 最多处理 10 页 PDF，识别质量取决于扫描清晰度。
- Moka / 北森字段受企业 MCP 工具 schema 与账号权限影响，未识别字段会被忽略。
- 真实外部服务（模型、飞书、Moka、北森）需要对应账号或 Key，仓库内只做 mock 测试。
- AI 助手回复为一次性 JSON，不是流式；聊天附件上传未开放；上下文上限固定 128000。
- 单用户管理员与邀请码成员模型，无多角色权限；未内置邮件找回密码 / 邮箱验证 / MFA / SSO。
- 限流计数保存在单进程内存，重启清空；多实例部署需要共享存储。
- 公网部署必须配置 HTTPS、强随机 `AUTH_SECRET` 与 `AUTH_COOKIE_SECURE=true`。

## License

[MIT](LICENSE)
