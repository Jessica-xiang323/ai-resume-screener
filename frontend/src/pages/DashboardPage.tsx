import { useNavigate } from "react-router-dom";
import { Toast } from "@douyinfe/semi-ui";
import {
  IconChevronRight,
  IconFilter,
  IconPlus,
  IconSearch,
  IconSettings,
  IconSpark,
  IconUsers,
} from "../components/Icons";
import { CountUp } from "../components/CountUp";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { mockCandidates } from "../data/mock";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "夜深了。";
  if (hour < 12) return "早上好。";
  if (hour < 18) return "下午好。";
  return "晚上好。";
}

const METRICS = [
  { label: "在招岗位", value: 3 },
  { label: "候选人", value: 128 },
  { label: "待审核", value: 12 },
  { label: "人才池", value: 9 },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const scopeRef = usePageAnimations();
  const { open: openPalette } = useCommandPalette();
  const pending = mockCandidates.filter((item) => item.status === "review").slice(0, 3);

  return (
    <div className="home-page" ref={scopeRef}>
      <section className="home-hero" data-reveal>
        <div className="home-hero-mark">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
          <span>AI 简历初筛工作台</span>
        </div>
        <h1 className="home-greeting">{getGreeting()}</h1>
        <p className="home-sub">今天想先看哪一批候选人？我可以按你的规则先做一轮初筛。</p>
      </section>

      <section className="home-composer" data-reveal>
        <button type="button" className="home-search" onClick={openPalette}>
          <IconSearch size={18} />
          <span>搜索候选人、岗位，或输入命令…</span>
          <kbd>⌘ K</kbd>
        </button>
        <div className="home-composer-bar">
          <div className="home-modes">
            <button type="button" onClick={() => navigate("/candidates")}>
              <IconUsers size={14} /> 候选人
            </button>
            <button type="button" onClick={() => navigate("/settings")}>
              <IconFilter size={14} /> 筛选规则
            </button>
            <button
              type="button"
              onClick={() => Toast.info("界面骨架阶段：简历导入后端接入后开放")}
            >
              <IconPlus size={14} /> 导入简历
            </button>
          </div>
          <span className="home-composer-hint">⌘K 打开命令面板</span>
        </div>
      </section>

      <div className="home-suggestions" data-reveal>
        <button type="button" className="home-chip" onClick={() => navigate("/candidates")}>
          <IconUsers size={14} /> 查看候选人
        </button>
        <button type="button" className="home-chip" onClick={() => navigate("/settings")}>
          <IconFilter size={14} /> 调整硬筛规则
        </button>
        <button
          type="button"
          className="home-chip"
          onClick={() => Toast.info("界面骨架阶段：新建岗位需求将在后续接入")}
        >
          <IconPlus size={14} /> 新建岗位需求
        </button>
        <button type="button" className="home-chip" onClick={() => navigate("/settings")}>
          <IconSettings size={14} /> 外部集成
        </button>
      </div>

      <div className="home-ideas" data-reveal>
        <span className="home-ideas-label">
          <IconSpark size={14} /> 今日建议
        </span>
        <span className="home-ideas-text">3 位高匹配候选人正在等待你的审核</span>
        <button type="button" onClick={() => navigate("/candidates")}>
          查看 <IconChevronRight size={13} />
        </button>
      </div>

      <section className="home-metrics" data-reveal>
        {METRICS.map((item) => (
          <div className="home-metric" key={item.label}>
            <span className="home-metric-label">{item.label}</span>
            <span className="home-metric-value">
              <CountUp value={item.value} />
            </span>
          </div>
        ))}
      </section>

      <section className="home-recent" data-reveal>
        <div className="home-section-head">
          <h2>最近需要你审核</h2>
          <button type="button" onClick={() => navigate("/candidates")}>
            全部候选人 <IconChevronRight size={13} />
          </button>
        </div>
        <div className="home-recent-list">
          {pending.map((candidate) => (
            <button
              type="button"
              className="home-recent-row"
              key={candidate.key}
              onClick={() => navigate("/candidates")}
            >
              <span
                className="avatar-circle small"
                style={{ backgroundColor: candidate.avatarColor }}
              >
                {candidate.initials}
              </span>
              <span className="home-recent-main">
                <span className="home-recent-name">{candidate.name}</span>
                <span className="home-recent-meta">
                  {candidate.education} · {candidate.school} · {candidate.jobTitle}
                </span>
              </span>
              <span className="home-recent-tags">
                {candidate.tags.slice(0, 2).map((tag) => (
                  <span className="soft-tag" key={tag}>
                    {tag}
                  </span>
                ))}
              </span>
              <span className="home-recent-score">{candidate.matchScore}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
