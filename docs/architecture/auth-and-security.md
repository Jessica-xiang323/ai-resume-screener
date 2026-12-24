---
kind: architecture
id: architecture:auth-and-security
status: current
owner: backend
verified_by: [backend/tests/test_workflow.py, backend/app/core/security.py]
---

# 登录与安全

账号体系基于成熟库 **fastapi-users 15**（MIT，SQLAlchemy 适配器），不自研哈希、JWT 或用户管理逻辑。

## 组件与数据流

- **模型**：`User(SQLAlchemyBaseUserTable[int], Base)`，增加 `display_name`、`avatar_version`、`created_at`、`last_login_at`。
- **数据库**：认证使用异步会话（SQLite `aiosqlite` / Postgres `asyncpg`）以适配官方 `SQLAlchemyUserDatabase`；业务仍使用同步 Session。启动时 `create_all` + `migrations.ensure_user_profile_columns` 补列。
- **密码**：fastapi-users 默认 `PasswordHelper`（Argon2id 优先，兼容 bcrypt）；哈希不可逆、不回显、不写日志。
- **会话**：官方 `CookieTransport` + `JWTStrategy`（HS256）。Cookie 名 `screener_session`，`HttpOnly`、`SameSite=Lax`、`Secure` 由 `AUTH_COOKIE_SECURE` 控制，默认 7 天；同时兼容 `Authorization: Bearer` 供 API 客户端使用。
- **密钥**：`AUTH_SECRET` 环境变量优先；未配置时生成 32 字节随机值写入 `backend/data/auth_secret`（`0600`）。
- **管理员种子**：`ADMIN_EMAIL` / `ADMIN_PASSWORD` 两者均非空时，启动阶段若邮箱不存在则创建超管；已存在的账号不会被重置。
- **首次初始化**：`POST /api/auth/setup` 只在无任何用户时创建第一个超管；已有用户时返回 409。
- **登录 / 退出**：`POST /api/auth/login` 使用 OAuth2 表单（`username` 为邮箱），返回 204 并写 Cookie；`POST /api/auth/logout` 清除 Cookie。
- **个人资料**：官方用户路由提供 `GET/PATCH /api/users/me`（邮箱、密码）；`PATCH /api/users/me/profile` 更新显示名称；头像由 `api/profile.py` + `services/avatars.py` 管理。
- **保护范围**：除 `/api/health`、`/api/auth/*` 外，业务路由统一挂载 `current_active_user` 依赖。

## 邀请码注册

- `POST /api/auth/register` 必须携带邀请码；成功创建普通用户（`is_superuser=False`、`is_verified=True`）。
- 邀请码通过 `secrets` 从无歧义字符集生成 `HR-XXXX-XXXX-XXXX`（80-bit 随机空间）；数据库只存 SHA-256 哈希与尾号提示，完整码仅在创建响应出现一次。
- 超管通过 `GET/POST /api/invites`、`POST /api/invites/{id}/revoke` 管理；支持标签、1–100 次使用、1–90 天有效期与撤销。
- 消费使用条件 UPDATE 原子扣减 `used_count`；账号创建失败时执行 `release_invite` 回退次数。
- 普通用户访问邀请码接口返回 403；邀请码无效/过期/撤销/用完统一返回 400 可读错误。

## 滥用防护

`app/core/security.py` 的 `SecurityMiddleware` 基于 `limits` 滑动窗口按 `客户端 IP + 路径` 计数：

| 路由 | 限制 |
| --- | --- |
| `POST /api/auth/login` | 10 次/分钟 |
| `POST /api/auth/register` | 5 次/小时 |
| `POST /api/auth/setup` | 3 次/分钟 |
| `POST /api/invites` | 30 次/小时 |

- 超限返回 `429` 与 `Retry-After`。
- `Content-Length` 超限直接返回 `413`：普通 JSON 请求 512KB，`/api/resumes/upload` 60MB。
- 限流计数保存在进程内存，重启清空；多实例部署需要替换为共享存储（如 Redis）。

## 头像与个人数据

- 头像经 `POST /api/users/me/avatar` 上传：仅接受 PNG / JPG / WEBP、≤ 2MB，使用 Pillow 居中裁切为 256×256 PNG，写入 `backend/data/avatars/user_<id>.png`（`0600`）。
- `GET /api/users/me/avatar` 需登录并返回 PNG；`DELETE` 移除文件并递增 `avatar_version`。
- `has_avatar` 由文件存在性计算，避免前端请求不存在的图片。
- `GET /api/profile/activity?days=30..730` 聚合当前用户可见的 `Evaluation.created_at` 生成每日筛选活动序列。

## 威胁模型与边界

已覆盖：口令撞库限流、邀请码门禁、注册脚本刷库、超大请求体、凭据泄露面、路径/文件类型校验、越权访问（资源按 `user_id` / 会话校验）。

未覆盖（需部署侧或后续迭代）：HTTPS 终止与 `AUTH_COOKIE_SECURE=true` 强制、邮件找回密码 / 邮箱验证、MFA / SSO、登录审计日志、修改密码后的其他 JWT 会话撤销、多实例限流共享存储、反向代理真实 IP 信任配置。

## 不变量

- **INV-A1 — 真实鉴权。** 不得出现假登录、明文密码、绕过依赖或未受保护的业务路由。
- **INV-A2 — 注册必须持码。** 不存在无邀请码的公开注册路径；邀请码只存哈希且原子消费。
- **INV-A3 — 防护不可移除。** 登录/注册/初始化限流与请求体大小校验不得改为空实现。
- **INV-A4 — 凭据不回显。** API Key、OAuth token、头像原文件、密码哈希不出现在响应、日志或文档。
