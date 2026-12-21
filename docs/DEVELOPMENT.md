# 开发说明（配置驱动的简历初筛与标签系统）

## 架构总览

- `backend/`：FastAPI + SQLAlchemy + SQLite（可通过 `DATABASE_URL` 切换 Postgres）+ OpenAI SDK 兼容接口。
- `frontend/`：Vite 6 + React 19 + TypeScript + 自研 Apple HIG 组件 + HashRouter + GSAP；顶部 3 个主入口（工作台 / 候选人 / 设置），全部接入真实后端 API，详见 [`FRONTEND_REDESIGN.md`](./FRONTEND_REDESIGN.md)。
- `docs/`：开发说明与前端设计说明；旧 Next.js / Semi / Streamlit / mock 代码与过期文档已清理。

## 本地启动

```bash
# 后端（首次需创建 .venv 并 pip install -r backend/requirements.txt）
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000

# 前端
cd frontend
npm install
npm run dev
# 访问 http://localhost:5173，API 地址默认 http://localhost:8000
# 后端不在 8000 端口时：VITE_API_BASE_URL=http://localhost:8001 npm run dev
# 后端已允许 localhost / 127.0.0.1 任意端口的本地开发 CORS
```

## 测试与校验

```bash
cd backend && .venv/bin/python -m pytest
cd frontend && npm run typecheck && npm run build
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
   - `GET /api/connectors`：飞书可用；Moka / 北森 / 公司人才库返回 `available=false`，适配器骨架见 `app/services/connectors.py`；`GET /api/plugins` 为插件化后的飞书入口

## 界面与插件重做（2026-12-22，Apple HIG × Linear）

- 视觉改回 Apple HIG × Linear：`#f5f5f7` 画布、全宽毛玻璃顶栏、白色 1px 描边卡片、系统蓝按钮、8px 控件圆角、统一 28/34/38px 按钮高度与 4pt 间距；移除彩色环境壁纸、悬浮大胶囊与玻璃卡片。
- `Select` 改为 Portal + fixed 定位，修复下拉菜单被后续卡片遮挡/裁剪的问题。
- 飞书打包为插件：`backend/app/plugins/feishu/plugin.json` 声明名称/版本/官方 CDN 图标/动作，`plugin.py` 提供状态与动作；通用注册表 + `GET /api/plugins` + `POST /api/plugins/{id}/actions/{action}`；新增插件 API 测试。
- 模型配置改为云端厂商预设选择（智谱/DeepSeek/OpenAI/通义千问/Kimi），厂商图标来自 jsDelivr `@lobehub/icons-static-svg@1.107.0` CDN，模型使用下拉选择；后端按厂商解析 `ZHIPU_API_KEY` / `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `DASHSCOPE_API_KEY` / `MOONSHOT_API_KEY`，并返回各厂商 Key 配置状态。
- 设置页支持直接填写/清除 API Key 并「测试连接」：后端新增 `PUT /api/llm/key`、`DELETE /api/llm/key/{provider}`、`POST /api/llm/test`；Key 使用 Fernet（`cryptography`）加密保存到 `backend/data/llm_credentials.json`（密钥与凭据文件权限 0600，已在 `.gitignore` 忽略），接口不回显明文。
- 验证：前端 `npm run typecheck`、`npm run build` 通过；后端 `pytest` 34 passed（含加密 Key 保存/隐藏/清除/测试连接、飞书插件同步动作用例）。
- 插件列表补充 Moka、北森插件清单（官方 CDN 图标，状态「需企业授权」，不执行真实同步）；岗位编辑表单补齐招聘人数、紧急程度、必备/职责/核心/加分项结构化字段与业务方背景/用人偏好/内部备注。
- 文档体系升级：新增 `docs/FEISHU_PLUGIN.md`、`docs/MODEL_PROVIDERS.md`、`AGENTS.md`、`CLAUDE.md`，README 重写为完整产品与开发索引。

## 界面重做（2026-12-21，Apple 27 Golden Gate Liquid Glass）

- 查阅 Apple 27（iOS 27 / macOS 27 Golden Gate）Liquid Glass 调整：更强扩散、深色边缘与更亮镜面高光、统一圆角、工具栏清晰度；界面按“功能层玻璃 + 内容层标准材质”实现。
- Apple 27 样式整合进 `src/styles/app.css`（token 与组件）和 `workspace.css`（环境壁纸、悬浮玻璃外壳、页面与抽屉），移除重复覆盖层 `glass.css`；支持减少动态与降低透明度降级。
- 重绘自研图标为 SF Symbols 风格统一线性图标（1.7 描边），顶部页签加入图标且激活为系统蓝；Logo 使用玻璃 App Icon 容器并用于工作台 Hero。
- 移除隐藏的组件规范页路由；设置页补回飞书品牌图标与模型配置（提供方/模型/接口地址/API Key 状态），并优化 Logo 资源体积、连接器接口字段、导航可访问性与文档。
- 清理合并后仅保留两份样式文件，删除旧页面死 CSS；`npm run typecheck`、`npm run build` 与后端 `pytest` 通过。

## 界面重做（2026-12-21，去除版本概念与高级配置）

- 布局改为顶部 3 个入口：工作台 / 候选人 / 设置；移除侧栏与顶栏状态/通知/用户区，内容居中 1120px。
- 岗位并入工作台：工作台直接展示岗位卡片，点击编辑、「开始筛选」创建任务；`/jobs` 重定向到 `/`；删除独立 `JobsPage`，抽出 `JobEditorDrawer`。
- 设置页只保留：筛选标准（匹配通过分、学历要求）、人才池最低质量分、飞书同步。移除软筛权重、Rubric、硬筛 DSL、标签编辑、模型/字段映射/数据源开关、连接器列表与全部版本/草稿/发布/回滚/审计界面；删除对应旧设置组件。
- 设置保存合并为右上角一个「保存设置」按钮（内部自动 draft → publish，不向用户展示版本）。
- 页面不再显示任何版本号（任务配置版本、简历解析器版本、岗位资料版本等标签均移除）。
- 候选人列表列精简为：候选人 / 匹配分 / 画像标签 / 状态；岗位筛选仅在存在多个岗位时显示。
- 验证：`npm run typecheck`、`npm run build` 通过（69 modules，JS 441KB / gzip 145KB）；后端 `pytest` 31 passed；浏览器确认工作台、候选人、设置新版界面正常。
- 界面按 Apple 27 Golden Gate 的 Refined Liquid Glass 重做（详见上一节），替换此前的暖纸风格。

## 界面收敛（2026-12-21，简化复杂交互）

- 侧栏从 7 项收敛为 4 个主入口：工作台 / 候选人 / 岗位 / 设置；移除侧栏新建按钮、顶栏状态/通知/用户信息，只保留 ⌘K 搜索。
- 审核队列合并进候选人的「待审核」视图（后端 `GET /api/candidates?view=review`），`/review` 重定向到 `#/candidates?view=review`；审核操作统一在候选人抽屉内完成。
- 工作台待审核列表改为整行点击，移除每行 3 个按钮；页面只保留一个「导入简历」主按钮。
- 岗位列表移除刷新和行内编辑按钮（点击行即编辑），每行只保留「开始筛选」。
- 导入页上传/粘贴改为 SegmentedControl 二选一；空导入任务列表不显示。
- 设置页 8 个分类合并为 5 个（筛选规则 / 标签体系 / 模型与数据 / 飞书同步 / 版本历史），移除版本说明输入、放弃修改按钮与多余状态徽章，底部只保留「保存草稿 / 保存并发布」。
- 删除 `ReviewPage.tsx`；⌘K 命令面板精简为 6 项常用入口。
- 验证：`npm run typecheck`、`npm run build` 通过；后端 `pytest` 31 passed（新增 `view=review` 断言）。

