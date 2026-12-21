# 前端重构说明（自研 Apple HIG 组件 + HashRouter）

## 技术栈

| 项 | 选型 |
| --- | --- |
| 构建 | Vite（`base: "./"`，兼容 GitHub Pages 子路径） |
| 框架 | React 19 + TypeScript |
| 组件库 | **自研 Apple HIG 组件库**（`src/ui/`，无第三方 UI 框架） |
| 路由 | `react-router-dom` 的 `HashRouter` |
| 表单校验 | React Hook Form + Zod（本地极简 Zod resolver，不引入 `@hookform/resolvers`） |
| 动效 | GSAP + `@gsap/react`（`useGSAP` + `ScrollTrigger`） |
| 表格方案 | 自研 Table 组件（粘性表头、排序、空状态）；评估结论暂不迁移 VTable，见 [`VTABLE_EVALUATION.md`](./VTABLE_EVALUATION.md) |

### GSAP 交互效果

- **页面入场**：`usePageAnimations` 对 `[data-reveal]` 区块做透明度 + 上移交错入场（0.55s `power3.out`，0.07s stagger）
- **滚动显现**：`[data-scroll-reveal]` 通过 `ScrollTrigger.batch` 在进入视口时批量揭示（工作台下方区域）
- **数字滚动**：`CountUp` 使用 GSAP tween 对工作台统计数字和优选匹配分做 0→目标值滚动（`power3.out`）
- **表格行交错**：候选人筛选/搜索变化时自研 Table 行做 0.35s 交错淡入
- **弹窗详情**：候选人详情 Modal 内容及子项使用 `useGSAP` 作用域动画
- **设置页**：切换 Tab / 重置表单时 pane 内容淡入上移；侧栏导航、顶栏、按钮/图标 hover/active 微交互
- **降级**：所有 GSAP 动效在 `prefers-reduced-motion: reduce` 下跳过，CSS 亦禁用过渡动画
- 所有 `useGSAP` 使用 scope 与自动 cleanup（revert），避免 React 卸载后的残留动画与 ScrollTrigger

### 依赖精简

只保留实际运行所需的依赖，已移除以下无用/替代项：
- `@visactor/vtable`、`@visactor/react-vtable`（评估后不迁移）
- `@douyinfe/semi-ui`（改用自研 Apple HIG 组件，移除 221 个传递依赖；生产 CSS 从 702KB 降至约 29KB，JS 从 1.05MB 降至约 516KB）
- `@douyinfe/semi-icons`（图标使用 `src/components/Icons.tsx` 内联 SVG）
- `@hookform/resolvers`（使用 `src/pages/settings/resolver.ts` 的极简 Zod resolver）

当前运行时依赖 7 个：`react`、`react-dom`、`react-router-dom`、`react-hook-form`、`zod`、`gsap`、`@gsap/react`。

`main.tsx` 入口：`./styles/app.css` → `HashRouter` → `App`；全局无第三方 UI 样式依赖。

## 设计方向（纯 Apple HIG）

- **总体**：macOS / Apple HIG 语言——`#f5f5f7` 系统灰画布、毛玻璃侧栏 `rgba(246,246,248,.86)`、SF Pro / 苹方字体栈、系统蓝 `#007aff`、语义色（绿/红/橙/紫/青）、`rgba(60,60,67,0.12)` 细分隔线、4pt 间距网格、8/12px 圆角。
- **组件**：完全自研（不再使用 Semi 或其它第三方 UI 库），统一尺寸、焦点环、禁用/加载/按压态：
  - `Button`（primary / secondary / ghost / danger，sm 28 / md 32 / lg 38）
  - `TextField` / `TextArea` / `NumberField`
  - `Select`（单选/多选原生感弹出菜单）
  - `Switch`（iOS/macOS 开关）
  - `SegmentedControl`（滑块指示器）
  - `Table`（粘性表头、排序、行 hover、空状态）
  - `Tag`（Apple 语义色 toned 胶囊）、`toast`（顶部胶囊 Toast）
- **工作台**：产品化审核台——大标题问候、摘要指标分组（在招岗位/候选人/待审核/人才池）、「需要你审核」列表带行内 `通过 / 人才池 / 淘汰` 操作、右侧「岗位与进度」进度条分组。
- **候选人页**：工具栏 SegmentedControl 视图切换 + 原生搜索框 + 自研 Table（粘性表头/分数排序）；点击行从右侧滑出 macOS Inspector 风格详情抽屉，带通过 / 加入人才池 / 淘汰操作。
- **设置页**：macOS System Settings 式布局——左侧图标分类导航，右侧内嵌分组表单行（标签说明左、控件右），底部毛玻璃保存栏；Tab 切换淡入。
- **命令面板**：`⌘K` / `Ctrl+K` Spotlight 风格搜索跳转工作台、候选人、设置、组件规范及占位动作，支持 ↑↓ / Enter / Esc。
- **动效**：GSAP 页面入场、滚动显现、数字滚动、表格行交错、详情抽屉滑入、命令面板缩放淡入；全部支持 `prefers-reduced-motion` 降级。
- **参考图**：`docs/references/deeptutor-overview.png`。
- 设计 token 与组件样式统一定义在 `frontend/src/styles/app.css`。

