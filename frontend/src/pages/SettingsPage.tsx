import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Button, Tag, TextField, toast } from "../ui";
import {
  IconCheckCircle,
  IconFilter,
  IconList,
  IconPlug,
  IconSave,
  IconSliders,
  IconSpark,
  IconTag,
  IconTrend,
} from "../components/Icons";
import { useDirtyContext } from "../context/DirtyContext";
import { usePageAnimations } from "../hooks/usePageAnimations";
import {
  getConfig,
  publishConfig,
  rollbackConfig,
  saveConfigDraft,
} from "../lib/api";
import type { ConfigData, ConfigResponse, ConfigVersion } from "../lib/api";
import { getErrorMessage } from "../lib/format";
import { ModelSection, ThresholdsSection, WeightListSection } from "./settings/BasicConfigSections";
import { HardFilterSection } from "./settings/HardFilterSection";
import { IntegrationsSection } from "./settings/IntegrationsSection";
import { TagsSection } from "./settings/TagsSection";
import { VersionsSection } from "./settings/VersionsSection";
import { cloneConfig, parseJsonObject, validateConfigData } from "./settings/configSchema";

type SettingsSection =
  | "thresholds"
  | "weights"
  | "rubric"
  | "hard"
  | "tags"
  | "model"
  | "integrations"
  | "versions";

interface SettingsNavItem {
  key: SettingsSection;
  label: string;
  desc: string;
  icon: ReactNode;
}

const SETTINGS_NAV: SettingsNavItem[] = [
  { key: "thresholds", label: "筛选阈值", desc: "通过线与人才池", icon: <IconSliders size={16} /> },
  { key: "weights", label: "软筛权重", desc: "岗位匹配维度", icon: <IconTrend size={16} /> },
  { key: "rubric", label: "质量 Rubric", desc: "通用质量评分项", icon: <IconList size={16} /> },
  { key: "hard", label: "硬筛规则", desc: "规则组与条件 DSL", icon: <IconFilter size={16} /> },
  { key: "tags", label: "标签体系", desc: "画像维度与可选值", icon: <IconTag size={16} /> },
  { key: "model", label: "模型与数据源", desc: "LLM、字段映射、开关", icon: <IconSpark size={16} /> },
  { key: "integrations", label: "飞书与连接器", desc: "授权、建表、同步队列", icon: <IconPlug size={16} /> },
  { key: "versions", label: "版本与审计", desc: "草稿、发布、回滚", icon: <IconCheckCircle size={16} /> },
];

function mappingTextOf(data: ConfigData): string {
  return JSON.stringify(data.field_mapping ?? {}, null, 2);
}

function sectionForError(message: string): SettingsSection | null {
  if (message.includes("硬筛")) return "hard";
  if (message.includes("标签")) return "tags";
  if (message.includes("软筛")) return "weights";
  if (message.includes("Rubric") || message.includes("质量评分")) return "rubric";
  if (message.includes("阈值") || message.includes("人才池")) return "thresholds";
  if (message.includes("LLM") || message.includes("字段映射") || message.includes("数据源")) {
    return "model";
  }
  return null;
}

