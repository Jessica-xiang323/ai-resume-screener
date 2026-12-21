# 开发指南

## 技术栈

- **后端**：FastAPI、SQLAlchemy 2、SQLite / Postgres、Pydantic v2、OpenAI 兼容 SDK、cryptography（Fernet）。
- **前端**：Vite 6、React 19、TypeScript strict、react-router-dom（HashRouter）、GSAP；自研 UI 组件。
- **测试**：pytest（36 passed）；前端以 `typecheck` + `build` 验证。

## 架构

```text
backend/app/
├── api/routes.py        REST API
├── core/config.py       环境配置、模型厂商 Key 解析
├── core/credentials.py  Fernet 加密凭据
├── plugins/             插件注册表 + feishu / moka / beisen
├── prompts/             Prompt 模板（Markdown）
├── services/
│   ├── resumes.py       文件提取、本地解析、入库去重
│   ├── screening.py     硬筛 / 软筛 / 质量 / 标签 / 审核
│   ├── matcher.py       JD 解析、旧版匹配
│   ├── interviewer.py   面试追问
│   ├── config_store.py  版本化配置
│   ├── mcp_oauth.py     MCP OAuth + tools
│   ├── mcp_sync.py      ATS 职位 / 候选人同步
│   └── llm.py           OpenAI 兼容客户端与重试
└── models.py            ORM 模型
```

## 核心流程

1. **导入**：`POST /api/resumes/upload` / `paste` → 后台任务 → 本地规则解析 → `Candidate` + `ResumeDocument`。
2. **岗位**：`/api/jobs` 保存结构化要求与业务方需求；`/api/jobs/parse-jd` 用模型解析 JD。
3. **筛选**：`/api/jobs/{id}/runs` 创建任务 → 后台评估 → `Evaluation`。
4. **审核**：`/api/evaluations/{id}/review` 写入审核状态，通过 / 入池加入 `SyncOutbox`。
5. **同步**：飞书插件消费 outbox；Moka / 北森插件通过 MCP 拉取职位与候选人。

## 配置

- `ConfigVersion` 保存配置版本；设置页「保存设置」= draft → publish，界面不暴露版本概念。
- 筛选任务锁定配置快照。

## 测试与校验

```bash
cd backend && .venv/bin/pytest -q
cd frontend && npm run typecheck && npm run build
```

覆盖重点：本地简历解析与去重、硬筛 DSL、加权评分、配置校验、审核与 outbox 幂等、飞书插件同步、加密 API Key、MCP OAuth 与同步、上传后台任务。

## 限制

- 图片 / 扫描版 PDF 不支持 OCR。
- 外部人才库未接入。
- 高级配置（权重、Rubric、标签维度、字段映射）保持后端默认值，界面不展示。
