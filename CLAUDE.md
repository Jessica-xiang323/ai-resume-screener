# CLAUDE.md

先读并遵守 [AGENTS.md](AGENTS.md)（仓库唯一通用规则源）；修改 `frontend/` 时同时读 [frontend/AGENTS.md](frontend/AGENTS.md)（Astryx 组件指南）。本文件只补充 Claude Code 必要上下文。

## 快速事实

- 产品：个人 HR 的 AI 简历初筛工作台（配置驱动硬筛 / 软筛 / 质量 / 标签 / 审核 / 飞书与 ATS 同步）。
- 后端：FastAPI + SQLAlchemy 2 + SQLite/Postgres，入口 `backend/app/main.py`。
- 前端：Vite 6 + React 19 + TS strict + Astryx + 本地 Apple 主题（`src/themes/apple`）+ HashRouter。
- 入口路由：`/` 工作台、`/candidates` 候选人、`/assistant` AI 助手、`/settings` 设置；个人页 `/profile`；上下文路由 `/import`、`/runs`；`/jobs`→`/`，`/review`→`/candidates?view=review`。
- 登录：管理员由 `.env` 的 `ADMIN_EMAIL`/`ADMIN_PASSWORD` 首次启动创建；登录页支持邮箱密码登录与邀请码注册；个人中心（`/profile`）支持头像上传、显示名称、统计/精选岗位/筛选活动热力图、改邮箱/密码、邀请码管理（超管）与退出。
- 插件：`backend/app/plugins/{feishu,moka,beisen}/`，通过 `/api/plugins` 暴露；模型预设见 `frontend/src/lib/providers.ts`。

## 命令

```bash
cd backend && .venv/bin/pytest -q          # 46 passed
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000
cd frontend && npm run typecheck && npm run build
cd frontend && npm run dev
cd frontend && npx astryx theme build src/themes/apple/appleTheme.ts
```

做完改动先跑受影响测试与构建，再汇报结果；不要只做静态检查。

## 产品与安全红线

1. **不暴露内部概念**：设置页不出现版本 / 草稿 / 发布 / 回滚 / 审计 / 硬筛 DSL / 权重编辑 / 字段映射。保存设置 = `PUT /config/draft` + `POST /config/publish`。
2. **API Key / OAuth token 不回显、不明文落盘**：`app/core/credentials.py`（Fernet，`backend/data/llm_credentials.json` 0600）；接口只返回布尔 / 连接状态；不打印日志。
3. **飞书 token 由 lark-cli 钥匙串管理**；不自行持久化。新能力走 `backend/app/plugins/feishu/` 与 `/api/plugins`，保留旧 `/api/feishu/*` 兼容。
4. **Moka / 北森走官方 MCP OAuth + 同步**：令牌加密保存、不返回明文；`sync` 按 `source + external_id` 幂等。
5. **Prompt 集中在 `backend/app/prompts/`**：改模板同步 `docs/guides/prompts.md`。
6. **简历导入默认不用 AI**：本地规则解析；图片 / 扫描版 PDF 用本地 tesseract OCR；仅显式传 `chat_fn` 才调用模型。
7. **内部备注不进入同步 payload**。
8. **UI 统一使用 Astryx**：业务控件走 `src/ui`；登录门、个人中心、AI 助手使用 Astryx 组件；仅 `src/components/react-bits/` 的 PromptBar / ContextMeter / ThoughtLine 可使用 Tailwind utilities，不要在其他页面混用或新增其他 UI 库。
9. **样式只有两份**：`frontend/src/styles/app.css` 与 `workspace.css`；主题 token 改 `src/themes/apple/appleTheme.ts` 并重建。
10. **下拉浮层不要改回 absolute**；`Select` 基于 Astryx Selector / MultiSelector。
11. **登录与注册真实可用**：基于 `fastapi-users` 15；全部业务 API 需登录；新账号必须凭邀请码注册；保留登录/注册限流与请求体大小防护；不得开放无邀请码注册或用假登录绕过。前端 `apiRequest` 需携带 Cookie。
12. **不要提交** `.env`、`backend/data/`、`*.db`、凭据、候选人数据、缓存。

## 设计基线（Apple HIG × Linear + Astryx）

- 画布 `#f5f5f7`；白色卡片 `#fff`、1px `#e5e5ea` 边框、12px 圆角；系统蓝 `#0071e3`。
- 控件 28 / 34 / 38px 高（sm/md/lg）、8px 圆角；输入框 36px；焦点蓝色 ring。
- 顶栏：半透明毛玻璃 + 1px 底边；品牌左、分段图标页签居中、⌘K 搜索右。
- 以整行 / 整卡点击为主，避免按钮堆叠；loading / 空 / 错误 / 重试状态齐全。

## 当前实现注意点

- Astryx 接入：`src/main.tsx` 引入 `reset.css`、`astryx.css` 并用 `Theme` 包裹；`src/astryx-themes.ts` 由 CLI 生成；`src/ui/*` 为 Button / TextField / TextArea / Select / Switch / Tag / SegmentedControl / NumberField / Table / toast。
- 岗位与业务方需求在 `JobEditorDrawer.tsx`：结构化字段存 `JobRequirement.structured_json`，未知 keys 用 `otherStructured` 保留。
- 设置页 `SettingsPage.tsx`：筛选标准、人才池、模型厂商卡片、API Key 输入 / 保存 / 清除 / 测试连接、插件卡片。
- 后端 `GET /api/config` 返回 `llm.provider`、`llm.api_keys`、`api_key_configured`。
- 测试：后端 pytest 46 passed；前端无单测框架，至少 `typecheck` + `build`，涉及界面时浏览器核对。
- 文档：见 [docs/README.md](docs/README.md)。

## 修改流程

1. 先读相关服务 / 页面与调用方（Grep 所有调用点）。
2. 小步修改；共享行为在共享函数修；删除无用代码与死 CSS。
3. 后端改 API 时同步 `frontend/src/lib/api.ts` 类型与页面交互。
4. 补测试：安全、数据写入、解析、状态分支、输入边界必须有具体用例。
5. 更新受影响文档（README / docs / AGENTS / CLAUDE / ui README）。
6. 最终汇报包含：改了什么、验证命令与结果（如实说明失败或未测项）、未验证风险。
