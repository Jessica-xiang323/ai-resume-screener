---
kind: map
id: docs:map
status: current
owner: engineering
verified_by: [backend/tests/test_docs.py]
---

# 文档地图

本目录保存必须与代码一起评审的系统知识。面向使用者的组件参考放在组件旁边（`frontend/src/ui/*.doc.mjs`、`frontend/src/components/react-bits/README.md`）；本目录记录跨组件的架构、设计意图、组件族契约与关键决策。

## 放置规则

| 目录 | 拥有什么 | 不拥有什么 |
| --- | --- | --- |
| `architecture/` | 已交付系统的边界、数据流、不变量（INV）与验证入口 | 组件 props 语法、视觉参数 |
| `design/` | 人拥有的视觉与交互意图：层级、状态、动效、无障碍 | 实现机制、API 签名 |
| `families/` | 兄弟组件共享的行为契约：尺寸、状态、浮层、布局 | 单个组件的私有细节 |
| `specs/` | 有明确决策记录的架构/设计选择（ADR 风格） | 运行手册、项目进度 |
| `guides/` | 可执行的开发、集成与 Prompt 工作流 | 规范性系统契约 |

## 权威与写法

- 每篇记录使用 front matter 声明 `kind`、`id`、`status`、`owner`、`verified_by`。`status` 取 `current | draft | archived`；只有 `current` 约束实现与评审。`archived` 必须写明替代记录。
- 记录使用现在时描述系统“是什么、保证什么”，不写 PR 历史、阶段进度或临时结论。
- 一条事实只有一个规范所有者；其他文档链接过去，不复制规则。组件语法归组件 `.doc.mjs`，语义与保证归 architecture / families。
- 可验证的声明必须链接到测试或脚本（`verified_by`）。文档链接由 `backend/tests/test_docs.py` 校验。
- 改变行为时同步修改拥有该行为的记录；文档与代码冲突时以代码和测试为准，并立即修正文档。

## 阅读顺序

| 顺序 | 文档 | 适合谁 |
| --- | --- | --- |
| 0 | [README](../README.md) | 所有人：产品、快速开始、目录 |
| 1 | [architecture/README](architecture/README.md) | 了解系统边界与不变量 |
| 2 | [architecture/backend](architecture/backend.md) | 后端、数据、API、筛选流程 |
| 3 | [architecture/auth-and-security](architecture/auth-and-security.md) | 认证、邀请码、限流与凭据安全 |
| 4 | [architecture/assistant-chat](architecture/assistant-chat.md) | AI 助手、React Bits 集成、会话持久化 |
| 5 | [architecture/frontend](architecture/frontend.md) | 前端壳层、路由、Astryx 与样式边界 |
| 6 | [design/README](design/README.md) | 设计规范：视觉、状态、动效、无障碍 |
| 7 | [families/README](families/README.md) | 组件族共享契约 |
| 8 | [specs/README](specs/README.md) | 关键架构与产品决策 |
| 9 | [guides/development](guides/development.md) | 本地开发、测试与验证记录 |
| 10 | [guides/integrations](guides/integrations.md) · [guides/prompts](guides/prompts.md) | 外部集成与 Prompt 维护 |

代理入口：根目录 [AGENTS.md](../AGENTS.md) 是唯一通用规则源，[CLAUDE.md](../CLAUDE.md) 只提供 Claude Code 必要上下文。

## 校验

```bash
cd backend && .venv/bin/pytest tests/test_docs.py -q   # 文档链接与组件文档完整性
cd backend && .venv/bin/pytest -q                      # 全部后端测试
```
