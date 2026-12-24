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

Prompt 按权威的结构化招聘实践编写，而不是通用"你是 HR"角色扮演：

- **Google re:Work — Structured Interviewing**：统一标准与评分量表，减少印象分与偏差。
- **SHRM — Structured Interviews / Job Interview Rating Scales**：题目与评分锚点必须绑定可观察、与岗位相关的行为；使用行为锚定评分（BARS）。
- **EEOC — AI in Employment Decisions**：只使用与岗位相关的标准，避免对受保护群体产生不利影响；要求可解释与可验证。
- **NIH/PMC — Best Practices for Reducing Bias in the Interview Process**：结构化、行为锚定的评分标准可以降低偏差。
- **O*NET Content Model**：从技能、知识、工作活动等维度拆解岗位要求。

落地到模板的规则：先证据后评分、1–5 分行为锚点、必须引用原文、区分"参与/主导"与"明确不满足/未体现"、禁止使用年龄/性别/婚育/民族/宗教/健康等个人属性、JSON 结构固定。

## 约定

- 只输出一个 JSON 对象，保留输出结构说明；不输出 Markdown 或解释。
- 维度 key、标签可选值由配置注入，不写死在模板里。
- 证据必须来自简历原文，不允许编造。
- 修改模板后同步本文件，并运行 `cd backend && .venv/bin/pytest -q`；如涉及真实调用，在设置页用「测试连接」验证。
