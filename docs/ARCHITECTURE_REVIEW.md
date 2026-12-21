# 后端 Agent 工作流架构对齐评审（参考 Eino：强类型组件 + 有向图编排）

> 本文件只做架构检查与重构建议，**不修改后端代码**。

## 结论概览

当前后端（`backend/app/services/screening.py`、`feishu.py`、`screening.execute_run`）已经对 **LLM 原始输出** 做了 Pydantic 校验（`DimensionEvaluation`、`TagEvaluation`、`InterviewQuestions`、`EnrichedResume` 等），但**步骤之间**的输入输出仍大量使用 `dict[str, Any]` 与 JSON 列，依赖关系隐式写在流程函数中，尚未达到 Eino 式“组件强类型 + 显式有向图”的约束程度。

| 步骤 | 输入类型 | 输出类型 | 当前类型约束 | 主要缺口 |
| --- | --- | --- | --- | --- |
| 硬筛规则 | `config: dict`、`profile: dict` | `dict`（status/triggered） | 仅 `normalize_config` 保存时校验 CLI 配置 | 规则条件、profile、结果均无领域模型；`triggered` 为裸 dict |
| 软筛（岗位匹配） | `config: dict`、`JobRequirement`、`structured: dict` | `dict`（score/dimensions/summary） | LLM 输出经 `DimensionEvaluation` 校验 | 输入岗位/简历 JSON 无强类型；输出未建模；维度权重 dict 未类型化 |
| 质量分 | `config: dict`、`structured: dict` | `dict` | 同上 | 同上 |
| 标签生成 | `config: dict`、`structured: dict` | `dict`（tags/ignored/notes） | LLM 输出经 `TagEvaluation` 校验 | 标签 schema、输出标签条目（过滤后）无独立模型 |
| 面试追问 | 三个 `dict` | `dict` | 输出经 `InterviewQuestions` 校验 | 输入 dict 靠约定；异常被宽泛 `except Exception` 吞掉 |
| 飞书写入 | `Evaluation`、`Candidate`、`JobRequirement` → payload `dict` | `SyncOutbox`（JSON payload） | ORM 模型 + SQLAlchemy JSON | 映射键为字符串约定；payload 无类型；target_table 为自由字符串 |
| 编排 | `ScreeningRun.config_snapshot: dict` | `Evaluation` 行 | 无 | 依赖关系隐式串行在 `evaluate_candidate`；无 DAG/阶段接口 |

## 具体发现

1. **输入靠 JSON 约定，缺少代码层类型校验**
   - `screening.evaluate_hard_filters(config: dict, profile: dict)`、`evaluate_match(config, job, structured)` 等签名均为 dict；`flatten_profile` 生成的字段（`degree`、`age`、`skills` 等）靠字符串 key 约定。
   - 风险：配置 JSON 中字段名变更、简历结构化 JSON 缺字段时，问题到运行期才暴露；类型检查与 IDE 无法帮助。
2. **步骤之间依赖关系不清晰**
   - `evaluate_candidate` 依次调用 hard → match → quality → tags → questions；没有显式边定义；软筛、质量分、标签生成互不依赖，本可并行，目前串行执行。
   - 飞书同步与审核的关联通过 `SyncOutbox.evaluation_id` 隐式连接；`review_evaluation` 同时做状态写入、人才池落库、outbox 入队，职责混合。
3. **部分输出未建模**
   - `evaluate_hard_filters` 返回 `{"status": ..., "triggered": [...]}` 裸 dict；`evaluate_match`/`evaluate_quality` 返回裸 dict；`build_sync_payload` 返回 `dict[str, Any]` 存入 JSON 列。
   - 飞书列名映射依赖 `field_mapping.feishu` 的软约定；`target_table` 使用字符串 `"passed" | "talent_pool"` 但无 Enum 约束。
4. **已符合的部分**
   - LLM 输出已有 Pydantic 校验（`app/services/schemas.py`），`validate_llm_output` 统一报错；
   - `config_store.normalize_config` 已对配置结构做保存前校验；
   - `JobRequirement`、`Candidate`、`Evaluation` 等持久化模型已使用 SQLAlchemy `Mapped[...]` 类型注解。

## 重构建议（/plan，不立即改动）

### Phase R1 · 领域模型（Pydantic）补齐
- 在 `backend/app/domain/` 新增强类型模型：
  - `FilterCondition`、`FilterGroup`、`HardFilterConfig`、`HardFilterResult`、`TriggeredRule`
  - `ResumeProfile`（替代 `flatten_profile` 返回的裸 dict）
  - `SoftWeights`、`MatchResult`、`QualityRubric`、`QualityResult`
  - `TagSchema`、`TagResult`、`TagSchemaDimension`
  - `FeishuRecordPayload`、`SyncTarget = Literal["passed", "talent_pool"]`
  - `PipelineContext` / `CandidateEvaluationResult`
- 复用现有 `DimensionEvaluation`、`TagEvaluation`、`InterviewQuestions`，不重复定义。

### Phase R2 · 组件接口强类型化（Protocol）
- 定义 `ScreeningStep[InputT, OutputT]` 协议与各自实现：
  - `HardFilterStep.run(profile: ResumeProfile, config: HardFilterConfig) -> HardFilterResult`
  - `SoftMatchStep.run(job: JobProfile, profile: ResumeProfile, config: SoftWeights) -> MatchResult`
  - `QualityStep.run(profile: ResumeProfile, rubric: QualityRubric) -> QualityResult`
  - `TagStep.run(profile: ResumeProfile, schema: TagSchema) -> TagResult`
  - `FollowupStep.run(...) -> InterviewQuestions`
  - `FeishuSyncStep.build_payload(evaluation: EvaluationView, mapping: FeishuFieldMapping) -> FeishuRecordPayload`
- 步骤输出统一为 Pydantic 模型，持久化前 `.model_dump(mode="json")`；读取时 `model_validate`。

### Phase R3 · 显式有向图编排
- 新增 `PipelineGraph`：节点（step）+ 边（依赖：`hard` → `soft_match`、`quality`、`tags`、`followups`；`review` → `feishu_sync`）。
- 编排器按拓扑执行：硬筛失败/待确认时短路；通过后 `soft_match`、`quality`、`tags` 作为互不依赖节点可并行（LLM 调用并发可控），再汇聚为 `CandidateEvaluationResult`。
- 将 `review_evaluation` 拆分为 `ReviewService`（状态机 + 人才池）与 `SyncEnqueueService`（outbox），通过显式参数/事件连接。

### Phase R4 · 配置与持久化类型
- `ConfigVersion.data` 用 Pydantic `ConfigModel` 校验，`ScreeningRun.config_snapshot` 读取时 `model_validate`；
- 对 `JobRequirement.structured_json`、`ResumeDocument.structured_json` 定义对应 schema（解析失败给明确错误而非运行期 KeyError）；
- `SyncOutbox.target_table` 用 `SyncTarget` 约束。

### Phase R5 · 测试与迁移
- 为每个 step 增加类型/契约测试（给定输入模型断言输出模型）；
- 图编排测试：验证短路、并行依赖、序列化往返；
- 保持 API 与前端兼容，JSON 结构不变，仅收窄类型。

## 参考
- Eino（Go）核心思想：`Node` 输入输出泛型化、`Graph` 显式 AddEdge/Compile 编排。
- 当前实现位置：`backend/app/services/screening.py`、`backend/app/services/feishu.py`、`backend/app/services/schemas.py`、`backend/app/services/config_store.py`。
