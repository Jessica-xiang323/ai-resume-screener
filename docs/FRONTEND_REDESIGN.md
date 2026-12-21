# 前端说明（Apple HIG × Linear + 插件体系）

## 技术栈

| 项 | 选型 |
| --- | --- |
| 构建 | Vite 6（`base: "./"`，兼容 GitHub Pages 子路径） |
| 框架 | React 19 + TypeScript（`strict` + `noUnusedLocals`） |
| 组件库 | 自研 UI（`src/ui/`，无第三方 UI 框架） |
| 路由 | `react-router-dom` v6 `HashRouter` |
| 数据 | `fetch` 客户端（`src/lib/api.ts`），全部调用本地 FastAPI 后端 |
| 动效 | GSAP + `@gsap/react`，尊重 `prefers-reduced-motion` |

运行时依赖仅 5 个：`react`、`react-dom`、`react-router-dom`、`gsap`、`@gsap/react`。样式只保留 `app.css`（token + 组件）与 `workspace.css`（外壳 + 页面 + 抽屉）。

## 界面方向（Apple HIG × Linear）

- **Apple HIG 基础**：`#f5f5f7` 系统分组画布、SF Pro / 苹方字体栈、白色表面、`#d2d2d7` 边框、8/12px 圆角、系统蓝 `#0071e3`、清晰的禁用/焦点/按压态。
- **Linear 精度**：紧凑但舒展的间距体系、1px 细边框与低阴影分层、克制的渐变与图标、键盘优先（⌘K 命令面板）、无装饰性噪点或彩色壁纸。
- **顶部工具栏**：全宽半透明毛玻璃（`blur(20px)`）顶栏 + 1px 底边；品牌左、Apple 分段式胶囊页签居中（激活项白底系统蓝图标）、⌘K 搜索右。
- **图标**：自研 1.7 描边 SF Symbols 风格线性图标；Logo 缩放到 256px/29KB 放入 8px 圆角 App Icon 容器。
- **按钮**：统一 28/34/38px 高度（小/中/大），主按钮系统蓝渐变 + 1px 边 + 细高光，禁用为中性灰；次按钮白底描边；文字按钮系统蓝。
- **卡片与间距**：内容使用标准白色卡片（1px `#e5e5ea` 描边、12px 圆角、极浅阴影）；页头 22px、卡片间 16px、分组内行 14–16px，统一 4pt 网格。
- **下拉选择**：`Select` 通过 React Portal 渲染到 `document.body`，按触发器位置 fixed 定位并可自动向上展开，不会被卡片层级裁剪或遮挡。

## 云端模型配置

前端 `src/lib/providers.ts` 内置 5 个 OpenAI 兼容云端厂商预设，每个厂商带 CDN 图标与模型列表：

| 厂商 | 图标 CDN | API Key 环境变量 |
| --- | --- | --- |
| 智谱 AI | `https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/zhipu-color.svg` | `ZHIPU_API_KEY` |
| DeepSeek | `.../deepseek-color.svg` | `DEEPSEEK_API_KEY` |
| OpenAI | `.../openai.svg` | `OPENAI_API_KEY` |
| 通义千问 | `.../qwen-color.svg` | `DASHSCOPE_API_KEY` |
| Kimi | `.../moonshot.svg` | `MOONSHOT_API_KEY` |

- 用户只需点选厂商卡片，再从下拉选择模型；`base_url` 由厂商预设自动带出，不再手填 provider/model/URL。
- 设置页提供密码输入框保存/清除 API Key，并可一键「测试连接」；保存后 Key 通过 Fernet（AES + HMAC）加密写入 `backend/data/llm_credentials.json`，密钥文件权限为 0600，接口从不回显明文。
- 后端 `GET /api/config` 返回 `llm.provider`、`llm.api_keys`（各厂商 Key 是否已配置，仅布尔值）；`PUT /api/llm/key`、`DELETE /api/llm/key/{provider}` 管理加密凭据；`POST /api/llm/test` 用当前厂商/模型发送一次最小请求验证连接。
- 后端 `resolve_llm_api_key(provider)` 优先读取加密凭据，其次读取对应环境变量（`ZHIPU_API_KEY` / `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `DASHSCOPE_API_KEY` / `MOONSHOT_API_KEY`）。`.env.example` 已列出全部变量名。

## 飞书插件体系

飞书集成打包为独立插件，可被注册表发现并通过统一接口调用：

```text
backend/app/plugins/
├── registry.py              # 读取 */plugin.json、加载 app.plugins.<id>.plugin、分发动作
└── feishu/
    ├── plugin.json          # id/name/version/vendor/description/icon/actions
    └── plugin.py            # build_state(db) + run_action(db, action, payload)
