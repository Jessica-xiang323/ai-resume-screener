# 参考项目与资源清单（已核实）

> 更新日期：2026-12-20。以下链接均经过 GitHub API / 搜索核实；未核实项明确标注。

## 参考项目

| 项目 | 状态 | 地址 | 复用点 |
| --- | --- | --- | --- |
| hiring-agent | ✅ 已核实 | https://github.com/interviewstreet/hiring-agent | PDF → Markdown → 分 section JSON → 字段抽取/评分；GitHub enrichment 暂不纳入首期 |
| ai-ats-cv-analyzer | ✅ 已核实 | https://github.com/waleedkhokar/ai-ats-cv-analyzer | FastAPI + Next.js 全栈骨架、批量排名 UI；RAG 暂不纳入首期 |
| larksuite/cli（官方飞书 CLI） | ✅ 已核实 | https://github.com/larksuite/cli | 飞书 OAuth 授权（弹窗同意）、`base +base-create` 自动建多维表格、记录写入；凭据存系统钥匙串 |
| Arco Design（字节跳动） | ✅ npm 已安装 | https://arco.design · npm `@arco-design/web-react@2.66.20` | 中后台组件库、设计语言与布局基础 |
| shadcn/ui dashboard blocks | ✅ 公开资源 | https://ui.shadcn.com/blocks | 仅参考 dashboard 布局模式（侧栏 / 顶栏 / KPI / 列表-详情），视觉用 Arco 实现 |
| Apex Dashboard | ✅ 已核实（商业模板） | https://apex-shadcn.dashboardpack.com | 仅参考布局模式，不复制代码 |
| resumemakerats | ⚠️ 未在 GitHub 找到公开仓库 | — | 由 hiring-agent 替代；如你有准确链接请补充 |
| smartrecruiter（Skill-Routed Multi-Agent） | ⚠️ 未在 GitHub 找到公开仓库 | — | 按“语义路由 + 专职 evaluator + 聚合校验”自研实现；如有链接请补充 |

## 飞书 CLI 关键命令（官方 README）

```bash
npx @larksuite/cli@latest install          # 安装 CLI
lark-cli config init --new                 # 一键创建应用（浏览器授权链接）
lark-cli auth login --recommend            # 浏览器弹窗同意登录（可按 scope 指定）
lark-cli auth status                       # 验证登录状态
lark-cli base +base-create --name <name> --table-name <table> --fields '<field-array>'
```

## 已核实的 CDN 图标链接

### 模型 Provider（`@lobehub/icons-static-svg@1.107.0`，经 jsDelivr）

| Provider | CDN URL | 本地副本 |
| --- | --- | --- |
| 智谱 GLM | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/zhipu-color.svg | `frontend/public/icons/providers/zhipu.svg` |
| DeepSeek | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/deepseek-color.svg | `frontend/public/icons/providers/deepseek.svg` |
| OpenAI | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/openai.svg | `frontend/public/icons/providers/openai.svg` |
| 通义千问 | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/qwen-color.svg | `frontend/public/icons/providers/qwen.svg` |
| Moonshot / Kimi | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/moonshot.svg | `frontend/public/icons/providers/moonshot.svg` |
| Anthropic | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/anthropic.svg | `frontend/public/icons/providers/anthropic.svg` |

### 连接器

| 连接器 | CDN URL（官网 favicon） | 本地副本 |
| --- | --- | --- |
| 飞书 | https://www.feishu.cn/favicon.ico | `frontend/public/icons/connectors/feishu.ico` |
| Moka | https://www.mokahr.com/favicon.ico | `frontend/public/icons/connectors/moka.ico` |
| 北森 | https://www.beisen.com/favicon.ico | `frontend/public/icons/connectors/beisen.ico` |

> 说明：运行时优先使用本地副本（离线可用、无外链失效风险）；CDN 链接保留在 `frontend/src/lib/provider-icons.ts` 与本文档中，便于后续切换或配置页展示。

## 技术栈基线

- 前端：Next.js 16.5.3（App Router）+ React 19.3.1 + TypeScript + Tailwind CSS 4.3.3 + Arco Design 2.66.20
- 后端：Python 3.14 + FastAPI + SQLAlchemy 2 + Alembic + Pydantic v2 + OpenAI SDK（兼容接口）
- 测试：pytest（后端 golden fixtures + mock LLM 响应）
