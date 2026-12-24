---
kind: architecture
id: architecture:frontend
status: current
owner: frontend
verified_by: [backend/tests/test_docs.py, frontend/src/themes/apple/appleTheme.ts]
---

# 前端架构

Vite 6 + React 19 + TypeScript strict 的单页应用（HashRouter）。界面以 Astryx 设计系统为基础，主题为本地 Apple HIG × Linear 映射；仅 React Bits vendored 组件使用 Tailwind utilities。

## 入口与路由

```text
frontend/src/
├── main.tsx                 导入 app.css → Astryx reset/astryx.css → workspace.css，包裹 Theme
├── App.tsx                  路由与全局 Provider
├── astryx-themes.ts         `astryx theme` 生成，勿手改
├── themes/apple/            本地主题源码、descriptor 与构建产物 apple.css/apple.js
├── context/                 AuthContext、CommandPaletteContext、DirtyContext
├── components/              AppShell、AuthGate、Drawer、CandidateDrawer、JobEditorDrawer、CommandPalette、Icons、AssistantAvatar、react-bits/
├── pages/                   Dashboard、Candidates、Import、Runs、Settings、ChatPage、ProfilePage
├── ui/                      业务组件封装 + `.doc.mjs` 文档
├── lib/                     api.ts、providers.ts、format.ts、gsap.ts
└── styles/                  app.css（token + 基础 + 布局 + 自研组件）、workspace.css（壳层/页面/响应式）
```

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `/` | DashboardPage | 工作台统计、待审核列表、岗位卡片、开始筛选、岗位编辑抽屉；支持 `?new=1` 与 `?edit=<id>` |
| `/candidates` | CandidatesPage | 待审核 / 全部 / 已通过 / 人才池；搜索与岗位筛选；候选人抽屉审核 |
| `/assistant` | ChatPage | 全幅助手工作区：可折叠会话栏 + 顶部上下文仪表 + 消息区 + PromptBar |
| `/profile` | ProfilePage | 个人主页：头像、显示名称、统计、精选岗位、筛选活动热力图、账号设置、邀请码 |
| `/settings` | SettingsPage | 筛选标准、人才池、模型厂商与加密 Key、插件列表 |
| `/import` | ImportPage | 拖拽/选择文件或粘贴文本；后台解析列表与详情抽屉 |
| `/runs` | RunsPage | 任务列表、新建筛选、任务详情抽屉与候选人审核 |
| `/jobs` → `/` · `/review` → `/candidates?view=review` | 重定向 | 兼容旧入口 |

## 壳层与状态

- `AppShell` 是唯一的全局顶栏：品牌（左）、分段式图标页签（工作台 / 候选人 / 助手 / 设置）、⌘K 搜索与大区（右）；助手路由通过 `.page-content-flush` 全幅铺开。离开有未保存设置时弹出确认。
- `AuthGate` 负责认证状态机：`loading / error / setup / login / register / ready`；监听 `auth:unauthorized` 事件回到登录页；提供 `useAuth()`（`user`、`refresh`、`logout`）。
- `apiRequest` 统一 `credentials: "include"`、JSON 错误解析、204 空响应处理与 401 事件广播；非法响应体由页面显示错误/重试状态。
- 状态保持局部：配置编辑使用 `DirtyContext` 标记；关键列表轮询（导入任务、筛选任务、插件授权）在卸载时清理。无全局状态库。
- 表单提交失败用 toast + 字段/区域错误 Banner；列表与抽屉均提供 loading / 空 / 错误 / 重试状态。

## Astryx 接入

- 引入顺序：`app.css`（含 Tailwind theme/utilities）→ `@astryxdesign/core/reset.css` → `@astryxdesign/core/astryx.css` → `workspace.css`。
- 业务组件封装在 `src/ui`，保持常青 API：`Button` → Astryx `Button`；`TextField` / `TextArea` → `TextInput` / `TextArea`；`Select` → `Selector` / `MultiSelector`；`Switch` → `Switch`；`Tag` → `Token`；`SegmentedControl` → `SegmentedControl`；`NumberField`、`Table`、`toast` 为自研。
- 登录门、个人中心、AI 助手直接组合 Astryx 组件（`Center`、`Stack`、`Section`、`Card`、`TextInput`、`Button`、`Banner`、`Avatar`、`Token`、`Divider`、`List`、`ChatLayout` 等）。
- 主题 token 定义在 `src/themes/apple/appleTheme.ts`，由 `npx astryx theme build` 生成 `apple.css`；`astryx-themes.ts` 由 `astryx theme add/use` 维护。不要用 `:root` 覆盖 Astryx 语义 token。
- **Tailwind 边界**：仅 `src/components/react-bits/` 的 vendored 组件可使用 Tailwind utilities；不得在其他页面新增 Tailwind 类或引入其他 UI / 图标 / 状态 / 表单库。

## 设计要点

- 助手为全幅工作区而非卡片弹窗：左侧 260px 会话栏可折叠，主区白底，中心内容约 800px 列宽，输入栏 720px 居中。
- 个人中心按参考图：顶部居中 96px 头像（点击上传 / 移除）、显示名称与 `@handle`、5 项统计条、精选岗位面板、筛选活动热力图（每天 / 每周 / 累计），下方是登录邮箱、修改密码、邀请码与会话管理。
- 视觉语言：`#f5f5f7` 画布、白色表面、`#0071e3` 系统蓝、8px 控件圆角 / 12px 卡片圆角；动效尊重 `prefers-reduced-motion`。
- 详见 [design/README](../design/README.md) 与 [families/README](../families/README.md)。

## 构建与验证

```bash
cd frontend
npm run typecheck
npm run build
npx astryx doctor --built dist
```

- 运行时依赖：`react`、`react-dom`、`react-router-dom`、`gsap`、`@gsap/react`、`@astryxdesign/core`、`@astryxdesign/theme-neutral`、`@stylexjs/stylex`、`motion`、`@hugeicons/react`、`@hugeicons/core-free-icons`。
- 开发依赖：`vite`、`@vitejs/plugin-react`、`typescript`、`@tailwindcss/vite`、`tailwindcss`、`@astryxdesign/cli`。
- 已知警告：Vite chunk 大于 500KB（gzip 约 440KB）；Astryx 0.7 为 Beta；前端暂无单测框架，通过后端测试、类型检查、构建与浏览器手工核对验证。
