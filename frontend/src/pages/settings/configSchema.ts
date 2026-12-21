import type { ConfigData, WeightItem } from "../../lib/api";

export const OPERATOR_OPTIONS = [
  { value: "in", label: "属于 in" },
  { value: "not_in", label: "不属于 not_in" },
  { value: "eq", label: "等于 eq" },
  { value: "ne", label: "不等于 ne" },
  { value: "gte", label: "大于等于 gte" },
  { value: "lte", label: "小于等于 lte" },
  { value: "gt", label: "大于 gt" },
  { value: "lt", label: "小于 lt" },
  { value: "contains", label: "包含 contains" },
  { value: "exists", label: "存在 exists" },
];

export const LIST_OPERATORS = new Set(["in", "not_in", "contains"]);
export const NUMERIC_OPERATORS = new Set(["gte", "lte", "gt", "lt"]);
export const LOGIC_OPTIONS = [
  { value: "and", label: "组内全部满足 (AND)" },
  { value: "or", label: "组内任一满足 (OR)" },
];

export function cloneConfig<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function checkScore(value: unknown, label: string): string | null {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 100) {
    return `${label}必须是 0-100 的数字`;
  }
  return null;
}

function checkWeights(items: WeightItem[], label: string): string | null {
  if (!Array.isArray(items) || items.length === 0) return `${label}至少需要一项`;
  const keys = new Set<string>();
  for (const item of items) {
    const key = (item.key ?? "").trim();
    if (!key) return `${label}的维度 key 不能为空`;
    if (keys.has(key)) return `${label}存在重复 key：${key}`;
    keys.add(key);
    const weight = Number(item.weight);
    if (!Number.isFinite(weight) || weight <= 0) {
      return `${label}「${item.label || key}」的权重必须大于 0`;
    }
  }
  return null;
}

export function validateConfigData(data: ConfigData): string | null {
  const thresholdError =
    checkScore(data.match_threshold, "匹配通过阈值") ??
    checkScore(data.quality_threshold, "质量阈值") ??
    checkScore(data.talent_pool?.min_quality, "人才池最低质量分") ??
    checkScore(data.talent_pool?.max_match, "人才池最高匹配分");
  if (thresholdError) return thresholdError;

  const weightError =
    checkWeights(data.soft_weights, "软筛权重") ??
    checkWeights(data.quality_rubric, "质量评分 Rubric");
  if (weightError) return weightError;

  const groups = data.hard_filters?.groups ?? [];
  for (const [groupIndex, group] of groups.entries()) {
    if (group.conditions.length === 0) return `硬筛规则第 ${groupIndex + 1} 组至少需要一个条件`;
    for (const condition of group.conditions) {
      if (!condition.field?.trim()) return `硬筛规则第 ${groupIndex + 1} 组存在未填写字段的条件`;
      if (!condition.operator) return `硬筛规则第 ${groupIndex + 1} 组存在未选择操作符的条件`;
      if (LIST_OPERATORS.has(condition.operator)) {
        const values = Array.isArray(condition.values) ? condition.values : [];
        if (values.length === 0) {
          return `硬筛条件「${condition.label || condition.field}」至少填写一个匹配值`;
        }
      } else if (condition.operator !== "exists" && condition.value === "") {
        return `硬筛条件「${condition.label || condition.field}」缺少比较值`;
      }
    }
  }

  const dimensions = data.tags?.dimensions ?? [];
  const dimensionKeys = new Set<string>();
  for (const dimension of dimensions) {
    const key = dimension.key.trim();
    if (!key) return "标签维度的 key 不能为空";
    if (dimensionKeys.has(key)) return `标签维度存在重复 key：${key}`;
    dimensionKeys.add(key);
    const seenValues = new Set<string>();
    for (const item of dimension.values) {
      const value = item.value.trim();
      if (!value) return `标签维度「${dimension.label || key}」存在空标签值`;
      if (seenValues.has(value)) return `标签维度「${dimension.label || key}」存在重复值：${value}`;
      seenValues.add(value);
    }
  }

  if (dimensions.length === 0) return "标签体系至少需要一个维度";

  if (!data.llm?.provider?.trim()) return "LLM Provider 不能为空";
  if (!data.llm?.model?.trim()) return "LLM 模型不能为空";
  if (!/^https?:\/\//.test(data.llm?.base_url ?? "")) return "LLM Base URL 需以 http:// 或 https:// 开头";

  if (!data.field_mapping || typeof data.field_mapping !== "object") {
    return "字段映射必须是 JSON 对象";
  }
  for (const [connector, fields] of Object.entries(data.field_mapping)) {
    if (typeof fields !== "object" || fields === null || Array.isArray(fields)) {
      return `字段映射 ${connector} 必须是 字段 → 列名 的对象`;
    }
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value !== "string" || !value.trim()) {
        return `字段映射 ${connector}.${key} 必须是非空字符串`;
      }
    }
  }

  for (const [key, enabled] of Object.entries(data.data_sources ?? {})) {
    if (typeof enabled !== "boolean") return `数据源开关 ${key} 必须是布尔值`;
  }
  return null;
}

export function parseJsonObject(text: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${label} 不是合法 JSON`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${label} 必须是 JSON 对象`);
  }
  return parsed as Record<string, unknown>;
}
