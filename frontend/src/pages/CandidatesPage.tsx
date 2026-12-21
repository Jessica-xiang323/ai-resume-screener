import { useEffect, useMemo, useRef, useState } from "react";
import { Button, SegmentedControl, Table, Tag, TextField, toast } from "../ui";
import type { TableColumn, TagTone } from "../ui";
import { IconChevronRight, IconSearch, IconX } from "../components/Icons";
import { mockCandidates, type CandidateRow, type CandidateStatus } from "../data/mock";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";

const STATUS_META: Record<CandidateStatus, { label: string; tone: TagTone }> = {
  passed: { label: "通过", tone: "green" },
  talent_pool: { label: "人才池", tone: "orange" },
  review: { label: "待审核", tone: "blue" },
  rejected: { label: "不匹配", tone: "neutral" },
};

const TAG_TONES: TagTone[] = ["blue", "teal", "orange", "green", "purple", "neutral"];

const VIEW_OPTIONS: { value: "all" | "review" | "passed" | "talent_pool"; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "review", label: "待审核" },
  { value: "passed", label: "已通过" },
  { value: "talent_pool", label: "人才池" },
];

function scoreTone(score: number): string {
  if (score >= 85) return "score-high";
  if (score >= 72) return "score-mid";
  return "score-low";
}

export function CandidatesPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "review" | "passed" | "talent_pool">("all");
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

  const columns: TableColumn<CandidateRow>[] = [
    {
      key: "name",
      header: "姓名",
      width: 220,
      render: (record) => (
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
      key: "education",
      header: "学历",
      width: 190,
      render: (record) => (
        <div>
          <div className="edu-degree">{record.education}</div>
          <div className="table-person-sub">
            {record.school} · {record.major}
          </div>
        </div>
      ),
    },
    {
      key: "matchScore",
      header: "匹配分数",
      width: 150,
      sortValue: (record) => record.matchScore,
      render: (record) => (
        <div className={`score-pill ${scoreTone(record.matchScore)}`}>
          <strong>{record.matchScore}</strong>
          <span>/ 100</span>
        </div>
      ),
    },
    {
      key: "tags",
      header: "标签",
      render: (record) => (
        <div className="table-tags">
          {record.tags.map((tag, index) => (
            <Tag key={tag} tone={TAG_TONES[index % TAG_TONES.length]}>
              {tag}
            </Tag>
          ))}
        </div>
      ),
    },
    {
      key: "status",
      header: "状态",
      width: 110,
      render: (record) => (
        <Tag tone={STATUS_META[record.status].tone}>{STATUS_META[record.status].label}</Tag>
      ),
    },
    {
      key: "actions",
      header: "",
      width: 80,
      align: "right",
      render: (record) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            setActive(record);
          }}
        >
          查看 <IconChevronRight size={12} />
        </Button>
      ),
    },
  ];

  return (
    <div className="candidates-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">候选人</div>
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
          <div className="table-toolbar-left">
            <SegmentedControl
              options={VIEW_OPTIONS}
              value={status}
              onChange={setStatus}
              ariaLabel="候选人视图"
            />
          </div>
          <TextField
            className="table-search"
            value={search}
            onChange={setSearch}
            prefixIcon={<IconSearch size={15} />}
            placeholder="搜索姓名、学校或技能标签"
            showClear
          />
        </div>

        <Table
          ariaLabel="候选人列表"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.key}
          onRowClick={setActive}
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
    toast.success(message);
    onClose();
  }

  return (
    <div
      className="drawer-root"
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${candidate.name} 详情`}
    >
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
            <IconX size={15} />
          </button>
        </header>

        <div className="drawer-score-row">
          <div className={`score-pill large ${scoreTone(candidate.matchScore)}`}>
            <strong>{candidate.matchScore}</strong>
            <span>/ 100</span>
          </div>
          <Tag tone={STATUS_META[candidate.status].tone}>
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
              <Tag key={tag} tone={TAG_TONES[index % TAG_TONES.length]}>
                {tag}
              </Tag>
            ))}
          </div>
        </section>

        <footer className="drawer-actions">
          <Button
            variant="primary"
            size="sm"
            onClick={() => act(`已标记 ${candidate.name} 通过初筛（演示）`)}
          >
            通过初筛
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => act(`${candidate.name} 已加入人才池（演示）`)}
          >
            加入人才池
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => act(`${candidate.name} 已淘汰（演示）`)}
          >
            淘汰
          </Button>
        </footer>
      </aside>
    </div>
  );
}
