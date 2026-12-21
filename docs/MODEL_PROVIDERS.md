# 云端模型与 API Key 配置

本系统通过 OpenAI 兼容 Chat Completions 接口调用云端模型。模型配置可由设置页完成：选择厂商 → 选择模型 → 填写 API Key → 测试连接 → 保存设置。

---

## 1. 内置厂商预设与 CDN 图标

前端资产定义在 `frontend/src/lib/providers.ts`；图标来自 jsDelivr 的 `@lobehub/icons-static-svg@1.107.0`。

| 厂商 id | 名称 | Base URL | 图标 CDN | API Key 环境变量 | 可选模型 |
| --- | --- | --- | --- | --- | --- |
| `zhipu` | 智谱 AI | `https://open.bigmodel.cn/api/paas/v4/` | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/zhipu-color.svg` | `ZHIPU_API_KEY` | `glm-5.3-flash`、`glm-5.3`、`glm-4-flash` |
| `deepseek` | DeepSeek | `https://api.deepseek.com/v1` | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/deepseek-color.svg` | `DEEPSEEK_API_KEY` | `deepseek-v4-flash`、`deepseek-v4-pro` |
| `openai` | OpenAI | `https://api.openai.com/v1` | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/openai.svg` | `OPENAI_API_KEY` | `gpt-5`、`gpt-5-mini`、`gpt-4.1`、`gpt-4o-mini` |
| `qwen` | 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/qwen-color.svg` | `DASHSCOPE_API_KEY`（兼容 `QWEN_API_KEY`） | `qwen3.7-max`、`qwen3.7-plus`、`qwen-plus`、`qwen-max` |
| `moonshot` | Kimi | `https://api.moonshot.cn/v1` | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/moonshot.svg` | `MOONSHOT_API_KEY` | `kimi-k3.1-pro`、`kimi-k3.1-pro-highspeed`、`kimi-k3` |

设置页只展示厂商卡片与模型下拉，不需要用户手填 provider / base_url；当前配置中的模型若不在预设列表中会自动补充为「当前」选项，避免老配置丢失。

---

## 2. API Key 保存与优先级

### 2.1 设置页填写

- 输入框为密码类型，提交后写入后端，接口不返回明文。
- 支持「保存 Key」「清除」「测试连接」；点击「保存设置」时若输入框有值也会自动保存 Key。
- Key 状态按厂商分别维护，切换厂商时显示该厂商是否已配置。

### 2.2 加密存储

实现：`backend/app/core/credentials.py`，依赖 `cryptography`（Fernet）。

| 文件 | 内容 | 权限 |
| --- | --- | --- |
| `backend/data/llm_credentials.json` | 各厂商 Fernet 加密后的 token | `0600` |
| `backend/data/llm_credentials.key` | Fernet 主密钥（自动生成） | `0600` |

- 写入采用临时文件 + `replace` 原子替换。
- `LLM_CREDENTIALS_FILE` 环境变量可覆盖存储路径（测试使用独立路径）。
- `.gitignore` 忽略 `/backend/data/` 与测试凭据文件。

### 2.3 解析顺序

`Settings.resolve_llm_api_key(provider)`：

1. 设置页保存的加密凭据（该厂商）
2. 对应厂商环境变量（见上表）
3. 通用 `LLM_API_KEY`

`GET /api/config` 的 `llm.api_keys` 返回各厂商布尔状态，不返回密钥。

---

## 3. 模型调用链路

```text
schemas / screening / resumes / interviewer
        ↓ chat_json(system, user, llm_config={provider, model, base_url})
app/services/llm.py
        ↓ resolve_llm_api_key(provider)
app/core/credentials.py / 环境变量
        ↓ OpenAI SDK (base_url + api_key)
云端模型 Chat Completions（JSON mode）
```

- `chat_json` 对网络错误、限流、非法 JSON 进行重试（`LLM_MAX_RETRIES`，默认 2 次，间隔 2 秒）。
- 不同 base_url / provider 的客户端分别缓存，`reset_client()` 可清理。
- 模型返回内容经 Pydantic 校验（如简历证据化结构、JD 解析、维度评分、标签 schema）。

---

## 4. API 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/config` | 配置与 `llm.api_keys` 状态、当前 provider/model/base_url |
| `PUT` | `/api/llm/key` | Body `{"provider":"deepseek","api_key":"sk-..."}`，加密保存 |
| `DELETE` | `/api/llm/key/{provider}` | 删除加密凭据 |
| `POST` | `/api/llm/test` | 可选 body `{provider, model, base_url}`，用当前/指定配置发一次最小请求 |

`POST /api/llm/test` 成功返回：

```json
{ "ok": true, "provider": "zhipu", "model": "glm-5.3-flash", "result": { "ok": true } }
```

失败返回 `400 {"detail": "未检测到有效的 LLM API key（zhipu）..."}` 或上游错误文本。

---

## 5. 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 显示「未配置」但 `.env` 已写 | 检查对应厂商变量名；或直接在设置页填写 Key（优先于 env） |
| 测试连接提示无 Key | 先点「保存 Key」，或检查已选择的厂商与 Key 是否匹配 |
| 模型调用报 401/403 | Key 无效或与厂商不一致；重新填写并测试 |
| 模型不存在 / 400 | 在模型下拉中选择该厂商实际可用的模型，或更新 `providers.ts` 预设 |
| 解析结果校验失败 | 模型未按要求返回 JSON；换能力更强的模型或检查响应 |

---

## 6. 新增厂商步骤

1. 在 `backend/app/core/config.py` 的 `PROVIDER_ENV_KEYS` 添加厂商 id 与环境变量名；在 `Settings` 添加对应字段。
2. 在 `frontend/src/lib/providers.ts` 的 `CLOUD_PROVIDERS` 添加名称、Base URL、CDN 图标与模型列表。
3. 在 `.env.example`、本文件、README 中补充变量与模型说明。
4. 如需在默认配置里使用，更新 `config_store.DEFAULT_CONFIG["llm"]`。
5. 添加对应测试（Key 解析、保存状态）。
