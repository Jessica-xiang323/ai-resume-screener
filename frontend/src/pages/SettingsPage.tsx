import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button, Tag, Toast } from "@douyinfe/semi-ui";
import {
  IconFilter,
  IconPlug,
  IconSave,
  IconSliders,
  IconTag,
} from "../components/Icons";
import { useDirtyContext } from "../context/DirtyContext";
import { usePageAnimations } from "../hooks/usePageAnimations";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";
import { HardFilterForm } from "./settings/HardFilterForm";
import { IntegrationsForm } from "./settings/IntegrationsForm";
import { SoftWeightsForm } from "./settings/SoftWeightsForm";
import { TagSchemaForm } from "./settings/TagSchemaForm";
import {
  loadSettings,
  saveSettings,
  SECTION_TAB,
  settingsStateSchema,
  type HardFilterValues,
  type IntegrationValues,
  type SettingsState,
  type SettingsTab,
  type SoftWeightsValues,
  type TagSchemaValues,
} from "./settings/schema";

interface SettingsNavItem {
  key: SettingsTab;
  label: string;
  desc: string;
  icon: ReactNode;
}

const SETTINGS_NAV: SettingsNavItem[] = [
  { key: "hard", label: "硬筛规则", desc: "学历、年龄与工作年限", icon: <IconFilter size={16} /> },
  { key: "weights", label: "软筛权重", desc: "维度权重与通过阈值", icon: <IconSliders size={16} /> },
  { key: "tags", label: "标签体系", desc: "画像标签 schema", icon: <IconTag size={16} /> },
  { key: "integrations", label: "外部集成", desc: "飞书 / Moka / 北森", icon: <IconPlug size={16} /> },
];

export function SettingsPage() {
  const [saved, setSaved] = useState<SettingsState>(() => loadSettings());
  const [draft, setDraft] = useState<SettingsState>(() => loadSettings());
  const [activeTab, setActiveTab] = useState<SettingsTab>("hard");
  const [formVersion, setFormVersion] = useState(0);
  const { setDirty } = useDirtyContext();
  const scopeRef = usePageAnimations();
  const panelRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const pane = panelRef.current?.querySelector<HTMLElement>(".settings-pane");
      if (!pane || prefersReducedMotion()) return;
      gsap.fromTo(
        pane,
        { autoAlpha: 0, y: 10 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.35,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { dependencies: [activeTab, formVersion], scope: panelRef },
  );

  const dirty = useMemo(
    () => JSON.stringify(saved) !== JSON.stringify(draft),
    [saved, draft],
  );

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

  const handleHardChange = useCallback((value: HardFilterValues) => {
    setDraft((prev) => ({ ...prev, hardFilter: value }));
  }, []);

  const handleWeightsChange = useCallback((value: SoftWeightsValues) => {
    setDraft((prev) => ({ ...prev, softWeights: value }));
  }, []);

  const handleTagsChange = useCallback((value: TagSchemaValues) => {
    setDraft((prev) => ({ ...prev, tagSchema: value }));
  }, []);

  const handleIntegrationsChange = useCallback((value: IntegrationValues) => {
    setDraft((prev) => ({ ...prev, integrations: value }));
  }, []);

  function handleSave() {
    const result = settingsStateSchema.safeParse(draft);
    if (!result.success) {
      const issue = result.error.issues[0];
      const section = String(issue?.path[0] ?? "") as keyof SettingsState;
      if (section && SECTION_TAB[section]) {
        setActiveTab(SECTION_TAB[section]);
      }
      Toast.error(issue?.message ?? "请检查表单填写");
      return;
    }
    saveSettings(result.data);
    setSaved(result.data);
    setDraft(result.data);
    setDirty("settings", false);
    Toast.success("保存成功");
  }

  function handleDiscard() {
    setDraft(saved);
    setFormVersion((value) => value + 1);
    Toast.info("已撤销未保存的修改");
  }

  return (
    <div className="settings-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">SETTINGS</div>
          <h1 className="page-title">设置</h1>
          <p className="page-desc">
            调整硬筛规则、软筛权重、标签体系与外部集成占位配置。保存后写入当前浏览器的
            localStorage，不调用后端 API。
          </p>
        </div>
        <Tag size="large" color={dirty ? "orange" : "green"}>
          {dirty ? "有未保存的修改" : "已保存"}
        </Tag>
      </div>

      <div className="settings-layout" data-reveal>
        <nav className="settings-nav" aria-label="设置分类">
          <div className="settings-nav-label">设置</div>
          {SETTINGS_NAV.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`settings-nav-item${activeTab === item.key ? " active" : ""}`}
              onClick={() => setActiveTab(item.key)}
            >
              <span className="settings-nav-icon">{item.icon}</span>
              <span className="settings-nav-copy">
                <span className="settings-nav-title">{item.label}</span>
                <span className="settings-nav-desc">{item.desc}</span>
              </span>
            </button>
          ))}
        </nav>

        <div className="settings-content" ref={panelRef}>
          <div className="settings-pane" key={`${activeTab}-${formVersion}`}>
            {activeTab === "hard" && (
              <HardFilterForm values={draft.hardFilter} onChange={handleHardChange} />
            )}
            {activeTab === "weights" && (
              <SoftWeightsForm values={draft.softWeights} onChange={handleWeightsChange} />
            )}
            {activeTab === "tags" && (
              <TagSchemaForm values={draft.tagSchema} onChange={handleTagsChange} />
            )}
            {activeTab === "integrations" && (
              <IntegrationsForm
                values={draft.integrations}
                onChange={handleIntegrationsChange}
              />
            )}
          </div>
        </div>
      </div>

      <div className="settings-save-bar">
        <div className="save-bar-status">
          <span className={`status-dot ${dirty ? "dirty" : ""}`} />
          <span>{dirty ? "当前修改尚未保存" : "所有修改已保存到本地"}</span>
        </div>
        <div className="save-bar-actions">
          <Button size="large" disabled={!dirty} onClick={handleDiscard}>
            放弃修改
          </Button>
          <Button
            theme="solid"
            type="primary"
            size="large"
            icon={<IconSave size={17} />}
            disabled={!dirty}
            onClick={handleSave}
          >
            保存设置
          </Button>
        </div>
      </div>
    </div>
  );
}
