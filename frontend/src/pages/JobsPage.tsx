import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Select, Table, Tag, TextArea, TextField, toast } from "../ui";
import type { TableColumn } from "../ui";
import { Drawer } from "../components/Drawer";
import { IconPlus, IconSpark } from "../components/Icons";
import { usePageAnimations } from "../hooks/usePageAnimations";
import {
  addJobKnowledge,
  createJob,
  createRun,
  getJobKnowledge,
  getJobs,
  parseJd,
  updateJob,
} from "../lib/api";
import type { JobRequirement, KnowledgeAsset } from "../lib/api";
import { formatTime, getErrorMessage, statusLabel } from "../lib/format";

const STATUS_OPTIONS = [
  { value: "open", label: "招聘中" },
  { value: "paused", label: "已暂停" },
  { value: "closed", label: "已关闭" },
];

function statusTone(status: string): "green" | "orange" | "neutral" {
  if (status === "open") return "green";
  if (status === "paused") return "orange";
  return "neutral";
}

function structuredSummary(structured: Record<string, unknown>): string[] {
  const keys = Object.keys(structured ?? {});
  if (keys.length === 0) return [];
  return keys.slice(0, 4);
}

export function JobsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopeRef = usePageAnimations();
  const [jobs, setJobs] = useState<JobRequirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<JobRequirement | "new" | null>(null);
  const [startingId, setStartingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setJobs(await getJobs());
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditing("new");
      searchParams.delete("new");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  async function startRun(job: JobRequirement) {
    setStartingId(job.id);
    try {
      const run = await createRun(job.id);
      toast.success(`已为「${job.title}」创建筛选任务 #${run.id}`);
      navigate(`/runs?run=${run.id}`);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setStartingId(null);
    }
  }

  const columns: TableColumn<JobRequirement>[] = [
    {
      key: "title",
      header: "岗位需求",
      width: 260,
      render: (job) => (
        <div>
          <div className="table-person-name">{job.title}</div>
          <div className="table-person-sub">
            {[job.business_unit || "未填写部门", job.city || "不限城市"].join(" · ")}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: 100,
      render: (job) => <Tag tone={statusTone(job.status)}>{statusLabel(job.status)}</Tag>,
    },
    {
      key: "jd",
      header: "JD 与结构化要求",
      render: (job) => {
        const keys = structuredSummary(job.structured_json);
        return (
          <div>
            <div className="jd-preview">{job.raw_jd || "尚未填写 JD 原文"}</div>
            <div className="table-tags job-json-tags">
              {keys.length > 0 ? (
                keys.map((key) => (
                  <Tag key={key} tone="neutral">
                    {key}
                  </Tag>
                ))
              ) : (
                <span className="muted-text">尚未解析结构化 JSON</span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "updated",
      header: "更新时间",
      width: 120,
      render: (job) => <span className="muted-text">{formatTime(job.updated_at)}</span>,
    },
    {
      key: "actions",
      header: "",
      width: 190,
      align: "right",
      render: (job) => (
        <div className="row-actions">
          <Button
            variant="primary"
            size="sm"
            loading={startingId === job.id}
            onClick={(event) => {
              event.stopPropagation();
              void startRun(job);
            }}
          >
            开始筛选
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              setEditing(job);
            }}
          >
            编辑
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="jobs-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">岗位需求</div>
          <h1 className="page-title">岗位需求</h1>
          <p className="page-desc">
            维护岗位 JD、结构化要求与岗位知识库，并基于当前已发布配置创建筛选任务。
          </p>
        </div>
        <div className="heading-actions">
          <Button variant="secondary" onClick={() => void load()} loading={loading}>
            刷新
          </Button>
          <Button
            variant="primary"
            icon={<IconPlus size={15} />}
            onClick={() => setEditing("new")}
          >
            新建岗位
          </Button>
        </div>
      </div>

      {error && (
        <div className="state-panel error" data-reveal>
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      <div className="panel table-panel" data-reveal>
        <div className="table-toolbar">
          <div className="table-toolbar-left">
            <strong className="toolbar-title">岗位列表</strong>
            <span className="muted-text">共 {jobs.length} 个岗位</span>
          </div>
        </div>
        <Table
          ariaLabel="岗位需求列表"
          columns={columns}
          rows={jobs}
          rowKey={(job) => String(job.id)}
          onRowClick={(job) => setEditing(job)}
          empty={
            loading ? (
              "正在加载岗位…"
            ) : (
              <div className="empty-action">
                <span>还没有岗位需求</span>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<IconPlus size={13} />}
                  onClick={() => setEditing("new")}
                >
                  创建第一个岗位
                </Button>
              </div>
            )
          }
        />
      </div>

      {editing !== null && (
        <JobEditorDrawer
          job={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            void load();
            toast.success(`岗位「${saved.title}」已保存`);
          }}
        />
      )}
    </div>
  );
}

interface JobEditorDrawerProps {
  job: JobRequirement | null;
  onClose: () => void;
  onSaved: (job: JobRequirement) => void;
}

function JobEditorDrawer({ job, onClose, onSaved }: JobEditorDrawerProps) {
  const [title, setTitle] = useState(job?.title ?? "");
  const [businessUnit, setBusinessUnit] = useState(job?.business_unit ?? "");
  const [city, setCity] = useState(job?.city ?? "");
  const [status, setStatus] = useState(job?.status ?? "open");
  const [rawJd, setRawJd] = useState(job?.raw_jd ?? "");
  const [structuredText, setStructuredText] = useState(
    job && Object.keys(job.structured_json ?? {}).length > 0
      ? JSON.stringify(job.structured_json, null, 2)
      : "",
  );
  const [businessContext, setBusinessContext] = useState(job?.business_context ?? "");
  const [hiringPreferences, setHiringPreferences] = useState(
    job?.hiring_preferences ?? "",
  );
  const [internalNotes, setInternalNotes] = useState(job?.internal_notes ?? "");
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);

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
      toast.error(`加载岗位知识库失败：${getErrorMessage(cause)}`);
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
      setStructuredText(JSON.stringify(result, null, 2));
      toast.success("JD 已解析，可继续手动调整结构化 JSON");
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
    let structured: Record<string, unknown> = {};
    if (structuredText.trim()) {
      try {
        const parsed = JSON.parse(structuredText) as unknown;
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          throw new Error("结构化要求必须是 JSON 对象");
        }
        structured = parsed as Record<string, unknown>;
      } catch (cause) {
        toast.error(`结构化 JSON 格式错误：${getErrorMessage(cause)}`);
        return;
      }
    }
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
      toast.error("请填写知识标题与内容");
      return;
    }
    setAddingKnowledge(true);
    try {
      const asset = await addJobKnowledge(job.id, {
        kind: knowledgeKind,
        title: knowledgeTitle.trim(),
        content: knowledgeContent.trim(),
      });
      setKnowledgeTitle("");
      setKnowledgeContent("");
      await loadKnowledge();
      toast.success(`已保存知识「${asset.title}」v${asset.version}`);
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
      subtitle={job ? `岗位 #${job.id} · 更新于 ${formatTime(job.updated_at)}` : "填写岗位基本信息与 JD"}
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
      <div className="form-section drawer-reveal">
        <div className="form-section-head">
          <h3>基本信息</h3>
        </div>
        <div className="form-grid">
          <div className="form-field">
            <div className="form-label-row">
              <label className="form-label" htmlFor="job-title">
                岗位名称
              </label>
              <span className="form-hint">必填，例如：AI 产品经理实习生</span>
            </div>
            <div className="form-control">
              <TextField id="job-title" value={title} onChange={setTitle} placeholder="岗位名称" />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">业务部门</span>
            </div>
            <div className="form-control">
              <TextField
                value={businessUnit}
                onChange={setBusinessUnit}
                placeholder="例如：智能产品部"
              />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">工作城市</span>
            </div>
            <div className="form-control">
              <TextField value={city} onChange={setCity} placeholder="例如：杭州" />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">岗位状态</span>
            </div>
            <div className="form-control">
              <Select
                value={status}
                onChange={(next) => setStatus(String(next))}
                options={STATUS_OPTIONS}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="form-section drawer-reveal">
        <div className="form-section-head form-section-head-row">
          <div>
            <h3>JD 原文与结构化要求</h3>
            <p>可调用模型把 JD 原文解析为结构化要求，解析后仍可手动修改 JSON。</p>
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
            <TextArea
              value={rawJd}
              onChange={setRawJd}
              rows={7}
              placeholder="粘贴岗位职责与任职要求原文…"
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">结构化要求 JSON</span>
              <span className="form-hint">用于筛选评估与追问生成的岗位上下文</span>
            </div>
            <TextArea
              className="code-textarea"
              value={structuredText}
              onChange={setStructuredText}
              rows={9}
              placeholder='{"must_have": [], "core_requirements": [], "bonus": []}'
            />
          </div>
        </div>
      </div>

      <div className="form-section drawer-reveal">
        <div className="form-section-head">
          <h3>补充上下文</h3>
          <p>帮助模型理解业务背景、用人偏好与内部备注。</p>
        </div>
        <div className="form-grid">
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">业务背景</span>
            </div>
            <TextArea
              value={businessContext}
              onChange={setBusinessContext}
              rows={3}
              placeholder="团队业务方向、产品阶段…"
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">用人偏好</span>
            </div>
            <TextArea
              value={hiringPreferences}
              onChange={setHiringPreferences}
              rows={3}
              placeholder="更看重哪些经历或特质…"
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">内部备注</span>
            </div>
            <TextArea
              value={internalNotes}
              onChange={setInternalNotes}
              rows={3}
              placeholder="仅内部可见的说明…"
            />
          </div>
        </div>
      </div>

      {job && (
        <div className="form-section drawer-reveal">
          <div className="form-section-head">
            <h3>岗位知识库</h3>
            <p>沉淀岗位补充资料（文档 / FAQ / 面试要点），同名资料自动递增版本。</p>
          </div>
          <div className="knowledge-list">
            {knowledgeLoading && <div className="muted-text">加载中…</div>}
            {!knowledgeLoading && knowledge.length === 0 && (
              <div className="muted-text">还没有岗位知识资料</div>
            )}
            {knowledge.map((item) => (
              <details className="knowledge-item" key={item.id}>
                <summary>
                  <span className="table-person-name">{item.title}</span>
                  <Tag tone="neutral">
                    {item.kind} · v{item.version}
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
                ariaLabel="知识类型"
                options={[
                  { value: "document", label: "文档" },
                  { value: "faq", label: "FAQ" },
                  { value: "interview", label: "面试要点" },
                ]}
              />
              <TextField
                value={knowledgeTitle}
                onChange={setKnowledgeTitle}
                placeholder="知识标题"
                aria-label="知识标题"
              />
            </div>
            <TextArea
              value={knowledgeContent}
              onChange={setKnowledgeContent}
              rows={3}
              placeholder="知识内容…"
              aria-label="知识内容"
            />
            <div className="form-actions-inline">
              <Button
                variant="secondary"
                size="sm"
                loading={addingKnowledge}
                onClick={() => void handleAddKnowledge()}
              >
                添加知识
              </Button>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}
