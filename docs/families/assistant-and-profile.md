---
kind: family
id: family:assistant-and-profile
status: current
owner: frontend
verified_by: [frontend/src/pages/ChatPage.tsx, frontend/src/pages/ProfilePage.tsx, backend/tests/test_workflow.py]
---

# 助手与个人中心族

这一族覆盖 AI 助手工作区与个人中心页面，二者直接组合 Astryx 布局组件与 React Bits 交互组件。

## 成员

| 成员 | 角色 |
| --- | --- |
| `AssistantAvatar` | 助手品牌头像：`logo.png` 置于圆形渐变容器，支持 sm/md/lg/xl |
| `PromptBar` | React Bits 输入栏：@来源、/指令、模型切换、推理强度、语音、发送/停止、流动光效 |
| `ContextMeter` | React Bits 上下文仪表：百分比、明细、剩余额度；折叠为胶囊，展开浮层 |
| `ThoughtLine` | React Bits 思考态：呼吸动画、步骤 trace、计时、完成后折叠 |
| `ChatPage` | 全幅助手工作区：会话栏管理、消息区、PromptBar、ContextMeter、错误 Banner |
| `ProfilePage` | 个人主页：头像上传 / 移除、显示名称、统计、精选岗位、筛选活动热力图、账号设置、邀请码 |

## 共享约定

- **全幅而非卡片**：助手使用 `page-content-flush` 全幅铺开；220px 以内留白不出现；侧栏贴边、主区占满、1px 分隔。
- **唯一品牌顶栏**：全局顶栏是唯一产品 Header；助手侧栏不放第二个 Logo 或产品标题；会话栏只负责新对话与历史列表。
- **侧栏可折叠**：桌面端顶栏图标按钮切换 260px ↔ 0px 并带过渡；移动端 ≤ 860px 默认收起为浮层，选会话后自动关闭。
- **浮层不裁切**：ContextMeter 放在顶栏内的绝对定位插槽，展开只向下覆盖内容区；顶栏为它预留右侧空间，会话标题自动省略。
- **视觉统一**：PromptBar 使用浅色主题 + 品牌蓝光效（保持 React Bits 动态行为）；ContextMeter 收起为细描边、展开才加浮层阴影；助手消息区与页面共用白色/浅灰表面。
- **输入栏比例**：主区消息列最大约 800px；PromptBar 宽 720px 居中；/ 与模型菜单与输入栏同宽对齐。
- **个人中心结构**：居中的 96px `Avatar`（点击上传；PNG/JPG/WEBP ≤ 2MB）+ 显示名称可编辑 + `@handle` + 5 项统计条 + 精选岗位（空态引导新建 / 点击跳转编辑）+ 筛选活动热力图（每天 / 每周 / 累计）+ 登录邮箱 / 修改密码 / 邀请码 / 退出。
- **助手功能可用**：会话持久化（新建、切换、双击/按钮重命名、删除）、@来源插入、/指令展开为真实提示、模型与推理强度覆盖、停止请求、语音错误提示、错误 Banner 可关闭。
- **个人功能可用**：头像上传/移除后即时刷新、显示名称持久化、邮箱/密码更新、邀请码生成/复制/撤销、热力图读取近一年评估数据。

## 不变量

- **INV-FP1 — 无嵌套双 Header。** 助手不出现外层 App Header + 内层品牌头；不出现第二个「AI 助手」标题。
- **INV-FP2 — 浮层不越界。** ContextMeter 展开必须完全位于视口与工作区内，不能向上穿过全局导航。
- **INV-FP3 — 功能结果持久。** 助手消息、会话标题、头像、显示名称、邀请码状态都必须以后端响应为准刷新到界面，不能只改本地 state。
