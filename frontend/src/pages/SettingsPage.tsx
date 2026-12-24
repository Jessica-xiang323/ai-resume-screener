import { Fragment, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, NumberField, Select, Tag, TextField, toast } from "../ui";
import { IconCheck, IconSave } from "../components/Icons";
import { useAuth } from "../context/AuthContext";
import { useDirtyContext } from "../context/DirtyContext";
import { usePageAnimations } from "../hooks/usePageAnimations";
import {
  getConfig,
  getPlugins,
  publishConfig,
  removeLlmKey,
  runPluginAction,
  saveConfigDraft,
  saveLlmKey,
  testLlmConnection,
} from "../lib/api";
import type { ConfigData, PluginInfo } from "../lib/api";
import { getErrorMessage } from "../lib/format";
import {
  CLOUD_PROVIDERS,
  findProvider,
  modelOptionsFor,
  type CloudProvider,
} from "../lib/providers";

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

function pluginStatusText(plugin: PluginInfo): string {
  if (plugin.primary_action === "none") return plugin.primary_label;
  if (!plugin.enabled) return "已关闭";
  if (plugin.id === "feishu" && !plugin.installed) return "未安装 lark-cli";
  if (!plugin.connected) return "未授权";
  if (plugin.meta.last_sync_at) {
    const jobs = Number(plugin.meta.last_sync_jobs ?? 0);
    const candidates = Number(plugin.meta.last_sync_candidates ?? 0);
    return `已同步 ${jobs} 个职位 · ${candidates} 位候选人`;
  }
  if (typeof plugin.tool_count === "number" && plugin.tool_count > 0) {
    return `已连接 · ${plugin.tool_count} 个工具`;
  }
  if (!plugin.configured) return "未创建同步表格";
  const failed = plugin.stats.failed > 0 ? ` · 失败 ${plugin.stats.failed}` : "";
  return `待同步 ${plugin.stats.pending} · 已同步 ${plugin.stats.synced}${failed}`;
}

