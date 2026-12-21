import { Button, NumberField, Switch, TextField, Tag } from "../../ui";
import type { ConfigData, WeightItem } from "../../lib/api";
import { IconPlus, IconX } from "../../components/Icons";

interface ThresholdsSectionProps {
  value: ConfigData;
  onChange: (next: ConfigData) => void;
}

export function ThresholdsSection({ value, onChange }: ThresholdsSectionProps) {
  function patch(partial: Partial<ConfigData>) {
    onChange({ ...value, ...partial });
  }

  function patchTalentPool(partial: Partial<ConfigData["talent_pool"]>) {
    onChange({ ...value, talent_pool: { ...value.talent_pool, ...partial } });
  }

  return (
    <section className="form-section">
      <div className="form-section-head">
        <h3>筛选阈值</h3>
        <p>决定 AI 建议通过、进入人才池或淘汰的分数线。所有分数均为 0-100。</p>
      </div>
      <div className="form-grid">
        <div className="form-field">
          <div className="form-label-row">
            <span className="form-label">匹配通过阈值 match_threshold</span>
            <span className="form-hint">岗位匹配分达到该值即建议通过</span>
          </div>
          <div className="form-control">
            <NumberField
              min={0}
              max={100}
              step={1}
              value={value.match_threshold}
              onChange={(next) => patch({ match_threshold: next })}
              ariaLabel="匹配通过阈值"
            />
          </div>
        </div>
        <div className="form-field">
          <div className="form-label-row">
            <span className="form-label">质量阈值 quality_threshold</span>
            <span className="form-hint">与岗位无关的综合质量参考线</span>
          </div>
          <div className="form-control">
            <NumberField
              min={0}
              max={100}
              step={1}
              value={value.quality_threshold}
              onChange={(next) => patch({ quality_threshold: next })}
              ariaLabel="质量阈值"
            />
          </div>
        </div>
        <div className="form-field">
          <div className="form-label-row">
            <span className="form-label">人才池最低质量分</span>
            <span className="form-hint">质量达标但岗位匹配不足时进入人才池</span>
          </div>
          <div className="form-control">
            <NumberField
              min={0}
              max={100}
              step={1}
              value={value.talent_pool.min_quality}
              onChange={(next) => patchTalentPool({ min_quality: next })}
              ariaLabel="人才池最低质量分"
            />
          </div>
        </div>
        <div className="form-field">
          <div className="form-label-row">
            <span className="form-label">人才池最高匹配分</span>
            <span className="form-hint">匹配分低于该值才进入人才池</span>
          </div>
          <div className="form-control">
            <NumberField
              min={0}
              max={100}
              step={1}
              value={value.talent_pool.max_match}
              onChange={(next) => patchTalentPool({ max_match: next })}
              ariaLabel="人才池最高匹配分"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

interface WeightSectionProps {
  title: string;
  description: string;
  items: WeightItem[];
  itemLabel: string;
  onChange: (items: WeightItem[]) => void;
}

export function WeightListSection({
  title,
  description,
  items,
  itemLabel,
  onChange,
}: WeightSectionProps) {
  const total = items.reduce((sum, item) => sum + (Number(item.weight) || 0), 0);

  function updateItem(index: number, partial: Partial<WeightItem>) {
    onChange(items.map((item, current) => (current === index ? { ...item, ...partial } : item)));
  }

  function removeItem(index: number) {
    onChange(items.filter((_, current) => current !== index));
  }

  function addItem() {
    const suffix = items.length + 1;
    let key = `custom_${suffix}`;
    const existing = new Set(items.map((item) => item.key));
    while (existing.has(key)) key = `${key}_x`;
    onChange([...items, { key, label: `新${itemLabel}`, weight: 10 }]);
  }

  return (
    <section className="form-section">
      <div className="form-section-head">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <div className="config-card">
        <div className="config-card-head">
          <span className="muted-text">共 {items.length} 项</span>
          <Tag tone="neutral">总权重 {total}</Tag>
        </div>
        <div className="weight-list">
          {items.map((item, index) => (
            <div className="weight-row" key={`${item.key}-${index}`}>
              <TextField
                value={item.key}
                onChange={(next) => updateItem(index, { key: next })}
                placeholder="key，例如 work_experience"
                aria-label={`${itemLabel} key`}
              />
              <TextField
                value={item.label ?? ""}
                onChange={(next) => updateItem(index, { label: next })}
                placeholder="展示名称"
                aria-label={`${itemLabel} 名称`}
              />
              <NumberField
                value={item.weight}
                min={1}
                max={100}
                onChange={(next) => updateItem(index, { weight: next })}
                ariaLabel={`${itemLabel} 权重`}
              />
              <Button
                variant="ghost"
                size="sm"
                icon={<IconX size={13} />}
                disabled={items.length <= 1}
                aria-label={`删除${itemLabel}`}
                onClick={() => removeItem(index)}
              />
            </div>
          ))}
        </div>
        <div className="config-card-foot">
          <Button variant="secondary" size="sm" icon={<IconPlus size={13} />} onClick={addItem}>
            添加{itemLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}

interface ModelSectionProps {
  value: ConfigData;
  onChange: (next: ConfigData) => void;
  apiKeyConfigured: boolean;
  mappingText: string;
  mappingError: string | null;
  onMappingChange: (text: string) => void;
}

const DATA_SOURCE_LABELS: Array<{ key: string; label: string; hint: string }> = [
  { key: "upload", label: "本地简历导入", hint: "控制上传文件与粘贴文本解析" },
  { key: "feishu", label: "飞书同步", hint: "审核通过后写入飞书多维表格" },
  { key: "moka", label: "Moka（预留）", hint: "企业开放平台授权后接入" },
  { key: "beisen", label: "北森（预留）", hint: "企业开放平台授权后接入" },
  { key: "talent_pool", label: "外部人才库（预留）", hint: "公司人才库接口预留" },
];

export function ModelSection({
  value,
  onChange,
  apiKeyConfigured,
  mappingText,
  mappingError,
  onMappingChange,
}: ModelSectionProps) {
  function patchLlm(partial: Partial<ConfigData["llm"]>) {
    onChange({ ...value, llm: { ...value.llm, ...partial } });
  }

  function toggleSource(key: string, enabled: boolean) {
    onChange({
      ...value,
      data_sources: { ...value.data_sources, [key]: enabled },
    });
  }

  return (
    <>
      <section className="form-section">
        <div className="form-section-head">
          <h3>大模型配置</h3>
          <p>所有抽取、匹配、质量评估与追问生成共用此 OpenAI 兼容接口。</p>
        </div>
        <div className="form-grid">
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">Provider</span>
              <span className="form-hint">例如 zhipu / openai / deepseek</span>
            </div>
            <div className="form-control">
              <TextField
                value={value.llm.provider}
                onChange={(next) => patchLlm({ provider: next })}
                aria-label="LLM Provider"
              />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">模型 Model</span>
            </div>
            <div className="form-control">
              <TextField
                value={value.llm.model}
                onChange={(next) => patchLlm({ model: next })}
                aria-label="LLM 模型"
              />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">Base URL</span>
              <span className="form-hint">OpenAI 兼容接口地址</span>
            </div>
            <div className="form-control">
              <TextField
                value={value.llm.base_url}
                onChange={(next) => patchLlm({ base_url: next })}
                aria-label="LLM Base URL"
              />
            </div>
          </div>
          <div className="form-field">
            <div className="form-label-row">
              <span className="form-label">API Key</span>
              <span className="form-hint">仅从后端 .env 读取，不进入前端与数据库</span>
            </div>
            <div className="form-control">
              <Tag tone={apiKeyConfigured ? "green" : "orange"} size="md">
                {apiKeyConfigured ? "已配置" : "未配置，需在 .env 设置"}
              </Tag>
            </div>
          </div>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <h3>数据源开关</h3>
          <p>关闭后对应入口与同步功能会被后端拒绝或被前端禁用。</p>
        </div>
        <div className="config-card">
          <div className="source-list">
            {DATA_SOURCE_LABELS.map((source) => (
              <div className="source-row" key={source.key}>
                <div>
                  <div className="form-label">{source.label}</div>
                  <div className="form-hint">{source.hint}</div>
                </div>
                <Switch
                  checked={Boolean(value.data_sources[source.key])}
                  onChange={(checked) => toggleSource(source.key, checked)}
                  label={source.label}
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <h3>飞书字段映射</h3>
          <p>
            配置系统字段到飞书多维表格列名的映射（field_mapping）。JSON 顶层是连接器名称。
          </p>
        </div>
        <div className={`config-card field-mapping-card${mappingError ? " has-error" : ""}`}>
          <textarea
            className="ui-textarea code-textarea"
            rows={12}
            value={mappingText}
            onChange={(event) => onMappingChange(event.target.value)}
            aria-label="字段映射 JSON"
          />
          {mappingError && <div className="field-error inline-error">{mappingError}</div>}
        </div>
      </section>
    </>
  );
}
