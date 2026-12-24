---
kind: spec-map
id: spec:map
status: current
owner: engineering
verified_by: [backend/tests/test_docs.py]
---

# 决策记录

`specs/` 保存跨组件或不可逆的架构 / 产品决策。记录描述已生效的决策、理由与后果；临时项目进度不写在这里。

| 记录 | 状态 | 决策 |
| --- | --- | --- |
| [ADR-001 Astryx 接入](ADR-001-astryx-adoption.md) | current | 采用 Astryx + 本地 Apple 主题，限制 Tailwind 仅用于 React Bits |
| [ADR-002 账号与安全](ADR-002-auth-fastapi-users.md) | current | 使用 fastapi-users 15 + 邀请码注册 + 限流与体量防护 |
| [ADR-003 助手工作区](ADR-003-assistant-workspace.md) | current | 全幅 ChatGPT 式工作区 + 会话持久化 + React Bits 组件 |
| [ADR-004 个人中心](ADR-004-profile-design.md) | current | 参考个人主页设计与头像上传 / 热力图功能 |

新增记录从 `draft` 开始，评审通过并落地后改为 `current`；被替代时保留并标记 `archived` 与替代链接。
