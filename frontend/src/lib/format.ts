import type { TagTone } from "../ui";
import type { Evaluation } from "./api";

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "操作失败，请稍后重试";
}

export function formatTime(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function scoreTone(score: number | null | undefined): string {
  if (score === null || score === undefined) return "score-low";
  if (score >= 85) return "score-high";
  if (score >= 60) return "score-mid";
  return "score-low";
}

export function initialOf(name?: string | null): string {
  const trimmed = (name ?? "").trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : "?";
}

const AVATAR_COLORS = [
  "#3b6ff5",
  "#30b0c7",
  "#ff9500",
  "#af52de",
  "#34c759",
  "#ff375f",
  "#5856d6",
];

export function avatarColor(seed: string | number): string {
  const text = String(seed);
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 9973;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export const TAG_TONES: TagTone[] = ["blue", "teal", "orange", "green", "purple", "neutral"];

export function tagTone(index: number): TagTone {
  return TAG_TONES[index % TAG_TONES.length];
}

type Tone = "neutral" | "blue" | "green" | "orange" | "red" | "purple" | "teal" | "yellow";

const DECISION_META: Record<string, { label: string; tone: Tone }> = {
  passed: { label: "AI 建议通过", tone: "green" },
  talent_pool: { label: "AI 建议人才池", tone: "orange" },
  rejected: { label: "AI 建议淘汰", tone: "neutral" },
  needs_review: { label: "需人工判断", tone: "blue" },
};

const REVIEW_META: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "待审核", tone: "blue" },
  approved: { label: "已通过", tone: "green" },
  rejected: { label: "已淘汰", tone: "neutral" },
  talent_pool: { label: "人才池", tone: "orange" },
};

export function decisionMeta(decision?: string | null): { label: string; tone: Tone } {
  return DECISION_META[decision ?? ""] ?? { label: decision || "未评估", tone: "neutral" };
}

export function reviewMeta(status?: string | null): { label: string; tone: Tone } {
  return REVIEW_META[status ?? ""] ?? { label: status || "未审核", tone: "neutral" };
}

export interface ProfileField {
  value: string;
  evidence?: string;
  confidence?: number;
}

export function unwrapField(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object" && value !== null && "value" in value) {
    const inner = (value as { value?: unknown }).value;
    return inner === null || inner === undefined ? "" : String(inner);
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => unwrapField(item))
      .filter(Boolean)
      .join("、");
  }
  return String(value);
}

export function structuredSkills(structured: Record<string, unknown>): string[] {
  const raw = structured.skills;
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => unwrapField(item)).filter(Boolean);
}

export function evalTagList(
  evaluation: Evaluation | null | undefined,
): Array<{ dimension: string; value: string }> {
  const raw = evaluation?.tags?.tags;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => typeof item?.dimension === "string" && typeof item?.value === "string")
    .map((item) => ({ dimension: item.dimension, value: item.value }));
}

export function describeSync(sync: unknown): string {
  if (!sync || typeof sync !== "object") return "未返回同步状态";
  const data = sync as Record<string, unknown>;
  if (typeof data.error === "string") return `飞书同步失败：${data.error}`;
  if (data.disabled) return "飞书同步已在设置中关闭";
  const processed = Number(data.processed ?? 0);
  const synced = Number(data.synced ?? 0);
  const failed = Number(data.failed ?? 0);
  const skipped = Number(data.skipped ?? 0);
  if (processed === 0) return "无需同步飞书";
  const parts = [`飞书同步 ${synced}/${processed}`];
  if (failed > 0) parts.push(`失败 ${failed}`);
  if (skipped > 0) parts.push(`跳过 ${skipped}`);
  return parts.join("，");
}

export function statusLabel(status?: string | null): string {
  const labels: Record<string, string> = {
    pending: "排队中",
    processing: "解析中",
    completed: "已完成",
    failed: "失败",
    running: "筛选中",
    archived: "已归档",
    published: "已发布",
    draft: "草稿",
    open: "招聘中",
    paused: "已暂停",
    closed: "已关闭",
    connected: "已连接",
    not_configured: "未配置",
    not_connected: "未连接",
    synced: "已同步",
    skipped: "已跳过",
    parsed: "已解析",
  };
  return labels[status ?? ""] ?? status ?? "未知";
}
