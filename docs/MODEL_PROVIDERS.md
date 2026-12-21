# 云端模型

设置页选择厂商与模型，填写 API Key 后测试连接即可，无需手填 Base URL。

## 内置厂商

| 厂商 | 图标 CDN | 环境变量 | 模型示例 |
| --- | --- | --- | --- |
| 智谱 AI | `@lobehub/icons-static-svg@1.107.0/icons/zhipu-color.svg` | `ZHIPU_API_KEY` | `glm-5.3-flash`、`glm-5.3`、`glm-4-flash` |
| DeepSeek | `.../deepseek-color.svg` | `DEEPSEEK_API_KEY` | `deepseek-v4-flash`、`deepseek-v4-pro` |
| OpenAI | `.../openai.svg` | `OPENAI_API_KEY` | `gpt-5`、`gpt-5-mini`、`gpt-4.1` |
| 通义千问 | `.../qwen-color.svg` | `DASHSCOPE_API_KEY` | `qwen3.7-max`、`qwen3.7-plus`、`qwen-plus` |
| Kimi | `.../moonshot.svg` | `MOONSHOT_API_KEY` | `kimi-k3.1-pro`、`kimi-k3` |

图标 CDN 前缀：`https://cdn.jsdelivr.net/npm/`。预设定义在 `frontend/src/lib/providers.ts`。

## API Key

- 设置页密码输入，支持保存 / 清除 / 测试连接。
- 使用 Fernet 加密保存到 `backend/data/llm_credentials.json`（权限 `0600`），接口只返回 `api_keys` 布尔状态。
- 解析顺序：加密凭据 → 对应环境变量 → `LLM_API_KEY`。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `PUT` | `/api/llm/key` | 保存加密 Key |
| `DELETE` | `/api/llm/key/{provider}` | 清除 Key |
| `POST` | `/api/llm/test` | 发送最小请求测试连接 |

## 哪些环节用模型

- 使用：JD 解析、岗位匹配、质量评分、画像标签、面试追问、连接测试。
- 不使用：简历导入默认走本地规则解析；硬筛与权重计算为纯代码。

## 新增厂商

1. `backend/app/core/config.py` 添加环境变量与 `PROVIDER_ENV_KEYS`。
2. `frontend/src/lib/providers.ts` 添加厂商、CDN 图标与模型。
3. 更新 `.env.example` 与本文档，补充测试。
