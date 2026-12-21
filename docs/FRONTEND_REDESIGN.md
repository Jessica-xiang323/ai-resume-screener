# 前端说明（自研 Apple HIG 组件 + 全量后端接入）

## 技术栈

| 项 | 选型 |
| --- | --- |
| 构建 | Vite 6（`base: "./"`，兼容 GitHub Pages 子路径） |
| 框架 | React 19 + TypeScript（`strict` + `noUnusedLocals`） |
| 组件库 | **自研 Apple HIG 组件库**（`src/ui/`，无第三方 UI 框架） |
| 路由 | `react-router-dom` v6 `HashRouter` |
| 数据 | `fetch` 客户端（`src/lib/api.ts`），全部调用本地 FastAPI 后端 |
| 校验 | 前端 `src/pages/settings/configSchema.ts` 配置校验 + 后端 `normalize_config` 最终校验 |
| 动效 | GSAP + `@gsap/react`（`useGSAP` + `ScrollTrigger`），尊重 `prefers-reduced-motion` |

运行时依赖仅 5 个：`react`、`react-dom`、`react-router-dom`、`gsap`、`@gsap/react`。

已移除：`@douyinfe/semi-ui`、`@douyinfe/semi-icons`、`@visactor/vtable`、`react-hook-form`、`zod`、`@hookform/resolvers` 以及旧 mock / `localStorage` 设置代码。

## 设计方向（纯 Apple HIG · Light）

- macOS / Apple HIG 语言：`#f5f5f7` 系统灰画布、毛玻璃侧栏与顶栏、SF Pro / 苹方字体栈、系统蓝 `#007aff`、语义色（绿/橙/红/紫/青/黄）、细分隔线、4pt 间距网格、8/12px 圆角。
- 自研组件（`frontend/src/ui/`）：`Button`、`Tag`、`TextField` / `TextArea`、`NumberField`、`Switch`、`Select`（单选/多选）、`SegmentedControl`、`Table`（粘性表头、排序、空状态）、`toast`。
- 自研交互组件：`Drawer`（右侧 Inspector，宽/窄两种宽度，固定头尾、内容滚动）、`CandidateDrawer`（候选人评估画像 + 审核）、`AppShell`、`CommandPalette`（⌘K / Ctrl+K）。
- 组件规范展示页：`#/components`。

## 页面与路由（均接入真实后端）

| 路由 | 页面 | 真实能力 |
| --- | --- | --- |
| `#/` | 工作台 `DashboardPage` | `GET /dashboard` 统计、待审核列表行内通过/人才池/淘汰、`GET /runs` 最新任务进度、`GET /jobs` 岗位列表 |
| `#/import` | 简历导入 `ImportPage` | 多文件拖拽/选择上传、任务轮询、粘贴文本解析、已解析简历列表、Markdown/结构化 JSON 抽屉查看 |
| `#/jobs` | 岗位需求 `JobsPage` | 岗位列表、新建/编辑表单、AI 解析 JD 填充结构化 JSON、岗位知识库版本化添加、启动筛选任务 |
| `#/runs` | 筛选任务 `RunsPage` | 选择岗位创建任务、运行中自动轮询、任务详情抽屉（统计、错误、评估明细）、打开候选人画像 |
| `#/candidates` | 候选人 `CandidatesPage` | 全部/已通过/人才池视图、按岗位筛选、搜索、排序、真实候选人详情抽屉 |
| `#/review` | 审核队列 `ReviewPage` | 待审核评估、按岗位筛选、通过/人才池/淘汰并展示飞书同步摘要 |
| `#/settings` | 设置 `SettingsPage` | 版本化配置：阈值、软筛权重、质量 Rubric、硬筛规则 DSL、标签体系、LLM/数据源/字段映射、飞书连接器与同步队列、版本历史/回滚/审计 |
| `#/components` | 组件规范 `ComponentsPage` | 自研组件与交互状态展示 |

候选人详情抽屉（`CandidateDrawer`）展示：匹配分/质量分、AI 建议与人工审核状态、画像标签、硬筛逐条结果、岗位匹配维度（权重/评分/证据）、质量维度、建议面试追问、简历 Markdown，并可直接审核。

