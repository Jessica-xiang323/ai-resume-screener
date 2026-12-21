# 飞书同步插件（Feishu / Lark Plugin）

飞书集成以插件形式打包在 `backend/app/plugins/feishu/`，由通用插件注册表加载；前端设置页只依赖插件清单与统一 Action API，不再直接调用飞书专用接口。

---

## 1. 前置条件

1. 本机安装官方 CLI：

   ```bash
   npx @larksuite/cli@latest install
   ```

2. 浏览器登录并授权（设置页点击「连接飞书」会调用同一流程；也可以命令行手动完成）：

   ```bash
   lark-cli auth login --recommend --json
   ```

3. 确认已登录：

   ```bash
   lark-cli auth status
   ```

> 凭据由 `lark-cli` 存在系统钥匙串，本系统不保存飞书 token，也不会把 token 写入数据库或日志。

---

## 2. 插件包结构

```text
backend/app/plugins/
├── registry.py                 # manifest 发现、模块加载、动作分发
└── feishu/
    ├── plugin.json             # 插件清单（官方 CDN 图标、版本、动作）
    ├── __init__.py
    └── plugin.py               # build_state(db) + run_action(db, action, payload)
```

`plugin.json`：

```json
{
  "id": "feishu",
  "name": "飞书同步",
  "version": "1.0.0",
  "vendor": "Feishu / Lark",
  "description": "通过官方 lark-cli 授权登录，自动创建多维表格并同步审核结果。",
  "icon": "https://www.feishu.cn/favicon.ico",
  "actions": ["connect", "create_table", "sync"]
}
```

- `icon` 使用飞书官方 CDN 图标 `https://www.feishu.cn/favicon.ico`，前端直接渲染。
- 动作白名单写在 `actions`，注册表会拒绝不在清单中的动作。

---

## 3. 插件状态机

```mermaid
stateDiagram-v2
    [*] --> NotInstalled: 未检测到 lark-cli
    [*] --> Disabled: data_sources.feishu = false
    [*] --> NeedAuth: 已安装但未登录
    [*] --> NeedTable: 已登录，未创建同步表
    [*] --> Ready: 已登录且表就绪
    NeedAuth --> NeedTable: connect（浏览器授权）
    NeedTable --> Ready: create_table（一键建表）
    Ready --> Ready: sync（写入待同步记录）
    Disabled --> [*]
```

`build_state(db)` 返回给前端与 API 的状态字段：

| 字段 | 说明 |
| --- | --- |
| `installed` | 是否检测到 `lark-cli` |
| `connected` | `lark-cli` 是否已登录 |
| `enabled` | 配置中心 `data_sources.feishu` 开关是否为开 |
| `configured` | 是否已保存 `base_token`、`passed_table_id`、`talent_table_id` |
| `connector_status` / `status` | 连接器状态（`connected` / `not_configured` / `disabled`） |
| `meta` | 仅返回 `base_name` / `base_token` / `passed_table_id` / `talent_table_id`，过滤掉 CLI 冗长输出 |
| `stats` | `pending`（pending + failed）、`synced`、`failed` 计数 |
| `primary_action` | `connect` / `create_table` / `sync` / `none` |
| `primary_label` / `primary_disabled` | 前端唯一主动作按钮的文案与禁用态 |
| `last_error` | 最近一条失败同步的错误摘要 |

> 设置页只渲染一个主动作按钮，避免用户面对多个并列操作。

---

## 4. API 接口

### 4.1 获取插件清单与状态

```http
GET /api/plugins
```

响应示例：

```json
[
  {
    "id": "feishu",
    "name": "飞书同步",
    "version": "1.0.0",
    "vendor": "Feishu / Lark",
    "description": "通过官方 lark-cli 授权登录，自动创建多维表格并同步审核结果。",
    "icon": "https://www.feishu.cn/favicon.ico",
    "actions": ["connect", "create_table", "sync"],
    "enabled": true,
    "installed": true,
    "connected": true,
    "configured": true,
    "connector_status": "connected",
    "status": "connected",
    "meta": {
      "base_name": "AI 简历初筛",
      "base_token": "...",
      "passed_table_id": "...",
      "talent_table_id": "..."
    },
    "stats": { "pending": 0, "synced": 0, "failed": 0 },
    "primary_action": "sync",
    "primary_label": "已全部同步",
    "primary_disabled": true,
    "last_error": null
  }
]
```

### 4.2 执行插件动作

```http
POST /api/plugins/{plugin_id}/actions/{action}
Content-Type: application/json

{ "payload": { } }
```

