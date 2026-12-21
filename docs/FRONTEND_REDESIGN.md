# 前端重构说明（Phase 1 · Semi Design + HashRouter）

## 技术栈

| 项 | 选型 |
| --- | --- |
| 构建 | Vite（`base: "./"`，兼容 GitHub Pages 子路径） |
| 框架 | React 19 + TypeScript |
| 组件库 | `@douyinfe/semi-ui`（React 19 adapter 在 `main.tsx` 第一行导入） |
| 路由 | `react-router-dom` 的 `HashRouter` |
| 表单校验 | React Hook Form + Zod（本地极简 Zod resolver，不引入 `@hookform/resolvers`） |
| 表格方案 | Semi Table（分页）；评估结论暂不迁移 VTable，见 [`VTABLE_EVALUATION.md`](./VTABLE_EVALUATION.md) |

### 依赖精简

只保留实际运行所需的依赖，已移除以下无用/替代项：
- `@visactor/vtable`、`@visactor/react-vtable`（评估后不迁移，保留会增大安装体积）
- `@douyinfe/semi-icons`（图标使用 `src/components/Icons.tsx` 内联 SVG）
- `@hookform/resolvers`（使用 `src/pages/settings/resolver.ts` 的极简 Zod resolver）

当前运行时依赖仅 6 个：`react`、`react-dom`、`react-router-dom`、`@douyinfe/semi-ui`、`react-hook-form`、`zod`。

`main.tsx` 入口顺序：`@douyinfe/semi-ui/react19-adapter` → `semi.min.css` → 全局样式 → `ConfigProvider` + `HashRouter`。

## 设计方向

- 参考 HKUDS DeepTutor 的清晰留白与卡片化工作台布局，替换旧版深色 Hero 视觉。
- 品牌标识使用根目录 `logo.png`（已复制到 `frontend/public/logo.png`），用于侧栏品牌、页面 favicon。
- 浅色工作台：白色侧栏 + `#f5f7fb` 画布 + 白色圆角卡片 + 蓝/橙品牌强调色（取自 logo 蓝橙双人图形）。
- 统一设计 token 定义在 `frontend/src/styles/app.css`，并对 Semi 组件做圆角、主色与表格样式覆写。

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
    ├── styles/app.css          # 设计 token 与样式
    ├── context/DirtyContext.tsx
    ├── components/
    │   ├── AppShell.tsx        # 侧栏 + 顶栏 + 离开确认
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
