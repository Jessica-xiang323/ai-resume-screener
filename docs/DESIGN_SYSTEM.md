# 设计系统与组件

Apple HIG × Linear 的视觉语言，组件实现使用 Meta **Astryx**（React 19 + StyleX，预编译 CSS），主题通过本地 `apple` 主题映射到我们的 token，业务代码只依赖 `src/ui` 封装。

## 技术栈与接入

| 项 | 说明 |
| --- | --- |
| 组件库 | `@astryxdesign/core@0.7.33` + `@astryxdesign/theme-neutral@0.7.33` + `@stylexjs/stylex@0.19` |
| CLI | `@astryxdesign/cli@0.7.33`（devDependency，`npx astryx ...`） |
| 主题 | `src/themes/apple/appleTheme.ts` → `npx astryx theme build ...` → `apple.css` |
| 生成模块 | `src/astryx-themes.ts`（`theme add` / `theme use` 维护，勿手改） |
| 入口 | `src/main.tsx` 依次引入 `reset.css`、`astryx.css`，并用 `<Theme mode="light">` 包裹应用 |
| 样式 | `src/styles/app.css`（token + 布局/剩余自研组件）· `src/styles/workspace.css`（外壳/页面） |

修改主题后必须重新构建并检查界面：

```bash
cd frontend
npx astryx theme build src/themes/apple/appleTheme.ts
npx astryx doctor --built dist
npm run typecheck && npm run build
```

## Token

主题文件覆盖的关键 token：

| Token | 值 | 用途 |
| --- | --- | --- |
| `--color-background-body` | `#f5f5f7` | 画布 |
| `--color-background-surface/card/popover` | `#ffffff` | 卡片 / 浮层 |
| `--color-background-muted` | `#f2f2f4` | 次级表面 |
| `--color-text-primary/secondary/disabled` | `#1d1d1f` / `#515154` / `#86868b` | 文本层级 |
| `--color-accent` / `--color-on-accent` | `#0071e3` / `#ffffff` | 系统蓝主操作 |
| `--color-success` / `--color-warning` / `--color-error` | `#34c759` / `#ff9500` / `#ff3b30` | 状态色 |
| `--color-border` / `--color-border-emphasized` | `#e5e5ea` / `#d2d2d7` | 描边 |
| `--radius-element` / `--radius-container` | `8px` / `12px` | 控件 / 卡片 |
| `--size-element-sm/md/lg` | `28px` / `34px` / `38px` | 控件高度 |
| 字体 | `-apple-system, "SF Pro Text", "PingFang SC", ...`；基准 13px，比例 1.2 | 正文 / 标题 |

旧 CSS 变量（`--bg`、`--surface`、`--text`、`--blue` 等）保留在 `app.css`，供 workspace 布局与剩余自研组件使用。

## 组件

`src/ui` 保持稳定的业务 API，内部替换为 Astryx；调用方不需要了解组件库细节。完整 props 与无障碍说明见 [frontend/src/ui/README.md](../frontend/src/ui/README.md)。

| 封装 | Astryx 组件 | 关键映射 |
| --- | --- | --- |
| `Button` | `Button` | `primary/secondary/ghost/danger` → `primary/secondary/ghost/destructive`；`loading` → `isLoading`；`block` → `width="100%"` |
| `TextField` / `TextArea` | `TextInput` / `TextArea` | `value/onChange(value)`；`showClear` → `hasClear`；`prefixIcon` → `startIcon`；`type="number"` → `text + inputMode=numeric` |
| `Select` | `Selector` / `MultiSelector` | 单选/多选分流；`hint` → `description`；保留 Portal 浮层行为 |
| `Switch` | `Switch` | `checked` → `value`；`disabled` → `isDisabled` |
| `Tag` | `Token` | tone → color；`sm/md` → size |
| `SegmentedControl` | `SegmentedControl` + `SegmentedControlItem` | 选项映射为子项 |
| `NumberField` | 自研 input | 数字输入、聚焦全选 |
| `Table` | 自研 table | 点击整行、列排序、空态、`aria-sort` |
| `toast` | 自研 | 全局轻提示 |

### 样式规则

