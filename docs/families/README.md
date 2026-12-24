---
kind: family-map
id: family:map
status: current
owner: frontend
verified_by: [backend/tests/test_docs.py]
---

# 组件族契约

组件族契约拥有兄弟组件共享的行为：尺寸、标签与错误、焦点与键盘、浮层定位、加载状态、视觉与布局规则。单个组件只记录自己的私有语义并链接到所在族。

| 契约 | 成员 |
| --- | --- |
| [actions-and-inputs.md](actions-and-inputs.md) | Button、TextField、TextArea、Select、Switch、SegmentedControl、Tag、NumberField、Table、toast |
| [assistant-and-profile.md](assistant-and-profile.md) | AssistantAvatar、PromptBar、ContextMeter、ThoughtLine、ChatPage、ProfilePage |

组件语法参考：`frontend/src/ui/*.doc.mjs` 与 `frontend/src/components/react-bits/README.md`。
