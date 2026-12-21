import { useCallback, useEffect, useState } from "react";
import { getCandidate, reviewEvaluation } from "../lib/api";
import type { CandidateDetail, Evaluation } from "../lib/api";
import {
  avatarColor,
  decisionMeta,
  describeSync,
  evalTagList,
  formatTime,
  getErrorMessage,
  initialOf,
  reviewMeta,
  scoreTone,
  tagTone,
} from "../lib/format";
import { Button, Tag, TextField, toast } from "../ui";
import { Drawer } from "./Drawer";

interface CandidateDrawerProps {
  candidateId: number;
  onClose: () => void;
  onReviewed?: () => void;
}

interface DimensionResult {
  key?: string;
  label?: string;
  weight?: number;
  score?: number;
  evidence?: string;
  reason?: string;
}

function parseDimensions(source: Record<string, unknown> | null): DimensionResult[] {
  const dimensions = source?.dimensions;
  return Array.isArray(dimensions) ? (dimensions as DimensionResult[]) : [];
}

function parseFollowups(
  followups: Record<string, unknown> | null,
): { highlight: Array<{ question: string; focus: string }>; risk: Array<{ question: string; focus: string }> } {
  const toList = (value: unknown) =>
    Array.isArray(value)
      ? (value as Array<{ question?: string; focus?: string }>)
          .filter((item) => typeof item?.question === "string")
          .map((item) => ({ question: String(item.question), focus: String(item.focus ?? "") }))
      : [];
  return {
    highlight: toList(followups?.highlight_questions),
    risk: toList(followups?.risk_questions),
  };
}

