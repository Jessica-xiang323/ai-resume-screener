# 前端说明（自研 Apple HIG + 简洁工作流）

## 技术栈

| 项 | 选型 |
| --- | --- |
| 构建 | Vite 6（`base: "./"`，兼容 GitHub Pages 子路径） |
| 框架 | React 19 + TypeScript（`strict` + `noUnusedLocals`） |
| 组件库 | **自研 Apple HIG 组件库**（`src/ui/`，无第三方 UI 框架） |
| 路由 | `react-router-dom` v6 `HashRouter` |
| 数据 | `fetch` 客户端（`src/lib/api.ts`），全部调用本地 FastAPI 后端 |
| 动效 | GSAP + `@gsap/react`（`useGSAP` + `ScrollTrigger`），尊重 `prefers-reduced-motion` |

运行时依赖仅 5 个：`react`、`react-dom`、`react-router-dom`、`gsap`、`@gsap/react`。

## 界面方向

- 顶部胶囊导航（工作台 / 候选人 / 设置），去掉侧栏、顶栏状态、通知、用户区等多余 chrome。
- Apple 浅色系统视觉：`#f5f5f7` 画布、白色 16px 圆角卡片、细分隔线、SF Pro / 苹方字体栈、系统蓝主按钮、语义色标签。
- 每个页面只保留一个主要动作；其余操作通过点击整行/整卡完成（例如点击候选人行审核、点击岗位卡片编辑）。
- 自研组件（`src/ui/`）：`Button`、`Tag`、`TextField` / `TextArea`、`NumberField`、`Switch`、`Select`、`SegmentedControl`、`Table`、`toast`。
- 自研交互组件：`Drawer`（右侧详情面板）、`CandidateDrawer`（候选人画像 + 审核）、`JobEditorDrawer`（岗位编辑）、`CommandPalette`（⌘K）。

## 页面与路由

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `#/` | 工作台 `DashboardPage` | 4 项统计、待审核列表（整行点击打开候选人抽屉审核）、岗位卡片（点击编辑、「开始筛选」创建任务） |
| `#/candidates` | 候选人 `CandidatesPage` | 待审核 / 全部 / 已通过 / 人才池；搜索、按岗位筛选（多岗位时才显示）；点击行打开详情抽屉审核 |
| `#/settings` | 设置 `SettingsPage` | 仅三块：筛选标准（匹配通过分、学历要求）、人才池最低质量分、飞书同步（已连接则一键同步）；右上角单一「保存设置」 |
| `#/import` | 导入简历 `ImportPage` | 从工作台/候选人进入；上传文件与粘贴文本二选一；已解析简历列表与 Markdown/JSON 查看 |
| `#/runs` | 筛选任务 `RunsPage` | 从岗位「开始筛选」或 ⌘K 进入；运行中轮询、任务详情抽屉与评估明细 |
| `#/review` | 重定向 | 跳转到 `#/candidates?view=review` |
| `#/jobs` | 重定向 | 跳转到 `#/`（岗位已并入工作台） |
| `#/components` | 组件规范 `ComponentsPage` | 隐藏的设计系统展示页 |

## 后端 API 接入

- 基地址：`VITE_API_BASE_URL`，未设置时默认 `http://localhost:8000`；所有请求走 `/api`。
- API 客户端：`frontend/src/lib/api.ts`（类型、`ApiError`、统一 `apiRequest`、文件上传）。
- 后端 CORS：`settings.cors_origins` 加上本地开发 `allow_origin_regex`（`http(s)://localhost|127.0.0.1` 任意端口）。
- 设置保存：读取已生效配置 → 修改后直接 `PUT /config/draft` 再 `POST /config/publish`，界面只显示「保存设置」，**不暴露版本、草稿、发布、回滚、审计等概念**；后端仍保留内部存储模型以支持筛选任务快照。
- 设置页只编辑常用字段（`match_threshold`、`talent_pool.min_quality`、学历硬筛条件），其余后端配置字段原样保留。
- 飞书：根据状态只显示一个主按钮（连接飞书 → 创建同步表格 → 同步到飞书）；授权完成后自动轮询状态并显示授权链接兜底。

## 目录结构

```text
frontend/src/
├── main.tsx                    # app.css + workspace.css + HashRouter
├── App.tsx                     # 路由表
├── lib/
│   ├── api.ts                  # 后端 API 客户端与类型
│   ├── format.ts               # 标签/分数字段解析、状态文案、同步摘要
│   └── gsap.ts                 # GSAP / ScrollTrigger / useGSAP
├── context/                    # DirtyContext、CommandPaletteContext
├── hooks/usePageAnimations.ts  # 页面入场、表格行、滚动显现
├── ui/                         # 自研 Apple HIG 组件库
├── components/
│   ├── AppShell.tsx            # 顶部导航 + 离开确认
│   ├── CommandPalette.tsx      # ⌘K 命令面板
│   ├── Drawer.tsx              # 通用右侧抽屉
│   ├── CandidateDrawer.tsx     # 候选人画像 + 审核
│   ├── JobEditorDrawer.tsx     # 岗位新建/编辑
│   ├── CountUp.tsx
│   └── Icons.tsx
├── pages/
│   ├── DashboardPage.tsx
│   ├── CandidatesPage.tsx
│   ├── SettingsPage.tsx
│   ├── ImportPage.tsx
│   ├── RunsPage.tsx
│   └── ComponentsPage.tsx
└── styles/
    ├── app.css                 # Apple HIG token 与基础组件
    └── workspace.css           # 页面、抽屉、设置、响应式
```

## 已知限制

- 无账号体系（个人工具定位）；若部署到公网需在反向代理层加访问控制。
- 真实大模型调用与飞书写入需要本机配置凭据；未配置时界面显示后端错误与重试入口。
- 不支持扫描版 PDF / 图片简历 OCR。
- 高级配置（软筛权重、Rubric、标签维度、模型、字段映射等）仍保存在后端默认配置中，界面不再暴露。
