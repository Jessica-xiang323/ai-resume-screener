---
kind: guide
id: guides:development
status: current
owner: engineering
verified_by: [backend/tests, frontend/package.json]
---

# 开发与验证

## 环境

| 工具 | 版本 / 要求 |
| --- | --- |
| Python | 3.12+（当前 venv 3.14） |
| Node.js | ≥ 22.13（Astryx CLI 要求） |
| 可选：OCR | `tesseract` + `chi_sim` / `eng` 语言包（macOS：`brew install tesseract tesseract-lang`） |
| 可选：飞书 | 官方 `lark-cli` |
| 可选：管理员种子 | `.env` 中 `ADMIN_EMAIL` / `ADMIN_PASSWORD`（首次启动创建，不重置已有密码） |

## 命令

```bash
# 后端
cd backend
.venv/bin/pip install -r requirements.txt
.venv/bin/pytest -q                                     # 46 passed
.venv/bin/uvicorn app.main:app --reload --port 8000

# 前端
cd frontend
npm install
npm run typecheck
npm run build
npm run dev

# Astryx 主题与检查
cd frontend && npx astryx theme build src/themes/apple/appleTheme.ts
cd frontend && npx astryx doctor --built dist

# 文档校验
cd backend && .venv/bin/pytest tests/test_docs.py -q
```

## 验证清单

最近一次验证记录：

- 后端 `pytest -q`：**46 passed**（含 OCR、fastapi-users 登录/资料/退出、邀请码注册/撤销/越权、限流与请求体大小、AI 助手对话会话持久化与 token 用量、助手命令展开、个人资料显示名/头像/活动统计、文档链接与组件文档完整性）。
- 前端 `npm run typecheck`、`npm run build`：通过；`astryx doctor --built dist`：通过。
- 接口巡检：22 项实时检查全部通过（登录、仪表盘、配置、插件、邀请码、助手会话、活动、显示名称、头像、注册与越权）。
- 浏览器核对：登录/注册门、工作台、候选人、导入、筛选任务、设置、AI 助手（会话新建/刷新恢复/重命名/删除/折叠/模型/推理强度/@来源/斜杠指令/ContextMeter/ThoughtLine）、个人中心（头像上传/显示名称/邀请码生成撤销/统计/精选岗位/活动热力图）。
- 本地模拟模型验证了助手完整链路；验证后恢复原 LLM 配置并清理临时账号、邀请码、头像与会话。

## 注意事项

- 安装或升级 Astryx / Tailwind / React Bits 后，如果 Vite dev server 已在运行，重启以避免预打包缓存导致重复 React 或样式缺失。
- 测试使用独立 SQLite 与独立凭据文件（`backend/tests/conftest.py`），不会触碰 `backend/data/`；`ADMIN_EMAIL`/`ADMIN_PASSWORD` 在测试环境被置空，避免种子管理员干扰用例。
- 真实模型、飞书 `lark-cli`、Moka / 北森 OAuth 需要真实账号与 Key，自动化测试中均为 mock；未配置真实模型时助手返回可读的 400 错误 Banner。
- 前端打包体积约 1.3MB（gzip 约 440KB），Vite 保留 chunk 体积警告；如继续增长优先按路由拆分。
- 前端没有自动化单测框架，界面改动需结合 typecheck、build 与浏览器核对。

## 排障

| 现象 | 处理 |
| --- | --- |
| 浏览器报 invalid hook / 页面空白 | 重启 Vite dev server，清理 `node_modules/.vite` 缓存 |
| 401 立即回到登录页 | 检查 `.env` 的 `AUTH_SECRET` 是否变化、Cookie 是否被浏览器清理 |
| 上传图片简历报 OCR 错误 | 安装 `tesseract` 与 `chi_sim` 语言包后重试 |
| 助手提示未配置 API Key | 设置 → 模型配置填写 Key 并点击测试连接 |
| Tailwind 类不生效 | 确认类名位于 `src/components/react-bits/` 源文件，且构建使用 `@tailwindcss/vite` |
