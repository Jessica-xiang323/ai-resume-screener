# 飞书插件

飞书集成以插件形式打包：官方 `lark-cli` 授权、创建多维表格、审核后同步。

## 结构

```text
backend/app/plugins/
├── registry.py
└── feishu/
    ├── plugin.json     # 官方 CDN 图标、版本、actions
    └── plugin.py       # 状态机与动作
```

`plugin.json` 使用官方图标 `https://www.feishu.cn/favicon.ico`。

## 状态机

```text
未安装 → 连接飞书 → 创建同步表格 → 检查连接 / 同步到飞书
```

| 状态 | 主动作 | 次动作 |
| --- | --- | --- |
| 未授权 | 连接飞书 | — |
| 已授权未建表 | 创建同步表格 | — |
| 已建表有待同步 | 同步到飞书 | 重新授权 |
| 已建表无待同步 | 检查连接 | 重新授权 |

## API

```http
GET  /api/plugins
POST /api/plugins/feishu/actions/connect
POST /api/plugins/feishu/actions/create_table
POST /api/plugins/feishu/actions/sync
POST /api/plugins/feishu/actions/check
```

旧的 `/api/feishu/*` 接口保留兼容。

## 准备

```bash
npx @larksuite/cli@latest install
lark-cli auth status
```

未授权时点击「连接飞书 / 重新授权」会打开浏览器 OAuth 页面；token 由 `lark-cli` 存在系统钥匙串。

## 同步

- 审核通过 / 加入人才池写入 `SyncOutbox`，按 `(evaluation_id, target_table)` 幂等。
- 目标表：`passed` → 「初筛通过跟进」；`talent_pool` → 「人才池」。
- 无 `external_record_id` 使用 `+record-batch-create`，已有则 `+record-batch-update`。
- 未授权 / 未建表时保持 `pending`；其他失败最多尝试 5 次，错误显示在插件卡片。
- 内部备注不进入同步载荷。

## 排障

| 现象 | 处理 |
| --- | --- |
| 未安装 lark-cli | 安装后刷新页面 |
| 授权后仍显示未授权 | 等待页面轮询或点击「重新授权」 |
| 建表失败 | 确认账号有云文档 / 多维表格权限 |
| 同步失败 | 查看插件错误；确认表格列名与字段映射一致 |
