import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Select, Table, Tag, toast } from "../ui";
import type { TableColumn } from "../ui";
import { CandidateDrawer } from "../components/CandidateDrawer";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { getEvaluations, getJobs, reviewEvaluation } from "../lib/api";
import type { Evaluation, JobRequirement } from "../lib/api";
import {
  avatarColor,
  decisionMeta,
  describeSync,
  evalTagList,
  formatTime,
  getErrorMessage,
  initialOf,
  reviewMeta,
  scoreTone,
  tagTone,
} from "../lib/format";

export function ReviewPage() {
  const scopeRef = usePageAnimations();
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [jobs, setJobs] = useState<JobRequirement[]>([]);
  const [jobFilter, setJobFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [activeCandidateId, setActiveCandidateId] = useState<number | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [pending, jobList] = await Promise.all([
        getEvaluations({ review_status: "pending" }),
        getJobs(),
      ]);
      setEvaluations(pending);
      setJobs(jobList);
      setError(null);
    } catch (cause) {
      if (!silent) setError(getErrorMessage(cause));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(
    () =>
      jobFilter
        ? evaluations.filter((item) => String(item.job_id) === jobFilter)
        : evaluations,
    [evaluations, jobFilter],
  );

  async function decide(evaluation: Evaluation, action: "approve" | "talent_pool" | "reject") {
    setBusyId(evaluation.id);
    try {
      const result = await reviewEvaluation(evaluation.id, action);
      toast.success(
        `${result.evaluation.candidate?.name ?? "候选人"}：${reviewMeta(result.evaluation.review_status).label} · ${describeSync(result.sync)}`,
      );
      await load(true);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  const columns: TableColumn<Evaluation>[] = [
    {
      key: "candidate",
      header: "候选人",
      width: 190,
      render: (record) => (
        <div className="table-person">
          <span
            className="avatar-circle small"
            style={{ backgroundColor: avatarColor(record.candidate_id) }}
          >
            {initialOf(record.candidate?.name)}
          </span>
          <div>
            <div className="table-person-name">
              {record.candidate?.name || `候选人 #${record.candidate_id}`}
            </div>
            <div className="table-person-sub">
              {record.candidate?.phone || record.candidate?.email || "—"}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "job",
      header: "应聘岗位",
      width: 170,
      render: (record) => (
        <div>
          <div className="table-person-name">{record.job_title || `岗位 #${record.job_id}`}</div>
          <div className="table-person-sub">{formatTime(record.created_at)}</div>
        </div>
      ),
    },
    {
      key: "decision",
      header: "AI 建议",
      width: 130,
      render: (record) => (
        <Tag tone={decisionMeta(record.ai_decision).tone}>
          {decisionMeta(record.ai_decision).label}
        </Tag>
      ),
    },
    {
      key: "scores",
      header: "匹配 / 质量",
      width: 150,
      sortValue: (record) => record.match_score ?? -1,
      render: (record) => (
        <div className="score-pair">
          <span className={`score-pill ${scoreTone(record.match_score)}`}>
            <strong>{record.match_score ?? "—"}</strong>
          </span>
          <span className={`score-pill ${scoreTone(record.quality_score)}`}>
            <strong>{record.quality_score ?? "—"}</strong>
          </span>
        </div>
      ),
    },
    {
      key: "tags",
      header: "画像标签",
      render: (record) => {
        const tags = evalTagList(record);
        if (tags.length === 0) return <span className="muted-text">—</span>;
        return (
          <div className="table-tags">
            {tags.slice(0, 3).map((tag, index) => (
              <Tag key={`${tag.dimension}-${tag.value}`} tone={tagTone(index)}>
                {tag.value}
              </Tag>
            ))}
            {tags.length > 3 && <Tag tone="neutral">+{tags.length - 3}</Tag>}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "人工审核",
      width: 210,
      align: "right",
      render: (record) => (
        <div className="row-actions">
          <Button
            variant="primary"
            size="sm"
            loading={busyId === record.id}
            onClick={(event) => {
              event.stopPropagation();
              void decide(record, "approve");
            }}
          >
            通过
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busyId === record.id}
            onClick={(event) => {
              event.stopPropagation();
              void decide(record, "talent_pool");
            }}
          >
            人才池
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busyId === record.id}
            onClick={(event) => {
              event.stopPropagation();
              void decide(record, "reject");
            }}
          >
            淘汰
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="review-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">审核队列</div>
          <h1 className="page-title">审核队列</h1>
          <p className="page-desc">
            人工确认 AI 的初筛建议；通过或加入人才池后会进入飞书同步队列，由连接器写入多维表格。
          </p>
        </div>
        <div className="heading-badges">
          <div className="mini-stat">
            <span className="mini-stat-value">{rows.length}</span>
            <span className="mini-stat-label">待审核</span>
          </div>
          <Button variant="secondary" loading={loading} onClick={() => void load()}>
            刷新队列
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
            <Select
              className="table-select"
              ariaLabel="按岗位筛选"
              value={jobFilter}
              onChange={(value) => setJobFilter(String(value))}
              options={[
                { value: "", label: "全部岗位" },
                ...jobs.map((job) => ({ value: String(job.id), label: job.title })),
              ]}
            />
            {jobFilter && rows.length !== evaluations.length && (
              <span className="muted-text">
                共 {evaluations.length} 条待审核，当前筛选 {rows.length} 条
              </span>
            )}
          </div>
          <div className="table-toolbar-right">
            {loading && <span className="muted-text">加载中…</span>}
          </div>
        </div>
        <Table
          ariaLabel="待审核评估列表"
          columns={columns}
          rows={rows}
          rowKey={(record) => String(record.id)}
          onRowClick={(record) => setActiveCandidateId(record.candidate_id)}
          empty={
            loading
              ? "正在加载审核队列…"
              : evaluations.length === 0
                ? "审核队列已清空，所有评估均已处理"
                : "当前岗位筛选下没有待审核记录"
          }
        />
      </div>

      {activeCandidateId !== null && (
        <CandidateDrawer
          key={activeCandidateId}
          candidateId={activeCandidateId}
          onClose={() => setActiveCandidateId(null)}
          onReviewed={() => void load(true)}
        />
      )}
    </div>
  );
}