export function SettingsPage() {
  const scopeRef = usePageAnimations();
  const { setDirty } = useDirtyContext();
  const [draft, setDraft] = useState<ConfigData | null>(null);
  const [baseline, setBaseline] = useState("");
  const [apiKeys, setApiKeys] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [keyBusy, setKeyBusy] = useState<"save" | "clear" | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  const [pluginError, setPluginError] = useState<string | null>(null);
  const [pluginBusy, setPluginBusy] = useState<string | null>(null);
  const [flowUrl, setFlowUrl] = useState<string | null>(null);
  const [authPendingId, setAuthPendingId] = useState<string | null>(null);
  const { user } = useAuth();
  const navigate = useNavigate();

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
      setApiKeys({
        ...response.llm.api_keys,
        [response.llm.provider]: response.llm.api_key_configured,
      });
      applyConfig(response.published.data);
    } catch (cause) {
      setLoadError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  const loadPlugins = useCallback(async (silent = false) => {
    try {
      setPlugins(await getPlugins());
      setPluginError(null);
    } catch (cause) {
      if (!silent) setPluginError(getErrorMessage(cause));
    }
  }, []);

  useEffect(() => {
    void loadConfig();
    void loadPlugins();
  }, [loadConfig, loadPlugins]);

  useEffect(() => {
    if (!authPendingId) return undefined;
    const timer = window.setInterval(() => void loadPlugins(true), 2000);
    return () => window.clearInterval(timer);
  }, [authPendingId, loadPlugins]);

  useEffect(() => {
    if (!authPendingId) return;
    const pending = plugins.find((item) => item.id === authPendingId);
    if (pending?.connected) setAuthPendingId(null);
  }, [plugins, authPendingId]);

  useEffect(() => {
    setApiKeyInput("");
    setTestResult(null);
  }, [draft?.llm.provider]);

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

  function selectProvider(provider: CloudProvider) {
    setDraft((previous) =>
      previous
        ? {
            ...previous,
            llm: {
              provider: provider.id,
              model: provider.models[0].id,
              base_url: provider.baseUrl,
            },
          }
        : previous,
    );
  }

  function selectModel(model: string) {
    setDraft((previous) => {
      if (!previous) return previous;
      const provider = findProvider(previous.llm.provider);
      return {
        ...previous,
        llm: { provider: provider.id, model, base_url: provider.baseUrl },
      };
    });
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
    const provider = findProvider(draft.llm.provider);
    if (!draft.llm.model.trim()) {
      toast.error("请选择模型");
      return;
    }
    setSaving(true);
    try {
      const keyToSave = apiKeyInput.trim();
      if (keyToSave) {
        await saveLlmKey(provider.id, keyToSave);
        setApiKeys((previous) => ({ ...previous, [provider.id]: true }));
        setApiKeyInput("");
      }
      const payload: ConfigData = {
        ...draft,
        llm: {
          provider: provider.id,
          model: draft.llm.model,
          base_url: provider.baseUrl,
        },
      };
      await saveConfigDraft(payload, "保存设置");
      await publishConfig("保存设置");
      const response = await getConfig();
      setApiKeys({
        ...response.llm.api_keys,
        [response.llm.provider]: response.llm.api_key_configured,
      });
      applyConfig(response.published.data);
      toast.success("设置已保存");
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveKey() {
    const value = apiKeyInput.trim();
    if (!value) {
      toast.error("请先填写 API Key");
      return;
    }
    setKeyBusy("save");
    try {
      await saveLlmKey(provider.id, value);
      setApiKeys((previous) => ({ ...previous, [provider.id]: true }));
      setApiKeyInput("");
      setTestResult(null);
      toast.success(`${provider.name} API Key 已加密保存`);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setKeyBusy(null);
    }
  }

  async function handleClearKey() {
    setKeyBusy("clear");
    try {
      await removeLlmKey(provider.id);
      setApiKeys((previous) => ({ ...previous, [provider.id]: false }));
      setTestResult(null);
      toast.info(`${provider.name} API Key 已清除`);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setKeyBusy(null);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testLlmConnection({
        provider: provider.id,
        model: draft?.llm.model ?? "",
        base_url: provider.baseUrl,
      });
      const message = `连接成功：${result.provider} · ${result.model}`;
      setTestResult({ ok: true, message });
      toast.success(message);
    } catch (cause) {
      const message = getErrorMessage(cause);
      setTestResult({ ok: false, message });
      toast.error(message);
    } finally {
      setTesting(false);
    }
  }

  async function handlePluginAction(target: PluginInfo, overrideAction?: string) {
    if (target.primary_action === "none" && !overrideAction) return;
    const action = overrideAction ?? target.primary_action;
    const busyKey = `${target.id}:${action}`;
    setPluginBusy(busyKey);
    setPluginError(null);
    try {
      const result = await runPluginAction(
        target.id,
        action,
        action === "create_table" ? { name: "AI 简历初筛" } : {},
      );
      if (action === "connect") {
        const url = safeHttpUrl(result.url);
        setFlowUrl(url);
        if (url) {
          window.open(url, "_blank", "noopener,noreferrer");
          toast.info("已打开授权页面，完成后状态会自动更新");
        } else {
          toast.info("授权流程已启动");
        }
        setAuthPendingId(target.id);
      } else if (action === "create_table") {
        toast.success(result.reused ? "已存在同步表格" : "同步表格已创建");
      } else if (action === "sync") {
        if (result.disabled) toast.error("飞书插件已在配置中关闭");
        else if (typeof result.jobs_created === "number" || typeof result.candidates_created === "number") {
          const jobs = Number(result.jobs_created ?? 0) + Number(result.jobs_updated ?? 0);
          const candidates = Number(result.candidates_created ?? 0);
          toast.success(`已同步 ${jobs} 个职位、${candidates} 位候选人`);
        } else {
          toast.success(
            `已同步 ${result.synced ?? 0} 条${result.failed ? `，失败 ${result.failed} 条` : ""}`,
          );
        }
      } else if (action === "check") {
        if (result.connected) {
          const toolCount =
            typeof result.tool_count === "number" ? ` · ${result.tool_count} 个工具` : "";
          toast.success(`${target.name} 连接正常${toolCount}`);
        } else {
          toast.error(`${target.name} 未授权，请重新连接`);
        }
      }
      await loadPlugins(true);
    } catch (cause) {
      const message = getErrorMessage(cause);
      setPluginError(message);
      toast.error(message);
    } finally {
      setPluginBusy(null);
    }
  }

  const provider = draft ? findProvider(draft.llm.provider) : CLOUD_PROVIDERS[0];
  const apiKeyConfigured = Boolean(apiKeys[provider.id]);

  return (
    <div className="settings-page simple-settings" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <h1 className="page-title">设置</h1>
          <p className="page-desc">设置筛选标准、云端模型与插件。</p>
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
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">匹配通过分</div>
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
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">最低质量分</div>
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
            </div>
            <div className="provider-grid" role="radiogroup" aria-label="云端模型厂商">
              {CLOUD_PROVIDERS.map((item) => {
                const selected = item.id === provider.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`provider-card${selected ? " is-selected" : ""}`}
                    onClick={() => selectProvider(item)}
                  >
                    <span className="provider-icon">
                      <img src={item.icon} alt="" width={22} height={22} loading="lazy" />
                    </span>
                    <span className="provider-copy">
                      <span className="provider-name">{item.name}</span>
                    </span>
                    {selected && (
                      <span className="provider-check" aria-hidden="true">
                        <IconCheck size={13} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">模型</div>
              </div>
              <Select
                className="model-select"
                ariaLabel="选择模型"
                value={draft.llm.model}
                onChange={(value) => selectModel(String(value))}
                options={modelOptionsFor(provider, draft.llm.model)}
              />
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">API Key</div>
              </div>
              <Tag size="md" tone={apiKeyConfigured ? "green" : "orange"}>
                {apiKeyConfigured ? "已配置" : "未配置"}
              </Tag>
            </div>
            <div className="api-key-panel">
              <div className="api-key-form">
                <TextField
                  type="password"
                  value={apiKeyInput}
                  onChange={(value) => {
                    setApiKeyInput(value);
                    setTestResult(null);
                  }}
                  placeholder={apiKeyConfigured ? "输入新的 API Key 以替换" : `粘贴 ${provider.envKey}`}
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="API Key"
                  name={`llm-key-${provider.id}`}
                />
                <Button
                  variant="primary"
                  loading={keyBusy === "save"}
                  disabled={!apiKeyInput.trim() || keyBusy !== null}
                  onClick={() => void handleSaveKey()}
                >
                  保存 Key
                </Button>
                {apiKeyConfigured && (
                  <Button
                    variant="ghost"
                    loading={keyBusy === "clear"}
                    disabled={keyBusy !== null}
                    onClick={() => void handleClearKey()}
                  >
                    清除
                  </Button>
                )}
              </div>
              <div className="api-key-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={testing}
                  disabled={!apiKeyConfigured}
                  onClick={() => void handleTestConnection()}
                >
                  测试连接
                </Button>
              </div>
              {testResult && (
                <div className={`api-key-result${testResult.ok ? " is-ok" : " is-error"}`}>
                  {testResult.message}
                </div>
              )}
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <h2>插件</h2>
            </div>
            {plugins.length > 0 ? (
              plugins.map((plugin) => (
                <Fragment key={plugin.id}>
                  <div className="plugin-row">
                    <div className="plugin-main">
                      <span className="plugin-icon">
                        <img src={plugin.icon} alt="" width={24} height={24} />
                      </span>
                      <div className="plugin-copy">
                        <div className="plugin-title">
                          <span className="setting-label">{plugin.name}</span>
                          <span className="plugin-version">v{plugin.version}</span>
                        </div>
                        <div className={`plugin-stats${plugin.primary_action === "none" ? " is-muted" : ""}`}>
                          {pluginStatusText(plugin)}
                        </div>
                      </div>
                    </div>
                    <div className="plugin-action">
                      {plugin.secondary_action && plugin.secondary_label && (
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={pluginBusy === `${plugin.id}:${plugin.secondary_action}`}
                          disabled={pluginBusy !== null}
                          onClick={() =>
                            plugin.secondary_action &&
                            void handlePluginAction(plugin, plugin.secondary_action)
                          }
                        >
                          {plugin.secondary_label}
                        </Button>
                      )}
                      {plugin.primary_action !== "none" ? (
                        <Button
                          variant="primary"
                          loading={pluginBusy === `${plugin.id}:${plugin.primary_action}`}
                          disabled={plugin.primary_disabled || pluginBusy !== null}
                          onClick={() => void handlePluginAction(plugin)}
                        >
                          {plugin.primary_label}
                        </Button>
                      ) : (
                        <Tag tone="orange">{plugin.primary_label}</Tag>
                      )}
                    </div>
                  </div>
                  {plugin.last_error && plugin.primary_action !== "none" && (
                    <div className="setting-error plugin-error">{plugin.last_error}</div>
                  )}
                </Fragment>
              ))
            ) : (
              <div className="setting-row">
                <div className="setting-hint">正在加载插件…</div>
              </div>
            )}
            {flowUrl && (
              <div className="flow-link-row">
                <a className="flow-link" href={flowUrl} target="_blank" rel="noopener noreferrer">
                  打开授权页面 ↗
                </a>
              </div>
            )}
            {pluginError && <div className="setting-error">{pluginError}</div>}
          </section>

          <section className="settings-card">
            <div className="settings-card-head">
              <h2>账号与安全</h2>
              <p>当前账号 {user.email}。登录邮箱、密码与会话管理在个人中心完成。</p>
            </div>
            <div>
              <Button variant="secondary" size="sm" onClick={() => navigate("/profile")}>
                打开个人中心
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
