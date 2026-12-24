# 文档地图

先读 [README](../README.md) 了解产品与快速开始，再按角色选读。

## 阅读顺序

| 顺序 | 文档 | 适合谁 | 内容 |
| --- | --- | --- | --- |
| 1 | [ARCHITECTURE.md](ARCHITECTURE.md) | 后端 / 全栈 | 目录结构、数据模型、API、筛选与同步流程、安全边界 |
| 2 | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | 前端 / 设计 | Astryx 接入、Apple 主题 token、组件契约、交互与无障碍 |
| 3 | [INTEGRATIONS.md](INTEGRATIONS.md) | 集成 / 运维 | 飞书插件、Moka / 北森 MCP OAuth、云端模型与 API Key |
| 4 | [PROMPTS.md](PROMPTS.md) | 后端 / Prompt | 全部 Prompt 文件、变量与修改约定 |
| 5 | [DEVELOPMENT.md](DEVELOPMENT.md) | 贡献者 | 本地开发、测试、验证记录 |

## 代理入口

- 根目录 [AGENTS.md](../AGENTS.md) 是仓库唯一通用规则源。
- [CLAUDE.md](../CLAUDE.md) 只保留 Claude Code 必要的产品红线与阅读顺序。
- `frontend/AGENTS.md` 是 Astryx CLI 生成的组件使用指南。
- 组件 API 见 [frontend/src/ui/README.md](../frontend/src/ui/README.md)。

## 文档约定

- 只写当前真实行为；变更代码时同步对应文档与测试计数。
- 一处事实只在一个文档维护，其他文档链接过去。
- 使用表格列枚举、代码块给命令/示例、短段落说明原因。
