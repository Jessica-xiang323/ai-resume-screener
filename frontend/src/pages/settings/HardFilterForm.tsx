import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { NumberField, Switch } from "../../ui";
import { Field, FormSection } from "./fields";
import { zodResolver } from "./resolver";
import { hardFilterSchema, type HardFilterValues } from "./schema";

interface HardFilterFormProps {
  values: HardFilterValues;
  onChange: (values: HardFilterValues) => void;
}

export function HardFilterForm({ values, onChange }: HardFilterFormProps) {
  const {
    control,
    watch,
    formState: { errors },
  } = useForm<HardFilterValues>({
    defaultValues: values,
    resolver: zodResolver(hardFilterSchema),
    mode: "onChange",
  });

  useEffect(() => {
    const subscription = watch((formValues) => {
      onChange(formValues as HardFilterValues);
    });
    return () => subscription.unsubscribe();
  }, [watch, onChange]);

  return (
    <FormSection
      title="硬性过滤条件"
      description="不满足硬性条件的候选人会被快速排除；字段缺失时标记为待人工确认。"
    >
      <Field
        label="学历阈值"
        hint="本科=4，硕士=7，博士=10；必须为正整数"
        error={errors.educationThreshold?.message}
      >
        <Controller
          name="educationThreshold"
          control={control}
          render={({ field }) => (
            <NumberField
              value={field.value}
              min={1}
              max={10}
              ariaLabel="学历阈值"
              onChange={field.onChange}
            />
          )}
        />
      </Field>

      <Field label="年龄上限" hint="候选人的年龄上限（18-65 岁）" error={errors.maxAge?.message}>
        <Controller
          name="maxAge"
          control={control}
          render={({ field }) => (
            <NumberField
              value={field.value}
              min={18}
              max={65}
              ariaLabel="年龄上限"
              onChange={field.onChange}
            />
          )}
        />
      </Field>

      <Field
        label="最低工作年限"
        hint="0 表示接受应届生 / 实习生"
        error={errors.minWorkYears?.message}
      >
        <Controller
          name="minWorkYears"
          control={control}
          render={({ field }) => (
            <NumberField
              value={field.value}
              min={0}
              max={40}
              ariaLabel="最低工作年限"
              onChange={field.onChange}
            />
          )}
        />
      </Field>

      <Field label="附加硬性开关">
        <div className="switch-stack">
          <div className="switch-row">
            <span>仅保留本科及以上学历候选人</span>
            <Controller
              name="requireBachelor"
              control={control}
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onChange={field.onChange}
                  label="仅保留本科及以上学历候选人"
                />
              )}
            />
          </div>
          <div className="switch-row">
            <span>接受海外学历背景</span>
            <Controller
              name="acceptOverseas"
              control={control}
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onChange={field.onChange}
                  label="接受海外学历背景"
                />
              )}
            />
          </div>
        </div>
      </Field>
    </FormSection>
  );
}
