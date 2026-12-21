# Prompt 模板说明

所有提示词集中存放在 `backend/app/prompts/`，每个文件是一个 Markdown 模板，由 `app/prompts/__init__.py` 加载；修改文件即可生效（按文件修改时间缓存，无需改代码）。支持 `{{KEY}}` 占位符渲染。

## 模板一览

| 文件 | 使用位置 | 用途 | 占位符 |
| --- | --- | --- | --- |
| `jd_parse.md` | `app/services/matcher.py` → `parse_jd()` | 把岗位 JD 解析为 `position / must_have / core_requirements / bonus` | 无 |
| `dimension_eval.md` | `app/services/screening.py` → `_dimension_prompt()` | 岗位匹配评估与候选人质量评估的 1–5 分维度评分 | `{{PURPOSE}}`、`{{LINES}}` |
| `tags_eval.md` | `app/services/screening.py` → `evaluate_tags()` | 按配置的标签维度 schema 生成受约束的画像标签 | `{{SCHEMA}}` |
| `interview_questions.md` | `app/services/interviewer.py` → `generate_questions()` | 根据简历、岗位与匹配结果生成亮点深挖题与风险核验题 | 无 |
| `job_match.md` | `app/services/matcher.py` → `match()` | 旧版 1–10 分人岗匹配（兼容保留） | 无 |
| `resume_extract.md` | `app/services/resumes.py` → `extract_structured(chat_fn=...)` | 可选的 AI 简历抽取（默认导入使用本地离线解析，不调用此模板） | 无 |

### `dimension_eval.md` 变量

- `{{PURPOSE}}`：`岗位匹配度评估` 或 `候选人综合质量评估（与具体岗位无关）`。
- `{{LINES}}`：由配置生成的维度列表，例如 `- work_experience（工作经历契合度），权重 35`。

### `tags_eval.md` 变量

- `{{SCHEMA}}`：由配置中心 `tags.dimensions` 生成的维度与可选值列表。

## 哪些环节不用 AI

- **简历导入**：默认走 `app/services/resumes.py` 的本地确定性解析 `extract_structured_local()`，不需要 API Key（提取姓名、电话、邮箱、学历、学校、专业、城市、工作年限、技能、经历、项目等并附证据片段）。只有显式传入 `chat_fn` 时才调用 `resume_extract.md`。
- **硬筛规则**：纯代码 DSL 评估，不调用模型。
- **评分聚合**：模型只负责维度打分，最终 0–100 分由代码按配置权重计算。

## 需要模型的环节

- JD 解析（设置/岗位页「AI 解析 JD」）
- 岗位匹配与质量评估（运行筛选任务）
- 画像标签生成与面试追问
- 设置页「测试连接」

这些环节使用设置页选择的云端模型；未配置 API Key 时返回明确错误，不会伪造结果。

## 修改建议

1. 保持每个模板只输出一个 JSON 对象，并保留输出结构说明，否则 Pydantic 校验会失败。
2. 维度 key / 标签 schema 由系统注入，不要写死在 prompt 中。
3. 修改后在设置页「测试连接」并跑一次测试任务验证：
   ```bash
   cd backend && .venv/bin/pytest -q
   ```
4. 避免在 prompt 中要求模型编造简历中不存在的信息；所有评分必须附原文证据。
