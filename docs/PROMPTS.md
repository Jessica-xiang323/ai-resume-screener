# Prompt 模板

所有提示词位于 `backend/app/prompts/*.md`，通过 `load_prompt` / `render_prompt` 加载；修改文件即可生效。

| 文件 | 用途 | 变量 |
| --- | --- | --- |
| `jd_parse.md` | 解析 JD → 岗位名称 / 必备 / 核心 / 加分 | — |
| `dimension_eval.md` | 岗位匹配与质量维度 1–5 分评分 | `{{PURPOSE}}`、`{{LINES}}` |
| `tags_eval.md` | 按标签 schema 生成画像标签 | `{{SCHEMA}}` |
| `interview_questions.md` | 生成亮点深挖与风险核验问题 | — |
| `job_match.md` | 旧版 1–10 分匹配（兼容） | — |
| `resume_extract.md` | 可选 AI 简历抽取（默认不调用） | — |

## 使用模型

- 使用：JD 解析、岗位匹配、质量评分、标签、面试追问、设置页连接测试。
- 不使用：简历导入（本地规则解析）、硬筛 DSL、权重聚合。

## 修改建议

- 保持只输出一个 JSON 对象，并保留输出结构说明。
- 维度 key 与标签可选值由配置注入，不写死在模板。
- 修改后运行后端测试并用设置页「测试连接」验证。