| action | payload | 行为 |
| --- | --- | --- |
| `connect` | `{}` | 调用 `feishu.start_login()`（`lark-cli auth login --recommend --json`），返回授权 URL 与 CLI 输出 |
| `create_table` | `{"name": "AI 简历初筛"}` | 调用 `lark-cli base +base-create` 创建多维表格与「初筛通过跟进」「人才池」两张表 |
| `sync` | `{}` | 同步 `SyncOutbox` 中待处理 / 失败且重试未超限的记录 |

错误：

- 未知插件 → `404 {"detail":"插件不存在"}`
- 动作不在清单 / 参数错误 / CLI 报错 → `400 {"detail":"..."}`

> 旧的 `/api/feishu/status`、`/api/feishu/bitable`、`/api/feishu/sync` 等接口保留用于兼容与测试。

---

## 5. 多维表格与字段映射

创建表时列名来自配置中心 `field_mapping.feishu`（默认）：

| 系统字段 | 默认列名 | 类型 |
| --- | --- | --- |
| `name` | 候选人 | 文本 |
| `phone` | 电话 | 文本 |
| `email` | 邮箱 | 文本 |
| `job_title` | 来源岗位 | 文本 |
| `match_score` | 匹配分 | 数字 |
| `quality_score` | 质量分 | 数字 |
| `tags` | 标签 | 文本 |
| `decision` | 状态 | 文本 |
| `ai_decision` | AI建议 | 文本 |
| 固定列 | 候选人ID / 岗位ID | 数字 |

- 两张目标表：`passed` → 「初筛通过跟进」；`talent_pool` → 「人才池」。
- 内部备注字段 `internal_notes` 不会进入同步 payload。

---

## 6. 同步队列与幂等

1. 人工审核动作为 `approve`（通过）或 `talent_pool`（人才池）时，`screening.review_evaluation` 在同一事务中创建或复用 `SyncOutbox`：
   - 唯一维度：`(evaluation_id, target_table)`；重复审核复用同一条记录。
   - 初始状态 `pending`。
2. 审核接口会尝试即时同步当前评估对应的 outbox 项；也可以在设置页点击「同步到飞书」批量同步 `pending` / `failed`。
3. 写入逻辑（`feishu.upsert_record`）：
   - 尚无 `external_record_id` → `lark-cli base +record-batch-create`
   - 已有 `external_record_id` → `lark-cli base +record-batch-update`
4. 失败处理：
   - 未授权/未建表 → 保持 `pending`，`last_error` 记录提示，`attempts` 不增加。
   - 其他错误 → 状态 `failed`，`attempts + 1`，最多 5 次后不再自动重试。
5. `lark-cli` 调用超时：建表 120s，记录写入/更新 60s。

---

## 7. 前端集成

- 设置页 `SettingsPage` 通过 `getPlugins()` 加载插件清单，按 `primary_action` 渲染单一按钮。
- 点击「连接飞书」后若返回 URL，会在新标签页打开授权页，并展示兜底链接；同时每 2 秒轮询插件状态直到 `connected`。
- 插件失败显示 `plugin.last_error` 与动作错误（`setting-error`）。
- 插件图标使用清单中的官方 CDN 地址，不打包本地 ico。

---

## 8. 排障

| 现象 | 排查 |
| --- | --- |
| 显示「未检测到 lark-cli」 | 执行 `npx @larksuite/cli@latest install` 并确认 `lark-cli` 在 PATH |
| 点击连接后没有打开页面 | 查看是否被浏览器拦截弹窗；使用页面上的「打开飞书授权页面」链接 |
| 授权后仍显示未授权 | `lark-cli auth status` 确认登录；等待页面轮询或刷新 |
| 创建表失败 | 检查当前账号是否有云文档/多维表格权限；查看接口返回的 CLI 错误 |
| 同步失败 | 设置页插件区会显示最近失败原因；确认表格列名与 `field_mapping.feishu` 一致 |
| 需要重新建表 | 建表接口检测到已有 `base_token` 会复用；如需重建，请先清理连接器状态与旧表 |

---

## 9. 扩展其他 ATS 插件

Moka、北森已按同一协议放置清单与占位模块：

```text
backend/app/plugins/moka/plugin.json    # icon: https://www.mokahr.com/favicon.ico
backend/app/plugins/beisen/plugin.json  # icon: https://www.beisen.com/favicon.ico
```

接入真实 API 时需要：

1. 企业开放平台 AppKey / AppSecret 与接口文档；
2. 在 `plugin.py` 实现 `build_state`、`run_action`；
3. 需要填写凭据时复用 `app/core/credentials.py` 的加密存储，禁止明文入库/回显；
4. 在 `plugin.json` 声明 `actions` 并在前端插件卡片按状态渲染。
