import { useCallback, useEffect, useState } from "react";
import { Button, NumberField, Select, Tag, TextField, toast } from "../ui";
import { FeishuIcon, IconSave } from "../components/Icons";
import { useDirtyContext } from "../context/DirtyContext";
import { usePageAnimations } from "../hooks/usePageAnimations";
import {
  feishuAuthStart,
  feishuCreateBitable,
  feishuSync,
  getConfig,
  getFeishuOutbox,
  getFeishuStatus,
  publishConfig,
  saveConfigDraft,
} from "../lib/api";
import type { ConfigData, FeishuStatus, SyncOutboxItem } from "../lib/api";
import { getErrorMessage } from "../lib/format";

const DEGREE_OPTIONS = [
  { value: "none", label: "不限学历" },
  { value: "college", label: "大专及以上" },
  { value: "bachelor", label: "本科及以上" },
  { value: "master", label: "硕士及以上" },
  { value: "doctor", label: "博士" },
];

const DEGREE_VALUES: Record<string, string[]> = {
  college: ["大专", "本科", "硕士", "博士"],
  bachelor: ["本科", "硕士", "博士"],
  master: ["硕士", "博士"],
  doctor: ["博士"],
};

function cloneConfig(data: ConfigData): ConfigData {
  return JSON.parse(JSON.stringify(data)) as ConfigData;
}

function degreeChoice(data: ConfigData): string {
  const conditions = data.hard_filters.groups.flatMap((group) => group.conditions);
  const condition = conditions.find((item) => item.field === "degree" || item.field === "education.degree");
  if (!condition || condition.enabled === false) return "none";
  const values = Array.isArray(condition.values) ? condition.values.map(String) : [];
  if (values.includes("大专")) return "college";
  if (values.includes("本科")) return "bachelor";
  if (values.includes("硕士")) return "master";
  if (values.includes("博士")) return "doctor";
  return "none";
}

function applyDegreeChoice(data: ConfigData, choice: string): ConfigData {
  const groups = data.hard_filters.groups.map((group) => ({
    logic: group.logic,
    conditions: group.conditions.map((condition) => ({
      ...condition,
      values: Array.isArray(condition.values) ? [...condition.values] : undefined,
    })),
  }));
  const target = groups
    .flatMap((group) => group.conditions)
    .find((item) => item.field === "degree" || item.field === "education.degree");

  if (target) {
    if (choice === "none") {
      target.enabled = false;
    } else {
      target.enabled = true;
      target.operator = "in";
      target.values = [...DEGREE_VALUES[choice]];
    }
  } else if (choice !== "none") {
    const condition = {
      field: "degree",
      operator: "in",
      label: "学历要求",
      enabled: true,
      values: [...DEGREE_VALUES[choice]],
    };
    if (groups.length === 0) groups.push({ logic: "and", conditions: [condition] });
    else groups[0].conditions.push(condition);
  }
  return { ...data, hard_filters: { groups } };
}

