import { useNavigate } from "react-router-dom";
import { Button, Tag, Toast } from "@douyinfe/semi-ui";
import {
  IconArrowUpRight,
  IconChevronRight,
  IconFilter,
  IconPlus,
  IconSpark,
  IconTrend,
  IconUsers,
} from "../components/Icons";
import { PIPELINE_STEPS, mockCandidates, mockJobs } from "../data/mock";

const STATUS_META: Record<string, { label: string; color: "green" | "orange" | "blue" | "grey" }> = {
  passed: { label: "通过初筛", color: "green" },
  talent_pool: { label: "人才池", color: "orange" },
  review: { label: "待审核", color: "blue" },
  rejected: { label: "不匹配", color: "grey" },
};

export function DashboardPage() {
  const navigate = useNavigate();
  const pending = mockCandidates.filter((item) => item.status === "review").slice(0, 4);
  const highlight = mockCandidates[0];

  return (
    <div className="dashboard">
      <section className="welcome-row">
        <div>
          <div className="eyebrow">OVERVIEW</div>
          <h1 className="page-title">把每一份简历，变成清晰的判断。</h1>
          <p className="page-desc">
            配置化的简历初筛与画像标签工作台。先看规则，再看证据；让合适的人被更早发现。
          </p>
        </div>
        <div className="welcome-actions">
          <Button
            theme="solid"
            type="primary"
            size="large"
            icon={<IconUsers size={17} />}
            onClick={() => navigate("/candidates")}
          >
            查看候选人
          </Button>
          <Button
            size="large"
            icon={<IconPlus size={17} />}
            onClick={() => Toast.info("界面骨架阶段：岗位创建将在后续版本接入")}
          >
            新建岗位需求
          </Button>
        </div>
      </section>

      <section className="stat-grid">
        <div className="stat-card">
          <div className="stat-card-head">
            <span className="stat-label">在招岗位</span>
            <span className="stat-icon blue">
              <IconSpark size={18} />
            </span>
          </div>
          <div className="stat-value">3</div>
          <div className="stat-foot">
            <span className="stat-trend up">
              <IconTrend size={14} /> +1
            </span>
            <span>本月新增 1 个岗位</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-head">
            <span className="stat-label">候选人总数</span>
            <span className="stat-icon orange">
              <IconUsers size={18} />
            </span>
          </div>
          <div className="stat-value">128</div>
          <div className="stat-foot">
            <span className="stat-trend up">
              <IconTrend size={14} /> +24
            </span>
            <span>近 7 天新增简历</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-head">
            <span className="stat-label">待审核评估</span>
            <span className="stat-icon teal">
              <IconFilter size={18} />
            </span>
          </div>
          <div className="stat-value">12</div>
          <div className="stat-foot">
            <span>其中 5 位为高匹配候选人</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-head">
            <span className="stat-label">人才池</span>
            <span className="stat-icon violet">
              <IconSpark size={18} />
            </span>
          </div>
          <div className="stat-value">9</div>
          <div className="stat-foot">
            <span>优秀但暂不匹配当前岗位</span>
          </div>
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="panel panel-large">
          <div className="panel-head">
            <div>
              <h3>待审核候选人</h3>
              <p>按岗位匹配分数排序</p>
            </div>
            <Button
              theme="borderless"
              type="primary"
              onClick={() => navigate("/candidates")}
            >
              全部候选人 <IconChevronRight size={15} />
            </Button>
          </div>
          <div className="candidate-list">
            {pending.map((candidate) => (
              <div className="candidate-row" key={candidate.key}>
                <span
                  className="avatar-circle"
                  style={{ backgroundColor: candidate.avatarColor }}
                >
                  {candidate.initials}
                </span>
                <div className="candidate-row-main">
                  <div className="candidate-name-line">
                    <strong>{candidate.name}</strong>
                    <Tag size="small" color={STATUS_META[candidate.status].color}>
                      {STATUS_META[candidate.status].label}
                    </Tag>
                  </div>
                  <div className="candidate-sub">
                    {candidate.education} · {candidate.school} · {candidate.major}
                  </div>
                </div>
                <div className="candidate-tags">
                  {candidate.tags.slice(0, 2).map((tag) => (
                    <Tag key={tag} size="small" color="grey">
                      {tag}
                    </Tag>
                  ))}
                </div>
                <div className="score-badge">{candidate.matchScore}</div>
                <button
                  type="button"
                  className="row-arrow"
                  aria-label={`查看 ${candidate.name}`}
                  onClick={() => navigate("/candidates")}
                >
                  <IconArrowUpRight size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <h3>筛选流水线</h3>
              <p>当前配置：证据化评分</p>
            </div>
          </div>
          <div className="pipeline-list">
            {PIPELINE_STEPS.map((item) => (
              <div className="pipeline-item" key={item.step}>
                <span className="pipeline-step">{item.step}</span>
                <div>
                  <div className="pipeline-item-title">{item.title}</div>
                  <div className="pipeline-item-desc">{item.description}</div>
                </div>
              </div>
            ))}
          </div>
          <Button
            block
            size="large"
            onClick={() => navigate("/settings")}
            className="pipeline-action"
          >
            配置筛选规则
          </Button>
        </div>
      </section>

      <section className="dashboard-grid lower-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h3>岗位概览</h3>
              <p>正在招聘的岗位与候选人进度</p>
            </div>
          </div>
          <div className="job-list">
            {mockJobs.map((job) => (
              <div className="job-row" key={job.key}>
                <div>
                  <div className="job-title-line">
                    <strong>{job.title}</strong>
                    <Tag size="small" color={job.status === "open" ? "green" : "grey"}>
                      {job.status === "open" ? "招聘中" : "已暂停"}
                    </Tag>
                  </div>
                  <div className="job-meta">
                    {job.department} · {job.city}
                  </div>
                </div>
                <div className="job-progress">
                  <span>{job.shortlisted}</span> / {job.candidates} 人通过
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel highlight-panel">
          <div className="panel-head">
            <div>
              <h3>本周优选</h3>
              <p>综合评分最高的候选人</p>
            </div>
          </div>
          <div className="highlight-person">
            <span
              className="avatar-circle large"
              style={{ backgroundColor: highlight.avatarColor }}
            >
              {highlight.initials}
            </span>
            <div>
              <div className="highlight-name">{highlight.name}</div>
              <div className="candidate-sub">
                {highlight.school} · {highlight.major}
              </div>
              <div className="highlight-tags">
                {highlight.tags.map((tag) => (
                  <Tag key={tag} size="small" color="blue">
                    {tag}
                  </Tag>
                ))}
              </div>
            </div>
            <div className="highlight-score">
              <span>{highlight.matchScore}</span>
              <small>匹配分</small>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
