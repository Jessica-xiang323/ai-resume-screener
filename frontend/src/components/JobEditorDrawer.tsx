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

interface JobEditorDrawerProps {
  job: JobRequirement | null;
  onClose: () => void;
  onSaved: (job: JobRequirement) => void;
}

export function JobEditorDrawer({ job, onClose, onSaved }: JobEditorDrawerProps) {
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
      setStructuredText(JSON.stringify(result, null, 2));
      toast.success("JD 已解析，可继续手动调整");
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
        </div>
      </div>

      <div className="form-section">
        <div className="form-section-head form-section-head-row">
          <div>
            <h3>JD 与结构化要求</h3>
            <p>可直接粘贴 JD，也可以让 AI 自动提取关键要求。</p>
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
              <span className="form-label">结构化要求 JSON</span>
            </div>
            <TextArea
              className="code-textarea"
              value={structuredText}
              onChange={setStructuredText}
              rows={7}
              placeholder='{"must_have": [], "core_requirements": [], "bonus": []}'
            />
          </div>
        </div>
      </div>

      <div className="form-section">
        <div className="form-section-head">
          <h3>补充信息</h3>
        </div>
        <div className="form-grid">
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">业务背景</span>
            </div>
            <TextArea
              value={businessContext}
              onChange={setBusinessContext}
              rows={2}
              placeholder="可选"
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">用人偏好</span>
            </div>
            <TextArea
              value={hiringPreferences}
              onChange={setHiringPreferences}
              rows={2}
              placeholder="可选"
            />
          </div>
          <div className="form-field vertical">
            <div className="form-label-row">
              <span className="form-label">内部备注</span>
            </div>
            <TextArea
              value={internalNotes}
              onChange={setInternalNotes}
              rows={2}
              placeholder="仅内部参考，不会进入飞书同步"
            />
          </div>
        </div>
      </div>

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
