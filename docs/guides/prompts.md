---
kind: guide
id: guides:prompts
status: current
owner: backend
verified_by: [backend/app/prompts, docs/guides/prompts.md]
---

# Prompt 模板

所有提示词集中在 `backend/app/prompts/*.md`，通过 `load_prompt` / `render_prompt` 加载；service 中不写内联长 prompt。

| 文件 | 用途 | 变量 |
| --- | --- | --- |
| `jd_parse.md` | 解析 JD → 岗位名称 / 必备 / 核心要求 / 加分 / 核心职责 | — |
| `dimension_eval.md` | 岗位匹配与质量维度 1–5 分评分（附证据与置信度） | `{{PURPOSE}}`、`{{LINES}}` |
| `tags_eval.md` | 按标签 schema 生成受约束画像标签 | `{{SCHEMA}}` |
| `interview_questions.md` | 生成亮点深挖与风险核验问题 | — |
| `job_match.md` | 旧版 1–10 分匹配（兼容） | — |
| `resume_extract.md` | 可选 AI 简历抽取（默认不调用） | — |
| `hr_assistant.md` | 工作台 AI 助手对话系统提示词 | — |

## 设计依据

Prompt 按权威结构化招聘实践编写，而不是通用“你是 HR”角色扮演：

- **Google re:Work — Structured Interviewing**：统一标准与评分量表，减少印象分与偏差。
- **SHRM — Structured Interviews / Job Interview Rating Scales**：题目与评分锚点绑定可观察、与岗位相关的行为；使用行为锚定评分（BARS）。
- **EEOC — AI in Employment Decisions**：只使用与岗位相关的标准，避免对受保护群体产生不利影响；要求可解释与可验证。
- **NIH/PMC — Best Practices for Reducing Bias in the Interview Process**：结构化、行为锚定的评分标准可降低偏差。
- **O*NET Content Model**：从技能、知识、工作活动等维度拆解岗位要求。

## 共同约定

- 只输出一个 JSON 对象，保留输出结构说明；不输出 Markdown 或解释。
- 先证据后评分、1–5 分行为锚点、必须引用原文、区分“参与 / 主导”与“明确不满足 / 未体现”。
- 禁止使用年龄、性别、婚育、民族、宗教、健康等个人属性作为评分依据；缺失信息明确说明。
- 维度 key、标签可选值由配置注入，不写死在模板里。
- 助手提示词包含快捷指令说明（`@JD 拆解`、`/jd` 等）与工作台上下文注入说明。

## 修改流程

1. 修改 `backend/app/prompts/*.md` 并同步本文件与 `docs/README.md`（如新增模板）。
2. 维度/标签 schema 变化同步更新 `backend/app/services/schemas.py` 与测试 golden。
3. 运行 `cd backend && .venv/bin/pytest -q`；涉及真实调用时在设置页用「测试连接」验证。
