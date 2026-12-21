import { z } from "zod";

const positiveInt = (label: string, max: number) =>
  z
    .number({ invalid_type_error: `${label}必须为正整数` })
    .int(`${label}必须为正整数`)
    .min(1, `${label}必须为正整数`)
    .max(max, `${label}不能超过 ${max}`);

export const hardFilterSchema = z.object({
  educationThreshold: positiveInt("学历阈值", 10),
  maxAge: z
    .number({ invalid_type_error: "年龄上限必须为正整数" })
    .int("年龄上限必须为正整数")
    .min(18, "年龄上限不能小于 18")
    .max(65, "年龄上限不能大于 65"),
  minWorkYears: z
    .number({ invalid_type_error: "最低工作年限必须为非负整数" })
    .int("最低工作年限必须为非负整数")
    .min(0, "最低工作年限不能小于 0")
    .max(40, "最低工作年限不能大于 40"),
  requireBachelor: z.boolean(),
  acceptOverseas: z.boolean(),
});

export const softWeightsSchema = z.object({
  workExperience: positiveInt("工作经历权重", 100),
  projectExperience: positiveInt("项目经验权重", 100),
  skillMatch: positiveInt("技能匹配权重", 100),
  industryRelevance: positiveInt("行业相关性权重", 100),
  matchThreshold: z
    .number({ invalid_type_error: "通过阈值必须为 0-100 的整数" })
    .int("通过阈值必须为整数")
    .min(0, "通过阈值不能小于 0")
    .max(100, "通过阈值不能大于 100"),
});

export const tagSchemaSchema = z.object({
  roleDirections: z.array(z.string()).min(1, "至少选择一个岗位方向"),
  seniorityLevels: z.array(z.string()).min(1, "至少选择一个资历层级"),
  customTags: z
    .string()
    .max(120, "自定义标签不能超过 120 个字符")
    .regex(/^[\u4e00-\u9fa5A-Za-z0-9,，\s]*$/, "自定义标签仅支持中英文、数字与逗号"),
});

export const integrationsSchema = z.object({
  feishuEnabled: z.boolean(),
  bitableName: z.string().trim().min(2, "多维表格名称至少 2 个字符").max(40, "名称不能超过 40 个字符"),
  syncMode: z.enum(["auto", "manual"]),
});

export const settingsStateSchema = z.object({
  hardFilter: hardFilterSchema,
  softWeights: softWeightsSchema,
  tagSchema: tagSchemaSchema,
  integrations: integrationsSchema,
});

export type HardFilterValues = z.infer<typeof hardFilterSchema>;
export type SoftWeightsValues = z.infer<typeof softWeightsSchema>;
export type TagSchemaValues = z.infer<typeof tagSchemaSchema>;
export type IntegrationValues = z.infer<typeof integrationsSchema>;
export type SettingsState = z.infer<typeof settingsStateSchema>;

export type SettingsTab = "hard" | "weights" | "tags" | "integrations";

export const DEFAULT_SETTINGS: SettingsState = {
  hardFilter: {
    educationThreshold: 4,
    maxAge: 35,
    minWorkYears: 0,
    requireBachelor: true,
    acceptOverseas: true,
  },
  softWeights: {
    workExperience: 35,
    projectExperience: 25,
    skillMatch: 25,
    industryRelevance: 15,
    matchThreshold: 60,
  },
  tagSchema: {
    roleDirections: ["AI 产品", "产品", "开发"],
    seniorityLevels: ["实习", "校招", "初级"],
    customTags: "大模型, Prompt 调优, RAG",
  },
  integrations: {
    feishuEnabled: true,
    bitableName: "AI 简历初筛",
    syncMode: "auto",
  },
};

const STORAGE_KEY = "ai-resume-screener-settings-v1";

export function loadSettings(): SettingsState {
  if (typeof window === "undefined") return structuredClone(DEFAULT_SETTINGS);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<SettingsState>;
    const merged = {
      hardFilter: { ...DEFAULT_SETTINGS.hardFilter, ...(parsed.hardFilter ?? {}) },
      softWeights: { ...DEFAULT_SETTINGS.softWeights, ...(parsed.softWeights ?? {}) },
      tagSchema: { ...DEFAULT_SETTINGS.tagSchema, ...(parsed.tagSchema ?? {}) },
      integrations: { ...DEFAULT_SETTINGS.integrations, ...(parsed.integrations ?? {}) },
    };
    const result = settingsStateSchema.safeParse(merged);
    return result.success ? result.data : structuredClone(DEFAULT_SETTINGS);
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(state: SettingsState): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export const TAB_LABELS: Record<SettingsTab, string> = {
  hard: "硬筛规则",
  weights: "软筛权重",
  tags: "标签体系",
  integrations: "外部集成",
};

export const SECTION_TAB: Record<keyof SettingsState, SettingsTab> = {
  hardFilter: "hard",
  softWeights: "weights",
  tagSchema: "tags",
  integrations: "integrations",
};
