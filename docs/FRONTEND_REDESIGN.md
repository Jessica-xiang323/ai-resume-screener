# 前端重构说明（Phase 1 · Semi Design + HashRouter）

## 技术栈

| 项 | 选型 |
| --- | --- |
| 构建 | Vite（`base: "./"`，兼容 GitHub Pages 子路径） |
| 框架 | React 19 + TypeScript |
| 组件库 | `@douyinfe/semi-ui`（React 19 adapter 在 `main.tsx` 第一行导入） |
| 路由 | `react-router-dom` 的 `HashRouter` |
| 表单校验 | React Hook Form + Zod（本地极简 Zod resolver，不引入 `@hookform/resolvers`） |
| 动效 | GSAP + `@gsap/react`（`useGSAP` + `ScrollTrigger`） |
| 表格方案 | Semi Table（分页）；评估结论暂不迁移 VTable，见 [`VTABLE_EVALUATION.md`](./VTABLE_EVALUATION.md) |

### GSAP 交互效果

- **页面入场**：`usePageAnimations` 对 `[data-reveal]` 区块做透明度 + 上移交错入场（0.55s `power3.out`，0.07s stagger）
- **滚动显现**：`[data-scroll-reveal]` 通过 `ScrollTrigger.batch` 在进入视口时批量揭示（工作台下方区域）
- **数字滚动**：`CountUp` 使用 GSAP tween 对工作台统计数字和优选匹配分做 0→目标值滚动（`power3.out`）
- **表格行交错**：候选人筛选/搜索变化时 Semi Table 行做 0.35s 交错淡入
- **弹窗详情**：候选人详情 Modal 内容及子项使用 `useGSAP` 作用域动画
- **设置页**：切换 Tab / 重置表单时 pane 内容淡入上移；侧栏导航、顶栏、按钮/图标 hover/active 微交互
- **降级**：所有 GSAP 动效在 `prefers-reduced-motion: reduce` 下跳过，CSS 亦禁用过渡动画
- 所有 `useGSAP` 使用 scope 与自动 cleanup（revert），避免 React 卸载后的残留动画与 ScrollTrigger

### 依赖精简

只保留实际运行所需的依赖，已移除以下无用/替代项：
- `@visactor/vtable`、`@visactor/react-vtable`（评估后不迁移，保留会增大安装体积）
- `@douyinfe/semi-icons`（图标使用 `src/components/Icons.tsx` 内联 SVG）
- `@hookform/resolvers`（使用 `src/pages/settings/resolver.ts` 的极简 Zod resolver）

当前运行时依赖 8 个：`react`、`react-dom`、`react-router-dom`、`@douyinfe/semi-ui`、`react-hook-form`、`zod`、`gsap`、`@gsap/react`。

`main.tsx` 入口顺序：`@douyinfe/semi-ui/react19-adapter` → `semi.min.css` → 全局样式 → `ConfigProvider` + `HashRouter`。

## 设计方向

- 采用 **Apple 设计语言**：`#f5f5f7` 浅灰画布、半透明毛玻璃侧栏/顶栏、SF 字体栈、大号紧排标题、克制的分隔线与留白。
- **不使用卡片套卡片**：每个内容区只保留一层白色分组容器，内部全部采用扁平列表行 + 细分隔线（统计组、候选人行、流水线步骤、岗位概览、连接器列表均为行式布局）。
- 品牌标识使用根目录 `logo.png`（已复制到 `frontend/public/logo.png`），用于侧栏品牌、页面 favicon。
- 强调色：Apple 蓝 `#0071e3` 作为主操作与选中态，辅以橙/绿/紫状态色；按钮圆角 10px、系统控件观感、标签小圆角。
- 设置页 Tab 采用 iOS 分段控件样式；底部保存栏为半透明悬浮毛玻璃条。
- 统一设计 token 定义在 `frontend/src/styles/app.css`，并对 Semi 组件做 Apple 化样式覆写。

## 页面与路由

| 路由 | 页面 | 内容 |
| --- | --- | --- |
| `#/` | 工作台 `DashboardPage` | 欢迎区、4 个统计卡片、待审核候选人列表、筛选流水线、岗位概览、本周优选（静态 mock） |
| `#/candidates` | 候选人列表 `CandidatesPage` | Semi Table：姓名、学历、匹配分数、标签（Tag 渲染）、状态；搜索/状态筛选/分页；候选人详情 Modal |
| `#/settings` | 设置 `SettingsPage` | Semi Tabs 四个 Tab：硬筛规则 / 软筛权重 / 标签体系 / 外部集成；RHF + Zod 校验；固定底部保存栏 |

本阶段**不调用任何后端 API**，不实现 OAuth；页面数据来自 `src/data/mock.ts`，设置保存到浏览器 `localStorage`（key：`ai-resume-screener-settings-v1`）。

## 设置页校验规则（Zod）

- 硬筛规则：学历阈值为正整数 1–10；年龄上限整数 18–65；最低工作年限整数 0–40
- 软筛权重：四个维度权重均为正整数 1–100；通过阈值整数 0–100；页面显示权重合计
- 标签体系：岗位方向、资历层级至少各选 1 项；自定义标签限 120 字符、仅中英文数字与逗号
- 外部集成：飞书同步开关、多维表格名称 2–40 字符、同步方式枚举 `auto | manual`

## 交互细节

- 保存按钮仅在 `draft !== saved`（dirty）时可点击；放弃修改会重置为上次保存值并重新挂载表单
- 未保存时离开页面：侧栏导航通过 `DirtyContext` 弹出确认；浏览器关闭/刷新触发 `beforeunload`
- 保存成功使用 Semi `Toast.success("保存成功")`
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
    ├── main.tsx                # Semi React19 adapter + ConfigProvider + HashRouter
    ├── App.tsx                 # 路由表
    ├── styles/app.css          # 设计 token 与样式（Apple 风格）
    ├── context/DirtyContext.tsx
    ├── lib/gsap.ts             # GSAP / ScrollTrigger / useGSAP 注册与降级检测
    ├── hooks/usePageAnimations.ts
    ├── components/
    │   ├── AppShell.tsx        # 侧栏 + 顶栏 + 离开确认 + 入场动效
    │   ├── CountUp.tsx         # 数字滚动组件
    │   └── Icons.tsx
    ├── data/mock.ts            # 静态 mock + 1000 行生成器
    └── pages/
        ├── DashboardPage.tsx
        ├── CandidatesPage.tsx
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
