---
kind: design
id: design:visual-language
status: current
owner: design
review_triggers: [visual, accessibility]
verified_by: [frontend/src/themes/apple/appleTheme.ts, frontend/src/styles/app.css]
---

# 视觉语言

Apple HIG × Linear，通过 Astryx 主题落地：安静浅灰画布、白色内容表面、清晰层级、系统蓝作为唯一主强调色、克制的描边与阴影。

## 设计原则

- **DR-VIS-1 — 表面是一层决策。** 页面画布 `#f5f5f7`，内容表面 `#ffffff`，次级表面 `#fafafa` / `#f2f2f4`；不要在画布上堆叠多层卡片。
- **DR-VIS-2 — 主强调色稀缺。** 每个操作组只有一个主按钮（系统蓝 `#0071e3`）；其他操作用 secondary / ghost / text。
- **DR-VIS-3 — 描边优先于阴影。** 卡片与浮层用 1px 描边表达边界；阴影只用于浮层、卡片轻量抬升与上下文浮层展开。
- **DR-VIS-4 — 几何表达角色。** 控件 8px 圆角，卡片 12px，个人中心面板 16px；不通过随意的圆角变化制造层级。
- **DR-VIS-5 — 状态不只靠颜色。** 成功 / 警告 / 错误 / 信息始终结合图标、文字或形状（详见 [states.md](states.md)）。
- **DR-VIS-6 — 原生一致。** 页面与内嵌工具（助手、个人中心、登录门）共用同一套 token 与字体，不出现独立暗色主题或外来色彩体系。
- **DR-VIS-7 — 全幅工作区不用卡片包框。** 助手这类主工作区直接铺满视口，用底色和 1px 分隔线分区；只有离散条目、统计条与独立面板才使用 Card。

## 主题 token

主题源：`frontend/src/themes/apple/appleTheme.ts`（extend Astryx neutral theme），产物：`apple.css`、`apple.js`。

| Token | 值 | 用途 |
| --- | --- | --- |
| `--color-background-body` | `#f5f5f7` | 页面画布 |
| `--color-background-surface/card/popover` | `#ffffff` | 卡片、浮层、内容区 |
| `--color-background-muted` | `#f2f2f4` | 次级表面 / 分组底 |
| `--color-text-primary` | `#1d1d1f` | 主文本 |
| `--color-text-secondary` | `#515154` | 辅助文本 |
| `--color-text-disabled` | `#86868b` | 禁用文本 |
| `--color-accent` / `--color-on-accent` | `#0071e3` / `#ffffff` | 系统蓝 |
| `--color-success` / `--color-warning` / `--color-error` | `#34c759` / `#ff9500` / `#ff3b30` | 语义状态 |
| `--color-border` / `--color-border-emphasized` / `--color-border-control` | `#e5e5ea` / `#d2d2d7` / `#d2d2d7` | 描边层级 |
| `--radius-inner` / `--radius-element` / `--radius-container` / `--radius-page` | `6px` / `8px` / `12px` / `16px` | 形状体系 |
| `--size-element-sm/md/lg` | `28px` / `34px` / `38px` | 控件高度 |
| 字体 | `-apple-system, "SF Pro Text", "PingFang SC", …`；正文基准 13px，比例 1.2 | 排版 |

旧语义变量（`--bg`、`--surface`、`--text`、`--blue` 等）保留在 `app.css`，供 `workspace.css` 与剩余自研组件使用。

## 层次与布局

| 区域 | 规则 |
| --- | --- |
| 顶栏 | 56px 高、白色半透明毛玻璃、1px 底边；品牌左、分段图标页签居中、搜索与账号区右 |
| 页面内容 | 常规页 `1120px` 居中、`32px 28px 96px` 内边距；助手页全幅铺开 |
| 助手工作区 | 左侧 260px 浅灰会话栏 + 右侧白底主区；主区内容列约 800px；输入栏 720px 居中 |
| 个人中心 | 最大宽度 960px 白色面板：居中 96px 头像、显示名称与 `@handle`、5 列统计条、精选岗位面板、筛选活动热力图、账号设置分区 |
| 表单 | 标签在上或左、控件高 36px、字段间 12px；主操作按钮在表单左下或右下 |
| 列表 / 表格 | 行内 10–12px 垂直内边距；整行可点击；hover 轻量底色变化；空态居中说明 |

## 字体与文案

- 页面标题 28px / 650（常规页），助手会话标题 15px / 600；卡片标题 15–16px / 600；正文 13px；辅助说明 11.5–12.5px。
- 文案使用具体动作与结果（「保存邮箱」「开始新筛选」），避免含糊按钮文案；错误信息说明原因与下一步。
- 助手与个人中心允许使用支持性说明，但避免营销式文案与夸张视觉。

## 代表示例

- 登录页：`Center` + `Card` + `TextInput` + `Button` + `Banner`，居中 400px，不放装饰性插画。
- 个人中心：头像、统计条、精选岗位、活动热力图；配置区保持单列简洁，不堆叠无意义卡片。
- 助手：全幅三区（会话栏 / 主区 / 输入栏），无外层圆角卡片，ContextMeter 使用细描边胶囊。