function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function SettingsPage() {
  const scopeRef = usePageAnimations();
  const { setDirty } = useDirtyContext();
  const [draft, setDraft] = useState<ConfigData | null>(null);
  const [baseline, setBaseline] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);
  const [saving, setSaving] = useState(false);

  const [feishu, setFeishu] = useState<FeishuStatus | null>(null);
  const [outbox, setOutbox] = useState<SyncOutboxItem[]>([]);
  const [feishuBusy, setFeishuBusy] = useState<string | null>(null);
  const [feishuError, setFeishuError] = useState<string | null>(null);
  const [flowUrl, setFlowUrl] = useState<string | null>(null);
  const [authPending, setAuthPending] = useState(false);

  const applyConfig = useCallback((data: ConfigData) => {
    const cloned = cloneConfig(data);
    setDraft(cloned);
    setBaseline(JSON.stringify(cloned));
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await getConfig();
      setApiKeyConfigured(response.llm.api_key_configured);
      applyConfig(response.published.data);
    } catch (cause) {
      setLoadError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  const loadFeishu = useCallback(async (silent = false) => {
    try {
      const [status, items] = await Promise.all([getFeishuStatus(), getFeishuOutbox()]);
      setFeishu(status);
      setOutbox(items);
      setFeishuError(null);
    } catch (cause) {
      if (!silent) setFeishuError(getErrorMessage(cause));
    }
  }, []);

  useEffect(() => {
    void loadConfig();
    void loadFeishu();
  }, [loadConfig, loadFeishu]);

  useEffect(() => {
    if (!authPending) return undefined;
    const timer = window.setInterval(() => void loadFeishu(true), 2000);
    return () => window.clearInterval(timer);
  }, [authPending, loadFeishu]);

  useEffect(() => {
    if (feishu?.connected && authPending) setAuthPending(false);
  }, [feishu?.connected, authPending]);

  const dirty = draft !== null && JSON.stringify(draft) !== baseline;

  useEffect(() => {
    setDirty("settings", dirty);
    return () => setDirty("settings", false);
  }, [dirty, setDirty]);

  useEffect(() => {
    if (!dirty) return undefined;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function patch(partial: Partial<ConfigData>) {
    setDraft((previous) => (previous ? { ...previous, ...partial } : previous));
  }

  async function handleSave() {
    if (!draft) return;
    const match = Number(draft.match_threshold);
    const minQuality = Number(draft.talent_pool.min_quality);
    if (!Number.isFinite(match) || match < 0 || match > 100) {
      toast.error("匹配通过分需为 0-100");
      return;
    }
    if (!Number.isFinite(minQuality) || minQuality < 0 || minQuality > 100) {
      toast.error("人才池最低质量分需为 0-100");
      return;
    }
    if (!draft.llm.provider.trim() || !draft.llm.model.trim()) {
      toast.error("请填写模型提供方与模型名称");
      return;
    }
    if (!/^https?:\/\//.test(draft.llm.base_url.trim())) {
      toast.error("接口地址需以 http:// 或 https:// 开头");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...draft,
        llm: {
          provider: draft.llm.provider.trim(),
          model: draft.llm.model.trim(),
          base_url: draft.llm.base_url.trim(),
        },
      };
      await saveConfigDraft(payload, "保存设置");
      await publishConfig("保存设置");
      const response = await getConfig();
      setApiKeyConfigured(response.llm.api_key_configured);
      applyConfig(response.published.data);
      toast.success("设置已保存");
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function handleAuth() {
    setFeishuBusy("auth");
    setFeishuError(null);
    try {
      const result = await feishuAuthStart();
      const url = safeHttpUrl(result.url);
      setFlowUrl(url);
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
        toast.info("已打开飞书授权页，完成后状态会自动更新");
      } else {
        toast.info("授权流程已启动");
      }
      setAuthPending(true);
    } catch (cause) {
      const message = getErrorMessage(cause);
      setFeishuError(message);
      toast.error(message);
    } finally {
      setFeishuBusy(null);
    }
  }

  async function handleCreateTable() {
    setFeishuBusy("bitable");
    setFeishuError(null);
    try {
      const result = await feishuCreateBitable("AI 简历初筛");
      toast.success(result.reused ? "已存在同步表格" : "同步表格已创建");
      await loadFeishu(true);
    } catch (cause) {
      const message = getErrorMessage(cause);
      setFeishuError(message);
      toast.error(message);
    } finally {
      setFeishuBusy(null);
    }
  }

  async function handleSync() {
    setFeishuBusy("sync");
    setFeishuError(null);
    try {
      const result = await feishuSync();
      if (result.disabled) {
        toast.error("飞书同步已被关闭");
      } else {
        toast.success(
          `已同步 ${result.synced} 条${result.failed ? `，失败 ${result.failed} 条` : ""}`,
        );
      }
      await loadFeishu(true);
    } catch (cause) {
      const message = getErrorMessage(cause);
      setFeishuError(message);
      toast.error(message);
    } finally {
      setFeishuBusy(null);
    }
  }

  const meta = feishu?.meta ?? {};
  const configured = Boolean(meta.base_token && meta.passed_table_id && meta.talent_table_id);
  const pendingCount = outbox.filter(
    (item) => item.status === "pending" || item.status === "failed",
  ).length;
  const syncedCount = outbox.filter((item) => item.status === "synced").length;
  const failedCount = outbox.filter((item) => item.status === "failed").length;

  return (
    <div className="settings-page simple-settings" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <h1 className="page-title">设置</h1>
          <p className="page-desc">设置筛选标准、模型与飞书同步。</p>
        </div>
        <div className="heading-actions">
          {dirty && <span className="save-hint">有未保存修改</span>}
          <Button
            variant="primary"
            icon={<IconSave size={15} />}
            loading={saving}
            disabled={!draft || !dirty}
            onClick={() => void handleSave()}
          >
            保存设置
          </Button>
        </div>
      </div>

      {loading && !draft && <div className="state-panel">正在加载…</div>}
      {loadError && !draft && (
        <div className="state-panel error">
          <span>无法加载设置：{loadError}</span>
          <Button variant="secondary" size="sm" onClick={() => void loadConfig()}>
            重试
          </Button>
        </div>
      )}

      {draft && (
        <div className="settings-cards" data-reveal>
          <section className="settings-card">
            <div className="settings-card-head">
              <h2>筛选标准</h2>
              <p>AI 建议通过或淘汰时使用的分数线。</p>
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">匹配通过分</div>
                <div className="setting-hint">岗位匹配分达到该值，AI 建议通过</div>
              </div>
              <NumberField
                min={0}
                max={100}
                value={draft.match_threshold}
                onChange={(value) => patch({ match_threshold: value })}
                ariaLabel="匹配通过分"
              />
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">学历要求</div>
                <div className="setting-hint">低于该学历的候选人直接淘汰</div>
              </div>
              <Select
                ariaLabel="学历要求"
                value={degreeChoice(draft)}
                onChange={(value) =>
                  setDraft((previous) =>
                    previous ? applyDegreeChoice(previous, String(value)) : previous,
                  )
                }
                options={DEGREE_OPTIONS}
              />
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <h2>人才池</h2>
              <p>与岗位不匹配但质量不错的人，会进入人才池。</p>
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">最低质量分</div>
                <div className="setting-hint">质量分达到该值才进入人才池</div>
              </div>
              <NumberField
                min={0}
                max={100}
                value={draft.talent_pool.min_quality}
                onChange={(value) =>
                  patch({ talent_pool: { ...draft.talent_pool, min_quality: value } })
                }
                ariaLabel="人才池最低质量分"
              />
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <h2>模型配置</h2>
              <p>用于简历解析、岗位匹配与面试追问生成；API Key 只保存在后端环境变量中。</p>
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">模型提供方</div>
                <div className="setting-hint">例如 zhipu / openai / deepseek</div>
              </div>
              <TextField
                value={draft.llm.provider}
                onChange={(value) => patch({ llm: { ...draft.llm, provider: value } })}
                placeholder="zhipu"
                aria-label="模型提供方"
              />
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">模型名称</div>
                <div className="setting-hint">用于所有 AI 评估与结构化抽取</div>
              </div>
              <TextField
                value={draft.llm.model}
                onChange={(value) => patch({ llm: { ...draft.llm, model: value } })}
                placeholder="glm-4-flash"
                aria-label="模型名称"
              />
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">接口地址</div>
                <div className="setting-hint">OpenAI 兼容接口的 Base URL</div>
              </div>
              <TextField
                value={draft.llm.base_url}
                onChange={(value) => patch({ llm: { ...draft.llm, base_url: value } })}
                placeholder="https://open.bigmodel.cn/api/paas/v4/"
                aria-label="模型接口地址"
              />
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">API Key</div>
                <div className="setting-hint">在后端 .env 中配置 ZHIPU_API_KEY 或 OPENAI_API_KEY</div>
              </div>
              <Tag size="md" tone={apiKeyConfigured ? "green" : "orange"}>
                {apiKeyConfigured ? "已配置" : "未配置"}
              </Tag>
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <h2>飞书同步</h2>
              <p>审核通过或加入人才池后，自动写入飞书多维表格。</p>
            </div>
            <div className="setting-row feishu-setting-row">
              <div className="feishu-state">
                <span className="feishu-icon" aria-hidden="true">
                  <FeishuIcon size={26} />
                </span>
                <div>
                  <div className="setting-label">
                    {!feishu
                      ? "正在检查飞书状态…"
                      : !feishu.installed
                        ? "未检测到 lark-cli"
                        : configured
                          ? "已连接，同步表格就绪"
                          : feishu.connected
                            ? "飞书已授权"
                            : "飞书未授权"}
                  </div>
                  <div className="setting-hint">
                    {!feishu
                      ? ""
                      : !feishu.installed
                        ? "请先安装 lark-cli 后刷新页面"
                        : configured
                          ? `待同步 ${pendingCount} 条 · 已同步 ${syncedCount} 条${failedCount ? ` · 失败 ${failedCount} 条` : ""}`
                          : feishu.connected
                            ? "下一步：创建「初筛通过跟进」和「人才池」两张表"
                            : "点击右侧按钮完成浏览器授权"}
                  </div>
                </div>
              </div>
              <div className="feishu-action">
                {feishu?.installed && !feishu.connected && (
                  <Button
                    variant="primary"
                    loading={feishuBusy === "auth"}
                    onClick={() => void handleAuth()}
                  >
                    连接飞书
                  </Button>
                )}
                {feishu?.connected && !configured && (
                  <Button
                    variant="primary"
                    loading={feishuBusy === "bitable"}
                    onClick={() => void handleCreateTable()}
                  >
                    创建同步表格
                  </Button>
                )}
                {feishu?.connected && configured && (
                  <Button
                    variant="primary"
                    loading={feishuBusy === "sync"}
                    disabled={pendingCount === 0}
                    onClick={() => void handleSync()}
                  >
                    {pendingCount > 0 ? "同步到飞书" : "已全部同步"}
                  </Button>
                )}
                {feishu && !feishu.installed && <Tag tone="orange">未安装</Tag>}
              </div>
            </div>
            {flowUrl && (
              <div className="flow-link-row">
                <a className="flow-link" href={flowUrl} target="_blank" rel="noopener noreferrer">
                  打开飞书授权页面 ↗
                </a>
              </div>
            )}
            {feishuError && <div className="setting-error">{feishuError}</div>}
          </section>
        </div>
      )}
    </div>
  );
}
