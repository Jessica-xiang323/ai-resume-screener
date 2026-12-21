export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: unknown };
    if (typeof data.detail === "string") return data.detail;
    return JSON.stringify(data.detail ?? data);
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  return (await response.json()) as T;
}

export interface DashboardData {
  candidates: number;
  resumes: number;
  pending_review: number;
  active_runs: number;
  talent_pool: number;
  synced_feishu: number;
}

export interface WeightItem {
  key: string;
  label?: string;
  weight: number;
}

export interface TagValue {
  value: string;
  description?: string;
}

export interface TagDimension {
  key: string;
  label?: string;
  values: TagValue[];
}

export interface HardCondition {
  field: string;
  operator: string;
  label?: string;
  enabled?: boolean;
  value?: unknown;
  values?: unknown[];
}

export interface HardGroup {
  logic: string;
  conditions: HardCondition[];
}

export interface ConfigData {
  hard_filters: {
    groups: HardGroup[];
  };
  soft_weights: WeightItem[];
  match_threshold: number;
  quality_rubric: WeightItem[];
  quality_threshold: number;
  talent_pool: { min_quality: number; max_match: number };
  tags: { dimensions: TagDimension[] };
  llm: { provider: string; model: string; base_url: string };
  field_mapping: Record<string, Record<string, string>>;
  data_sources: Record<string, boolean>;
}

export interface ConfigVersion {
  id: number;
  version: number;
  status: string;
  data: ConfigData;
  note: string;
  created_at: string;
  published_at?: string | null;
}

export interface ConfigResponse {
  draft: ConfigVersion | null;
  published: ConfigVersion;
  versions: ConfigVersion[];
  audits: Array<{
    id: number;
    action: string;
    config_version_id: number | null;
    detail: string;
    created_at: string;
  }>;
  llm: { api_key_configured: boolean; model: string; base_url: string };
}

