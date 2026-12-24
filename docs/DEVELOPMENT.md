# 开发与验证

## 环境

| 工具 | 版本 / 要求 |
| --- | --- |
| Python | 3.12+（当前 venv 3.14） |
| Node.js | ≥ 22.13（Astryx CLI 要求） |
| 可选：OCR | `tesseract` + `chi_sim` / `eng` 语言包（macOS：`brew install tesseract tesseract-lang`） |
| 可选：飞书 | 官方 `lark-cli` |

## 命令

```bash
# 后端
cd backend
.venv/bin/pip install -r requirements.txt
.venv/bin/pytest -q                                     # 43 passed
.venv/bin/uvicorn app.main:app --reload --port 8000

# 前端
cd frontend
npm install
npm run typecheck
npm run build
npm run dev

# Astryx 主题与检查
npx astryx theme build src/themes/apple/appleTheme.ts
npx astryx doctor --built dist
```

## 验证记录

最近一次验证：

- 后端 `pytest -q`：**43 passed**（含 OCR、fastapi-users 登录/个人资料/退出、邀请码注册/撤销/越权、限流与请求体大小、AI 助手对话与 token 用量、个人资料显示名/头像上传与移除/活动统计用例）。
- 前端 `npm run typecheck`、`npm run build`：通过。
- 接口巡检：22 项实时 API 检查全部通过（登录、仪表盘、配置、插件、邀请码、助手会话、活动统计、显示名称、头像上传/读取/移除、邀请码单次使用、普通用户越权拦截）。
- 浏览器核对（`http://localhost:5174`，后端 `http://localhost:8000`）：AI 助手为全幅无框工作区（左侧贴边会话栏可折叠/展开 + 右侧白底主区），ContextMeter 展开不再被顶栏裁切；PromptBar 浅色主题 + 品牌蓝流动光效并居中摆放；@来源、/指令、模型切换、推理强度、ContextMeter 展开均可用；模拟模型下验证了会话自动创建、刷新后历史恢复、删除会话与用量明细，验证后恢复配置并清理临时数据；个人中心头像上传后立即展示、统计条与精选岗位/筛选活动热力图渲染正常；验证后已恢复原 LLM 配置并清理临时账号数据。本地 `.env` 仅保留 `AUTH_SECRET`（已 gitignore）；管理员账号已写入数据库，初始密码已从 `.env` 移除。

## 注意事项

- 安装或升级 Astryx 后，如果 Vite dev server 已在运行，重启它以避免预打包缓存导致重复 React / invalid hook。
- 测试使用独立 SQLite 与独立凭据文件（见 `backend/tests/conftest.py`），不会碰 `backend/data/`。
- 真实模型、飞书 `lark-cli`、Moka / 北森 OAuth 需要真实账号与 Key，自动化测试里均为 mock。
- 测试环境通过 `AUTH_SECRET` 固定会话签名密钥；首次本地启动在登录页创建管理员账号。
- Astryx 0.7 为 Beta；前端打包体积约 1.2MB（gzip 约 390KB），如继续增长再考虑按路由拆分。
