---
kind: architecture-map
id: architecture:map
status: current
owner: engineering
verified_by: [backend/tests/test_docs.py]
---

# 架构

本系统是单进程 FastAPI 后端 + Vite 单页前端的个人 HR 初筛工作台。SQLite 为默认数据库，可通过 `DATABASE_URL` 切换 Postgres；登录、AI 助手、简历与审核数据全部保存于同一后端。

## 系统边界

```text
┌──────────────────────────── 浏览器 ────────────────────────────┐
│ React SPA（HashRouter）                                         │
│  ├─ 登录门 / 注册（邀请码）                                      │
│  ├─ 工作台 · 候选人 · 导入 · 筛选任务 · 设置                     │
│  ├─ AI 助手（React Bits PromptBar / ContextMeter / ThoughtLine） │
│  └─ 个人中心（头像 / 统计 / 精选岗位 / 活动热力图 / 邀请码）       │
└───────────────┬────────────────────────────────────────────────┘
                │ fetch credentials: include（Cookie 会话）
┌───────────────▼────────────────────────────────────────────────┐
│ FastAPI（/api）                                                 │
│  auth / invites / profile / chat / routes / plugins            │
│  SecurityMiddleware（限流 + 请求体大小）                         │
│  services：resumes · ocr · screening · config_store · llm       │
│  plugins：feishu · moka · beisen（registry 动态加载）            │
└───────┬──────────────────────────────┬─────────────────────────┘
        │                              │
   SQLite / Postgres            外部工具（可选）
   backend/data/                lark-cli · 官方 MCP + OAuth
                                tesseract（本地 OCR）
```

## 记录

| 记录 | 拥有 |
| --- | --- |
| [backend.md](backend.md) | 数据模型、服务、筛选/审核/同步流程、API 表与不变量 |
| [auth-and-security.md](auth-and-security.md) | fastapi-users 会话、管理员种子、邀请码、限流、头像与凭据安全 |
| [assistant-chat.md](assistant-chat.md) | AI 助手会话持久化、上下文计量、PromptBar/命令展开、React Bits 接入 |
| [frontend.md](frontend.md) | 前端壳层、路由、Astryx 主题、Tailwind utilities 边界与状态管理 |

## 全局不变量

- **INV-G1 — 同一事实单一所有者。** 认证规则由 `architecture:auth-and-security` 拥有，助手规则由 `architecture:assistant-chat` 拥有，前端样式边界由 `architecture:frontend` 拥有；其他文档只链接。
- **INV-G2 — 文档可验证。** 每个 `current` 记录在 `verified_by` 中列出至少一个测试或检查文件；链接由 `backend/tests/test_docs.py` 校验。
- **INV-G3 — 无密钥与候选人数据入库。** `.env`、`backend/data/`、`*.db`、`test_llm_credentials.json` 均被忽略；接口与日志不输出明文凭据。
