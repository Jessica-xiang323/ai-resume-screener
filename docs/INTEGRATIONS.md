# 集成：飞书 / ATS / 模型

所有外部集成以插件暴露在 `/api/plugins`，前端设置页按返回状态渲染主动作，不硬编码插件专用请求。

## 插件协议

```text
backend/app/plugins/<id>/
├── plugin.json   # id、名称、描述、图标 URL、actions 白名单
└── plugin.py     # build_state(db) / run_action(db, action, payload)
```

- `registry.list_plugins` 合并清单与运行时状态；`run_action` 只允许清单内动作。
- 状态字段：`enabled / installed / connected / configured / status / stats / primary_action / primary_label / primary_disabled / last_error`。
- 新增集成：创建目录与清单，实现 `build_state` / `run_action`，凭据走 `app/core/credentials.py` 加密存储，并补测试。

## 飞书

- 官方 `lark-cli` 负责登录与 token（系统钥匙串），后端只封装 CLI，不保存飞书 token。
- 准备：`npx @larksuite/cli@latest install`，`lark-cli auth status` 检查登录。
- 动作：`connect`、`create_table`、`sync`、`check`；旧 `/api/feishu/*` 保持兼容。
- 审核通过 / 入池写入 `SyncOutbox`，按 `(evaluation_id, target_table)` 幂等：
  - `passed` → 「初筛通过跟进」表；`talent_pool` → 「人才池」表。
  - 无 `external_record_id` 使用 `+record-batch-create`，否则 `+record-batch-update`。
  - 未授权/未建表保持 `pending`；其他失败最多重试 5 次，错误显示在插件卡。
- 内部备注 `internal_notes` 永不进入同步载荷。
- 排障：未安装 CLI → 安装后刷新；授权后仍显示未授权 → 等待轮询或重新授权；建表失败 → 检查云文档/多维表格权限；同步失败 → 核对列名与字段映射。

## Moka / 北森

官方远程 MCP + OAuth（DCR + PKCE + refresh token），无需手填 AppKey。

| | Moka | 北森 |
| --- | --- | --- |
| MCP | `https://mcp.mokahr.com/mcp` | `https://mcp.italent.cn/mcp` |
| OAuth 元数据 | `mcp.mokahr.com/.well-known/oauth-authorization-server` | `authserver.italent.cn/.well-known/oauth-authorization-server` |
| 图标 | `https://www.mokahr.com/favicon.ico` | `https://www.beisen.com/favicon.ico` |
| 动作 | `connect / sync / check` | `connect / sync / check` |

授权流程：

1. 点击连接 → 读取 OAuth 元数据并动态注册客户端，生成 PKCE challenge 与授权 URL。
2. 浏览器确认 → 回调 `GET /api/plugins/{id}/oauth/callback` 换取令牌。
3. 令牌通过 Fernet 加密存到 `backend/data/`，过期时用 refresh token 刷新；接口不返回令牌。
4. `PUBLIC_BASE_URL`（默认 `http://localhost:8000`）决定回调地址。

同步流程（`sync`）：

1. `tools/list` 读取工具与 `inputSchema`，跳过写操作工具。
2. 自动构造最小查询参数并 `tools/call`。
3. 职位 → `JobRequirement`；候选人 → `Candidate` + `ResumeDocument`（解析版本 `ats-mcp`）。
4. 以 `structured_json.source + external_id` 幂等：职位更新、候选人已存在则跳过。
5. 返回创建/更新统计并写入插件状态 `last_sync_*`；错误写入 `last_error`。

限制：字段别名识别受企业实际 MCP schema 与账号权限影响；需要 HR / 招聘相关权限；OAuth 必须由企业账号本人在浏览器确认。

## 云端模型

设置页选择厂商与模型、填写 Key、测试连接，无需手填 Base URL。

| 厂商 | 图标 CDN（`cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/`） | 环境变量 | 模型示例 |
| --- | --- | --- | --- |
| 智谱 AI | `icons/zhipu-color.svg` | `ZHIPU_API_KEY` | `glm-5.3-flash`、`glm-5.3`、`glm-4-flash` |
| DeepSeek | `icons/deepseek-color.svg` | `DEEPSEEK_API_KEY` | `deepseek-v4-flash`、`deepseek-v4-pro` |
| OpenAI | `icons/openai.svg` | `OPENAI_API_KEY` | `gpt-5`、`gpt-5-mini`、`gpt-4.1` |
| 通义千问 | `icons/qwen-color.svg` | `DASHSCOPE_API_KEY` | `qwen3.7-max`、`qwen3.7-plus`、`qwen-plus` |
| Kimi | `icons/moonshot.svg` | `MOONSHOT_API_KEY` | `kimi-k3.1-pro`、`kimi-k3` |

- 预设定义：`frontend/src/lib/providers.ts`；后端厂商表：`backend/app/core/config.py`。
- API Key：`PUT /api/llm/key`、`DELETE /api/llm/key/{provider}`、`POST /api/llm/test`。
- 存储：Fernet 加密写入 `backend/data/llm_credentials.json`（`0600`）；接口只返回布尔状态。
- 解析顺序：加密凭据 → 对应环境变量 → `LLM_API_KEY`。
- 使用模型的环节：JD 解析、岗位匹配、质量评分、画像标签、面试追问、连接测试。
- 不使用模型：简历导入默认本地解析、硬筛 DSL、权重聚合。

新增厂商：

1. `backend/app/core/config.py` 添加环境变量字段与 `PROVIDER_ENV_KEYS`。
2. `frontend/src/lib/providers.ts` 添加名称、描述、Base URL、CDN 图标与模型列表。
3. 更新 `.env.example`、本文件与 `README.md`，补充 Key 解析/加密测试。
