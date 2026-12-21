# 前端设计

Apple HIG × Linear：系统字体、浅灰画布、白色描边卡片、系统蓝主按钮、克制密度与清晰焦点态。

## 技术栈

Vite 6 · React 19 · TypeScript · React Router（HashRouter）· GSAP · 自研组件。

运行时依赖仅 5 个：`react`、`react-dom`、`react-router-dom`、`gsap`、`@gsap/react`。

## 设计基线

- 画布 `#f5f5f7`；卡片 `#fff`、`1px #e5e5ea` 边框、12px 圆角。
- 系统蓝 `#0071e3`；主按钮 28/34/38px 高、8px 圆角；禁用态中性灰。
- 输入框 36px 高、8px 圆角；焦点蓝色 ring。
- 下拉选择使用 Portal + fixed 定位，避免被卡片遮挡。
- 支持 `prefers-reduced-motion` 与 `prefers-reduced-transparency`。

## 路由

| 路由 | 页面 |
| --- | --- |
| `/` | 工作台：待审核、岗位与筛选入口 |
| `/candidates` | 候选人：待审核 / 全部 / 已通过 / 人才池 |
| `/settings` | 设置：筛选标准、模型配置、插件 |
| `/import` | 简历导入：上传或粘贴、解析列表 |
| `/runs` | 筛选任务：进度与评估明细 |
| `/review` | 重定向到 `/candidates?view=review` |
| `/jobs` | 重定向到 `/` |

## 结构

```text
frontend/src/
├── ui/           Button / Tag / TextField / Select / SegmentedControl / Table / Toast
├── components/   AppShell / Drawer / CandidateDrawer / JobEditorDrawer / CommandPalette
├── pages/        Dashboard / Candidates / Settings / Import / Runs
├── lib/          api.ts / providers.ts / format.ts / gsap.ts
└── styles/       app.css（token + 组件）· workspace.css（外壳 + 页面）
```

## 交互

- 顶部：品牌、分段页签、⌘K 搜索。
- 列表：点击整行打开抽屉；抽屉内审核与证据折叠展示。
- 新建岗位：只显示基础字段，JD 与业务方需求折叠可选。
- 设置：厂商卡片 + 模型下拉 + API Key 输入/测试；插件列表按状态渲染主动作。

## 模型与插件

- `lib/providers.ts`：5 家厂商预设与 CDN 图标。
- 设置页直接消费 `/api/plugins`，不硬编码插件逻辑。
- 详见 [MODEL_PROVIDERS.md](MODEL_PROVIDERS.md) 与 [FEISHU_PLUGIN.md](FEISHU_PLUGIN.md)。