## 页面与路由

| 路由 | 页面 | 内容 |
| --- | --- | --- |
| `#/` | 工作台 `DashboardPage` | 欢迎区、4 个统计卡片、待审核候选人列表、筛选流水线、岗位概览、本周优选（静态 mock） |
| `#/candidates` | 候选人列表 `CandidatesPage` | 自研 Table：姓名、学历、匹配分数、标签（Tag 渲染）、状态；SegmentedControl 视图 + 搜索；右侧详情抽屉（Drawer） |
| `#/settings` | 设置 `SettingsPage` | macOS System Settings 式左侧分类 + 右侧分组设置行：硬筛规则 / 软筛权重 / 标签体系 / 外部集成；RHF + Zod 校验；底部保存栏 |
| `#/components` | 组件规范 `ComponentsPage` | 自研 Apple HIG 组件展示：Button / Tag / TextField / NumberField / Switch / Select / SegmentedControl / Table / Toast |

本阶段**不调用任何后端 API**，不实现 OAuth；页面数据来自 `src/data/mock.ts`，设置保存到浏览器 `localStorage`（key：`ai-resume-screener-settings-v1`）。可通过 `⌘K` 命令面板跳转组件规范页。

## 设置页校验规则（Zod）

- 硬筛规则：学历阈值为正整数 1–10；年龄上限整数 18–65；最低工作年限整数 0–40
- 软筛权重：四个维度权重均为正整数 1–100；通过阈值整数 0–100；页面显示权重合计
- 标签体系：岗位方向、资历层级至少各选 1 项；自定义标签限 120 字符、仅中英文数字与逗号
- 外部集成：飞书同步开关、多维表格名称 2–40 字符、同步方式枚举 `auto | manual`

## 交互细节

- 保存按钮仅在 `draft !== saved`（dirty）时可点击；放弃修改会重置为上次保存值并重新挂载表单
- 未保存时离开页面：侧栏导航通过 `DirtyContext` 弹出确认；浏览器关闭/刷新触发 `beforeunload`
- 保存成功使用自研顶部胶囊 Toast（`toast.success("保存成功")`）
- 保存后写入 `localStorage`，刷新页面仍保留

## 目录结构

```text
frontend/
├── index.html
├── vite.config.ts
├── tsconfig.json
├── public/
│   ├── logo.png                # 根目录 logo.png
│   └── icons/connectors/       # 连接器图标（飞书/Moka/北森）
└── src/
    ├── main.tsx                # HashRouter + App（无第三方 UI 依赖）
    ├── App.tsx                 # 路由表
    ├── styles/app.css          # Apple HIG 设计 token 与组件样式
    ├── context/
    │   ├── DirtyContext.tsx
    │   └── CommandPaletteContext.tsx
    ├── lib/gsap.ts             # GSAP / ScrollTrigger / useGSAP 注册与降级检测
    ├── hooks/usePageAnimations.ts
    ├── ui/                     # 自研 Apple HIG 组件库
    │   ├── Button.tsx  Tag.tsx  TextField.tsx  NumberField.tsx
    │   ├── Switch.tsx  Select.tsx  SegmentedControl.tsx  Table.tsx
    │   ├── toast.tsx   index.ts
    ├── components/
    │   ├── AppShell.tsx        # 侧栏 + 顶栏 + 离开确认 + 入场动效
    │   ├── CommandPalette.tsx  # Spotlight 风格命令面板
    │   ├── CountUp.tsx         # 数字滚动组件
    │   └── Icons.tsx
    ├── data/mock.ts            # 静态 mock + 1000 行生成器
    └── pages/
        ├── DashboardPage.tsx
        ├── CandidatesPage.tsx
        ├── ComponentsPage.tsx  # 组件规范展示
        ├── SettingsPage.tsx
        └── settings/
            ├── schema.ts       # Zod schema / 默认值 / localStorage
            ├── resolver.ts     # 本地 Zod resolver
            ├── fields.tsx
            ├── HardFilterForm.tsx
            ├── SoftWeightsForm.tsx
            ├── TagSchemaForm.tsx
            └── IntegrationsForm.tsx
```

## 运行与构建

```bash
cd frontend
npm install
npm run dev        # Vite 开发服务器
npm run typecheck  # tsc -b
npm run build      # 输出 dist/（相对路径，可部署 GitHub Pages）
```

> 旧 Next.js 前端已按重构要求移除；`backend/` 与旧 Streamlit `src/` 不受影响。
