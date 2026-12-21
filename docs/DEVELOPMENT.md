# 开发说明（配置驱动的简历初筛与标签系统）

## 架构总览

- `backend/`：FastAPI + SQLAlchemy + SQLite（可通过 `DATABASE_URL` 切换 Postgres）+ OpenAI SDK 兼容接口。
- `frontend/`：Next.js（App Router）+ React + TypeScript + Tailwind CSS + Arco Design（字节跳动设计体系）。
- `docs/`：开发说明、前端重构说明、参考项目与架构评审；旧 Next.js 前端与旧 Streamlit 根目录文件已清理。

## 本地启动

```bash
# 后端（首次需创建 .venv 并 pip install -r backend/requirements.txt）
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000

# 前端
cd frontend
npm run dev
# 默认访问 http://localhost:3000，API 地址默认 http://localhost:8000
# 可通过 NEXT_PUBLIC_API_BASE_URL 指定后端地址
```

## 测试与校验

```bash
cd backend && .venv/bin/python -m pytest
cd frontend && npm run lint && npm run build
```

## 已实现功能（按蓝图 Phase 1–7）

1. **简历导入（Phase 1）**
   - `POST /api/resumes/upload`（多文件 PDF 文字版 / TXT / DOCX，创建 `ImportJob` 后台任务并立即返回）、`GET /api/imports` 查询任务进度、`POST /api/resumes/paste`
   - 产出 Markdown 规范全文 + 带 evidence/confidence 的结构化 JSON（Pydantic 校验）
   - 去重：文件 SHA-256 → 归一化手机号 → 邮箱；同一候选人可挂多份简历版本
   - 图片/扫描版 PDF 明确拒绝并提示暂不支持 OCR
2. **版本化配置中心（Phase 2）**
   - `GET /api/config`、`PUT /api/config/draft`、`POST /api/config/publish`、`POST /api/config/rollback/{version_id}`
   - 草稿 → 发布版本（不可变）→ 筛选任务锁定 `config_snapshot` → 新任务热加载最新已发布版本；支持回滚、审计
   - 配置内容：硬筛规则 DSL、软筛维度权重、质量 rubric、标签 schema、LLM 配置、飞书字段映射、数据源开关
   - API Key 只从服务端环境变量读取，接口只返回是否已配置
3. **岗位需求与知识资料（Phase 3）**
   - `GET/POST/PUT /api/jobs`，`POST /api/jobs/parse-jd`（AI 解析 JD 自动填充）
   - 岗位含对外 JD、结构化 JD、业务背景、看人偏好、**内部潜规则（私密，仅作评分上下文，默认不进入导出与飞书同步）**
   - `POST/GET /api/jobs/{id}/knowledge`：知识资料版本化（按标题版本递增）
4. **三步筛选引擎（Phase 4）**
   - 硬筛规则 DSL：条件组 AND/OR、操作符 `eq/ne/in/not_in/gte/lte/gt/lt/contains/exists`，字段缺失 → `unverified`（待人工确认，不误杀）
   - 软筛：LLM 按配置维度给 1–5 分 + 原文 evidence + confidence，代码按权重计算 0–100
   - 质量分 rubric 与画像标签：与岗位无关；标签仅允许从启用的 schema 取值，未知值丢弃并记录
   - 面试追问：复用面试题生成逻辑（异常不阻塞评估）
   - 决策建议：`passed` / `talent_pool`（质量 ≥ 阈值且匹配 < 阈值）/ `rejected` / `needs_review`（硬筛缺失）
5. **筛选任务、审核队列与候选人视图（Phase 5）**
   - `POST /api/jobs/{id}/runs`（后台执行）、`GET /api/runs`、`GET /api/runs/{id}`
   - `GET /api/evaluations`、`POST /api/evaluations/{id}/review`（approve / reject / talent_pool）
   - `GET /api/candidates?view=passed|talent_pool|all&job_id=`、`GET /api/candidates/{id}`
   - 人工确认才进入人才池；审核动作留痕；`GET /api/dashboard` 统计
6. **飞书连接器（Phase 6，官方 lark-cli）**
   - `GET /api/feishu/status`、`POST /api/feishu/init`（`lark-cli config init --new`）、`POST /api/feishu/auth/start`（`lark-cli auth login --recommend --json`，后台保持进程完成授权）
   - `POST /api/feishu/bitable`：按 `field_mapping.feishu` 建列，调用 `lark-cli base +base-create` 创建「初筛通过跟进」与「人才池」两张数据表；已存在 Base 时复用
   - 审核通过 / 入池后按 `(evaluation_id, target_table)` 复用 `SyncOutbox`，调用 `lark-cli base +record-batch-create / +record-batch-update` 幂等 upsert；单条同步、失败最多重试 5 次
   - 数据源开关生效：关闭上传或飞书后对应接口拒绝/跳过
   - 凭据由 lark-cli 管理在系统钥匙串，本系统不保存飞书 token 明文
   - 使用前需安装 CLI：`npx @larksuite/cli@latest install`
7. **ATS 占位与连接器（Phase 7）**
   - `GET /api/connectors`：飞书可用；Moka / 北森 / 公司人才库返回 `available=false`，界面显示「未接入」，适配器骨架见 `app/services/connectors.py`

## 参考项目与 CDN 资源

见 [`REFERENCE_PROJECTS.md`](./REFERENCE_PROJECTS.md)。

## 验证记录（2026-12-20）

- 后端：`pytest` **31 passed**（含真实本地 HTTP OpenAI SDK 链路、重复审核 outbox 复用、配置校验、后台上传任务、快速退出 CLI 采集等测试）；uvicorn 实测健康检查/配置/看板/飞书状态返回 200。
- 前端：`npm run lint` 通过（0 错误 0 警告）；`npm run build` 通过（8 条页面路由 + icon）；改版后 dev server 首页返回 200 且包含新版 Hero 文案与「AI 初筛工作台」。
- 飞书真实操作：已用用户授权的 lark-cli 创建真实多维表格「AI 简历初筛」（`L3YObxYm6a6jXZsno9LcndJdnAf`，含「初筛通过跟进」`tblPXHAoPzlvlAjB` 与「人才池」`tblQd6YEUypZPg9Q` 两张空表）；测试记录完成创建 → 更新 → 删除验证，当前表为空。
- 评审修复：12 条评审意见已全部处理（重复同步、批量上传阻塞、飞书登录流程、配置校验、数据源开关、字段映射/建表一致、重试公平性、审核同步范围、测试库忽略、建表幂等、前端 loading 状态与共享组件重构）。
- 明确跳过（用户确认）：真实外部 LLM 调用（仓库无 `.env` / API key）；LLM 路径由本地 OpenAI 兼容 HTTP 集成测试与 mock 覆盖。
- 真实浏览器点选交互：Chrome DevTools 工具调用被用户中断/自动模式拦截，未完成真实浏览器点选；以构建、静态 HTML 标记检查与 HTTP 冒烟替代。

## 已知限制

- 扫描版 PDF / 图片简历不支持 OCR。
- Moka / 北森 / 外部人才库首期仅占位，未实现真实 OAuth/接口。
- 飞书 CLI 建表/写入/更新/删除已在本机真实 `lark-cli 1.0.94` 验证；重新授权登录仍需在浏览器完成弹窗同意。字段映射变更后需同步调整已有表列名或重新建表。
- 未做账号系统（个人工具定位）；若部署到公网，请使用平台访问控制或反向代理保护。
- 部署（Vercel + 云服务器 / Docker）按约定暂缓，架构已保持可拆分。
