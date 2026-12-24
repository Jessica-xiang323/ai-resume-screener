# AI 简历初筛工作台

面向个人 HR 的配置驱动简历初筛工具：导入简历、维护岗位与业务方需求、运行硬筛与模型评分、人工审核，并把通过结果同步到飞书、Moka、北森。

后端 FastAPI + SQLAlchemy 2；前端 Vite 6 + React 19 + TypeScript，基于 Meta **Astryx** 设计系统并保留 Apple HIG × Linear 视觉 token。

## 能力

| 模块 | 说明 |
| --- | --- |
| 简历导入 | PDF / DOCX / TXT / PNG / JPG / WEBP / BMP → Markdown + 证据化结构化档案；文字版直接解析，图片与扫描版 PDF 本地 OCR；哈希 / 手机号 / 邮箱去重 |
| 岗位需求 | 基本信息、JD 原文、AI 解析、必备 / 核心 / 加分 / 职责、业务方背景、用人偏好、内部备注、岗位知识资料 |
| 三步筛选 | 硬筛规则 DSL → 模型维度评分（附证据、代码加权）→ 质量 Rubric + 受约束画像标签 + 面试追问 |
| 审核与人才池 | 待审核 / 通过 / 淘汰 / 人才池；审核留痕并进入同步队列 |
| 模型配置 | 智谱、DeepSeek、OpenAI、通义千问、Kimi 预设；API Key 加密保存、一键测试连接 |
| 插件 | 飞书（官方 `lark-cli`）、Moka / 北森（官方远程 MCP + OAuth），按插件清单动态展示与执行 |
| AI 助手 | `/assistant`：类 ChatGPT 布局（左侧对话历史 + 新对话 + 重命名/删除，右侧消息区 + 顶部上下文仪表）；React Bits `PromptBar`（浅色主题 + 蓝色流动光效、模型 / 推理强度 / @来源 / 指令 / 语音）、`ContextMeter`、`ThoughtLine`；对话按用户持久化到数据库 |
| 个人中心 | 类 Codex 个人主页：头像上传 / 移除、显示名称、5 项工作台统计、精选岗位、按月筛选活动热力图、邮箱 / 密码 / 邀请码 / 退出 |
| 账号登录 | fastapi-users 15（SQLAlchemy 适配器）：管理员由 `.env` 初始化，Argon2id 密码哈希 + HttpOnly Cookie JWT；新账号必须凭邀请码注册；登录 / 注册 / 创建邀请码限流与请求体大小防护 |

## 技术栈

| 层 | 选型 |
| --- | --- |
| 后端 | FastAPI、SQLAlchemy 2、SQLite / Postgres、Pydantic v2、OpenAI 兼容 SDK、cryptography（Fernet） |
| 前端 | Vite 6、React 19、TypeScript strict、React Router（HashRouter）、GSAP |
| UI | Astryx `@astryxdesign/core` + 本地 Apple 主题；聊天输入/上下文/思考态使用 React Bits 组件（`PromptBar` / `ContextMeter` / `ThoughtLine`），以 Tailwind utilities-only 编译；`src/ui` 提供业务封装 |
| 测试 | 后端 pytest（43 passed）；前端 `typecheck` + `build` + 浏览器核对 |

## 快速开始

```bash
# 1. 后端
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp ../.env.example ../.env
.venv/bin/uvicorn app.main:app --reload --port 8000

# 2. 前端（Node >= 22.13）
cd frontend
npm install
npm run dev          # http://localhost:5173
```

- 默认由 `.env` 的 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 在首次启动时创建管理员；之后登录页支持邮箱密码登录，或管理员在「个人中心 → 邀请码」生成邀请码后供新成员注册。
- API Key 在「设置 → 模型配置」填写并测试连接；也可使用 `.env` 环境变量。
- 图片 / 扫描版 PDF 的 OCR 依赖本机 `tesseract` 与中文语言包（macOS：`brew install tesseract tesseract-lang`）。
- 飞书依赖本机 `lark-cli`；Moka / 北森通过浏览器 OAuth 授权。

## 界面

| 路由 | 页面 |
| --- | --- |
| `/` | 工作台：待审核、岗位与筛选入口 |
| `/candidates` | 候选人：待审核 / 全部 / 已通过 / 人才池 |
| `/assistant` | AI 助手：多轮对话、建议问题、停止生成与新对话 |
| `/profile` | 个人中心：头像上传、显示名称、统计、精选岗位、筛选活动热力图、账号安全 |
| `/settings` | 设置：筛选标准、人才池、模型配置、插件 |
| `/import` | 简历导入与解析结果 |
| `/runs` | 筛选任务与评估明细 |

## 核心流程

```text
导入简历 → 维护岗位需求 → 创建筛选任务
  → 硬筛 → 模型评分 / 质量 / 标签 / 追问 → 人工审核
  → SyncOutbox → 飞书多维表格 / Moka / 北森
```

## 安全约定

- `.env`、`backend/data/`、`*.db` 已忽略，不提交密钥、OAuth token 或候选人数据。
- API Key 与 OAuth token 使用 Fernet 加密保存（`0600`），接口只返回是否已配置。
- 飞书 token 由 `lark-cli` 系统钥匙串管理；内部备注不进入任何同步载荷。
- 上传限制单文件 10MB，粘贴正文上限 20 万字符。
- 登录使用 fastapi-users（`/api/auth/*`、`/api/users/me`）；密码由 pwdlib Argon2id 哈希，会话为 HttpOnly + SameSite=Lax Cookie JWT；除健康检查与登录接口外全部 API 需登录。
- 新账号注册必须提供有效邀请码（SHA-256 哈希存储、单次/多次/过期/撤销控制）；`/api/auth/register` 5 次/小时、登录 10 次/分钟、`/api/auth/setup` 3 次/分钟限流；非上传请求体上限 512KB。

## 文档

- [文档地图](docs/README.md)
- [架构与后端](docs/ARCHITECTURE.md)
- [设计系统与组件](docs/DESIGN_SYSTEM.md)
- [集成：飞书 / ATS / 模型](docs/INTEGRATIONS.md)
- [Prompt 模板](docs/PROMPTS.md)
- [开发与验证](docs/DEVELOPMENT.md)
- [AGENTS.md](AGENTS.md) · [CLAUDE.md](CLAUDE.md)

## 已知边界

- OCR 最多处理 10 页 PDF，识别质量取决于扫描清晰度。
- Moka / 北森字段受企业 MCP 工具 schema 与账号权限影响，未识别字段会被忽略。
- 真实外部服务（模型、飞书、Moka、北森）需要对应账号或 Key，仓库内只做 mock 测试。
- 单用户管理员账号（无多用户/角色权限）；公网部署请走 HTTPS，并设置随机 `AUTH_SECRET` 与 `AUTH_COOKIE_SECURE=true`。

## License

[MIT](LICENSE)
