---
kind: design
id: design:accessibility
status: current
owner: design
review_triggers: [accessibility, visual, interaction]
verified_by: [frontend/src/ui, frontend/src/components]
---

# 无障碍

交互必须可键盘操作、可被读屏理解、在不依赖颜色与动画的情况下仍可完成核心任务。

## 语义与结构

- 每个页面有唯一 `h1`；模块标题按层级使用 `Heading` / `h2` / `h3`，不跳级。
- 全局导航使用 `nav[aria-label]` 与 `aria-current="page"`；图标按钮必须提供 `label` / `aria-label`（Astryx `Button isIconOnly` 的 `label` 即无障碍名并带 tooltip）。
- 表单控件保留 label：`TextField` / `TextArea` 未传可见 `label` 时使用 `aria-label` 并视觉隐藏；输入框必须有可识别名称。
- 对话框 / 抽屉使用 `role="dialog"`、`aria-modal="true"`、`aria-label`；打开时锁定背景滚动，Esc 与关闭按钮关闭。
- 表格使用语义 `<table>`、`th`、`aria-sort`；可排序列按钮表达排序状态；空态文本可读。

## 键盘与焦点

- 所有可交互元素可 Tab 到达，Enter / Space 激活；原生 `<button>` / `<input>` 优先。
- 焦点可见：Astryx 组件焦点环与自定义输入 3px `rgba(0,113,227,.18)`；焦点不因加载状态丢失（Astryx 加载按钮保持可聚焦）。
- 下拉菜单、PromptBar 菜单支持方向键、Enter、Esc；点击外部关闭；ContextMeter 展开后可用 Esc 收起并回到触发按钮。
- 模态抽屉打开后焦点留在对话框内可操作控件；关闭后页面状态保持。

## 颜色与对比

- 文本 / 背景遵循 WCAG AA（正文 4.5:1，大文本 3:1）；主按钮白字配 `#0071e3`。
- 状态不只靠颜色：Tag / Banner / ThoughtLine / 表单错误均带文字；Avatar 状态点使用形状差异。
- 禁用态允许低对比，但必须可识别为不可用；加载中同时有 spinner / 文本 / `aria-busy`。

## 动效与反馈

- `prefers-reduced-motion: reduce` 时跳过页面揭示、抽屉位移与流动光效；状态信息仍通过文本/图标可见。
- 异步结果通过 toast 或 live region（如 ThoughtLine 的 `role="status"`）通知；错误可关闭且不自动消失。
- 图片（头像、厂商图标）提供 `alt`（装饰性图标为空字符串）；封面/头像 `Avatar` 提供 `name`。

## 响应式与触控

- 关键页面在 320–1440px 不出现横向页面滚动；宽表格使用内部横向滚动或最小宽度。
- 助手侧栏在 ≤ 860px 变为浮层，由顶栏按钮展开/收起；选会话后自动关闭。
- 触控目标按钮至少 28–34px 高并保留点击 padding；表单控件高度 34–36px。
