import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Select, Table, Tag, Toast } from "@douyinfe/semi-ui";
import { IconChevronRight, IconSearch } from "../components/Icons";
import { mockCandidates, type CandidateRow, type CandidateStatus } from "../data/mock";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";

const STATUS_META: Record<CandidateStatus, { label: string; color: "green" | "orange" | "blue" | "grey" }> = {
  passed: { label: "通过", color: "green" },
  talent_pool: { label: "人才池", color: "orange" },
  review: { label: "待审核", color: "blue" },
  rejected: { label: "不匹配", color: "grey" },
};

const TAG_COLORS = ["blue", "cyan", "orange", "green", "violet", "grey"] as const;

function scoreTone(score: number): string {
  if (score >= 85) return "score-high";
  if (score >= 72) return "score-mid";
  return "score-low";
}

export function CandidatesPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [active, setActive] = useState<CandidateRow | null>(null);
  const scopeRef = usePageAnimations([status, search]);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return mockCandidates.filter((candidate) => {
      const matchStatus = status === "all" || candidate.status === status;
      const matchQuery =
        !query ||
        candidate.name.toLowerCase().includes(query) ||
        candidate.school.toLowerCase().includes(query) ||
        candidate.tags.some((tag) => tag.toLowerCase().includes(query));
      return matchStatus && matchQuery;
    });
  }, [search, status]);

  const columns = [
    {
      title: "姓名",
      dataIndex: "name",
      width: 220,
      render: (_: unknown, record: CandidateRow) => (
        <div className="table-person">
          <span
            className="avatar-circle small"
            style={{ backgroundColor: record.avatarColor }}
          >
            {record.initials}
          </span>
          <div>
            <div className="table-person-name">{record.name}</div>
            <div className="table-person-sub">{record.jobTitle}</div>
          </div>
        </div>
      ),
    },
    {
      title: "学历",
      dataIndex: "education",
      width: 190,
      render: (_: unknown, record: CandidateRow) => (
        <div>
          <div className="edu-degree">{record.education}</div>
          <div className="table-person-sub">
            {record.school} · {record.major}
          </div>
        </div>
      ),
    },
    {
      title: "匹配分数",
      dataIndex: "matchScore",
      width: 150,
      sorter: (a?: CandidateRow, b?: CandidateRow) =>
        (a?.matchScore ?? 0) - (b?.matchScore ?? 0),
      render: (_: unknown, record: CandidateRow) => (
        <div className={`score-pill ${scoreTone(record.matchScore)}`}>
          <strong>{record.matchScore}</strong>
          <span>/ 100</span>
        </div>
      ),
    },
    {
      title: "标签",
      dataIndex: "tags",
      render: (_: unknown, record: CandidateRow) => (
        <div className="table-tags">
          {record.tags.map((tag, index) => (
            <Tag key={tag} size="small" color={TAG_COLORS[index % TAG_COLORS.length]}>
              {tag}
            </Tag>
          ))}
        </div>
      ),
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 120,
      render: (_: unknown, record: CandidateRow) => (
        <Tag size="small" color={STATUS_META[record.status].color}>
          {STATUS_META[record.status].label}
        </Tag>
      ),
    },
    {
      title: "",
      dataIndex: "actions",
      width: 90,
      render: (_: unknown, record: CandidateRow) => (
        <Button theme="borderless" type="primary" onClick={() => setActive(record)}>
          查看 <IconChevronRight size={12} />
        </Button>
      ),
    },
  ];

  return (
    <div className="candidates-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">CANDIDATES</div>
          <h1 className="page-title">候选人</h1>
          <p className="page-desc">
            浏览候选人的学历背景、匹配分数与画像标签，快速定位值得优先沟通的人。
          </p>
        </div>
        <div className="heading-badges">
          <div className="mini-stat">
            <span className="mini-stat-value">{mockCandidates.length}</span>
            <span className="mini-stat-label">候选人数</span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-value">
              {mockCandidates.filter((item) => item.status === "passed").length}
            </span>
            <span className="mini-stat-label">已通过</span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-value">
              {mockCandidates.filter((item) => item.status === "review").length}
            </span>
            <span className="mini-stat-label">待审核</span>
          </div>
        </div>
      </div>

      <div className="panel table-panel" data-reveal>
        <div className="table-toolbar">
          <div className="table-toolbar-title">
            <h3>候选人列表</h3>
            <Tag size="small" color="grey">
              {rows.length} 条结果
            </Tag>
          </div>
          <div className="table-toolbar-filters">
            <Input
              value={search}
              onChange={setSearch}
              prefix={<IconSearch size={16} />}
              placeholder="搜索姓名、学校或技能标签"
              showClear
              style={{ width: 260 }}
            />
            <Select
              value={status}
              onChange={(value) => setStatus(String(value))}
              style={{ width: 150 }}
            >
              <Select.Option value="all">全部状态</Select.Option>
              <Select.Option value="passed">通过</Select.Option>
              <Select.Option value="talent_pool">人才池</Select.Option>
              <Select.Option value="review">待审核</Select.Option>
              <Select.Option value="rejected">不匹配</Select.Option>
            </Select>
          </div>
        </div>

        <Table
          rowKey="key"
          columns={columns}
          dataSource={rows}
          pagination={{ pageSize: 8, showTotal: true }}
          empty="没有符合条件的候选人"
        />
      </div>

      {active && (
        <CandidateDrawer
          key={active.key}
          candidate={active}
          onClose={() => setActive(null)}
        />
      )}
    </div>
  );
}

