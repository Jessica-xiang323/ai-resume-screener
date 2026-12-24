---
kind: spec
id: spec:ADR-002
status: current
owner: backend
decides: [backend:auth-stack, backend:registration-gate, backend:abuse-protection]
verified_by: [backend/tests/test_workflow.py, backend/app/core/auth.py, backend/app/core/security.py]
---

# ADR-002：使用 fastapi-users 与邀请码注册

## 背景

产品需要真实可用的登录、密码哈希、会话与账号管理，同时拒绝公开注册与脚本批量注册；自研认证代码难以覆盖边界情况。

## 决策

1. 采用 **fastapi-users 15**（MIT，6k+ stars）+ 官方 SQLAlchemy 适配器，使用其 `UserManager` / `PasswordHelper`（Argon2id）/ `CookieTransport` / `JWTStrategy` / `/users/me` 路由；不在业务代码中实现密码哈希或 JWT。
2. 首次管理员由 `.env` `ADMIN_EMAIL` / `ADMIN_PASSWORD` 启动种子创建（仅不存在时）；保留 `/api/auth/setup` 仅在无用户时创建首个超管。
3. 新账号只能通过 `POST /api/auth/register` + 有效邀请码创建；邀请码 `HR-XXXX-XXXX-XXXX`，数据库只存 SHA-256 哈希与尾号，条件 UPDATE 原子扣减，失败回退；超管管理接口 `/api/invites`。
4. 使用 `limits` 滑动窗口中间件按 IP + 路径限流（登录 10/min、注册 5/hour、setup 3/min、创建邀请码 30/hour），并限制请求体（JSON 512KB、上传 60MB）。
5. 业务 API 统一挂 `current_active_user` 依赖；认证使用异步 SQLite/Postgres 驱动，业务保持同步 Session。

## 后果

- 运行时依赖增加 `fastapi-users`、`aiosqlite`、`asyncpg`、`limits`、`email-validator`。
- 旧自定义 `users` 表在启动时自动迁移（用户名映射邮箱、保留 Argon2 哈希、补 `display_name` / `avatar_version` 列）。
- 限流基于单进程内存，重启清空；多实例需替换为共享存储。
- 尚未提供邮件找回密码、邮箱验证、MFA/SSO、修改密码撤销其他 JWT 会话；公网部署必须启用 HTTPS 与 `AUTH_COOKIE_SECURE=true`、强随机 `AUTH_SECRET`。
