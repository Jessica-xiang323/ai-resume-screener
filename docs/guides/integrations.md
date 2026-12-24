---
kind: guide
id: guides:integrations
status: current
owner: backend
verified_by: [backend/app/plugins, backend/tests/test_workflow.py]
---

# 外部集成

外部集成统一以插件暴露在 `/api/plugins`：前端设置页按返回状态渲染主动作，不写死插件专用请求。

## 插件协议

```text
backend/app/plugins/<id>/
├── plugin.json   # id、名称、版本、vendor、描述、官方 CDN 图标、actions 白名单
└── plugin.py     # build_state(db) / run_action(db, action, payload)，可选 handle_callback
```

`build_state` 至少返回：`enabled`、`installed`、`connected`、`configured`、`status`、`connector_status`、`stats`（pending / synced / failed）、`primary_action`、`primary_label`、`primary_disabled`、`secondary_action`、`secondary_label`、`last_error`、`meta`。

新增集成：

1. 创建 `backend/app/plugins/<id>/plugin.json` 与 `plugin.py`。
2. 凭据复用 `app/core/credentials.py`（Fernet，`0600`）或官方 CLI / OAuth；不存明文、不返回 token。
3. 设置页自动展示 `/api/plugins`；不新增前端硬编码分支。
4. 增加后端测试（状态、动作分发、错误分支、越权/幂等）。

## 飞书

- 官方 `lark-cli` 负责登录与 token（系统钥匙串），后端只封装 CLI。
- 准备：`npx @larksuite/cli@latest install`，`lark-cli auth status`。
- 动作：`connect`、`create_table`、`sync`、`check`；旧 `/api/feishu/*` 保持兼容。
- 审核通过 / 入池写入 `SyncOutbox`，按 `(evaluation_id, target_table)` 幂等：
  - `passed` → 「初筛通过跟进」表；`talent_pool` → 「人才池」表。
  - 无 `external_record_id` 使用 `+record-batch-create`，否则 `+record-batch-update`。
  - 未授权 / 未建表保持 `pending`；其他失败最多重试 5 次，错误显示在插件卡片。
- 内部备注 `internal_notes` 永不进入同步载荷。

## Moka / 北森

官方远程 MCP + OAuth（DCR + PKCE + refresh token），无需手填 AppKey。

| | Moka | 北森 |
| --- | --- | --- |
| MCP | `https://mcp.mokahr.com/mcp` | `https://mcp.italent.cn/mcp` |
| OAuth 元数据 | `mcp.mokahr.com/.well-known/oauth-authorization-server` | `authserver.italent.cn/.well-known/oauth-authorization-server` |
| 图标 | `https://www.mokahr.com/favicon.ico` | `https://www.beisen.com/favicon.ico` |
| 动作 | `connect / sync / check` | `connect / sync / check` |

流程：

1. 点击连接 → 读取 OAuth 元数据并动态注册客户端，生成 PKCE challenge 与授权 URL。
2. 浏览器确认 → 回调 `GET /api/plugins/{id}/oauth/callback` 换取令牌；`PUBLIC_BASE_URL` 决定回调地址。
3. 令牌通过 Fernet 加密存到 `backend/data/`，过期时刷新；接口不返回令牌。
4. `sync`：`tools/list` 读取工具并跳过写操作 → 自动构造最小查询参数 → `tools/call` → 映射到岗位与候选人档案 → 按 `structured_json.source + external_id` 幂等导入。

限制：字段别名识别受企业实际 MCP schema 与账号权限影响；需要 HR / 招聘权限；OAuth 必须由企业账号本人在浏览器确认。

## 云端模型

设置页选择厂商与模型、填写 Key、测试连接，无需手填 Base URL。

| 厂商 | 图标 CDN（`cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/`） | 环境变量 | 模型示例 |
| --- | --- | --- | --- |
| 智谱 AI | `icons/zhipu-color.svg` | `ZHIPU_API_KEY` | `glm-5.3-flash`、`glm-5.3`、`glm-4-flash` |
| DeepSeek | `icons/deepseek-color.svg` | `DEEPSEEK_API_KEY` | `deepseek-v4-flash`、`deepseek-v4-pro` |
| OpenAI | `icons/openai.svg` | `OPENAI_API_KEY` | `gpt-5`、`gpt-5-mini`、`gpt-4.1` |
| 通义千问 | `icons/qwen-color.svg` | `DASHSCOPE_API_KEY` | `qwen3.7-max`、`qwen3.7-plus`、`qwen-plus` |
| Kimi | `icons/moonshot.svg` | `MOONSHOT_API_KEY` | `kimi-k3.1-pro`、`kimi-k3` |

- 预设：`frontend/src/lib/providers.ts`；后端厂商表：`backend/app/core/config.py`。
- API Key：`PUT /api/llm/key`、`DELETE /api/llm/key/{provider}`、`POST /api/llm/test`；Fernet 加密写入 `backend/data/llm_credentials.json`（`0600`）。
- 解析顺序：加密凭据 → 对应环境变量 → `LLM_API_KEY`。
- 使用模型：JD 解析、岗位匹配、质量评分、画像标签、面试追问、助手对话、连接测试。
- 不使用模型：简历导入默认本地解析、硬筛 DSL、权重聚合。