```

- `plugin.json` 使用官方飞书 CDN 图标：`https://www.feishu.cn/favicon.ico`。
- API：`GET /api/plugins` 返回插件清单 + 实时状态（是否安装/已授权/已建表、待同步/已同步/失败计数、下一个主动作）；`POST /api/plugins/{plugin_id}/actions/{action}` 执行 `connect` / `create_table` / `sync`。
- 前端设置页读取插件清单渲染插件卡片（图标、名称、版本、说明、状态与单一主动作按钮），授权后自动轮询更新状态；不再调用旧的飞书专用接口。
- 同目录下还打包了 `moka/` 与 `beisen/` 插件清单：使用官方 CDN 图标（`https://www.mokahr.com/favicon.ico`、`https://www.beisen.com/favicon.ico`），状态明确显示「需企业授权」且不可执行同步；真实接入仍需企业开放平台凭证与接口文档。
- 旧的 `/api/feishu/*` 与 `/api/connectors` 保留兼容；`connectors` 响应已移除指向已删除本地图标的字段。

## 岗位需求与业务方需求

- 岗位编辑抽屉（`JobEditorDrawer`）提供结构化表单：岗位名称/部门/城市/状态/招聘人数/紧急程度；JD 原文与 AI 解析；必备要求、核心职责、核心要求、加分项（每行一条）；业务背景、用人偏好、内部备注；岗位资料（文档 / FAQ / 面试要点）。
- AI 解析 JD 会直接回填必备/核心/加分项；业务背景、用人偏好与内部备注作为岗位匹配上下文保存，内部备注不进入飞书同步。
- 工作台岗位卡片展示「必备 / 核心」要求数量与最近筛选进度。

## 页面与路由

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `#/` | 工作台 `DashboardPage` | 4 项统计、待审核列表（整行点击打开候选人抽屉审核）、岗位卡片（点击编辑、「开始筛选」创建任务） |
| `#/candidates` | 候选人 `CandidatesPage` | 待审核 / 全部 / 已通过 / 人才池；搜索、多岗位时显示岗位筛选；点击行打开详情抽屉审核 |
| `#/settings` | 设置 `SettingsPage` | 筛选标准（匹配通过分、学历要求）、人才池最低质量分、模型配置（厂商卡片 + 模型下拉 + API Key 状态）、插件（飞书同步）；右上角单一「保存设置」 |
| `#/import` | 导入简历 `ImportPage` | 上传文件与粘贴文本二选一；已解析简历列表与 Markdown/JSON 查看 |
| `#/runs` | 筛选任务 `RunsPage` | 从岗位「开始筛选」进入；运行中轮询、任务详情抽屉与评估明细 |
| `#/review` | 重定向 | 跳转到 `#/candidates?view=review` |
| `#/jobs` | 重定向 | 跳转到 `#/`（岗位已并入工作台） |

## 设置保存

- 读取已生效配置 → 本地编辑 → 一次点击「保存设置」：`PUT /config/draft` 后立即 `POST /config/publish`。
- 界面不显示版本、草稿、发布、回滚、审计、硬筛 DSL、权重/Rubric、标签编辑、字段映射等内部概念；这些字段原样保留在后端配置中。
- 修改未保存时，导航离开会确认；关闭/刷新触发 `beforeunload`。

## 目录结构

```text
frontend/src/
├── main.tsx                    # app.css + workspace.css + HashRouter
├── App.tsx                     # 路由表
├── lib/
│   ├── api.ts                  # 后端 API 客户端与类型
│   ├── providers.ts            # 云端模型厂商预设与 CDN 图标
│   ├── format.ts               # 标签/分数字段解析、状态文案
│   └── gsap.ts                 # GSAP / ScrollTrigger / useGSAP
├── context/                    # DirtyContext、CommandPaletteContext
├── hooks/usePageAnimations.ts  # 页面入场、表格行、滚动显现
├── ui/                         # 自研组件（Select 使用 Portal）
├── components/
│   ├── AppShell.tsx            # 顶栏 + 主导航 + 离开确认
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
│   └── RunsPage.tsx
└── styles/
    ├── app.css                 # Apple HIG token 与自研 UI 组件
    └── workspace.css           # 工具栏、页面、抽屉、响应式
```

## 已知限制

- 无账号体系（个人工具定位）；公网部署需在反向代理层加访问控制。
- 真实大模型调用需要对应厂商的 API Key；未配置时设置页显示“未配置”，调用返回明确错误。
- 不支持扫描版 PDF / 图片简历 OCR。
- 软筛权重、Rubric、标签维度、字段映射等高级配置保留在后端默认配置中，界面不暴露。
