import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Select, Table, Tag, toast } from "../ui";
import type { TableColumn } from "../ui";
import { Drawer } from "../components/Drawer";
import { CandidateDrawer } from "../components/CandidateDrawer";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { createRun, getJobs, getRun, getRuns } from "../lib/api";
import type { Evaluation, JobRequirement, ScreeningRun } from "../lib/api";
import {
  decisionMeta,
  evalTagList,
  formatTime,
  getErrorMessage,
  reviewMeta,
  scoreTone,
  statusLabel,
  tagTone,
} from "../lib/format";

const POLL_INTERVAL_MS = 2000;

function runStatusTone(status: string): "blue" | "green" | "red" | "neutral" {
  if (status === "completed") return "green";
  if (status === "failed") return "red";
  if (status === "pending" || status === "running") return "blue";
  return "neutral";
}

function StatsSummary({ run }: { run: ScreeningRun }) {
  const stats = run.stats ?? {};
  const total = Number(stats.total ?? 0);
  const passed = Number(stats.passed ?? 0);
  const talentPool = Number(stats.talent_pool ?? 0);
  const rejected = Number(stats.rejected ?? 0);
  const needsReview = Number(stats.needs_review ?? 0);
  const errors = Array.isArray(stats.errors) ? stats.errors : [];
  const handled = passed + talentPool;
  const percent = total > 0 ? Math.round((handled / total) * 100) : 0;

  return (
    <div className="run-stats">
      <div className="run-stat">
        <span className="run-stat-value">{total}</span>
        <span className="run-stat-label">评估总数</span>
      </div>
      <div className="run-stat">
        <span className="run-stat-value green">{passed}</span>
        <span className="run-stat-label">建议通过</span>
      </div>
      <div className="run-stat">
        <span className="run-stat-value orange">{talentPool}</span>
        <span className="run-stat-label">人才池</span>
      </div>
      <div className="run-stat">
        <span className="run-stat-value">{rejected}</span>
        <span className="run-stat-label">淘汰</span>
      </div>
      <div className="run-stat">
        <span className="run-stat-value blue">{needsReview}</span>
        <span className="run-stat-label">需人工判断</span>
      </div>
      <div className="run-progress">
        <div className="progress-track">
          <span style={{ width: `${percent}%` }} />
        </div>
        <div className="run-progress-caption">
          {handled} / {total} 条进入通过或人才池
          {errors.length > 0 ? ` · ${errors.length} 条评估异常` : ""}
        </div>
      </div>
    </div>
  );
}

