import { useCallback, useEffect, useState } from "react";
import { Button, Select, Tag, TextArea, TextField, toast } from "../ui";
import { Drawer } from "./Drawer";
import { IconSpark } from "./Icons";
import {
  addJobKnowledge,
  createJob,
  getJobKnowledge,
  parseJd,
  updateJob,
} from "../lib/api";
import type { JobRequirement, KnowledgeAsset } from "../lib/api";
import { formatTime, getErrorMessage } from "../lib/format";

const STATUS_OPTIONS = [
  { value: "open", label: "招聘中" },
  { value: "paused", label: "已暂停" },
  { value: "closed", label: "已关闭" },
];

const PRIORITY_OPTIONS = [
  { value: "high", label: "紧急" },
  { value: "normal", label: "普通" },
  { value: "low", label: "不急" },
];

const KNOWN_STRUCTURED_KEYS = new Set([
  "position",
  "must_have",
  "core_requirements",
  "bonus",
  "responsibilities",
  "headcount",
  "priority",
]);

function listText(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join("\n");
  return typeof value === "string" ? value : "";
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

interface JobEditorDrawerProps {
  job: JobRequirement | null;
  onClose: () => void;
  onSaved: (job: JobRequirement) => void;
}

export function JobEditorDrawer({ job, onClose, onSaved }: JobEditorDrawerProps) {
  const initialStructured = job?.structured_json ?? {};
  const [otherStructured] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(
      Object.entries(initialStructured).filter(([key]) => !KNOWN_STRUCTURED_KEYS.has(key)),
    ),
  );
  const [title, setTitle] = useState(job?.title ?? "");
  const [businessUnit, setBusinessUnit] = useState(job?.business_unit ?? "");
  const [city, setCity] = useState(job?.city ?? "");
  const [status, setStatus] = useState(job?.status ?? "open");
  const [headcount, setHeadcount] = useState(
    initialStructured.headcount != null ? String(initialStructured.headcount) : "",
  );
  const [priority, setPriority] = useState(String(initialStructured.priority ?? "normal"));
  const [rawJd, setRawJd] = useState(job?.raw_jd ?? "");
  const [mustHave, setMustHave] = useState(listText(initialStructured.must_have));
  const [responsibilities, setResponsibilities] = useState(
    listText(initialStructured.responsibilities),
  );
  const [coreRequirements, setCoreRequirements] = useState(
    listText(initialStructured.core_requirements),
  );
  const [bonus, setBonus] = useState(listText(initialStructured.bonus));
  const [businessContext, setBusinessContext] = useState(job?.business_context ?? "");
  const [hiringPreferences, setHiringPreferences] = useState(
    job?.hiring_preferences ?? "",
  );
  const [internalNotes, setInternalNotes] = useState(job?.internal_notes ?? "");
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [extraOpen, setExtraOpen] = useState(Boolean(job));

  const [knowledge, setKnowledge] = useState<KnowledgeAsset[]>([]);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [knowledgeTitle, setKnowledgeTitle] = useState("");
  const [knowledgeContent, setKnowledgeContent] = useState("");
  const [knowledgeKind, setKnowledgeKind] = useState("document");
  const [addingKnowledge, setAddingKnowledge] = useState(false);

  const loadKnowledge = useCallback(async () => {
    if (!job) return;
    setKnowledgeLoading(true);
    try {
      setKnowledge(await getJobKnowledge(job.id));
    } catch (cause) {
      toast.error(`加载岗位资料失败：${getErrorMessage(cause)}`);
    } finally {
      setKnowledgeLoading(false);
    }
  }, [job]);

  useEffect(() => {
    void loadKnowledge();
  }, [loadKnowledge]);

  async function handleParseJd() {
    if (!rawJd.trim()) {
      toast.error("请先填写 JD 原文");
      return;
    }
    setParsing(true);
    try {
      const result = await parseJd(rawJd);
      if (!title.trim() && typeof result.position === "string") setTitle(result.position);
      setMustHave(listText(result.must_have));
      setCoreRequirements(listText(result.core_requirements));
      setBonus(listText(result.bonus));
      toast.success("JD 已解析，可继续调整各项要求");
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setParsing(false);
    }
  }

  async function handleSave() {
    if (!title.trim()) {
      toast.error("请填写岗位名称");
      return;
    }
    const count = Number(headcount);
    const structured: Record<string, unknown> = {
      ...otherStructured,
      position: title.trim(),
      must_have: splitLines(mustHave),
      core_requirements: splitLines(coreRequirements),
      bonus: splitLines(bonus),
      responsibilities: splitLines(responsibilities),
      priority,
      ...(headcount.trim() && Number.isFinite(count) && count > 0 ? { headcount: count } : {}),
    };
    const payload = {
      title: title.trim(),
      business_unit: businessUnit.trim() || null,
      city: city.trim() || null,
      status,
      raw_jd: rawJd,
      structured_json: structured,
      business_context: businessContext.trim() || null,
      hiring_preferences: hiringPreferences.trim() || null,
      internal_notes: internalNotes.trim() || null,
    };
    setSaving(true);
    try {
      const saved = job ? await updateJob(job.id, payload) : await createJob(payload);
      onSaved(saved);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function handleAddKnowledge() {
    if (!job) return;
    if (!knowledgeTitle.trim() || !knowledgeContent.trim()) {
      toast.error("请填写资料标题与内容");
      return;
    }
    setAddingKnowledge(true);
    try {
      await addJobKnowledge(job.id, {
        kind: knowledgeKind,
        title: knowledgeTitle.trim(),
        content: knowledgeContent.trim(),
      });
      setKnowledgeTitle("");
      setKnowledgeContent("");
      await loadKnowledge();
      toast.success("资料已添加");
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setAddingKnowledge(false);
    }
  }

  return (
    <Drawer
      wide
      title={job ? "编辑岗位" : "新建岗位"}
      subtitle={job ? `更新于 ${formatTime(job.updated_at)}` : "填写岗位信息与 JD"}
      onClose={onClose}
      ariaLabel={job ? "编辑岗位" : "新建岗位"}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" size="sm" loading={saving} onClick={() => void handleSave()}>
            保存岗位
          </Button>
        </>
      }
    >
      <div className="form-section">
        <div className="form-section-head">
          <h3>基本信息</h3>
        </div>
        <div className="form-grid">
          <div className="form-field">
            <div className="form-label-row">
              <label className="form-label" htmlFor="job-title">
                岗位名称
              </label>
            </div>
            <div className="form-control">
              <TextField id="job-title" value={title} onChange={setTitle} placeholder="例如：AI 产品经理实习生" />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">部门</span>
            </div>
            <div className="form-control">
              <TextField value={businessUnit} onChange={setBusinessUnit} placeholder="可选" />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">城市</span>
            </div>
            <div className="form-control">
              <TextField value={city} onChange={setCity} placeholder="可选" />
            </div>
          </div>
          {job && (
            <>
              <div className="form-field">
                <div className="form-label-row">
                  <span className="form-label">状态</span>
                </div>
                <div className="form-control">
                  <Select
                    value={status}
                    onChange={(next) => setStatus(String(next))}
                    options={STATUS_OPTIONS}
                  />
                </div>
              </div>
              <div className="form-field">
                <div className="form-label-row">
                  <span className="form-label">招聘人数</span>
                </div>
                <div className="form-control">
                  <TextField
                    type="number"
                    min={1}
                    value={headcount}
                    onChange={setHeadcount}
                    placeholder="可选，例如 2"
                    aria-label="招聘人数"
                  />
                </div>
              </div>
              <div className="form-field">
                <div className="form-label-row">
                  <span className="form-label">紧急程度</span>
                </div>
                <div className="form-control">
                  <Select
                    value={priority}
                    onChange={(next) => setPriority(String(next))}
                    options={PRIORITY_OPTIONS}
                    ariaLabel="紧急程度"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <details
        className="form-collapsible"
        open={extraOpen}
        onToggle={(event) => setExtraOpen(event.currentTarget.open)}
      >
        <summary>
          {job ? "JD 与业务方需求" : "补充 JD 与业务方需求（可选，保存后也可继续完善）"}
        </summary>
        <div className="form-collapsible-body">
      <div className="form-section">
        <div className="form-section-head form-section-head-row">
          <div>
            <h3>JD 与岗位要求</h3>
            <p>粘贴 JD 后可由 AI 自动提取必备、核心与加分项；每行填写一条要求。</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={<IconSpark size={14} />}
            loading={parsing}
            onClick={() => void handleParseJd()}
          >
            AI 解析 JD
          </Button>
        </div>
        <div className="form-grid vertical">
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">JD 原文</span>
            </div>
            <TextArea value={rawJd} onChange={setRawJd} rows={6} placeholder="粘贴岗位职责与任职要求…" />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">必备要求 must_have</span>
              <span className="form-hint">不满足通常不考虑，每行一条</span>
            </div>
            <TextArea
              value={mustHave}
              onChange={setMustHave}
              rows={3}
              placeholder={"本科及以上\n3 年以上相关经验"}
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">核心职责 responsibilities</span>
              <span className="form-hint">岗位日常承担的主要工作，每行一条</span>
            </div>
            <TextArea
              value={responsibilities}
              onChange={setResponsibilities}
              rows={3}
              placeholder={"负责产品需求分析与方案设计\n推动跨团队项目落地"}
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">核心要求 core_requirements</span>
              <span className="form-hint">重要但可协商的能力要求，每行一条</span>
            </div>
            <TextArea
              value={coreRequirements}
              onChange={setCoreRequirements}
              rows={3}
              placeholder={"逻辑清晰，能拆解复杂问题\n对数据敏感"}
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">加分项 bonus</span>
              <span className="form-hint">有则更好，每行一条</span>
            </div>
            <TextArea
              value={bonus}
              onChange={setBonus}
              rows={3}
              placeholder={"有大模型应用或评测经验\n熟悉 SQL 或 Python"}
            />
          </div>
        </div>
      </div>

      <div className="form-section">
        <div className="form-section-head">
          <h3>业务方需求</h3>
          <p>记录业务方背景与用人偏好，作为 AI 岗位匹配评估的上下文；内部备注不会同步到飞书。</p>
        </div>
        <div className="form-grid">
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">业务背景</span>
              <span className="form-hint">团队负责什么业务、当前阶段与挑战</span>
            </div>
            <TextArea
              value={businessContext}
              onChange={setBusinessContext}
              rows={2}
              placeholder="例如：企业级 AI 助手产品线，正在从 0 到 1 搭建…"
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">用人偏好</span>
              <span className="form-hint">业务方更看重哪些经历或特质</span>
            </div>
            <TextArea
              value={hiringPreferences}
              onChange={setHiringPreferences}
              rows={2}
              placeholder="例如：偏好有实证成果、能独立推进项目的候选人"
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">内部备注</span>
              <span className="form-hint">仅内部参考，不会进入飞书同步</span>
            </div>
            <TextArea
              value={internalNotes}
              onChange={setInternalNotes}
              rows={2}
              placeholder="例如：实习优秀可转正"
            />
          </div>
        </div>
      </div>
        </div>
      </details>

      {job && (
        <div className="form-section">
          <div className="form-section-head">
            <h3>岗位资料</h3>
            <p>可选，补充岗位 FAQ、面试要点或团队说明。</p>
          </div>
          <div className="knowledge-list">
            {knowledgeLoading && <div className="muted-text">加载中…</div>}
            {!knowledgeLoading && knowledge.length === 0 && (
              <div className="muted-text">暂无资料</div>
            )}
            {knowledge.map((item) => (
              <details className="knowledge-item" key={item.id}>
                <summary>
                  <span className="table-person-name">{item.title}</span>
                  <Tag tone="neutral">
                    {item.kind === "faq" ? "FAQ" : item.kind === "interview" ? "面试要点" : "文档"}
                  </Tag>
                </summary>
                <pre className="markdown-block">{item.content}</pre>
              </details>
            ))}
          </div>
          <div className="knowledge-form">
            <div className="form-row-two">
              <Select
                value={knowledgeKind}
                onChange={(next) => setKnowledgeKind(String(next))}
                ariaLabel="资料类型"
                options={[
                  { value: "document", label: "文档" },
                  { value: "faq", label: "FAQ" },
                  { value: "interview", label: "面试要点" },
                ]}
              />
              <TextField
                value={knowledgeTitle}
                onChange={setKnowledgeTitle}
                placeholder="资料标题"
                aria-label="资料标题"
              />
            </div>
            <TextArea
              value={knowledgeContent}
              onChange={setKnowledgeContent}
              rows={3}
              placeholder="资料内容…"
              aria-label="资料内容"
            />
            <div className="form-actions-inline">
              <Button
                variant="secondary"
                size="sm"
                loading={addingKnowledge}
                onClick={() => void handleAddKnowledge()}
              >
                添加资料
              </Button>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}
