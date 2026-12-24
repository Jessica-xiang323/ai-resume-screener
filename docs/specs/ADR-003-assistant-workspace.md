---
kind: spec
id: spec:ADR-003
status: current
owner: fullstack
decides: [frontend:assistant-layout, backend:chat-persistence, frontend:react-bits]
verified_by: [frontend/src/pages/ChatPage.tsx, backend/app/api/chat.py, backend/tests/test_workflow.py]
---

# ADR-003：全幅助手工作区与 React Bits 输入组件

## 背景

早期助手为页面内居中卡片，存在三层套娃、双品牌变量、视觉语言割裂、无会话管理与无上下文用量。用户要求参考 ChatGPT 工作区、可折叠侧栏、可用会话管理，并使用 React Bits ContextMeter / PromptBar / ThoughtLine。

## 决策

1. 助手页通过 `page-content-flush` 全幅铺开，不使用外层圆角卡片；左侧 260px 浅灰会话栏贴边可折叠，右侧白底主区占满剩余视口。
2. 会话与消息持久化到 `ChatConversation` / `ChatMessage`；`/api/chat` 自动创建/续写会话，支持 `conversation_id`、`model`、`effort` 覆盖；新增会话列表 / 详情 / 重命名 / 删除接口。
3. 上下文注入工作台摘要，返回 usage 明细（系统指令 / 工作台上下文 / 对话记录 / 本次回复），前端用 React Bits `ContextMeter` 展示。
4. 输入栏使用 React Bits `PromptBar`，保持原组件结构与动画（`sparkBoost=1`、最高强度触发光效），颜色主题化为浅色 + 品牌蓝，与全局视觉一致；嵌入 `ChatLayout` 底部居中。
5. 思考态使用 React Bits `ThoughtLine`；助手头像改用 `AssistantAvatar` 品牌 logo 圆形容器。
6. `@` 来源作为快捷标记提示，`/` 指令在发送模型前展开为真实任务指令，数据库保存原始输入。
7. ContextMeter 置于顶栏绝对定位插槽，展开向下浮层不裁切；侧栏折叠状态不持久化。

## 后果

- 对话历史按用户持久化，刷新页面可恢复；删除会话级联删除消息。
- 模型回复仍为一次性 JSON，不是流式；停止按钮中止前端请求但服务端可能已完成保存。
- 聊天附件上传未开放；语音输入依赖浏览器 SpeechRecognition。
- 上下文上限固定 128000，未按模型动态解析；系统指令 / 工作台 / 对话 token 为启发式估算。