export function RunsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const scopeRef = usePageAnimations();
  const [runs, setRuns] = useState<ScreeningRun[]>([]);
  const [jobs, setJobs] = useState<JobRequirement[]>([]);
  const [jobId, setJobId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(() => {
    const raw = searchParams.get("run");
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  });
  const [activeCandidateId, setActiveCandidateId] = useState<number | null>(null);

  const loadRuns = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [runList, jobList] = await Promise.all([getRuns(), getJobs()]);
      setRuns(runList);
      setJobs(jobList);
      setJobId((current) => {
        if (current) return current;
        const preferred = jobList.find((job) => job.status === "open") ?? jobList[0];
        return preferred ? String(preferred.id) : "";
      });
      setError(null);
    } catch (cause) {
      if (!silent) setError(getErrorMessage(cause));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const hasActiveRuns = runs.some((run) => run.status === "pending" || run.status === "running");

  useEffect(() => {
    if (!hasActiveRuns) return undefined;
    const timer = window.setInterval(() => {
      void loadRuns(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [hasActiveRuns, loadRuns]);

  const jobTitle = useMemo(() => {
    const map = new Map<number, string>();
    for (const job of jobs) map.set(job.id, job.title);
    return map;
  }, [jobs]);

  function selectRun(runId: number) {
    setSelectedRunId(runId);
    searchParams.set("run", String(runId));
    setSearchParams(searchParams, { replace: true });
  }

  function closeRun() {
    setSelectedRunId(null);
    searchParams.delete("run");
    setSearchParams(searchParams, { replace: true });
  }

  async function handleCreateRun() {
    if (!jobId) {
      toast.error("请先选择一个岗位");
      return;
    }
    setCreating(true);
    try {
      const run = await createRun(Number(jobId));
      toast.success(`已创建筛选任务 #${run.id}，开始执行`);
      await loadRuns(true);
      selectRun(run.id);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setCreating(false);
    }
  }

  const columns: TableColumn<ScreeningRun>[] = [
    {
      key: "id",
      header: "任务",
      width: 110,
      render: (run) => (
        <div>
          <div className="table-person-name">#{run.id}</div>
          <div className="table-person-sub">配置 v{run.config_version_id}</div>
        </div>
      ),
    },
    {
      key: "job",
      header: "岗位",
      render: (run) => (
        <div>
          <div className="table-person-name">{jobTitle.get(run.job_id) ?? `岗位 #${run.job_id}`}</div>
          <div className="table-person-sub">{formatTime(run.created_at)}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: 110,
      render: (run) => <Tag tone={runStatusTone(run.status)}>{statusLabel(run.status)}</Tag>,
    },
    {
      key: "stats",
      header: "统计",
      render: (run) => {
        const stats = run.stats ?? {};
        return (
          <div className="run-row-stats">
            <span>共 {stats.total ?? 0}</span>
            <span className="green">通过 {stats.passed ?? 0}</span>
            <span className="orange">人才池 {stats.talent_pool ?? 0}</span>
            <span>淘汰 {stats.rejected ?? 0}</span>
            <span>待确认 {stats.needs_review ?? 0}</span>
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      width: 90,
      align: "right",
      render: (run) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            selectRun(run.id);
          }}
        >
          查看
        </Button>
      ),
    },
  ];

  return (
    <div className="runs-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">筛选任务</div>
          <h1 className="page-title">筛选任务</h1>
          <p className="page-desc">
            对全部已解析简历按岗位运行硬筛、软筛与质量评估；任务在后台执行，页面会自动刷新状态。
          </p>
        </div>
        <div className="heading-actions">
          <Select
            className="run-job-select"
            ariaLabel="选择岗位"
            value={jobId}
            onChange={(value) => setJobId(String(value))}
            options={
              jobs.length > 0
                ? jobs.map((job) => ({ value: String(job.id), label: job.title }))
                : [{ value: "", label: "暂无岗位" }]
            }
          />
          <Button
            variant="primary"
            loading={creating}
            disabled={!jobId}
            onClick={() => void handleCreateRun()}
          >
            开始新筛选
          </Button>
        </div>
      </div>

      {error && (
        <div className="state-panel error" data-reveal>
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void loadRuns()}>
            重试
          </Button>
        </div>
      )}

      <div className="panel table-panel" data-reveal>
        <div className="table-toolbar">
          <div className="table-toolbar-left">
            <strong className="toolbar-title">任务列表</strong>
            <span className="muted-text">共 {runs.length} 个任务</span>
            {hasActiveRuns && <span className="muted-text">有任务运行中，自动刷新…</span>}
          </div>
        </div>
        <Table
          ariaLabel="筛选任务列表"
          columns={columns}
          rows={runs}
          rowKey={(run) => String(run.id)}
          onRowClick={(run) => selectRun(run.id)}
          empty={loading ? "正在加载筛选任务…" : "还没有筛选任务，选择岗位后开始新筛选"}
        />
      </div>

      {selectedRunId !== null && (
        <RunDetailDrawer
          runId={selectedRunId}
          jobTitle={jobTitle}
          onClose={closeRun}
          onOpenCandidate={setActiveCandidateId}
        />
      )}

      {activeCandidateId !== null && (
        <CandidateDrawer
          key={activeCandidateId}
          candidateId={activeCandidateId}
          onClose={() => setActiveCandidateId(null)}
          onReviewed={() => {
            /* 审核队列在下次打开任务详情时刷新 */
          }}
        />
      )}
    </div>
  );
}

interface RunDetailDrawerProps {
  runId: number;
  jobTitle: Map<number, string>;
  onClose: () => void;
  onOpenCandidate: (candidateId: number) => void;
}

function RunDetailDrawer({ runId, jobTitle, onClose, onOpenCandidate }: RunDetailDrawerProps) {
  const [run, setRun] = useState<ScreeningRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        setRun(await getRun(runId));
        setError(null);
      } catch (cause) {
        if (!silent) setError(getErrorMessage(cause));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [runId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const isActive = run?.status === "pending" || run?.status === "running";

  useEffect(() => {
    if (!isActive) return undefined;
    const timer = window.setInterval(() => {
      void load(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isActive, load]);

  const evaluations = run?.evaluations ?? [];
  const errors = Array.isArray(run?.stats?.errors) ? run?.stats.errors : [];

  const columns: TableColumn<Evaluation>[] = [
    {
      key: "candidate",
      header: "候选人",
      width: 136,
      render: (evaluation) => (
        <div>
          <div className="table-person-name">
            {evaluation.candidate?.name || `候选人 #${evaluation.candidate_id}`}
          </div>
          <div className="table-person-sub">
            {evaluation.candidate?.phone || evaluation.candidate?.email || "—"}
          </div>
        </div>
      ),
    },
    {
      key: "decision",
      header: "AI 建议",
      width: 116,
      render: (evaluation) => (
        <Tag tone={decisionMeta(evaluation.ai_decision).tone}>
          {decisionMeta(evaluation.ai_decision).label}
        </Tag>
      ),
    },
    {
      key: "match",
      header: "匹配 / 质量",
      width: 126,
      sortValue: (evaluation) => evaluation.match_score ?? -1,
      render: (evaluation) => (
        <div className="score-pair">
          <span className={`score-pill ${scoreTone(evaluation.match_score)}`}>
            <strong>{evaluation.match_score ?? "—"}</strong>
          </span>
          <span className={`score-pill ${scoreTone(evaluation.quality_score)}`}>
            <strong>{evaluation.quality_score ?? "—"}</strong>
          </span>
        </div>
      ),
    },
    {
      key: "review",
      header: "审核",
      width: 86,
      render: (evaluation) => (
        <Tag tone={reviewMeta(evaluation.review_status).tone}>
          {reviewMeta(evaluation.review_status).label}
        </Tag>
      ),
    },
    {
      key: "tags",
      header: "标签",
      render: (evaluation) => {
        const tags = evalTagList(evaluation);
        if (tags.length === 0) return <span className="muted-text">—</span>;
        return (
          <div className="table-tags">
            {tags.slice(0, 3).map((tag, index) => (
              <Tag key={`${tag.dimension}-${tag.value}`} tone={tagTone(index)}>
                {tag.value}
              </Tag>
            ))}
          </div>
        );
      },
    },
  ];

  return (
    <Drawer
      wide
      title={run ? `筛选任务 #${run.id}` : `筛选任务 #${runId}`}
      subtitle={
        run
          ? `${jobTitle.get(run.job_id) ?? `岗位 #${run.job_id}`} · 配置 v${run.config_version_id} · ${formatTime(run.created_at)}`
          : "加载中"
      }
      onClose={onClose}
      ariaLabel={`筛选任务 #${runId} 详情`}
      footer={
        run ? (
          <>
            <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
              刷新
            </Button>
            <Tag tone={runStatusTone(run.status)} size="md">
              {statusLabel(run.status)}
            </Tag>
          </>
        ) : null
      }
    >
      {loading && !run && <div className="state-panel">正在加载任务详情…</div>}
      {error && (
        <div className="state-panel error">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}
      {run && (
        <>
          <div className="drawer-reveal">
            <StatsSummary run={run} />
          </div>
          {run.error && (
            <div className="state-panel error drawer-reveal">
              <span>任务失败：{run.error}</span>
            </div>
          )}
          {errors.length > 0 && (
            <div className="state-panel error drawer-reveal">
              <div>
                <strong>{errors.length} 条评估异常</strong>
                <ul className="error-list">
                  {errors.slice(0, 5).map((item, index) => (
                    <li key={index}>
                      {String((item as { candidate_id?: unknown }).candidate_id ?? "")}：
                      {String((item as { error?: unknown }).error ?? item)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <section className="drawer-section drawer-reveal">
            <h3>评估明细</h3>
            <div className="panel table-panel table-inset">
              <Table
                ariaLabel="任务评估结果"
                columns={columns}
                rows={evaluations}
                rowKey={(evaluation) => String(evaluation.id)}
                onRowClick={(evaluation) => onOpenCandidate(evaluation.candidate_id)}
                empty={
                  isActive
                    ? "任务执行中，评估结果将自动出现…"
                    : "该任务暂无评估记录"
                }
              />
            </div>
          </section>
        </>
      )}
    </Drawer>
  );
}