## 验证记录（2026-12-21，完整产品前端接入）

- 前端：`npm run typecheck` 通过；`npm run build` 通过（CSS 41.46 kB / gzip 8.02 kB，JS 485.86 kB / gzip 156.31 kB）。
- 已接入真实 API 的页面：工作台、简历导入、岗位需求、筛选任务、候选人、审核队列、设置、组件规范；导航与 ⌘K 命令面板均指向真实路由。
- 临时 SQLite（`/tmp/ai-resume-ui/test.db`）+ 临时后端 8001 + Vite 5174 真实浏览器验证：
  - 8 个页面均正常渲染，无运行时错误；候选人详情抽屉展示评分/标签/硬筛/匹配维度/质量维度/面试追问/简历原文。
  - 审核队列执行“加入人才池”成功：评估状态变为 `talent_pool`、生成 SyncOutbox 记录、队列自动清空并展示同步摘要。
  - 设置页将 `match_threshold` 60 改为 61：保存草稿生成 v4 草稿；点击“保存并发布”后 published 更新为 v4（61），草稿清空；此前 temp DB 上也验证了 draft → publish → rollback。
  - 临时环境未配置飞书连接器时，同步队列正确显示 pending 与中文错误提示；真实 dev DB 的飞书连接状态、多维表格 meta 与连接器列表均正常返回。
