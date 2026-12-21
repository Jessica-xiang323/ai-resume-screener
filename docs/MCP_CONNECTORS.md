# Moka / 北森 MCP 连接器

参考 WorkBuddy 连接器机制，Moka 与北森不是本地 CLI，而是官方托管的远程 MCP 服务，通过 OAuth 授权访问。本系统将二者接入统一插件框架，实现真实 OAuth 授权与工具发现。

---

## 1. 为什么 WorkBuddy 可以接入

WorkBuddy 的 `moka` / `beisen-cli` 连接器清单是远程 MCP 配置：

```json
// Moka
{ "mcpServers": { "moka": { "type": "streamableHttp", "url": "https://mcp.mokahr.com/mcp" } } }

// 北森
{ "mcpServers": { "beisen-cli": { "type": "streamableHttp", "url": "https://mcp.italent.cn/mcp" } } }
```

WorkBuddy 客户端负责：

1. 访问 MCP 的 `401` 与 `WWW-Authenticate: resource_metadata` 获取 OAuth 元数据；
2. 动态客户端注册（DCR）与 PKCE 授权码登录；
3. 保存访问令牌并调用 MCP 工具（`initialize` / `tools/list` / `tools/call`）。

飞书则是另一类连接器：`cli.json` 声明安装、版本检查、`lark-cli config init` / `auth scopes` / `auth login` / `auth status` / `auth remove` 的完整 CLI 生命周期。本系统飞书插件遵循同样的官方 CLI 流程。

---

## 2. 本系统的实现

代码：`backend/app/services/mcp_oauth.py` + `app/plugins/{moka,beisen}/`。

| 项 | Moka | 北森 |
| --- | --- | --- |
| MCP 资源 | `https://mcp.mokahr.com/mcp` | `https://mcp.italent.cn/mcp` |
| 授权服务器元数据 | `https://mcp.mokahr.com/.well-known/oauth-authorization-server` | `https://authserver.italent.cn/.well-known/oauth-authorization-server` |
| Scope | `mcp:tools people:read` | `mcp:tools mcp:resources` |
| 官方图标 | `https://www.mokahr.com/favicon.ico` | `https://www.beisen.com/favicon.ico` |
| 插件动作 | `connect` / `check` | `connect` / `check` |

### OAuth 流程

```mermaid
sequenceDiagram
    participant UI as 设置页
    participant API as FastAPI /api/plugins
    participant MCP as MCP / OAuth Server
    participant DB as ConnectorState + 加密凭据

    UI->>API: POST /plugins/moka/actions/connect
    API->>MCP: GET oauth-authorization-server 元数据
    API->>MCP: POST register (DCR)
    API->>DB: 保存 client_id / 加密 client_secret / PKCE verifier / pending_state
    API-->>UI: { url: authorization_endpoint?... }
    UI->>MCP: 浏览器打开授权页
    MCP-->>API: GET /api/plugins/moka/oauth/callback?code&state
    API->>MCP: POST token (PKCE + redirect_uri + resource)
    API->>DB: 加密保存 access/refresh token + expires_at；status=connected
    API-->>UI: HTML「授权成功，请关闭此页面」
    UI->>API: 轮询 GET /api/plugins -> connected
    UI->>API: POST /plugins/moka/actions/check
    API->>MCP: initialize -> notifications/initialized -> tools/list
    API-->>UI: { connected: true, tool_count, tools[] }
```

### 状态与动作

- 未授权：`primary_action = "connect"`，按钮「连接 Moka / 连接北森」，点击返回授权 URL。
- 已授权：`connected = true`，主动作 `check`「检查连接」，次动作 `connect`「重新授权」；检查会调用 MCP `tools/list` 并记录 `tool_count`。
- 令牌过期：使用 refresh_token 自动刷新；失败时返回错误并提示重新授权。
- 回调地址：`{PUBLIC_BASE_URL}/api/plugins/{plugin_id}/oauth/callback`，默认 `http://localhost:8000`；可通过环境变量 `PUBLIC_BASE_URL` 调整。

### 安全

- access_token / refresh_token / client_secret / PKCE verifier 全部通过 `app/core/credentials.py` 使用 Fernet 加密保存，不写入 `ConnectorState.meta`、日志或接口响应。
- `ConnectorState.meta` 只保存 `client_id`、`token_endpoint`、`resource`、`expires_at`、`scope`、`tool_count` 等非敏感信息。
- 接口不返回任何令牌；`connect` 返回的授权 URL 包含 state 与 PKCE challenge，不含 verifier。

---

## 3. 接口与界面

```http
POST /api/plugins/moka/actions/connect
POST /api/plugins/beisen/actions/connect
POST /api/plugins/moka/actions/sync
POST /api/plugins/beisen/actions/sync
POST /api/plugins/moka/actions/check
GET  /api/plugins/{plugin_id}/oauth/callback?code=...&state=...
```

插件清单（`GET /api/plugins`）新增字段：

- `secondary_action` / `secondary_label`：已连接时提供「重新授权」；
- `tool_count`：最近一次 `check` 获取到的 MCP 工具数量。

设置页插件卡片展示官方图标、名称、版本、状态与动作按钮；授权完成后自动轮询刷新。

---

## 4. 职位与候选人同步

已连接后主按钮为「同步职位与候选人」，动作 `sync` 调用 `app/services/mcp_sync.py`：

1. 通过 `tools/list` 动态读取当前账号可见工具与 `inputSchema`。
2. 按名称 / 描述匹配职位查询工具与候选人查询工具（优先 Moka 的 `search_jobs`、`list_my_assigned_candidates` / `list_pipeline_candidates`，北森按工具描述关键词匹配）；跳过写操作工具。
3. 按 `inputSchema` 自动构造最小参数（required + 默认/枚举值），调用 `tools/call`；失败时尝试备选工具并返回错误摘要。
4. 职位映射到 `JobRequirement`：标题、部门、城市、状态、JD、必备/核心/加分/职责、招聘人数；`structured_json` 写入 `source + external_id`。
5. 候选人映射到 `Candidate + ResumeDocument`：姓名、电话、邮箱、学历、学校、专业、年限、技能与 ATS 原始记录；同样写入 `source + external_id`。
6. 幂等：职位按 `structured_json.source + external_id` 更新；候选人按 `structured_json.source + external_id` 跳过已导入记录。
7. 返回 `jobs_created / jobs_updated / candidates_created / candidates_skipped / tools_used / errors`，并写入插件状态 `last_sync_*`。

---

## 5. 当前边界

- 已完成：官方 OAuth 授权、令牌加密与刷新、MCP 初始化、工具发现、连接检查、职位与候选人同步（动态 schema 适配）。
- 不同企业开通的 MCP 工具与字段名可能不同；映射优先识别常见中英文字段别名，无法识别的字段会忽略，工具调用失败会在同步结果的 `errors` 中返回。
- 企业账号权限决定 MCP 工具返回的数据范围（如 HR 角色权限）；无权限时接口会返回对应错误。
- 授权回调依赖 `PUBLIC_BASE_URL` 可从浏览器访问；本地开发默认 `http://localhost:8000`。
