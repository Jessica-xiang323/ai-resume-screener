import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "./resolver";
import { Input, Select, Switch, Tag } from "@douyinfe/semi-ui";
import { Field, FormSection } from "./fields";
import { integrationsSchema, type IntegrationValues } from "./schema";

interface IntegrationsFormProps {
  values: IntegrationValues;
  onChange: (values: IntegrationValues) => void;
}

const CONNECTORS = [
  {
    name: "飞书多维表格",
    description: "通过官方应用授权后，将审核通过的候选人同步到多维表格。",
    status: "占位配置",
    color: "blue" as const,
    icon: "/icons/connectors/feishu.ico",
  },
  {
    name: "Moka",
    description: "企业招聘系统对接位，后续通过开放平台授权接入。",
    status: "未接入",
    color: "grey" as const,
    icon: "/icons/connectors/moka.ico",
  },
  {
    name: "北森",
    description: "企业招聘系统对接位，后续通过开放平台授权接入。",
    status: "未接入",
    color: "grey" as const,
    icon: "/icons/connectors/beisen.ico",
  },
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
          <Controller
            name="feishuEnabled"
            control={control}
            render={({ field }) => (
              <div className="switch-row">
                <Switch checked={field.value} onChange={field.onChange} />
                <span>{field.value ? "已开启（占位）" : "已关闭"}</span>
              </div>
            )}
          />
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
              <Input value={field.value} onChange={field.onChange} style={{ width: "100%" }} />
            )}
          />
        </Field>

        <Field label="同步方式" error={errors.syncMode?.message}>
          <Controller
            name="syncMode"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onChange={(value) => field.onChange(String(value))}
                style={{ width: "100%" }}
              >
                <Select.Option value="auto">审核通过后自动同步</Select.Option>
                <Select.Option value="manual">手动点击同步</Select.Option>
              </Select>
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
              <Tag size="small" color={connector.color}>
                {connector.status}
              </Tag>
            </div>
            <p>{connector.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
