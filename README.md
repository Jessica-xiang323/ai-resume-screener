# AI 简历初筛工作台（ai-resume-screener）

配置驱动的简历初筛与画像标签系统：以「硬筛规则 → 证据化软筛 → 质量分与画像标签 → 人工审核 / 人才池 → 飞书同步」为主线，面向个人 HR 的日常筛选工作台。

## 核心能力

- **简历导入**：PDF（文字版）/ TXT / DOCX → Markdown 规范全文 + 带 `evidence` / `confidence` 的结构化 JSON；后台任务解析、文件哈希与手机号/邮箱去重
- **版本化配置中心**：硬筛规则、软筛权重、质量 rubric、标签 schema、LLM 配置、字段映射、数据源开关；草稿 → 发布 → 任务快照 → 热加载 → 回滚与审计
- **岗位需求与业务方需求**：岗位名称/部门/城市/招聘人数/紧急程度；JD 原文 + AI 解析并回填必备要求、核心职责、核心要求、加分项；业务方背景、用人偏好、内部备注（仅作评分上下文，不进入导出/同步）；岗位知识资料
- **三步筛选**：硬筛规则 DSL（缺失字段转待人工确认，不误杀）→ LLM 维度评分（附证据）+ 代码加权 0–100 → 岗位无关质量分与 schema 约束画像标签 + 面试追问
- **审核与人才池**：AI 只给建议；通过 / 淘汰 / 加入人才池必须人工确认，审核动作留痕
- **飞书插件**：打包为可安装插件（`backend/app/plugins/feishu/plugin.json` + 运行时模块，`GET /api/plugins`）；官方 `lark-cli` 弹窗授权、自动创建多维表格（初筛通过跟进 / 人才池）、审核确认后幂等同步；界面使用官方 CDN 图标 `https://www.feishu.cn/favicon.ico`
- **ATS 插件占位**：Moka / 北森已打包为插件清单（官方 CDN 图标 + 状态提示），但真实同步仍需企业开放平台授权与接口凭证，目前不可执行同步
- **完整前端工作台**：Apple HIG × Linear 风格（系统字体、`#f5f5f7` 画布、白色 1px 描边卡片、SF Symbols 风格自研图标、系统蓝主按钮、克制密度与清晰焦点态），顶部 3 个入口（工作台 / 候选人 / 设置）；岗位并入工作台，审核合并为候选人的「待审核」视图；设置含筛选标准、云端模型厂商预设（智谱/DeepSeek/OpenAI/通义千问/Kimi + CDN 厂商图标与模型下拉）、加密 API Key 输入与一键连接测试、飞书插件

## 目录结构

```text
├── backend/          # FastAPI + SQLAlchemy + OpenAI SDK 兼容接口
├── frontend/         # Vite + React 19 + 自研 Apple HIG 组件 + HashRouter + 后端 API 客户端
├── docs/             # 开发说明与前端设计说明
├── .env.example      # 环境变量模板
└── LICENSE
```

## 快速开始

```bash
# 后端
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp ../.env.example ../.env   # 填入 ZHIPU_API_KEY 等
.venv/bin/uvicorn app.main:app --reload --port 8000

# 前端
cd frontend
npm install
npm run dev                  # http://localhost:5173，默认访问 http://localhost:8000
# 后端不在 8000 端口时：VITE_API_BASE_URL=http://localhost:8001 npm run dev
npm run build                # 输出 dist/，可部署 GitHub Pages
```

- 后端测试：`cd backend && .venv/bin/python -m pytest`
- 前端类型检查：`cd frontend && npm run typecheck`
- 本地开发 CORS：后端允许 `settings.cors_origins` 与任意 `localhost / 127.0.0.1` 端口。

## 文档

- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — 架构、API、功能映射、验证记录与已知限制
- [`docs/FRONTEND_REDESIGN.md`](docs/FRONTEND_REDESIGN.md) — Apple HIG × Linear 界面、插件与 API 接入说明

## 数据说明

- 所有示例简历（`backend/tests/fixtures/`）与岗位描述均为 AI 生成的虚构数据，不含真实个人信息。
- `.env`、`*.db`、运行时简历数据与本地工具缓存均已在 `.gitignore` 中忽略；请勿提交真实密钥或候选人资料。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
