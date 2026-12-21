import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, SegmentedControl, Select, Table, Tag, TextField } from "../ui";
import type { TableColumn } from "../ui";
import { IconChevronRight, IconSearch } from "../components/Icons";
import { CandidateDrawer } from "../components/CandidateDrawer";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { getCandidates, getJobs } from "../lib/api";
import type { CandidateListItem, JobRequirement } from "../lib/api";
import {
  avatarColor,
  decisionMeta,
  evalTagList,
  getErrorMessage,
  initialOf,
  reviewMeta,
  scoreTone,
  tagTone,
} from "../lib/format";

type CandidateView = "all" | "passed" | "talent_pool";

const VIEW_OPTIONS: { value: CandidateView; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "passed", label: "已通过" },
  { value: "talent_pool", label: "人才池" },
];

export function CandidatesPage() {
  const [search, setSearch] = useState("");
  const [view, setView] = useState<CandidateView>("all");
  const [jobId, setJobId] = useState("");
  const [items, setItems] = useState<CandidateListItem[]>([]);
  const [jobs, setJobs] = useState<JobRequirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const scopeRef = usePageAnimations([view, jobId, search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getCandidates(view, jobId ? Number(jobId) : undefined);
      setItems(response.items);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [view, jobId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    getJobs()
      .then(setJobs)
      .catch(() => setJobs([]));
  }, []);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => {
      const tags = evalTagList(item.latest_evaluation)
        .map((tag) => tag.value)
        .join(" ");
      return [item.name ?? "", item.phone ?? "", item.email ?? "", tags]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [items, search]);

  const columns: TableColumn<CandidateListItem>[] = [
    {
      key: "name",
      header: "候选人",
      width: 200,
      render: (record) => (
        <div className="table-person">
          <span
            className="avatar-circle small"
            style={{ backgroundColor: avatarColor(record.id) }}
          >
            {initialOf(record.name)}
          </span>
          <div>
            <div className="table-person-name">{record.name || `候选人 #${record.id}`}</div>
            <div className="table-person-sub">{record.document_count} 份简历</div>
          </div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "联系方式",
      width: 220,
      render: (record) => (
        <div>
          <div className="edu-degree">{record.phone || "未留电话"}</div>
          <div className="table-person-sub">{record.email || "未留邮箱"}</div>
        </div>
      ),
    },
    {
      key: "match",
      header: "匹配分",
      width: 120,
      sortValue: (record) => record.latest_evaluation?.match_score ?? -1,
      render: (record) => {
        const score = record.latest_evaluation?.match_score;
        return (
          <div className={`score-pill ${scoreTone(score)}`}>
            <strong>{score ?? "—"}</strong>
            {score !== null && score !== undefined && <span>/ 100</span>}
          </div>
        );
      },
    },
    {
      key: "quality",
      header: "质量分",
      width: 100,
      sortValue: (record) => record.latest_evaluation?.quality_score ?? -1,
      render: (record) => (
        <span className="quality-score">{record.latest_evaluation?.quality_score ?? "—"}</span>
      ),
    },
    {
      key: "tags",
      header: "画像标签",
      render: (record) => {
        const tags = evalTagList(record.latest_evaluation);
        if (tags.length === 0) return <span className="muted-text">—</span>;
        return (
          <div className="table-tags">
            {tags.slice(0, 4).map((tag, index) => (
              <Tag key={`${tag.dimension}-${tag.value}`} tone={tagTone(index)}>
                {tag.value}
              </Tag>
            ))}
            {tags.length > 4 && <Tag tone="neutral">+{tags.length - 4}</Tag>}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "状态",
      width: 170,
      render: (record) => {
        const evaluation = record.latest_evaluation;
        if (!evaluation) return <span className="muted-text">未筛选</span>;
        return (
          <div className="status-stack">
            <Tag tone={reviewMeta(evaluation.review_status).tone}>
              {reviewMeta(evaluation.review_status).label}
            </Tag>
            <span className="table-person-sub">
              {decisionMeta(evaluation.ai_decision).label}
            </span>
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      width: 76,
      align: "right",
      render: (record) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            setActiveId(record.id);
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
            浏览候选人评估结果、匹配分数与画像标签，点击任意一行查看完整证据与面试追问。
          </p>
        </div>
        <div className="heading-badges">
          <div className="mini-stat">
            <span className="mini-stat-value">{rows.length}</span>
            <span className="mini-stat-label">当前列表</span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-value">
              {items.filter((item) => item.latest_evaluation?.review_status === "approved").length}
            </span>
            <span className="mini-stat-label">已通过</span>
          </div>
          <div className="mini-stat">
            <span className="mini-stat-value">
              {items.filter((item) => item.latest_evaluation?.review_status === "pending").length}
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
              value={view}
              onChange={setView}
              ariaLabel="候选人视图"
            />
            <Select
              className="table-select"
              ariaLabel="按岗位筛选"
              value={jobId}
              onChange={(value) => setJobId(String(value))}
              options={[
                { value: "", label: "全部岗位" },
                ...jobs.map((job) => ({ value: String(job.id), label: job.title })),
              ]}
            />
          </div>
          <div className="table-toolbar-right">
            {loading && <span className="muted-text">加载中…</span>}
            <TextField
              className="table-search"
              value={search}
              onChange={setSearch}
              prefixIcon={<IconSearch size={15} />}
              placeholder="搜索姓名、电话、邮箱或标签"
              showClear
            />
          </div>
        </div>

        {error ? (
          <div className="state-panel error inset-state">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              重试
            </Button>
          </div>
        ) : (
          <Table
            ariaLabel="候选人列表"
            columns={columns}
            rows={rows}
            rowKey={(row) => String(row.id)}
            onRowClick={(row) => setActiveId(row.id)}
            empty={loading ? "正在加载候选人…" : "没有符合条件的候选人"}
          />
        )}
      </div>

      {activeId !== null && (
        <CandidateDrawer
          key={activeId}
          candidateId={activeId}
          onClose={() => setActiveId(null)}
          onReviewed={() => void load()}
        />
      )}
    </div>
  );
}