- 飞书真实连接（沿用 2026-12-20 验证）：`lark-cli 1.0.94` 已安装并登录，Bitable「AI 简历初筛」`L3YObxYm6a6jXZsno9LcndJdnAf`，两张目标表 `tblPXHAoPzlvlAjB` / `tblQd6YEUypZPg9Q`。
- 未执行真实外部 LLM 调用（仓库仍无 `.env` key）；粘贴/上传解析在无 key 时返回清晰错误，UI toast/失败状态可见。

## 历史验证记录（2026-12-20）

- 后端：`pytest` **31 passed**（含真实本地 HTTP OpenAI SDK 链路、重复审核 outbox 复用、配置校验、后台上传任务、快速退出 CLI 采集等测试）；uvicorn 实测健康检查/配置/看板/飞书状态返回 200。
- 前端：`npm run lint` 通过（0 错误 0 警告）；`npm run build` 通过（8 条页面路由 + icon）；改版后 dev server 首页返回 200 且包含新版 Hero 文案与「AI 初筛工作台」。
- 飞书真实操作：已用用户授权的 lark-cli 创建真实多维表格「AI 简历初筛」（`L3YObxYm6a6jXZsno9LcndJdnAf`，含「初筛通过跟进」`tblPXHAoPzlvlAjB` 与「人才池」`tblQd6YEUypZPg9Q` 两张空表）；测试记录完成创建 → 更新 → 删除验证，当前表为空。
- 评审修复：12 条评审意见已全部处理（重复同步、批量上传阻塞、飞书登录流程、配置校验、数据源开关、字段映射/建表一致、重试公平性、审核同步范围、测试库忽略、建表幂等、前端 loading 状态与共享组件重构）。
- 明确跳过（用户确认）：真实外部 LLM 调用（仓库无 `.env` / API key）；LLM 路径由本地 OpenAI 兼容 HTTP 集成测试与 mock 覆盖。
- 真实浏览器点选交互：Chrome DevTools 工具调用被用户中断/自动模式拦截，未完成真实浏览器点选；以构建、静态 HTML 标记检查与 HTTP 冒烟替代。

## 已知限制

- 扫描版 PDF / 图片简历不支持 OCR。
- Moka / 北森已接入官方远程 MCP OAuth + 职位/候选人同步（动态 tools/list + tools/call，source + external_id 幂等）；字段映射按常见别名，受企业开通工具 schema 影响。外部人才库仅占位。
- 简历导入改为本地离线规则解析（无需 AI / API Key）；AI 仅用于 JD 解析、筛选评分、标签与面试追问。
- Prompt 统一迁移到 `backend/app/prompts/*.md`，详见 `docs/PROMPTS.md`。
- 飞书 CLI 建表/写入/更新/删除已在本机真实 `lark-cli 1.0.94` 验证；重新授权登录仍需在浏览器完成弹窗同意。字段映射变更后需同步调整已有表列名或重新建表。
- 未做账号系统（个人工具定位）；若部署到公网，请使用平台访问控制或反向代理保护。
- 部署（Vercel + 云服务器 / Docker）按约定暂缓，架构已保持可拆分。
