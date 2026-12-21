# CLAUDE.md

Claude Code 在本仓库工作的项目说明。完整开发指南见 `AGENTS.md`；本文件补充 Claude 的工作方式与不可违反的产品约定。

## 快速事实

- 产品：个人 HR 的 AI 简历初筛工作台（配置驱动硬筛/软筛/质量/标签/审核/飞书同步）。
- 后端：FastAPI + SQLAlchemy 2 + SQLite/Postgres，入口 `backend/app/main.py`。
- 前端：Vite 6 + React 19 + TS strict + 自研 Apple HIG × Linear UI（无第三方 UI 库）+ HashRouter。
- 入口路由：`/` 工作台、`/candidates` 候选人、`/settings` 设置；上下文路由 `/import`、`/runs`；`/jobs`→`/`，`/review`→`/candidates?view=review`。
- 飞书：`backend/app/plugins/feishu/` 插件（官方 lark-cli）；Moka/北森：`backend/app/plugins/{moka,beisen}/` + `app/services/mcp_oauth.py`（官方远程 MCP + OAuth）。
- 模型配置：5 个云端厂商预设（智谱/DeepSeek/OpenAI/通义千问/Kimi），前端 `src/lib/providers.ts` + CDN 图标；API Key 支持设置页加密保存。

## 命令

```bash
# 后端
cd backend && .venv/bin/pytest -q
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

# 前端
cd frontend && npm run typecheck && npm run build
cd frontend && npm run dev

# 依赖
cd backend && .venv/bin/pip install -r requirements.txt
cd frontend && npm install
```

做完改动先跑受影响测试与构建，再汇报结果；不要只做静态检查。

## 产品与安全红线

1. **不暴露内部概念**：设置页不出现版本/草稿/发布/回滚/审计/硬筛 DSL/权重编辑/字段映射。保存设置 = 内部 `PUT /config/draft` + `POST /config/publish` 一次完成。
2. **API Key 不回显、不明文落盘**：使用 `app/core/credentials.py`（Fernet，`backend/data/llm_credentials.json` 0600）；接口只返回 `api_keys: { provider: bool }`。不要打印或写入日志。
3. **飞书 token 由 lark-cli 钥匙串管理**；不得自行持久化 token。飞书新增能力走 `backend/app/plugins/feishu/` 插件与 `/api/plugins`，保持旧 `/api/feishu/*` 兼容。
4. **Moka/北森走官方 MCP OAuth + 同步**：令牌加密保存、不返回明文；`sync` 按 `source + external_id` 幂等导入职位与候选人，实际字段受企业 MCP 工具 schema 影响。
5. **Prompt 集中在 `backend/app/prompts/`**：`jd_parse` / `dimension_eval` / `tags_eval` / `interview_questions` 等模板；改 prompt 改 md 文件并同步 `docs/PROMPTS.md`。
6. **简历导入不需要 AI**：默认本地规则解析；只有 JD 解析、筛选评分、标签、追问与测试连接调用模型。
5. **内部备注不进入同步 payload**。
6. **不引入第三方 UI 框架/图标库/状态库/表单库**；运行时依赖保持 5 个。
7. **样式只有两份**：`frontend/src/styles/app.css`（token + UI 组件）与 `workspace.css`（外壳/页面/抽屉）。改样式前先搜索是否已有类，不要堆叠覆盖层或留死 CSS。
8. **下拉菜单不要改回 absolute**：`src/ui/Select.tsx` 使用 Portal + fixed 定位。
9. **不要提交** `.env`、`backend/data/`、`*.db`、测试凭据、候选人数据、缓存。

## 设计基线（Apple HIG × Linear）

- 画布 `#f5f5f7`；白色卡片 `#fff`、1px `#e5e5ea` 边框、12px 圆角、极浅阴影；系统蓝 `#0071e3`。
- 顶栏：白色半透明毛玻璃 + 1px 底边；品牌左、Apple 分段式图标页签居中、⌘K 搜索右。
- 按钮：28/34/38px 高（sm/md/lg）、8px 圆角；主按钮系统蓝，禁用为中性灰；次按钮白底描边；文字按钮系统蓝。
- 输入框 36px/8px 圆角/`#d2d2d7` 边框；焦点蓝色 3px ring。
- 不要重新引入彩色渐变壁纸、玻璃卡片堆叠、衬线标题或夸张 Hero。
- 页面以点击整行/整卡交互为主，避免按钮堆叠；所有 loading/空/错误/重试状态齐全。

## 当前实现注意点

- 岗位与业务方需求在 `JobEditorDrawer.tsx`：基本信息（含招聘人数、紧急程度）、JD 原文 + AI 解析回填必备/核心/加分、核心职责、业务方背景/用人偏好/内部备注、岗位知识资料。结构化字段存入 `JobRequirement.structured_json`，且不要丢失未知 keys（`otherStructured` 保留）。
- 设置页 `SettingsPage.tsx`：筛选标准（分数 + 学历）、人才池最低质量分、模型厂商卡片 + 模型下拉 + API Key 密码输入/保存/清除/测试连接、插件列表（Feishu/Moka/北森）。
- 后端 `GET /api/config` 返回 `llm.provider`、`llm.api_keys`、`api_key_configured`。
- 插件 `build_state` 必须返回前端 `PluginInfo` 需要的字段；`plugin.json` 的 `actions` 是动作白名单。
- 测试：后端 `pytest`（当前 34 passed）；前端无单测框架，至少 `typecheck` + `build`，涉及界面时用浏览器核对。

## 修改流程建议

1. 先读相关服务/页面与调用方（Grep 所有调用点）。
2. 小步修改；共享行为在共享函数修复；优先删除无用代码。
3. 后端改 API 时同步 `frontend/src/lib/api.ts` 类型与设置页/抽屉交互。
4. 加测试：安全、数据写入、解析、状态分支必须有具体用例。
5. 更新受影响文档（README / docs / AGENTS / CLAUDE）。
6. 最终汇报包含：改了什么、验证命令与结果（如实说明失败或未测项）、未验证风险。
