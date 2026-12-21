# AI 简历初筛工作台

面向个人 HR 的配置驱动简历初筛工具：导入简历、维护岗位与业务方需求、运行筛选、人工审核，并把结果同步到飞书、Moka、北森。

后端 FastAPI + SQLAlchemy；前端 Vite + React 19 + 自研 Apple HIG × Linear 界面。

## 能力

- **简历导入** — PDF / DOCX / TXT → Markdown + 结构化档案；本地离线解析，无需 AI；哈希 / 手机号 / 邮箱去重。
- **岗位需求** — 基本信息、JD 原文、AI 解析、必备/核心/加分/职责、业务背景、用人偏好、内部备注、岗位资料。
- **三步筛选** — 硬筛规则 DSL → 模型维度评分（附证据、代码加权）→ 质量 Rubric + 受约束画像标签 + 面试追问。
- **审核与人才池** — 待审核 / 通过 / 淘汰 / 人才池；审核动作留痕并进入同步队列。
- **模型配置** — 智谱、DeepSeek、OpenAI、通义千问、Kimi 厂商预设；API Key 加密保存、一键测试连接。
- **插件** — 飞书（官方 `lark-cli`）、Moka / 北森（官方 MCP + OAuth）；支持同步职位与候选人。

## 快速开始

```bash
# 后端
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp ../.env.example ../.env
.venv/bin/uvicorn app.main:app --reload --port 8000

# 前端
cd frontend
npm install
npm run dev          # http://localhost:5173
```

API Key 可在「设置 → 模型配置」中填写并测试连接；飞书依赖本机 `lark-cli`，Moka / 北森通过浏览器 OAuth 授权。

## 云端模型

| 厂商 | 图标 CDN | 环境变量 |
| --- | --- | --- |
| 智谱 AI | `cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.107.0/icons/zhipu-color.svg` | `ZHIPU_API_KEY` |
| DeepSeek | `.../deepseek-color.svg` | `DEEPSEEK_API_KEY` |
| OpenAI | `.../openai.svg` | `OPENAI_API_KEY` |
| 通义千问 | `.../qwen-color.svg` | `DASHSCOPE_API_KEY` |
| Kimi | `.../moonshot.svg` | `MOONSHOT_API_KEY` |

API Key 使用 Fernet 加密保存在 `backend/data/`，接口只返回是否已配置。

## 飞书与 ATS 插件

- 插件目录：`backend/app/plugins/<id>/plugin.json` + `plugin.py`，通过 `/api/plugins` 统一管理。
- 图标：飞书 `https://www.feishu.cn/favicon.ico`；Moka / 北森官方 favicon。
- 飞书：官方 `lark-cli` 浏览器授权 → 一键建表 → 审核后幂等同步。
- Moka / 北森：官方远程 MCP OAuth → 发现工具 → 同步职位与候选人。

## 安全

- `.env`、`backend/data/`、`*.db` 均已忽略，不提交密钥与候选人数据。
- API Key 与 OAuth token 加密存储，权限 `0600`，不写入日志或响应。
- 飞书 token 由 `lark-cli` 系统钥匙串管理；内部备注不进入同步载荷。

## 文档

- [开发指南](docs/DEVELOPMENT.md)
- [前端设计](docs/FRONTEND_REDESIGN.md)
- [飞书插件](docs/FEISHU_PLUGIN.md)
- [Moka / 北森连接器](docs/MCP_CONNECTORS.md)
- [云端模型](docs/MODEL_PROVIDERS.md)
- [Prompt 模板](docs/PROMPTS.md)
- [AGENTS.md](AGENTS.md) · [CLAUDE.md](CLAUDE.md)

## 已知边界

- 扫描版 PDF / 图片简历暂不支持 OCR。
- Moka / 北森返回字段取决于企业开通的 MCP 工具 schema；未识别字段会被忽略。
- 外部人才库仅保留占位。
- 无内置账号系统，公网部署请自行增加访问控制。

## License

[MIT](LICENSE)
