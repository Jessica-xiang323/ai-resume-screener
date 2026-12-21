import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Tag, toast } from "../ui";
import { IconChevronRight, IconImport, IconPlus, IconSearch } from "../components/Icons";
import { CountUp } from "../components/CountUp";
import { CandidateDrawer } from "../components/CandidateDrawer";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { usePageAnimations } from "../hooks/usePageAnimations";
import {
  getDashboard,
  getEvaluations,
  getJobs,
  getRuns,
  reviewEvaluation,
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
  describeSync,
  evalTagList,
  formatTime,
  getErrorMessage,
  initialOf,
  reviewMeta,
  statusLabel,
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
  const scopeRef = usePageAnimations();
  const { open: openPalette } = useCommandPalette();
  const [summary, setSummary] = useState<DashboardData | null>(null);
  const [pending, setPending] = useState<Evaluation[]>([]);
  const [jobs, setJobs] = useState<JobRequirement[]>([]);
  const [runs, setRuns] = useState<ScreeningRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [activeCandidate, setActiveCandidate] = useState<number | null>(null);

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

  const openJobs = jobs.filter((job) => job.status === "open");

  const latestRunByJob = useMemo(() => {
    const map = new Map<number, ScreeningRun>();
    for (const run of runs) {
      const existing = map.get(run.job_id);
      if (!existing || run.id > existing.id) map.set(run.job_id, run);
    }
    return map;
  }, [runs]);

  async function decide(evaluation: Evaluation, action: "approve" | "talent_pool" | "reject") {
    setBusyId(evaluation.id);
    try {
      const result = await reviewEvaluation(evaluation.id, action);
      const name = result.evaluation.candidate?.name ?? "候选人";
      toast.success(
        `${name}：${reviewMeta(result.evaluation.review_status).label} · ${describeSync(result.sync)}`,
      );
      await load();
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  const summaryCells = [
    { label: "候选人", value: summary?.candidates ?? 0, hint: `${summary?.resumes ?? 0} 份简历` },
    { label: "待审核", value: summary?.pending_review ?? 0, hint: "AI 初筛后等待确认" },
    {
      label: "人才池",
      value: summary?.talent_pool ?? 0,
      hint: `已同步飞书 ${summary?.synced_feishu ?? 0} 条`,
    },
    {
      label: "筛选任务",
      value: summary?.active_runs ?? 0,
      hint: `${summary?.active_runs ? "正在执行" : "当前无运行中任务"}`,
    },
  ];

  return (
    <div className="dashboard-app" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">工作台</div>
          <h1 className="page-title">{greeting()}，招聘官。</h1>
          <p className="page-desc">
            {summary
              ? pending.length > 0
                ? `${pending.length} 位候选人等待你的审核，${openJobs.length} 个岗位正在招聘。`
                : `所有待审核候选人都已处理完成，${openJobs.length} 个岗位正在招聘。`
              : "正在连接本地后端…"}
          </p>
        </div>
        <div className="heading-actions">
          <Button variant="secondary" icon={<IconSearch size={15} />} onClick={openPalette}>
            搜索或跳转 <kbd>⌘K</kbd>
          </Button>
          <Button
            variant="secondary"
            icon={<IconImport size={15} />}
            onClick={() => navigate("/import")}
          >
            导入简历
          </Button>
          <Button
            variant="primary"
            icon={<IconPlus size={15} />}
            onClick={() => navigate("/jobs?new=1")}
          >
            新建岗位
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
            <h2>需要你审核</h2>
            <Button variant="ghost" size="sm" onClick={() => navigate("/review")}>
              审核队列 <IconChevronRight size={12} />
            </Button>
          </div>
          {loading && pending.length === 0 ? (
            <div className="inset-empty">正在加载待审核候选人…</div>
          ) : pending.length === 0 ? (
            <div className="inset-empty">没有待审核的候选人了</div>
          ) : (
            <div className="review-list">
              {pending.slice(0, 4).map((evaluation) => {
                const candidate = evaluation.candidate;
                const name = candidate?.name || `候选人 #${evaluation.candidate_id}`;
                const tags = evalTagList(evaluation);
                return (
                  <div className="review-row" key={evaluation.id}>
                    <span
                      className="avatar-circle"
                      style={{ backgroundColor: avatarColor(evaluation.candidate_id) }}
                    >
                      {initialOf(candidate?.name)}
                    </span>
                    <button
                      type="button"
                      className="review-person"
                      onClick={() => setActiveCandidate(evaluation.candidate_id)}
                    >
                      <span className="review-name">{name}</span>
                      <span className="review-meta">
                        {evaluation.job_title ?? "未知岗位"} ·{" "}
                        {decisionMeta(evaluation.ai_decision).label} ·{" "}
                        {formatTime(evaluation.created_at)}
                      </span>
                    </button>
                    <div className="review-tags">
                      {tags.slice(0, 2).map((tag, index) => (
                        <Tag key={`${tag.dimension}-${tag.value}`} tone={tagTone(index)}>
                          {tag.value}
                        </Tag>
                      ))}
                    </div>
                    <span className="review-score">{evaluation.match_score ?? "—"}</span>
                    <div className="review-actions">
                      <Button
                        variant="primary"
                        size="sm"
                        loading={busyId === evaluation.id}
                        onClick={() => void decide(evaluation, "approve")}
                      >
                        通过
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === evaluation.id}
                        onClick={() => void decide(evaluation, "talent_pool")}
                      >
                        人才池
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyId === evaluation.id}
                        onClick={() => void decide(evaluation, "reject")}
                      >
                        淘汰
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="inset-group" data-reveal>
          <div className="inset-group-head">
            <h2>岗位与进度</h2>
            <Button variant="ghost" size="sm" onClick={() => navigate("/jobs")}>
              管理岗位 <IconChevronRight size={12} />
            </Button>
          </div>
          {jobs.length === 0 && !loading ? (
            <div className="inset-empty">
              还没有岗位需求，前往岗位页创建第一个岗位。
            </div>
          ) : (
            <div className="job-progress-list">
              {jobs.slice(0, 4).map((job) => {
                const run = latestRunByJob.get(job.id);
                const stats = run?.stats ?? {};
                const total = Number(stats.total ?? 0);
                const passed = Number(stats.passed ?? 0) + Number(stats.talent_pool ?? 0);
                const percent = total > 0 ? Math.round((passed / total) * 100) : 0;
                return (
                  <button
                    type="button"
                    className="job-progress-row job-progress-button"
                    key={job.id}
                    onClick={() => navigate(run ? "/runs" : "/jobs")}
                  >
                    <div className="job-progress-top">
                      <span className="job-name">{job.title}</span>
                      <Tag tone={job.status === "open" ? "green" : "neutral"}>
                        {statusLabel(job.status)}
                      </Tag>
                    </div>
                    <div className="job-progress-meta">
                      {job.business_unit || "未填写部门"} · {job.city || "不限城市"}
                    </div>
                    <div className="progress-track">
                      <span style={{ width: `${percent}%` }} />
                    </div>
                    <div className="job-progress-foot">
                      {run
                        ? `最近任务 #${run.id} · ${statusLabel(run.status)} · ${passed} / ${total} 人进入跟进`
                        : "尚未运行筛选任务"}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {pending.length > 4 && (
        <div className="dashboard-more" data-scroll-reveal>
          <span>还有 {pending.length - 4} 位候选人等待审核</span>
          <Button variant="ghost" size="sm" onClick={() => navigate("/review")}>
            前往审核队列 <IconChevronRight size={12} />
          </Button>
        </div>
      )}

      {activeCandidate !== null && (
        <CandidateDrawer
          key={activeCandidate}
          candidateId={activeCandidate}
          onClose={() => setActiveCandidate(null)}
          onReviewed={() => void load()}
        />
      )}
    </div>
  );
}
