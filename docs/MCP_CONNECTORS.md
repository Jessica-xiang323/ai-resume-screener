# Moka / 北森连接器

Moka 与北森使用官方远程 MCP 服务，通过 OAuth 授权，无需手填 AppKey。

| | Moka | 北森 |
| --- | --- | --- |
| MCP | `https://mcp.mokahr.com/mcp` | `https://mcp.italent.cn/mcp` |
| OAuth 元数据 | `mcp.mokahr.com/.well-known/oauth-authorization-server` | `authserver.italent.cn/.well-known/oauth-authorization-server` |
| 图标 | `https://www.mokahr.com/favicon.ico` | `https://www.beisen.com/favicon.ico` |
| 动作 | `connect / sync / check` | `connect / sync / check` |

## 授权流程

1. 点击「连接 Moka / 连接北森」→ 后端读取 OAuth 元数据并动态注册客户端。
2. 生成 PKCE challenge，返回授权 URL 并在浏览器打开。
3. 回调 `GET /api/plugins/{id}/oauth/callback` 换取令牌。
4. 令牌加密保存到 `backend/data/`，支持 refresh_token 刷新。
5. 前端轮询状态，连接后按钮变为「同步职位与候选人」与「重新授权」。

回调地址：`{PUBLIC_BASE_URL}/api/plugins/{id}/oauth/callback`，默认 `http://localhost:8000`。

## 同步

`POST /api/plugins/{id}/actions/sync`：

1. 读取 `tools/list` 的可用工具与 `inputSchema`。
2. 选择职位 / 候选人查询工具（跳过写操作工具），按 schema 自动构造最小参数。
3. `tools/call` 获取数据并映射：
   - 职位 → 岗位需求（标题、部门、城市、状态、JD、必备/核心/加分/职责）
   - 候选人 → 候选人与简历档案（姓名、电话、邮箱、学历、学校、专业、年限、技能）
4. 以 `structured_json.source + external_id` 幂等：职位更新、候选人已导入则跳过。
5. 返回同步统计与错误列表，写入插件状态 `last_sync_*`。

## 限制

- 字段映射按常见中英文别名识别，受企业实际 MCP 工具 schema 与账号权限影响。
- 需要账号具备 HR / 招聘相关权限。
- 实际 OAuth 登录需要在浏览器由企业账号本人确认。