function DimList({ title, items }: { title: string; items: DimensionResult[] }) {
  if (items.length === 0) return null;
  return (
    <section className="drawer-section drawer-reveal">
      <h3>{title}</h3>
      <div className="dim-list">
        {items.map((item) => (
          <div className="dim-row" key={item.key ?? item.label}>
            <div className="dim-row-head">
              <span className="dim-label">{item.label ?? item.key}</span>
              <span className="dim-weight">权重 {item.weight ?? "—"}</span>
              <span className="dim-score">{item.score ?? "—"}/5</span>
            </div>
            {(item.evidence || item.reason) && (
              <p className="dim-evidence">
                {item.reason && <span>{item.reason}</span>}
                {item.evidence && <q>{item.evidence}</q>}
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function EvaluationDetails({ evaluation }: { evaluation: Evaluation }) {
  const hard = evaluation.hard_result as {
    status?: string;
    triggered?: Array<{ field?: string; label?: string; status?: string; detail?: string }>;
  } | null;
  const soft = evaluation.soft_result as { summary?: string } | null;
  const quality = evaluation.quality_result as { summary?: string } | null;
  const followups = parseFollowups(evaluation.followups);
  const tags = evalTagList(evaluation);

  return (
    <>
      <section className="drawer-section drawer-reveal">
        <h3>画像标签</h3>
        {tags.length === 0 ? (
          <div className="muted-text">暂无标签</div>
        ) : (
          <div className="table-tags">
            {tags.map((tag, index) => (
              <Tag key={`${tag.dimension}-${tag.value}`} tone={tagTone(index)}>
                {tag.dimension} · {tag.value}
              </Tag>
            ))}
          </div>
        )}
      </section>

      <details className="drawer-details drawer-reveal">
        <summary>查看评分依据、硬筛结果与面试追问</summary>
        <div className="drawer-details-body">
      <section className="drawer-section">
        <h3>硬筛结果</h3>
        <div className="hard-result-list">
          {(hard?.triggered ?? []).map((item, index) => (
            <div className="hard-result-row" key={`${item.field}-${index}`}>
              <Tag
                tone={
                  item.status === "passed"
                    ? "green"
                    : item.status === "failed"
                      ? "red"
                      : "yellow"
                }
              >
                {item.status === "passed"
                  ? "满足"
                  : item.status === "failed"
                    ? "不满足"
                    : "待确认"}
              </Tag>
              <div>
                <div className="hard-result-label">{item.label ?? item.field}</div>
                <div className="hard-result-detail">{item.detail}</div>
              </div>
            </div>
          ))}
          {(hard?.triggered ?? []).length === 0 && (
            <div className="muted-text">未配置或未触发硬筛条件</div>
          )}
        </div>
      </section>

      <section className="drawer-section">
        <h3>岗位匹配评估</h3>
        {soft?.summary && <p className="eval-summary">{soft.summary}</p>}
        <DimList title="" items={parseDimensions(evaluation.soft_result)} />
      </section>

      <section className="drawer-section">
        <h3>候选人质量评估</h3>
        {quality?.summary && <p className="eval-summary">{quality.summary}</p>}
        <DimList title="" items={parseDimensions(evaluation.quality_result)} />
      </section>

      {(followups.highlight.length > 0 || followups.risk.length > 0) && (
        <section className="drawer-section">
          <h3>建议面试追问</h3>
          <div className="followup-list">
            {followups.highlight.map((item, index) => (
              <div className="followup-row" key={`h-${index}`}>
                <Tag tone="green">亮点深挖</Tag>
                <div>
                  <div className="followup-question">{item.question}</div>
                  <div className="followup-focus">{item.focus}</div>
                </div>
              </div>
            ))}
            {followups.risk.map((item, index) => (
              <div className="followup-row" key={`r-${index}`}>
                <Tag tone="orange">风险核验</Tag>
                <div>
                  <div className="followup-question">{item.question}</div>
                  <div className="followup-focus">{item.focus}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
        </div>
      </details>
    </>
  );
}

export function CandidateDrawer({ candidateId, onClose, onReviewed }: CandidateDrawerProps) {
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCandidate(await getCandidate(candidateId));
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [candidateId]);

  useEffect(() => {
    void load();
  }, [load]);

  const latest = candidate?.evaluations[0] ?? null;

  async function handleReview(action: "approve" | "talent_pool" | "reject") {
    if (!latest) return;
    setBusy(true);
    try {
      const result = await reviewEvaluation(latest.id, action, note.trim() || undefined);
      toast.success(
        `${candidate?.name ?? "候选人"}：${reviewMeta(result.evaluation.review_status).label} · ${describeSync(result.sync)}`,
      );
      setNote("");
      await load();
      onReviewed?.();
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const name = candidate?.name || `候选人 #${candidateId}`;

  return (
    <Drawer
      wide
      title={loading && !candidate ? "加载候选人…" : name}
      subtitle={
        candidate
          ? [
              candidate.phone || "未留电话",
              candidate.email || "未留邮箱",
              `${candidate.documents.length} 份简历`,
            ].join(" · ")
          : undefined
      }
      onClose={onClose}
      ariaLabel={`${name} 候选人详情`}
      leading={
        <span className="avatar-circle large" style={{ backgroundColor: avatarColor(candidateId) }}>
          {initialOf(candidate?.name)}
        </span>
      }
      footer={
        latest ? (
          <>
            <Button variant="primary" size="sm" loading={busy} onClick={() => handleReview("approve")}>
              通过初筛
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => handleReview("talent_pool")}
            >
              加入人才池
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => handleReview("reject")}>
              淘汰
            </Button>
          </>
        ) : (
          <span className="muted-text">该候选人尚未参与任何筛选任务</span>
        )
      }
    >
      {loading && !candidate && <div className="state-panel">正在加载候选人详情…</div>}
      {error && (
        <div className="state-panel error">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}
      {candidate && (
        <>
          <div className="drawer-score-row drawer-reveal">
            <div className={`score-pill large ${scoreTone(latest?.match_score)}`}>
              <strong>{latest?.match_score ?? "—"}</strong>
              <span>/ 100</span>
            </div>
            <div className={`score-pill large ${scoreTone(latest?.quality_score)}`}>
              <strong>{latest?.quality_score ?? "—"}</strong>
              <span>质量</span>
            </div>
            {latest && (
              <>
                <Tag tone={decisionMeta(latest.ai_decision).tone}>
                  {decisionMeta(latest.ai_decision).label}
                </Tag>
                <Tag tone={reviewMeta(latest.review_status).tone}>
                  {reviewMeta(latest.review_status).label}
                </Tag>
              </>
            )}
            <span className="drawer-score-caption">岗位匹配 / 质量</span>
          </div>

          <section className="drawer-section drawer-reveal">
            <h3>基本信息</h3>
            <dl className="drawer-meta">
              <div>
                <dt>联系电话</dt>
                <dd>{candidate.phone || "—"}</dd>
              </div>
              <div>
                <dt>邮箱</dt>
                <dd>{candidate.email || "—"}</dd>
              </div>
              <div>
                <dt>最近评估</dt>
                <dd>{formatTime(latest?.updated_at ?? latest?.created_at)}</dd>
              </div>
              <div>
                <dt>评估记录</dt>
                <dd>{candidate.evaluations.length} 次</dd>
              </div>
            </dl>
          </section>

          {latest ? (
            <>
              <EvaluationDetails evaluation={latest} />
              <section className="drawer-section drawer-reveal">
                <h3>人工审核</h3>
                <TextField
                  value={note}
                  onChange={setNote}
                  placeholder="审核备注（可选），例如：沟通积极，推荐复试"
                  aria-label="审核备注"
                />
                {latest.review_note && (
                  <p className="muted-text">上次备注：{latest.review_note}</p>
                )}
              </section>
            </>
          ) : (
            <section className="drawer-section">
              <div className="muted-text">暂无评估结果，请先创建筛选任务。</div>
            </section>
          )}

          <section className="drawer-section drawer-reveal">
            <h3>简历文档</h3>
            <div className="resume-doc-list">
              {candidate.documents.map((doc) => (
                <details className="resume-doc" key={doc.id}>
                  <summary>
                    <span className="resume-doc-name">{doc.filename}</span>
                    <span className="table-person-sub">{formatTime(doc.created_at)}</span>
                  </summary>
                  <pre className="markdown-block">{doc.markdown_text}</pre>
                </details>
              ))}
              {candidate.documents.length === 0 && <div className="muted-text">暂无简历文档</div>}
            </div>
          </section>
        </>
      )}
    </Drawer>
  );
}