export interface ImportJob {
  id: number;
  filename: string;
  status: string;
  error: string | null;
  duplicate: boolean;
  document_id: number | null;
  candidate_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ResumeDetail {
  id: number;
  candidate_id: number;
  filename: string;
  markdown_text: string;
  structured_json: Record<string, unknown>;
  parser_version: string;
  created_at: string;
}

export interface ResumeListItem {
  id: number;
  candidate_id: number;
  candidate_name: string | null;
  filename: string;
  status: string;
  parser_version: string;
  created_at: string;
  structured_json: Record<string, unknown>;
}

export interface JobRequirement {
  id: number;
  title: string;
  business_unit: string | null;
  city: string | null;
  status: string;
  raw_jd: string;
  structured_json: Record<string, unknown>;
  business_context: string | null;
  hiring_preferences: string | null;
  internal_notes: string | null;
  config_overrides: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeAsset {
  id: number;
  job_id: number;
  kind: string;
  title: string;
  content: string;
  version: number;
  created_at: string;
}

export interface TagItem {
  dimension: string;
  value: string;
  confidence?: number | null;
  evidence?: string;
}

export interface EvaluationTags {
  tags?: TagItem[];
  ignored?: unknown[];
  notes?: string;
}

export interface Evaluation {
  id: number;
  run_id: number;
  job_id: number;
  candidate_id: number;
  resume_document_id?: number;
  ai_decision: "passed" | "rejected" | "talent_pool" | "needs_review" | string;
  review_status: "pending" | "approved" | "rejected" | "talent_pool" | string;
  hard_result: Record<string, unknown>;
  soft_result: Record<string, unknown> | null;
  quality_result: Record<string, unknown> | null;
  tags: EvaluationTags | null;
  match_score: number | null;
  quality_score: number | null;
  followups: Record<string, unknown> | null;
  review_note: string | null;
  created_at?: string;
  updated_at?: string;
  candidate?: {
    id: number;
    name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  job_title?: string | null;
}

export interface ScreeningRun {
  id: number;
  job_id: number;
  config_version_id: number;
  status: string;
  stats: {
    total?: number;
    passed?: number;
    talent_pool?: number;
    rejected?: number;
    needs_review?: number;
    errors?: unknown[];
  };
  error?: string | null;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
  evaluations?: Evaluation[];
}

export interface CandidateListItem {
  id: number;
  name: string | null;
  phone: string | null;
  email: string | null;
  document_count: number;
  latest_evaluation: Evaluation | null;
}

export interface CandidateDetail {
  id: number;
  name: string | null;
  phone: string | null;
  email: string | null;
  documents: ResumeDetail[];
  evaluations: Evaluation[];
}

export interface Connector {
  id: string;
  name: string;
  available: boolean;
  status: string;
  description: string;
  icon_cdn: string;
  icon_local: string;
  base_token?: string | null;
  passed_table_id?: string | null;
  talent_table_id?: string | null;
}

export interface FeishuStatus {
  installed: boolean;
  connected: boolean;
  message: string;
  output: string;
  connector_status: string;
  meta: Record<string, unknown>;
}

export interface FeishuFlowResult {
  url: string | null;
  output: string;
  pid?: number;
  returncode?: number | null;
}

export interface SyncOutboxItem {
  id: number;
  evaluation_id: number;
  candidate_id: number;
  job_id: number;
  target_table: string;
  status: string;
  attempts: number;
  last_error: string | null;
  external_record_id: string | null;
  updated_at: string;
}

export const getDashboard = () => apiRequest<DashboardData>("/dashboard");

export const getConfig = () => apiRequest<ConfigResponse>("/config");

export const saveConfigDraft = (data: ConfigData, note: string) =>
  apiRequest<{ draft: ConfigVersion }>("/config/draft", {
    method: "PUT",
    body: JSON.stringify({ data, note }),
  });

export const publishConfig = (note: string) =>
  apiRequest<{ published: ConfigVersion }>("/config/publish", {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const rollbackConfig = (versionId: number) =>
  apiRequest<{ published: ConfigVersion }>(`/config/rollback/${versionId}`, {
    method: "POST",
  });

export async function uploadResumes(files: File[]): Promise<{ jobs: ImportJob[] }> {
  const form = new FormData();
  files.forEach((file) => form.append("files", file));
  const response = await fetch(`${API_BASE}/api/resumes/upload`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  return (await response.json()) as { jobs: ImportJob[] };
}

export const getImportJobs = () => apiRequest<ImportJob[]>("/imports");

export const pasteResume = (name: string, content: string) =>
  apiRequest<{ ok: boolean; candidate_id: number; document_id: number; duplicate: boolean }>(
    "/resumes/paste",
    { method: "POST", body: JSON.stringify({ name, content }) },
  );

export const getResumes = () => apiRequest<ResumeListItem[]>("/resumes");

export const getResume = (id: number) => apiRequest<ResumeDetail>(`/resumes/${id}`);

export const getJobs = () => apiRequest<JobRequirement[]>("/jobs");

export const createJob = (payload: Partial<JobRequirement>) =>
  apiRequest<JobRequirement>("/jobs", { method: "POST", body: JSON.stringify(payload) });

export const getJob = (id: number) => apiRequest<JobRequirement>(`/jobs/${id}`);

export const updateJob = (id: number, payload: Partial<JobRequirement>) =>
  apiRequest<JobRequirement>(`/jobs/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const parseJd = (rawJd: string) =>
  apiRequest<Record<string, unknown>>("/jobs/parse-jd", {
    method: "POST",
    body: JSON.stringify({ raw_jd: rawJd }),
  });

export const getJobKnowledge = (jobId: number) =>
  apiRequest<KnowledgeAsset[]>(`/jobs/${jobId}/knowledge`);

export const addJobKnowledge = (
  jobId: number,
  payload: { kind: string; title: string; content: string },
) =>
  apiRequest<KnowledgeAsset>(`/jobs/${jobId}/knowledge`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const createRun = (jobId: number) =>
  apiRequest<ScreeningRun>(`/jobs/${jobId}/runs`, { method: "POST" });

export const getRuns = () => apiRequest<ScreeningRun[]>("/runs");

export const getRun = (id: number) => apiRequest<ScreeningRun>(`/runs/${id}`);

export const getEvaluations = (
  params: { run_id?: number; job_id?: number; review_status?: string } = {},
) => {
  const query = new URLSearchParams();
  if (params.run_id !== undefined) query.set("run_id", String(params.run_id));
  if (params.job_id !== undefined) query.set("job_id", String(params.job_id));
  if (params.review_status) query.set("review_status", params.review_status);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiRequest<Evaluation[]>(`/evaluations${suffix}`);
};

export const reviewEvaluation = (id: number, action: string, note?: string) =>
  apiRequest<{ evaluation: Evaluation; sync: Record<string, unknown> }>(
    `/evaluations/${id}/review`,
    { method: "POST", body: JSON.stringify({ action, note }) },
  );

export const getCandidates = (view: string, jobId?: number) => {
  const query = new URLSearchParams({ view: view === "review" ? "review" : view });
  if (jobId !== undefined) query.set("job_id", String(jobId));
  return apiRequest<{ items: CandidateListItem[] }>(`/candidates?${query.toString()}`);
};

export const getCandidate = (id: number) => apiRequest<CandidateDetail>(`/candidates/${id}`);

export const getConnectors = () => apiRequest<Connector[]>("/connectors");

export const getFeishuStatus = () => apiRequest<FeishuStatus>("/feishu/status");

export const feishuInit = () =>
  apiRequest<FeishuFlowResult>("/feishu/init", { method: "POST" });

export const feishuAuthStart = () =>
  apiRequest<FeishuFlowResult>("/feishu/auth/start", { method: "POST" });

export const feishuCreateBitable = (name: string) =>
  apiRequest<{
    status: string;
    base_token: string;
    passed_table_id: string | null;
    talent_table_id: string | null;
    reused?: boolean;
  }>("/feishu/bitable", { method: "POST", body: JSON.stringify({ name }) });

export const feishuSync = () =>
  apiRequest<{
    processed: number;
    synced: number;
    failed: number;
    skipped: number;
    disabled?: boolean;
  }>("/feishu/sync", { method: "POST" });

export const getFeishuOutbox = () => apiRequest<SyncOutboxItem[]>("/feishu/outbox");
