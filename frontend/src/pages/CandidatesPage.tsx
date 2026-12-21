import { useMemo, useState } from "react";
import { Button, Input, Modal, Select, Table, Tag } from "@douyinfe/semi-ui";
import { IconSearch } from "../components/Icons";
import { mockCandidates, type CandidateRow, type CandidateStatus } from "../data/mock";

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
          查看
        </Button>
      ),
    },
  ];

  return (
    <div className="candidates-page">
      <div className="page-heading-row">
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
        </div>
      </div>

      <div className="panel table-panel">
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

      <Modal
        title={active ? `${active.name} · 候选人详情` : "候选人详情"}
        visible={active !== null}
        onCancel={() => setActive(null)}
        footer={null}
        width={560}
      >
        {active && (
          <div className="candidate-modal">
            <div className="candidate-modal-head">
              <span
                className="avatar-circle large"
                style={{ backgroundColor: active.avatarColor }}
              >
                {active.initials}
              </span>
              <div>
                <div className="highlight-name">{active.name}</div>
                <div className="candidate-sub">
                  {active.education} · {active.school} · {active.major}
                </div>
              </div>
              <div className={`score-pill large ${scoreTone(active.matchScore)}`}>
                <strong>{active.matchScore}</strong>
                <span>/ 100</span>
              </div>
            </div>
            <div className="modal-grid">
              <div>
                <span className="modal-label">应聘岗位</span>
                <span>{active.jobTitle}</span>
              </div>
              <div>
                <span className="modal-label">当前状态</span>
                <Tag size="small" color={STATUS_META[active.status].color}>
                  {STATUS_META[active.status].label}
                </Tag>
              </div>
              <div>
                <span className="modal-label">联系电话</span>
                <span>{active.phone}</span>
              </div>
              <div>
                <span className="modal-label">邮箱</span>
                <span>{active.email}</span>
              </div>
            </div>
            <div className="modal-tags">
              <span className="modal-label">画像标签</span>
              <div className="table-tags">
                {active.tags.map((tag, index) => (
                  <Tag key={tag} size="small" color={TAG_COLORS[index % TAG_COLORS.length]}>
                    {tag}
                  </Tag>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
