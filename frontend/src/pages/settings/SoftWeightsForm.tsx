import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "./resolver";
import { InputNumber, Tag } from "@douyinfe/semi-ui";
import { Field, FormSection } from "./fields";
import { softWeightsSchema, type SoftWeightsValues } from "./schema";

interface SoftWeightsFormProps {
  values: SoftWeightsValues;
  onChange: (values: SoftWeightsValues) => void;
}

interface WeightField {
  name: "workExperience" | "projectExperience" | "skillMatch" | "industryRelevance";
  label: string;
  hint: string;
}

const WEIGHT_FIELDS: WeightField[] = [
  { name: "workExperience", label: "工作经历权重", hint: "实习与正式工作经历的契合度" },
  { name: "projectExperience", label: "项目经验权重", hint: "项目深度与成果证据" },
  { name: "skillMatch", label: "技能匹配权重", hint: "岗位所需核心技能覆盖度" },
  { name: "industryRelevance", label: "行业相关性权重", hint: "行业与业务背景接近程度" },
];

function toNumber(value: number | string): number {
  return typeof value === "number" ? value : Number(value) || 0;
}

export function SoftWeightsForm({ values, onChange }: SoftWeightsFormProps) {
  const {
    control,
    watch,
    formState: { errors },
  } = useForm<SoftWeightsValues>({
    defaultValues: values,
    resolver: zodResolver(softWeightsSchema),
    mode: "onChange",
  });

  useEffect(() => {
    const subscription = watch((formValues) => {
      onChange(formValues as SoftWeightsValues);
    });
    return () => subscription.unsubscribe();
  }, [watch, onChange]);

  const total =
    values.workExperience +
    values.projectExperience +
    values.skillMatch +
    values.industryRelevance;

  return (
    <FormSection
      title="软筛维度权重"
      description="每个维度由模型按 1-5 分评分并附原文证据，最终匹配分由代码按权重计算为 0-100。"
    >
      {WEIGHT_FIELDS.map((item) => (
        <Field
          key={item.name}
          label={item.label}
          hint={item.hint}
          error={errors[item.name]?.message}
        >
          <Controller
            name={item.name}
            control={control}
            render={({ field }) => (
              <InputNumber
                value={field.value}
                min={1}
                max={100}
                precision={0}
                style={{ width: "100%" }}
                onChange={(value) => field.onChange(toNumber(value))}
              />
            )}
          />
        </Field>
      ))}

      <Field
        label="岗位通过阈值"
        hint="匹配分达到该阈值视为通过初筛（0-100）"
        error={errors.matchThreshold?.message}
      >
        <Controller
          name="matchThreshold"
          control={control}
          render={({ field }) => (
            <InputNumber
              value={field.value}
              min={0}
              max={100}
              precision={0}
              style={{ width: "100%" }}
              onChange={(value) => field.onChange(toNumber(value))}
            />
          )}
        />
      </Field>

      <Field label="权重合计" hint="四项权重之和">
        <Tag size="large" color={total === 100 ? "green" : "orange"}>
          {total}%
        </Tag>
      </Field>
    </FormSection>
  );
}