export function SettingsPage() {
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [draft, setDraft] = useState<ConfigData | null>(null);
  const [mappingText, setMappingText] = useState("");
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [active, setActive] = useState<SettingsSection>("thresholds");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "publish" | null>(null);
  const { setDirty } = useDirtyContext();
  const scopeRef = usePageAnimations();

  const applyConfig = useCallback((next: ConfigResponse) => {
    const source = next.draft?.data ?? next.published.data;
    const cloned = cloneConfig(source);
    setConfig(next);
    setDraft(cloned);
    setMappingText(mappingTextOf(cloned));
    setMappingError(null);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      applyConfig(await getConfig());
    } catch (cause) {
      setLoadError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  useEffect(() => {
    void load();
  }, [load]);

  const baseline = config?.draft?.data ?? config?.published?.data ?? null;
  const baselineMappingText = baseline ? mappingTextOf(baseline) : "";

  const dirty = useMemo(() => {
    if (!draft || !baseline) return false;
    return JSON.stringify(draft) !== JSON.stringify(baseline) || mappingText !== baselineMappingText;
  }, [draft, baseline, mappingText, baselineMappingText]);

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

  function handleMappingChange(text: string) {
    setMappingText(text);
    try {
      parseJsonObject(text, "字段映射");
      setMappingError(null);
    } catch (cause) {
      setMappingError(getErrorMessage(cause));
    }
  }

  function buildEditableConfig(): { data: ConfigData | null; error: string | null } {
    if (!draft) return { data: null, error: "配置尚未加载" };
    if (mappingError) return { data: null, error: mappingError };
    try {
      const mapping = parseJsonObject(mappingText, "字段映射");
      const data = {
        ...draft,
        field_mapping: mapping as ConfigData["field_mapping"],
      };
      const error = validateConfigData(data);
      return { data: error ? null : data, error };
    } catch (cause) {
      return { data: null, error: getErrorMessage(cause) };
    }
  }

  async function saveDraftAndMaybePublish(publish: boolean) {
    const { data, error } = buildEditableConfig();
    if (error || !data) {
      const section = error ? sectionForError(error) : null;
      if (section) setActive(section);
      toast.error(error ?? "配置校验失败");
      return;
    }
    setBusy(publish ? "publish" : "save");
    try {
      const noteText = note.trim() || (publish && config?.draft ? config.draft.note : "");
      await saveConfigDraft(data, noteText);
      if (publish) {
        await publishConfig(noteText);
        toast.success("配置已保存并发布，新的筛选任务将使用该版本");
      } else {
        toast.success("配置草稿已保存");
      }
      setNote("");
      applyConfig(await getConfig());
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  function handleDiscard() {
    if (config) {
      applyConfig(config);
      toast.info("已放弃未保存的修改");
    }
  }

  async function handleRollback(versionId: number) {
    await rollbackConfig(versionId);
    applyConfig(await getConfig());
  }

  function handleLoadVersion(version: ConfigVersion) {
    const cloned = cloneConfig(version.data);
    setDraft(cloned);
    setMappingText(mappingTextOf(cloned));
    setMappingError(null);
  }

  function renderSection() {
    if (!config || !draft) return null;
    switch (active) {
      case "thresholds":
        return <ThresholdsSection value={draft} onChange={setDraft} />;
      case "weights":
        return (
          <WeightListSection
            title="软筛权重"
            description="按维度对候选人-岗位匹配度打 1-5 分，后端按权重计算 0-100 的匹配分；总权重无需等于 100。"
            items={draft.soft_weights}
            itemLabel="维度"
            onChange={(items) => setDraft({ ...draft, soft_weights: items })}
          />
        );
      case "rubric":
        return (
          <WeightListSection
            title="质量评分 Rubric"
            description="与具体岗位无关的候选人综合质量维度，用于人才池判断与横向比较。"
            items={draft.quality_rubric}
            itemLabel="评分项"
            onChange={(items) => setDraft({ ...draft, quality_rubric: items })}
          />
        );
      case "hard":
        return <HardFilterSection value={draft} onChange={setDraft} />;
      case "tags":
        return <TagsSection value={draft} onChange={setDraft} />;
      case "model":
        return (
          <ModelSection
            value={draft}
            onChange={setDraft}
            apiKeyConfigured={config.llm.api_key_configured}
            mappingText={mappingText}
            mappingError={mappingError}
            onMappingChange={handleMappingChange}
          />
        );
      case "integrations":
        return <IntegrationsSection />;
      case "versions":
        return (
          <VersionsSection
            config={config}
            onRollback={handleRollback}
            onLoadVersion={handleLoadVersion}
          />
        );
      default:
        return null;
    }
  }

  return (
    <div className="settings-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">SETTINGS</div>
          <h1 className="page-title">设置</h1>
          <p className="page-desc">
            硬筛规则、软筛权重、质量 Rubric、标签体系、模型与飞书连接器均由后端版本化管理；发布后新的筛选任务立即生效。
          </p>
        </div>
        {config && (
          <div className="heading-badges settings-badges">
            <Tag size="md" tone="green">
              已发布 v{config.published.version}
            </Tag>
            {config.draft && (
              <Tag size="md" tone="blue">
                草稿 v{config.draft.version}
              </Tag>
            )}
            <Tag size="md" tone={dirty ? "orange" : "neutral"}>
              {dirty ? "有未保存修改" : "编辑区已同步"}
            </Tag>
          </div>
        )}
      </div>

      {loading && !config && <div className="state-panel">正在加载后端配置…</div>}
      {loadError && !config && (
        <div className="state-panel error">
          <span>无法加载配置：{loadError}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      {config && draft && (
        <>
          <div className="settings-layout" data-reveal>
            <nav className="settings-nav" aria-label="设置分类">
              <div className="settings-nav-label">配置</div>
              {SETTINGS_NAV.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`settings-nav-item${active === item.key ? " active" : ""}`}
                  onClick={() => setActive(item.key)}
                >
                  <span className="settings-nav-icon">{item.icon}</span>
                  <span className="settings-nav-copy">
                    <span className="settings-nav-title">{item.label}</span>
                    <span className="settings-nav-desc">{item.desc}</span>
                  </span>
                </button>
              ))}
            </nav>

            <div className="settings-content">
              <div className="settings-pane" key={active}>
                {renderSection()}
              </div>
            </div>
          </div>

          <div className="settings-save-bar">
            <div className="save-bar-status">
              <span className={`status-dot${dirty ? " dirty" : ""}`} />
              <span>
                {dirty
                  ? `相对 v${config.draft?.version ?? config.published.version} 有未保存修改`
                  : config.draft
                    ? `草稿 v${config.draft.version} 已保存，尚未发布`
                    : `当前与已发布 v${config.published.version} 一致`}
              </span>
              <TextField
                className="save-bar-note"
                value={note}
                onChange={setNote}
                placeholder="版本说明（可选）"
                aria-label="版本说明"
              />
            </div>
            <div className="save-bar-actions">
              <Button variant="ghost" size="lg" disabled={!dirty || busy !== null} onClick={handleDiscard}>
                放弃修改
              </Button>
              <Button
                variant="secondary"
                size="lg"
                icon={<IconSave size={15} />}
                loading={busy === "save"}
                disabled={busy !== null || !dirty}
                onClick={() => void saveDraftAndMaybePublish(false)}
              >
                保存草稿
              </Button>
              <Button
                variant="primary"
                size="lg"
                icon={<IconCheckCircle size={15} />}
                loading={busy === "publish"}
                disabled={busy !== null}
                onClick={() => void saveDraftAndMaybePublish(true)}
              >
                保存并发布
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