- 组件外观优先用 Astryx props / 主题；不要用 `:root` 覆盖 Astryx token。
- `src/ui` 封装保留 `.ui-field` / `.ui-select` / `.ui-textarea` / `.ui-segmented` 容器类名，供 `workspace.css` 控制布局宽度。
- 下拉浮层不要改成 absolute；`Select` 由 Astryx 负责 Portal / 定位。
- 新样式先搜已有类；删除不再使用的旧 CSS。
- 支持 `prefers-reduced-motion`；不在页面代码里写死颜色、圆角、阴影。

## React Bits 组件接入

- 组件源码保存在 `src/components/react-bits/`：`PromptBar.jsx`、`ContextMeter.jsx`、`ThoughtLine.jsx`（React Bits 开源组件），配套 `.d.ts` 类型声明。
- 依赖：`motion`、`@hugeicons/react`、`@hugeicons/core-free-icons`。
- 样式通过 `@tailwindcss/vite` 仅编译 utilities：`app.css` 只引入 `tailwindcss/theme.css` 与 `tailwindcss/utilities.css`（放在 `@layer` 中），不引入 preflight，避免重置现有 Astryx / 项目样式；基础元素样式包裹在 `@layer base`。
- 颜色通过组件 props 绑定现有主题变量（如 `var(--color-background-surface)`、`var(--color-text-primary)`、`var(--color-accent)`）。
- PromptBar 使用主题化的浅色表面与品牌蓝光效（`#ffffff` / `#1d1d1f` / `#0071e3`，`sparkBoost={1}`，最高强度触发），与全局 Apple HIG 语言一致；助手页通过 `page-content-flush` 全幅铺开，无外框/圆角/阴影，输入栏 720px 居中，弹出菜单与输入栏同宽对齐；ContextMeter 使用细描边、无重阴影，默认折叠。

## 页面与交互

| 路由 | 页面 | 要点 |
| --- | --- | --- |
| `/` | 工作台 | 待审核、岗位、筛选入口；整卡/整行点击 |
| `/candidates` | 候选人 | 分段视图 + 搜索 + 岗位筛选；点击行打开抽屉 |
| `/settings` | 设置 | 筛选标准、人才池、模型厂商卡片、插件状态卡 |
| `/import` | 导入 | 拖拽/选择文件或粘贴文本；解析列表与详情抽屉 |
| `/runs` | 筛选任务 | 任务进度、统计、评估明细 |
| 登录门 | 全站 | Astryx `Center` + `Stack` + `Card` + `TextInput` + `Button` + `Banner`；首次初始化 / 登录 |
| 登录门（邀请码注册） | 全站 | 登录卡片可切换「使用邀请码注册」，字段：邮箱、邀请码、密码、确认密码 |
| `/assistant` | AI 助手 | 全幅 ChatGPT 式工作区（不使用外层卡片）：左侧 260px 浅灰会话栏贴边，可折叠为 0px 并展开（顶栏 Astryx `Button` 图标切换，移动端浮层）；会话列表支持新对话、切换、双击重命名、删除；右侧白底主区（顶栏会话标题 + `ContextMeter` 浮层不裁切 + 居中消息区 `ChatLayout`/`ChatMessageList`/`ChatMessage`）；输入栏为 React Bits `PromptBar` 浅色主题 + 品牌蓝流动光效（720px 居中）；`ThoughtLine` 展示思考步骤与耗时；`AssistantAvatar` 为品牌头像 |
| `/profile` | 个人中心 | 参考 Codex 个人主页：居中大 `Avatar`（96px，可上传/移除，PNG/JPG/WEBP ≤2MB）+ 显示名称/`@handle` + 5 项统计条 + 精选岗位面板 + 按月筛选活动热力图（每天/每周/累计）+ 登录邮箱 / 修改密码 / 邀请码（超管）/ 退出 |

交互约定：

- 用整行/整卡点击替代按钮堆叠；主动作每个区域最多一个。
- 所有异步区域有 loading / 空 / 错误 / 重试状态；轮询在卸载时清理。
- 表单字段有可访问名称（隐藏 label 或 `aria-label`）；错误通过 toast 或字段状态提示。
- 键盘：原生按钮/输入框/分段控件语义，焦点环可见。
- 动效克制，仅使用 GSAP 页面揭示与按钮反馈；尊重 reduced-motion。
