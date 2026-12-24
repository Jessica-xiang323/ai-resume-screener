import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Tag, toast } from "../ui";
import { IconChevronRight, IconImport, IconPlus } from "../components/Icons";
import { CountUp } from "../components/CountUp";
import { CandidateDrawer } from "../components/CandidateDrawer";
import { JobEditorDrawer } from "../components/JobEditorDrawer";
import { usePageAnimations } from "../hooks/usePageAnimations";
import {
  createRun,
  getDashboard,
  getEvaluations,
  getJob,
  getJobs,
  getRuns,
} from "../lib/api";
import type {
  DashboardData,
  Evaluation,
  JobRequirement,
  ScreeningRun,
} from "../lib/api";
import {
  avatarColor,
  decisionMeta,
  evalTagList,
  formatTime,
  getErrorMessage,
  initialOf,
  tagTone,
} from "../lib/format";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "夜深了";
  if (hour < 12) return "早上好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopeRef = usePageAnimations();
  const [summary, setSummary] = useState<DashboardData | null>(null);
  const [pending, setPending] = useState<Evaluation[]>([]);
  const [jobs, setJobs] = useState<JobRequirement[]>([]);
  const [runs, setRuns] = useState<ScreeningRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCandidate, setActiveCandidate] = useState<number | null>(null);
  const [editingJob, setEditingJob] = useState<JobRequirement | "new" | null>(null);
  const [startingId, setStartingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashboard, pendingEvals, jobList, runList] = await Promise.all([
        getDashboard(),
        getEvaluations({ review_status: "pending" }),
        getJobs(),
        getRuns(),
      ]);
      setSummary(dashboard);
      setPending(pendingEvals);
      setJobs(jobList);
      setRuns(runList);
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
    const editId = searchParams.get("edit");
    if (editId) {
      const id = Number(editId);
      searchParams.delete("edit");
      setSearchParams(searchParams, { replace: true });
      if (Number.isFinite(id)) {
        getJob(id)
          .then((job) => setEditingJob(job))
          .catch((cause) => toast.error(getErrorMessage(cause)));
      }
      return;
    }
    if (searchParams.get("new") === "1") {
      setEditingJob("new");
      searchParams.delete("new");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const latestRunByJob = useMemo(() => {
    const map = new Map<number, ScreeningRun>();
    for (const run of runs) {
      const existing = map.get(run.job_id);
      if (!existing || run.id > existing.id) map.set(run.job_id, run);
    }
    return map;
  }, [runs]);

  async function startRun(job: JobRequirement) {
    setStartingId(job.id);
    try {
      const run = await createRun(job.id);
      toast.success(`已开始筛选「${job.title}」`);
      navigate(`/runs?run=${run.id}`);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setStartingId(null);
    }
  }

  const summaryCells = [
    { label: "候选人", value: summary?.candidates ?? 0, hint: `${summary?.resumes ?? 0} 份简历` },
    { label: "待审核", value: summary?.pending_review ?? 0, hint: "点击列表直接审核" },
    { label: "人才池", value: summary?.talent_pool ?? 0, hint: `已同步飞书 ${summary?.synced_feishu ?? 0} 条` },
    { label: "运行中任务", value: summary?.active_runs ?? 0, hint: "后台自动执行" },
  ];

  return (
    <div className="dashboard-app" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <h1 className="page-title">{greeting()}，招聘官。</h1>
          <p className="page-desc">
            {summary
              ? pending.length > 0
                ? `${pending.length} 位候选人等待审核，点击即可查看画像并处理。`
                : "当前没有待审核候选人，可以导入简历或对岗位开始筛选。"
              : "正在加载…"}
          </p>
        </div>
        <div className="heading-actions">
          <Button
            variant="primary"
            icon={<IconImport size={15} />}
            onClick={() => navigate("/import")}
          >
            导入简历
          </Button>
        </div>
      </div>

      {error && (
        <div className="state-panel error" data-reveal>
          <span>无法连接后端：{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      <section className="summary-group" data-reveal>
        {summaryCells.map((item) => (
          <div className="summary-cell" key={item.label}>
            <span className="summary-label">{item.label}</span>
            <span className="summary-value">
              <CountUp value={item.value} />
            </span>
            <span className="summary-hint">{item.hint}</span>
          </div>
        ))}
      </section>

      <div className="dashboard-columns">
        <section className="inset-group" data-reveal>
          <div className="inset-group-head">
            <h2>待审核</h2>
            <Button variant="ghost" size="sm" onClick={() => navigate("/candidates?view=review")}>
              查看全部 <IconChevronRight size={12} />
            </Button>
          </div>
          {loading && pending.length === 0 ? (
            <div className="inset-empty">正在加载…</div>
          ) : pending.length === 0 ? (
            <div className="inset-empty">没有待审核的候选人</div>
          ) : (
            <div className="review-list">
              {pending.slice(0, 5).map((evaluation) => {
                const candidate = evaluation.candidate;
                const name = candidate?.name || `候选人 #${evaluation.candidate_id}`;
                const tags = evalTagList(evaluation);
                return (
                  <button
                    type="button"
                    className="review-row review-row-button"
                    key={evaluation.id}
                    onClick={() => setActiveCandidate(evaluation.candidate_id)}
                  >
                    <span
                      className="avatar-circle"
                      style={{ backgroundColor: avatarColor(evaluation.candidate_id) }}
                    >
                      {initialOf(candidate?.name)}
                    </span>
                    <span className="review-person">
                      <span className="review-name">{name}</span>
                      <span className="review-meta">
                        {evaluation.job_title ?? "未知岗位"} ·{" "}
                        {decisionMeta(evaluation.ai_decision).label}
                      </span>
                    </span>
                    <span className="review-tags">
                      {tags.slice(0, 2).map((tag, index) => (
                        <Tag key={`${tag.dimension}-${tag.value}`} tone={tagTone(index)}>
                          {tag.value}
                        </Tag>
                      ))}
                    </span>
                    <span className="review-score">{evaluation.match_score ?? "—"}</span>
                    <IconChevronRight size={14} />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="inset-group" data-reveal>
          <div className="inset-group-head">
            <h2>岗位</h2>
            <Button
              variant="ghost"
              size="sm"
              icon={<IconPlus size={12} />}
              onClick={() => setEditingJob("new")}
            >
              新建岗位
            </Button>
          </div>
          {jobs.length === 0 && !loading ? (
            <div className="inset-empty">
              <div className="empty-action">
                <span>还没有岗位</span>
                <Button variant="primary" size="sm" onClick={() => setEditingJob("new")}>
                  新建岗位
                </Button>
              </div>
            </div>
          ) : (
            <div className="job-card-list">
              {jobs.map((job) => {
                const run = latestRunByJob.get(job.id);
                const stats = run?.stats ?? {};
                const total = Number(stats.total ?? 0);
                const passed = Number(stats.passed ?? 0) + Number(stats.talent_pool ?? 0);
                const percent = total > 0 ? Math.round((passed / total) * 100) : 0;
                const structured = job.structured_json ?? {};
                const mustCount = Array.isArray(structured.must_have) ? structured.must_have.length : 0;
                const coreCount = Array.isArray(structured.core_requirements)
                  ? structured.core_requirements.length
                  : 0;
                const requirementHint =
                  mustCount + coreCount > 0
                    ? `必备 ${mustCount} · 核心 ${coreCount}`
                    : "未填写岗位要求";
                return (
                  <div className="job-card" key={job.id}>
                    <button
                      type="button"
                      className="job-card-main"
                      onClick={() => setEditingJob(job)}
                    >
                      <span className="job-card-top">
                        <span className="job-name">{job.title}</span>
                        <Tag tone={job.status === "open" ? "green" : "neutral"}>
                          {job.status === "open" ? "招聘中" : job.status === "paused" ? "已暂停" : "已关闭"}
                        </Tag>
                      </span>
                      <span className="job-card-meta">
                        {[job.business_unit, job.city].filter(Boolean).join(" · ") || "未填部门与城市"}
                        {" · "}
                        {requirementHint}
                      </span>
                      {run && (
                        <span className="progress-track">
                          <span style={{ width: `${percent}%` }} />
                        </span>
                      )}
                      <span className="job-card-foot">
                        {run ? `最近筛选：${passed} / ${total} 人进入后续，时间 ${formatTime(run.created_at)}` : "尚未筛选"}
                      </span>
                    </button>
                    <Button
                      variant={run ? "secondary" : "primary"}
                      size="sm"
                      loading={startingId === job.id}
                      onClick={() => void startRun(job)}
                    >
                      开始筛选
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {activeCandidate !== null && (
        <CandidateDrawer
          key={activeCandidate}
          candidateId={activeCandidate}
          onClose={() => setActiveCandidate(null)}
          onReviewed={() => void load()}
        />
      )}

      {editingJob !== null && (
        <JobEditorDrawer
          job={editingJob === "new" ? null : editingJob}
          onClose={() => setEditingJob(null)}
          onSaved={(saved) => {
            setEditingJob(null);
            void load();
            toast.success(`岗位「${saved.title}」已保存`);
          }}
        />
      )}
    </div>
  );
}
