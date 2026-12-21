import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "./resolver";
import { Input, Select, Tag } from "@douyinfe/semi-ui";
import { Field, FormSection } from "./fields";
import { tagSchemaSchema, type TagSchemaValues } from "./schema";

interface TagSchemaFormProps {
  values: TagSchemaValues;
  onChange: (values: TagSchemaValues) => void;
}

const ROLE_OPTIONS = ["开发", "算法", "售前", "产品", "AI 产品", "测试", "运维"];
const SENIORITY_OPTIONS = ["实习", "校招", "初级", "中级", "高级"];
const TAG_COLORS = ["blue", "cyan", "orange", "green", "violet", "grey"] as const;

export function TagSchemaForm({ values, onChange }: TagSchemaFormProps) {
  const {
    control,
    watch,
    formState: { errors },
  } = useForm<TagSchemaValues>({
    defaultValues: values,
    resolver: zodResolver(tagSchemaSchema),
    mode: "onChange",
  });

  useEffect(() => {
    const subscription = watch((formValues) => {
      onChange(formValues as TagSchemaValues);
    });
    return () => subscription.unsubscribe();
  }, [watch, onChange]);

  const customList = useMemo(
    () =>
      values.customTags
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean),
    [values.customTags],
  );

  return (
    <FormSection
      title="画像标签体系"
      description="画像标签与岗位无关，用于描述候选人的长期方向与能力标签；模型只能从启用的标签中选择。"
    >
      <Field
        label="岗位方向"
        hint="多选，至少选择一项"
        error={errors.roleDirections?.message}
      >
        <Controller
          name="roleDirections"
          control={control}
          render={({ field }) => (
            <Select
              multiple
              value={field.value}
              onChange={(value) =>
                field.onChange(Array.isArray(value) ? value : [String(value)])
              }
              placeholder="选择岗位方向"
              style={{ width: "100%" }}
            >
              {ROLE_OPTIONS.map((option) => (
                <Select.Option key={option} value={option}>
                  {option}
                </Select.Option>
              ))}
            </Select>
          )}
        />
      </Field>

      <Field
        label="资历层级"
        hint="多选，至少选择一项"
        error={errors.seniorityLevels?.message}
      >
        <Controller
          name="seniorityLevels"
          control={control}
          render={({ field }) => (
            <Select
              multiple
              value={field.value}
              onChange={(value) =>
                field.onChange(Array.isArray(value) ? value : [String(value)])
              }
              placeholder="选择资历层级"
              style={{ width: "100%" }}
            >
              {SENIORITY_OPTIONS.map((option) => (
                <Select.Option key={option} value={option}>
                  {option}
                </Select.Option>
              ))}
            </Select>
          )}
        />
      </Field>

      <Field
        label="自定义标签"
        hint="使用逗号分隔，例如：大模型, Prompt 调优, RAG"
        error={errors.customTags?.message}
      >
        <Controller
          name="customTags"
          control={control}
          render={({ field }) => (
            <Input
              value={field.value}
              onChange={field.onChange}
              placeholder="大模型, Prompt 调优, RAG"
              style={{ width: "100%" }}
            />
          )}
        />
      </Field>

      <Field label="当前标签预览">
        <div className="tag-preview">
          {[...values.roleDirections, ...values.seniorityLevels, ...customList].map(
            (tag, index) => (
              <Tag key={`${tag}-${index}`} size="small" color={TAG_COLORS[index % TAG_COLORS.length]}>
                {tag}
              </Tag>
            ),
          )}
        </div>
      </Field>
    </FormSection>
  );
}
