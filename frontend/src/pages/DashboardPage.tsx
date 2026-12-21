import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Tag, toast } from "../ui";
import { IconChevronRight, IconPlus, IconSearch } from "../components/Icons";
import { CountUp } from "../components/CountUp";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { mockCandidates, mockJobs, type CandidateRow } from "../data/mock";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "夜深了";
  if (hour < 12) return "早上好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

const SUMMARY = [
  { label: "在招岗位", value: 3, hint: "本月新增 1 个" },
  { label: "候选人", value: 128, hint: "近 7 天新增 24 位" },
  { label: "待审核", value: 12, hint: "5 位高匹配" },
  { label: "人才池", value: 9, hint: "优秀但不匹配" },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const scopeRef = usePageAnimations();
  const { open: openPalette } = useCommandPalette();
  const [pending, setPending] = useState<CandidateRow[]>(() =>
    mockCandidates.filter((item) => item.status === "review").slice(0, 4),
  );
  const openJobs = mockJobs.filter((job) => job.status === "open").length;

  function decide(candidate: CandidateRow, action: "approve" | "talent" | "reject") {
    setPending((previous) => previous.filter((item) => item.key !== candidate.key));
    const message =
      action === "approve"
        ? `${candidate.name} 已标记为通过`
        : action === "talent"
          ? `${candidate.name} 已加入人才池`
          : `${candidate.name} 已淘汰`;
    toast.success(`${message}（演示）`);
  }

  return (
    <div className="dashboard-app" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">工作台</div>
          <h1 className="page-title">{greeting()}，招聘官。</h1>
          <p className="page-desc">
            {pending.length > 0
              ? `${pending.length} 位候选人等待你的审核，${openJobs} 个岗位在招。`
              : "所有待审核候选人都已处理完成。"}
          </p>
        </div>
        <div className="heading-actions">
          <Button variant="secondary" icon={<IconSearch size={15} />} onClick={openPalette}>
            搜索或跳转 <kbd>⌘K</kbd>
          </Button>
          <Button
            variant="primary"
            icon={<IconPlus size={15} />}
            onClick={() => toast.info("界面骨架阶段：简历导入将在后端接入后开放")}
          >
            导入简历
          </Button>
        </div>
      </div>

      <section className="summary-group" data-reveal>
        {SUMMARY.map((item) => (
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
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/candidates")}
            >
              全部候选人 <IconChevronRight size={12} />
            </Button>
          </div>
          {pending.length === 0 ? (
            <div className="inset-empty">没有待审核的候选人了</div>
          ) : (
            <div className="review-list">
              {pending.map((candidate) => (
                <div className="review-row" key={candidate.key}>
                  <span
                    className="avatar-circle"
                    style={{ backgroundColor: candidate.avatarColor }}
                  >
                    {candidate.initials}
                  </span>
                  <button
                    type="button"
                    className="review-person"
                    onClick={() => navigate("/candidates")}
                  >
                    <span className="review-name">{candidate.name}</span>
                    <span className="review-meta">
                      {candidate.education} · {candidate.school} · {candidate.jobTitle}
                    </span>
                  </button>
                  <div className="review-tags">
                    {candidate.tags.slice(0, 2).map((tag) => (
                      <Tag key={tag}>{tag}</Tag>
                    ))}
                  </div>
                  <span className="review-score">{candidate.matchScore}</span>
                  <div className="review-actions">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => decide(candidate, "approve")}
                    >
                      通过
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => decide(candidate, "talent")}
                    >
                      人才池
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => decide(candidate, "reject")}
                    >
                      淘汰
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="inset-group" data-reveal>
          <div className="inset-group-head">
            <h2>岗位与进度</h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => toast.info("岗位管理将在后续页面接入")}
            >
              管理
            </Button>
          </div>
          <div className="job-progress-list">
            {mockJobs.map((job) => {
              const percent = Math.round((job.shortlisted / job.candidates) * 100);
              return (
                <div className="job-progress-row" key={job.key}>
                  <div className="job-progress-top">
                    <span className="job-name">{job.title}</span>
                    <Tag tone={job.status === "open" ? "green" : "neutral"}>
                      {job.status === "open" ? "招聘中" : "已暂停"}
                    </Tag>
                  </div>
                  <div className="job-progress-meta">
                    {job.department} · {job.city}
                  </div>
                  <div className="progress-track">
                    <span style={{ width: `${percent}%` }} />
                  </div>
                  <div className="job-progress-foot">
                    {job.shortlisted} / {job.candidates} 人已进入跟进
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