function CandidateDrawer({
  candidate,
  onClose,
}: {
  candidate: CandidateRow;
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        ".drawer-backdrop",
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.25, ease: "power2.out" },
      );
      gsap.fromTo(
        panelRef.current,
        { xPercent: 100 },
        { xPercent: 0, duration: 0.45, ease: "power3.out" },
      );
      gsap.fromTo(
        ".drawer-head, .drawer-score-row, .drawer-section, .drawer-actions",
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.35,
          ease: "power2.out",
          stagger: 0.05,
          delay: 0.12,
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: rootRef },
  );

  function act(message: string) {
    Toast.success(message);
    onClose();
  }

  return (
    <div className="drawer-root" ref={rootRef} role="dialog" aria-modal="true" aria-label={`${candidate.name} 详情`}>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer-panel" ref={panelRef}>
        <header className="drawer-head">
          <span
            className="avatar-circle large"
            style={{ backgroundColor: candidate.avatarColor }}
          >
            {candidate.initials}
          </span>
          <div className="drawer-head-copy">
            <div className="drawer-name">{candidate.name}</div>
            <div className="candidate-sub">
              {candidate.education} · {candidate.school} · {candidate.major}
            </div>
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭详情">
            ×
          </button>
        </header>

        <div className="drawer-score-row">
          <div className={`score-pill large ${scoreTone(candidate.matchScore)}`}>
            <strong>{candidate.matchScore}</strong>
            <span>/ 100</span>
          </div>
          <Tag size="small" color={STATUS_META[candidate.status].color}>
            {STATUS_META[candidate.status].label}
          </Tag>
          <span className="drawer-score-caption">岗位匹配分</span>
        </div>

        <section className="drawer-section">
          <h3>基本信息</h3>
          <dl className="drawer-meta">
            <div>
              <dt>应聘岗位</dt>
              <dd>{candidate.jobTitle}</dd>
            </div>
            <div>
              <dt>联系电话</dt>
              <dd>{candidate.phone}</dd>
            </div>
            <div>
              <dt>邮箱</dt>
              <dd>{candidate.email}</dd>
            </div>
            <div>
              <dt>最近更新</dt>
              <dd>{candidate.updatedAt}</dd>
            </div>
          </dl>
        </section>

        <section className="drawer-section">
          <h3>画像标签</h3>
          <div className="table-tags">
            {candidate.tags.map((tag, index) => (
              <Tag key={tag} size="small" color={TAG_COLORS[index % TAG_COLORS.length]}>
                {tag}
              </Tag>
            ))}
          </div>
        </section>

        <footer className="drawer-actions">
          <Button
            theme="solid"
            type="primary"
            onClick={() => act(`已标记 ${candidate.name} 通过初筛（演示）`)}
          >
            通过初筛
          </Button>
          <Button onClick={() => act(`${candidate.name} 已加入人才池（演示）`)}>
            加入人才池
          </Button>
          <Button
            theme="borderless"
            type="danger"
            onClick={() => act(`${candidate.name} 已淘汰（演示）`)}
          >
            淘汰
          </Button>
        </footer>
      </aside>
    </div>
  );
}