## 后端 API 接入

- 基地址：`VITE_API_BASE_URL`，未设置时默认 `http://localhost:8000`；所有请求走 `/api`。
- API 客户端：`frontend/src/lib/api.ts`（类型、`ApiError`、统一 `apiRequest`、文件表单上传）。
- 后端 CORS：`settings.cors_origins` 加上本地开发 `allow_origin_regex`（`http(s)://localhost|127.0.0.1` 任意端口）。
- 页面状态：加载 / 空 / 错误 / 重试状态齐全；审核与配置保存会写回后端并刷新；上传、任务、评估轮询在离开页面时清理定时器。
- 设置页保存：`PUT /config/draft` 保存草稿、`POST /config/publish` 发布、`POST /config/rollback/{id}` 回滚；字段映射 JSON 在提交前本地解析校验，失败时阻止请求并提示。
- 设置页未保存保护：通过 `DirtyContext` 在导航离开时确认，并监听 `beforeunload`。

## 前端配置校验

`frontend/src/pages/settings/configSchema.ts` 在提交前校验：

- 阈值与人才池分数线为 0–100 数字；
- 软筛权重 / 质量 Rubric 非空、key 唯一、权重 > 0；
- 硬筛规则每组至少一个条件，字段/操作符/值完整（`in / not_in / contains` 至少一个值）；
- 标签维度 key 唯一、标签值非空且不重复；
- LLM provider/model/base_url 非空且 URL 协议合法；
- 字段映射与数据源开关类型合法。

后端 `normalize_config` 仍是最终权威校验（含默认值合并与规范化）。

## 目录结构

```text
frontend/src/
├── main.tsx                    # app.css + workspace.css + HashRouter
├── App.tsx                     # 路由表（8 个页面）
├── lib/
│   ├── api.ts                  # 后端 API 客户端与类型
│   ├── format.ts               # 标签/分数字段解析、状态文案、同步摘要
│   └── gsap.ts                 # GSAP / ScrollTrigger / useGSAP
├── context/                    # DirtyContext、CommandPaletteContext
├── hooks/usePageAnimations.ts  # 页面入场、表格行、滚动显现
├── ui/                         # 自研 Apple HIG 组件库
├── components/
│   ├── AppShell.tsx            # 侧栏 + 顶栏 + 离开确认
│   ├── CommandPalette.tsx      # ⌘K 命令面板
│   ├── Drawer.tsx              # 通用右侧抽屉
│   ├── CandidateDrawer.tsx     # 候选人画像 + 审核
│   ├── CountUp.tsx
│   └── Icons.tsx               # 内联 SVG 图标
├── pages/
│   ├── DashboardPage.tsx
│   ├── ImportPage.tsx
│   ├── JobsPage.tsx
│   ├── RunsPage.tsx
│   ├── CandidatesPage.tsx
│   ├── ReviewPage.tsx
│   ├── SettingsPage.tsx
│   ├── ComponentsPage.tsx
│   └── settings/
│       ├── configSchema.ts
│       ├── BasicConfigSections.tsx
│       ├── HardFilterSection.tsx
│       ├── TagsSection.tsx
│       ├── IntegrationsSection.tsx
│       └── VersionsSection.tsx
└── styles/
    ├── app.css                 # Apple HIG token 与基础组件
    └── workspace.css           # 业务页面、抽屉、配置编辑器样式
```

## 动效

- 页面区块 `[data-reveal]` 交错淡入上移，表格行 `[data-table-row]` 交错淡入，低区 `[data-scroll-reveal]` 用 `ScrollTrigger.batch` 显现。
- 抽屉 `xPercent` 滑入并清理 transform；命令面板缩放淡入；统计数字 `CountUp` 滚动。
- 所有动效在 `prefers-reduced-motion: reduce` 下跳过，CSS 同时禁用过渡。

## 已知限制

- 无账号体系（个人工具定位）；若部署到公网需在反向代理层加访问控制。
- 真实大模型调用与真实飞书建表/同步需要本机配置对应凭据；未配置时界面会显示后端返回的错误与重试入口。
- 不支持扫描版 PDF / 图片简历 OCR（后端明确拒绝并提示）。
