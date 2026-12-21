# AI 简历初筛工作台（ai-resume-screener）

配置驱动的简历初筛与画像标签系统：以「硬筛规则 → 证据化软筛 → 质量分与画像标签 → 人工审核 / 人才池 → 飞书同步」为主线，面向个人 HR 的日常筛选工作台。

## 核心能力

- **简历导入**：PDF（文字版）/ TXT / DOCX → Markdown 规范全文 + 带 `evidence` / `confidence` 的结构化 JSON；后台任务解析、文件哈希与手机号/邮箱去重
- **版本化配置中心**：硬筛规则、软筛权重、质量 rubric、标签 schema、LLM 配置、字段映射、数据源开关；草稿 → 发布 → 任务快照 → 热加载 → 回滚与审计
- **岗位需求与知识资料**：JD 结构化表单、AI 解析填充、业务背景、看人偏好、内部私密笔记（仅作评分上下文，不进入导出/同步）、知识资料版本化
- **三步筛选**：硬筛规则 DSL（缺失字段转待人工确认，不误杀）→ LLM 维度评分（附证据）+ 代码加权 0–100 → 岗位无关质量分与 schema 约束画像标签 + 面试追问
- **审核与人才池**：AI 只给建议；通过 / 淘汰 / 加入人才池必须人工确认，审核动作留痕
- **飞书连接器**：官方 `lark-cli` 弹窗授权、自动创建多维表格（初筛通过跟进 / 人才池）、审核确认后幂等同步
- **ATS 占位**：Moka / 北森 / 公司人才库仅预留适配器骨架与界面占位
- **完整前端工作台**：DeepTutor × Apple HIG × Linear 暖纸编辑感界面（衬线标题、居中 Hero、墨黑主按钮），自研组件；顶部 3 个入口（工作台 / 候选人 / 设置）；岗位并入工作台，审核合并为候选人的「待审核」视图；设置只保留筛选分数、学历要求与飞书同步，不暴露版本/草稿/发布/DSL 等内部概念

## 目录结构

```text
├── backend/          # FastAPI + SQLAlchemy + OpenAI SDK 兼容接口
├── frontend/         # Vite + React 19 + 自研 Apple HIG 组件 + HashRouter + 后端 API 客户端
├── docs/             # 开发说明、前端重构说明、参考项目与架构评审
├── logo.png          # 品牌 Logo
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
- [`docs/FRONTEND_REDESIGN.md`](docs/FRONTEND_REDESIGN.md) — 前端设计、路由、API 接入与配置校验说明
- [`docs/REFERENCE_PROJECTS.md`](docs/REFERENCE_PROJECTS.md) — 已核实参考项目与 CDN 图标资源
- [`docs/VTABLE_EVALUATION.md`](docs/VTABLE_EVALUATION.md) — 候选人表格性能方案评估
- [`docs/ARCHITECTURE_REVIEW.md`](docs/ARCHITECTURE_REVIEW.md) — 后端工作流类型与有向图编排评审

## 数据说明

- 所有示例简历（`backend/tests/fixtures/`）与岗位描述均为 AI 生成的虚构数据，不含真实个人信息。
- `.env`、`*.db`、运行时简历数据与本地工具缓存均已在 `.gitignore` 中忽略；请勿提交真实密钥或候选人资料。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
