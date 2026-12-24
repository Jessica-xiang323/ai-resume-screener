---
kind: architecture
id: architecture:assistant-chat
status: current
owner: fullstack
verified_by:
  [backend/tests/test_workflow.py, frontend/src/components/react-bits/PromptBar.jsx, frontend/src/pages/ChatPage.tsx]
---

# AI 助手

助手是 `/api/chat*`、`ChatPage` 与 React Bits 组件共同组成的完整对话工作区：按用户持久化会话、注入工作台上下文、返回 token 用量明细、支持模型/推理强度切换与快捷指令。

## 界面组成

- **工作区**：全幅铺开，不使用外层卡片；`page-content-flush` 取消页面留白。左侧 260px 浅灰会话栏贴边，右侧白底主区占满剩余空间，靠 1px 边框和底色分区。
- **会话栏**：顶部 Astryx `Button`「新对话」，列表展示历史会话，支持点击切换、双击或悬停按钮重命名、删除；顶栏左侧 Astryx 图标按钮折叠/展开侧栏（桌面过渡到 0px；移动端为浮层）。
- **主区顶栏**：会话标题 + `ContextMeter` 绝对定位插槽。展开时向下浮层覆盖内容区，不向上越过全局导航；收起为细边框胶囊，展开时增加浮层阴影。
- **消息区**：Astryx `ChatLayout` + `ChatMessageList` + `ChatMessage` + `ChatMessageBubble`；空态显示品牌头像、说明与快捷问题；助手头像使用 `AssistantAvatar`（`logo.png` 圆形渐变容器），不使用首字母占位。
- **输入栏**：React Bits `PromptBar`，浅色主题绑定应用 token（表面 `#ffffff`、文字 `#1d1d1f`、强调 `#0071e3`），`sparkBoost={1}` 且默认「最高」推理强度触发流动光效；宽度 720px 居中，弹出菜单与输入栏同宽。
- **思考态**：React Bits `ThoughtLine`，请求中显示呼吸动画与阶段步骤，完成后折叠为「已思考 x.x s」；刷新历史后按保存的 `thought_seconds` 重现。

## 后端模型与接口

| 模型 | 字段 |
| --- | --- |
| `ChatConversation` | `id`、`user_id`、`title`、`created_at`、`updated_at`、`messages` 关系（级联删除） |
| `ChatMessage` | `conversation_id`、`role`（`user|assistant`）、`content`、`thought_seconds`、`usage_json`、`created_at` |

| 接口 | 行为 |
| --- | --- |
| `GET /api/chat/conversations` | 当前用户最近 100 个会话，按更新时间倒序；返回标题、消息数、预览 |
| `GET /api/chat/conversations/{id}` | 会话详情与完整消息；非本人返回 404 |
| `PATCH /api/chat/conversations/{id}` | 重命名（1–120 字，去空白） |
| `DELETE /api/chat/conversations/{id}` | 级联删除会话与消息 |
| `POST /api/chat` | 发送消息；见下方请求流程 |

### POST /api/chat 流程

1. 校验最后一条消息必须来自用户且非空。
2. 有 `conversation_id` 时校验归属并只追加最后一条用户消息（服务端读取 DB 历史）；无 `conversation_id` 时用请求中的消息创建新会话，标题取首条用户消息前 40 字。
3. 读取 draft 或 published 配置中的 `llm`，支持请求级 `model` 覆盖与 `effort` 映射温度（低 0.1 / 中 0.4 / 高 0.8 / 最高 1.0）。
4. 系统提示由 `prompts/hr_assistant.md` + 工作台摘要（候选人/岗位/待审核/人才池数量与最近 5 个岗位）组成，明确要求只引用真实数据、不编造。
5. 快捷指令在发送模型前展开（数据库仍保存原始文本）：`/jd` → JD 拆解指令，`/questions` → 结构化面试问题，`/rubric` → 行为锚定评分标准。
6. 调用 `chat_text_with_usage`，记录耗时、回复与 token usage；保存用户消息、助手消息、`usage_json`，更新会话时间。
7. 返回 `{reply, model, usage, conversation_id, conversation_title, message_id, thought_seconds}`。

### 上下文用量（usage）

```json
{
  "context_limit": 128000,
  "total_tokens": 382,
  "prompt_tokens": 340,
  "completion_tokens": 42,
  "items": [
    {"key": "instructions", "label": "系统指令", "tokens": 322},
    {"key": "workspace", "label": "工作台上下文", "tokens": 16},
    {"key": "conversation", "label": "对话记录", "tokens": 18},
    {"key": "reply", "label": "本次回复", "tokens": 42}
  ]
}
```

- 回复 token 优先取模型返回的 `completion_tokens`；总 token 优先取模型 `total_tokens`；系统指令 / 工作台 / 对话为字符启发式估算（CJK 字符 1 token，其余约 4 字符 1 token）。
- 上下文上限当前固定 `128000`，不按模型动态解析。

## React Bits 组件接入

- 源码 vendored 在 `frontend/src/components/react-bits/`：`PromptBar.jsx`、`ContextMeter.jsx`、`ThoughtLine.jsx`，并附同名 `.d.ts` 类型声明。
- 依赖：`motion`、`@hugeicons/react`、`@hugeicons/core-free-icons`、`tailwindcss`、`@tailwindcss/vite`。
- 仅编译 Tailwind utilities：`app.css` 引入 `tailwindcss/theme.css` 与 `tailwindcss/utilities.css` 到 `@layer`，不引入 preflight；基础元素规则包在 `@layer base`，避免重置 Astryx 与项目样式。
- 颜色通过 props 覆盖：PromptBar 浅色 + 品牌蓝光效；ContextMeter 使用 `var(--color-text-secondary)` 并去除默认重阴影；ThoughtLine 使用 `var(--color-text-secondary)`。
- 语音输入在浏览器支持 `SpeechRecognition` / `webkitSpeechRecognition` 时显示麦克风，错误通过 toast 提示。
- `@` 来源菜单用于插入 `@JD 拆解` 等快捷标记，后端提示词识别这些标记；`/` 菜单插入并展开对应指令；附加文件上传未开放（`onAttach` 未提供）。

## 不变量

- **INV-C1 — 会话归属隔离。** 所有会话读写按 `user_id` 校验，越权返回 404。
- **INV-C2 — 历史在服务端。** 已存在会话只追加最后一条用户消息，模型历史来自数据库，不信任客户端重复历史。
- **INV-C3 — 原始输入留痕。** 快捷指令只影响模型输入，数据库保存用户输入的原始文本。
- **INV-C4 — 失败不污染历史。** 模型调用失败时返回 400，不写入半截助手消息；前端保留用户消息并显示可关闭错误 Banner。
- **INV-C5 — 用量可追溯。** 每条助手消息保存 `thought_seconds` 与 `usage_json`，刷新会话后仍可展示思考耗时与上下文明细。
- **INV-C6 — 非流式边界。** 当前回复为一次性 JSON 响应；停止按钮中止前端请求，但服务端可能已完成并保存结果。
