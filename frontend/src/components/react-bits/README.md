# React Bits 组件接入

本目录包含从 React Bits 引入的三个聊天交互组件，用于 AI 助手工作区。仅本目录允许使用 Tailwind utilities（`@tailwindcss/vite` 仅编译 theme + utilities，不引入 preflight）。

| 文件 | 作用 | 来源 |
| --- | --- | --- |
| `PromptBar.jsx` | 聊天输入栏：@来源、/指令、模型选择、推理强度、语音、发送/停止、流动光效 | React Bits PromptBar |
| `ContextMeter.jsx` | 上下文 token 仪表：百分比、分类明细、可用额度 | React Bits ContextMeter |
| `ThoughtLine.jsx` | 思考态：呼吸、步骤 trace、计时、完成折叠 | React Bits ThoughtLine |

## 接入约定

- 依赖：`motion`、`@hugeicons/react`、`@hugeicons/core-free-icons`。
- `ChatPage` 中 PromptBar 使用浅色主题 + 品牌蓝光效：`background="#ffffff"`、`color="#1d1d1f"`、`menuBackground="#ffffff"`、`sparkColor="#0071e3"`、`sparkBoost={1}`、`effort=最高` 触发流动光效；宽度 720px 居中。
- ContextMeter 放在助手顶栏的绝对定位插槽中，宽度 260px；收起为细描边胶囊，展开时增加浮层阴影并向下覆盖内容区，不被全局导航裁切。
- ThoughtLine 在请求中（`working`）显示思考步骤，回复完成后按后端 `thought_seconds` 折叠为「已思考 x.x s」。
- 助手品牌头像使用 `AssistantAvatar`（`logo.png` 圆形容器），不使用 React Bits 的字符头像。
- Tailwind 类名只允许出现在本目录的 `.jsx` 与 `ChatPage` 传入的 `className="mx-auto"`；其他页面禁止混用。

## 适配说明

- `ContextMeter.jsx` 仅本地化了「已用 / 可用 / 已超出上限」文案，其余逻辑与原始组件一致。
- `PromptBar.jsx` 与 `ThoughtLine.jsx` 逻辑与原始组件一致；`*.d.ts` 为 TypeScript 声明。
- 语音输入依赖浏览器 `SpeechRecognition` / `webkitSpeechRecognition`；不支持时隐藏麦克风，识别失败通过 toast 提示。
