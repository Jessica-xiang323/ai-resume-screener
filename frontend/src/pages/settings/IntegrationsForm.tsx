import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { Select, Switch, Tag, TextField } from "../../ui";
import type { TagTone } from "../../ui";
import { Field, FormSection } from "./fields";
import { zodResolver } from "./resolver";
import { integrationsSchema, type IntegrationValues } from "./schema";

interface IntegrationsFormProps {
  values: IntegrationValues;
  onChange: (values: IntegrationValues) => void;
}

const CONNECTORS: Array<{
  name: string;
  description: string;
  status: string;
  tone: TagTone;
  icon: string;
}> = [
  {
    name: "飞书多维表格",
    description: "通过官方应用授权后，将审核通过的候选人同步到多维表格。",
    status: "占位配置",
    tone: "blue",
    icon: "/icons/connectors/feishu.ico",
  },
  {
    name: "Moka",
    description: "企业招聘系统对接位，后续通过开放平台授权接入。",
    status: "未接入",
    tone: "neutral",
    icon: "/icons/connectors/moka.ico",
  },
  {
    name: "北森",
    description: "企业招聘系统对接位，后续通过开放平台授权接入。",
    status: "未接入",
    tone: "neutral",
    icon: "/icons/connectors/beisen.ico",
  },
];

const SYNC_OPTIONS = [
  { value: "auto", label: "审核通过后自动同步", hint: "审核确认后自动写入飞书" },
  { value: "manual", label: "手动点击同步", hint: "由你在审核页手动触发" },
];

export function IntegrationsForm({ values, onChange }: IntegrationsFormProps) {
  const {
    control,
    watch,
    formState: { errors },
  } = useForm<IntegrationValues>({
    defaultValues: values,
    resolver: zodResolver(integrationsSchema),
    mode: "onChange",
  });

  useEffect(() => {
    const subscription = watch((formValues) => {
      onChange(formValues as IntegrationValues);
    });
    return () => subscription.unsubscribe();
  }, [watch, onChange]);

  return (
    <div className="integrations-layout">
      <FormSection
        title="飞书同步配置"
        description="本阶段只保存前端占位配置，不执行 OAuth 授权与任何外部请求。"
      >
        <Field label="启用飞书同步">
          <div className="switch-row">
            <span>{values.feishuEnabled ? "已开启（占位）" : "已关闭"}</span>
            <Controller
              name="feishuEnabled"
              control={control}
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onChange={field.onChange}
                  label="启用飞书同步"
                />
              )}
            />
          </div>
        </Field>

        <Field
          label="多维表格名称"
          hint="通过后将自动创建候选人同步表"
          error={errors.bitableName?.message}
        >
          <Controller
            name="bitableName"
            control={control}
            render={({ field }) => (
              <TextField
                value={field.value}
                onChange={field.onChange}
                aria-label="多维表格名称"
              />
            )}
          />
        </Field>

        <Field label="同步方式" error={errors.syncMode?.message}>
          <Controller
            name="syncMode"
            control={control}
            render={({ field }) => (
              <Select
                ariaLabel="同步方式"
                value={field.value}
                onChange={(value) => field.onChange(String(value))}
                options={SYNC_OPTIONS}
              />
            )}
          />
        </Field>
      </FormSection>

      <div className="connector-grid">
        {CONNECTORS.map((connector) => (
          <div className="connector-card" key={connector.name}>
            <div className="connector-head">
              <img
                src={`${import.meta.env.BASE_URL}${connector.icon.replace(/^\//, "")}`}
                alt=""
                className="connector-icon"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
              <strong>{connector.name}</strong>
              <Tag tone={connector.tone}>{connector.status}</Tag>
            </div>
            <p>{connector.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
