import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, SegmentedControl, Table, Tag, TextArea, TextField, toast } from "../ui";
import type { TableColumn } from "../ui";
import { Drawer } from "../components/Drawer";
import { IconChevronRight, IconImport } from "../components/Icons";
import { usePageAnimations } from "../hooks/usePageAnimations";
import {
  getImportJobs,
  getResume,
  getResumes,
  pasteResume,
  uploadResumes,
} from "../lib/api";
import type { ImportJob, ResumeDetail, ResumeListItem } from "../lib/api";
import { formatTime, getErrorMessage, statusLabel } from "../lib/format";

const POLL_INTERVAL_MS = 1500;

function importStatusTone(status: string): "blue" | "green" | "red" | "neutral" {
  if (status === "completed") return "green";
  if (status === "failed") return "red";
  if (status === "pending" || status === "processing") return "blue";
  return "neutral";
}

export function ImportPage() {
  const navigate = useNavigate();
  const [importJobs, setImportJobs] = useState<ImportJob[]>([]);
  const [resumes, setResumes] = useState<ResumeListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"upload" | "paste">("upload");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [pasteName, setPasteName] = useState("粘贴简历");
  const [pasteContent, setPasteContent] = useState("");
  const [pasting, setPasting] = useState(false);
  const [activeResumeId, setActiveResumeId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scopeRef = usePageAnimations([importJobs.length, resumes.length]);

  const load = useCallback(async () => {
    try {
      const [jobs, docs] = await Promise.all([getImportJobs(), getResumes()]);
      setImportJobs(jobs);
      setResumes(docs);
      setError(null);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const hasActiveJobs = importJobs.some(
    (job) => job.status === "pending" || job.status === "processing",
  );

  useEffect(() => {
    if (!hasActiveJobs) return undefined;
    const timer = window.setInterval(() => {
      void load();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, load]);

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    setUploading(true);
    try {
      const result = await uploadResumes(files);
      toast.success(`已提交 ${result.jobs.length} 份简历，后台解析中`);
      await load();
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    void handleFiles(Array.from(event.target.files ?? []));
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    void handleFiles(Array.from(event.dataTransfer.files));
  }

  async function handlePaste() {
    if (!pasteContent.trim()) {
      toast.error("请先粘贴简历文本");
      return;
    }
    setPasting(true);
    try {
      const result = await pasteResume(pasteName.trim() || "粘贴简历", pasteContent.trim());
      toast.success(result.duplicate ? "内容与已有简历重复，已复用原记录" : "简历解析完成");
      setPasteContent("");
      setActiveResumeId(result.document_id);
      await load();
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setPasting(false);
    }
  }

  const jobColumns: TableColumn<ImportJob>[] = [
    {
      key: "filename",
      header: "文件",
      render: (job) => (
        <div>
          <div className="table-person-name">{job.filename}</div>
          <div className="table-person-sub">{formatTime(job.updated_at)}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: 110,
      render: (job) => (
        <Tag tone={importStatusTone(job.status)}>{statusLabel(job.status)}</Tag>
      ),
    },
    {
      key: "result",
      header: "解析结果",
      render: (job) => {
        if (job.error) {
          const needsKey = job.error.includes("API key");
          return (
            <div className="error-with-action">
              <span className="error-text">{job.error}</span>
              {needsKey && (
                <Button variant="ghost" size="sm" onClick={() => navigate("/settings")}>
                  去配置
                </Button>
              )}
            </div>
          );
        }
        if (job.status === "completed") {
          return (
            <span className="muted-text">
              {job.duplicate ? "重复文件，已复用" : "已生成结构化档案"} · 候选人 #{job.candidate_id}
            </span>
          );
        }
        return <span className="muted-text">正在解析简历…</span>;
      },
    },
    {
      key: "actions",
      header: "",
      width: 80,
      align: "right",
      render: (job) =>
        job.document_id ? (
          <Button variant="ghost" size="sm" onClick={() => setActiveResumeId(job.document_id)}>
            查看 <IconChevronRight size={12} />
          </Button>
        ) : null,
    },
  ];

  const resumeColumns: TableColumn<ResumeListItem>[] = [
    {
      key: "filename",
      header: "简历文件",
      render: (doc) => (
        <div>
          <div className="table-person-name">{doc.filename}</div>
          <div className="table-person-sub">
            候选人 {doc.candidate_name || `#${doc.candidate_id}`}
          </div>
        </div>
      ),
    },
    {
      key: "skills",
      header: "技能摘要",
      render: (doc) => {
        const skills = Array.isArray(doc.structured_json?.skills)
          ? doc.structured_json.skills
          : [];
        const names = skills
          .map((item) => {
            if (typeof item === "object" && item !== null && "value" in item) {
              return String((item as { value?: unknown }).value ?? "");
            }
            return String(item);
          })
          .filter(Boolean)
          .slice(0, 4);
        return names.length > 0 ? (
          <div className="table-tags">
            {names.map((name) => (
              <Tag key={name} tone="blue">
                {name}
              </Tag>
            ))}
          </div>
        ) : (
          <span className="muted-text">—</span>
        );
      },
    },
    {
      key: "created",
      header: "导入时间",
      width: 140,
      render: (doc) => <span className="muted-text">{formatTime(doc.created_at)}</span>,
    },
    {
      key: "actions",
      header: "",
      width: 80,
      align: "right",
      render: (doc) => (
        <Button variant="ghost" size="sm" onClick={() => setActiveResumeId(doc.id)}>
          查看 <IconChevronRight size={12} />
        </Button>
      ),
    },
  ];

  return (
    <div className="import-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">简历导入</div>
          <h1 className="page-title">导入简历</h1>
          <p className="page-desc">
            上传 PDF / DOCX / TXT / 图片或粘贴文本，解析后可查看 Markdown 与结构化信息。
          </p>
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

      <div className="import-box" data-reveal>
        <SegmentedControl
          options={[
            { value: "upload", label: "上传文件" },
            { value: "paste", label: "粘贴文本" },
          ]}
          value={mode}
          onChange={setMode}
          ariaLabel="导入方式"
        />

        {mode === "upload" ? (
          <section
            className={`dropzone${dragOver ? " is-over" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <span className="dropzone-icon">
              <IconImport size={24} />
            </span>
            <h2>拖拽简历到这里</h2>
            <p>支持 .pdf / .docx / .txt / .png / .jpg / .webp / .bmp，可一次选择多个文件；扫描版 PDF 与图片简历自动走本地 OCR。</p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              name="resumes"
              accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.bmp"
              className="visually-hidden"
              aria-label="选择简历文件"
              onChange={handleFileInput}
            />
            <Button
              variant="primary"
              loading={uploading}
              icon={<IconImport size={15} />}
              onClick={() => fileInputRef.current?.click()}
            >
              选择文件
            </Button>
          </section>
        ) : (
          <section className="paste-panel">
            <div className="paste-form">
              <TextField
                value={pasteName}
                onChange={setPasteName}
                placeholder="简历名称"
                aria-label="简历名称"
              />
              <TextArea
                value={pasteContent}
                onChange={setPasteContent}
                placeholder="粘贴简历正文…"
                rows={8}
                aria-label="简历文本"
              />
              <div className="form-actions-inline">
                <Button
                  variant="primary"
                  loading={pasting}
                  disabled={!pasteContent.trim()}
                  onClick={() => void handlePaste()}
                >
                  解析简历
                </Button>
              </div>
            </div>
          </section>
        )}
      </div>

      {importJobs.length > 0 && (
        <section className="panel table-panel section-gap" data-reveal>
          <div className="table-toolbar">
            <div className="table-toolbar-left">
              <strong className="toolbar-title">本次导入</strong>
              {hasActiveJobs && <span className="muted-text">解析中，自动刷新…</span>}
            </div>
          </div>
          <Table
            ariaLabel="导入任务列表"
            columns={jobColumns}
            rows={importJobs}
            rowKey={(job) => String(job.id)}
            empty={loading ? "正在加载…" : "暂无记录"}
          />
        </section>
      )}

      <section className="panel table-panel section-gap" data-reveal>
        <div className="table-toolbar">
          <div className="table-toolbar-left">
            <strong className="toolbar-title">已解析简历</strong>
            <span className="muted-text">{loading ? "加载中…" : `共 ${resumes.length} 份`}</span>
          </div>
        </div>
        <Table
          ariaLabel="简历列表"
          columns={resumeColumns}
          rows={resumes}
          rowKey={(doc) => String(doc.id)}
          onRowClick={(doc) => setActiveResumeId(doc.id)}
          empty={loading ? "正在加载简历…" : "暂无简历，先上传或粘贴一份"}
        />
      </section>

      {activeResumeId !== null && (
        <ResumeDrawer resumeId={activeResumeId} onClose={() => setActiveResumeId(null)} />
      )}
    </div>
  );
}

function ResumeDrawer({ resumeId, onClose }: { resumeId: number; onClose: () => void }) {
  const [detail, setDetail] = useState<ResumeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"json" | "markdown">("json");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDetail(await getResume(resumeId));
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [resumeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const content = detail
    ? tab === "json"
      ? JSON.stringify(detail.structured_json, null, 2)
      : detail.markdown_text
    : "";

  async function copyContent() {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("已复制到剪贴板");
    } catch {
      toast.error("复制失败，请手动选择文本");
    }
  }

  return (
    <Drawer
      wide
      title={detail?.filename ?? `简历 #${resumeId}`}
      subtitle={
        detail
          ? `候选人 #${detail.candidate_id} · ${formatTime(detail.created_at)}`
          : undefined
      }
      onClose={onClose}
      ariaLabel="简历详情"
      footer={
        detail ? (
          <Button variant="secondary" size="sm" onClick={() => void copyContent()}>
            复制当前内容
          </Button>
        ) : null
      }
    >
      {loading && <div className="state-panel">正在加载简历详情…</div>}
      {error && (
        <div className="state-panel error">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}
      {detail && (
        <>
          <div className="resume-tabs drawer-reveal">
            <SegmentedControl
              options={[
                { value: "json", label: "结构化 JSON" },
                { value: "markdown", label: "Markdown 原文" },
              ]}
              value={tab}
              onChange={setTab}
              ariaLabel="简历内容视图"
            />
          </div>
          <pre className={`code-block${tab === "markdown" ? " markdown-block" : ""}`}>
            {content}
          </pre>
        </>
      )}
    </Drawer>
  );
}
