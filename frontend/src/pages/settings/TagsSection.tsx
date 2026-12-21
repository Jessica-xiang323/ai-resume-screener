import { Button, Tag, TextField } from "../../ui";
import type { ConfigData, TagDimension, TagValue } from "../../lib/api";
import { IconPlus, IconX } from "../../components/Icons";

interface TagsSectionProps {
  value: ConfigData;
  onChange: (next: ConfigData) => void;
}

export function TagsSection({ value, onChange }: TagsSectionProps) {
  const dimensions = value.tags.dimensions;

  function setDimensions(next: TagDimension[]) {
    onChange({ ...value, tags: { ...value.tags, dimensions: next } });
  }

  function updateDimension(index: number, partial: Partial<TagDimension>) {
    setDimensions(
      dimensions.map((dimension, current) =>
        current === index ? { ...dimension, ...partial } : dimension,
      ),
    );
  }

  function updateValue(dimensionIndex: number, valueIndex: number, partial: Partial<TagValue>) {
    const dimension = dimensions[dimensionIndex];
    updateDimension(dimensionIndex, {
      values: dimension.values.map((item, current) =>
        current === valueIndex ? { ...item, ...partial } : item,
      ),
    });
  }

  function addValue(dimensionIndex: number) {
    const dimension = dimensions[dimensionIndex];
    updateDimension(dimensionIndex, {
      values: [...dimension.values, { value: "", description: "" }],
    });
  }

  function removeValue(dimensionIndex: number, valueIndex: number) {
    const dimension = dimensions[dimensionIndex];
    updateDimension(dimensionIndex, {
      values: dimension.values.filter((_, current) => current !== valueIndex),
    });
  }

  function addDimension() {
    let index = dimensions.length + 1;
    const keys = new Set(dimensions.map((dimension) => dimension.key));
    while (keys.has(`dimension_${index}`)) index += 1;
    setDimensions([
      ...dimensions,
      {
        key: `dimension_${index}`,
        label: "新维度",
        values: [{ value: "", description: "" }],
      },
    ]);
  }

  function removeDimension(index: number) {
    setDimensions(dimensions.filter((_, current) => current !== index));
  }

  return (
    <section className="form-section">
      <div className="form-section-head">
        <h3>标签体系</h3>
        <p>
          定义画像标签的维度与可选值；模型生成标签时只能从启用值中选择，超出 schema
          的标签会被忽略并记录原因。
        </p>
      </div>

      <div className="tag-dimension-list">
        {dimensions.map((dimension, dimensionIndex) => (
          <div className="config-card tag-dimension" key={dimensionIndex}>
            <div className="config-card-head tag-dimension-head">
              <Tag tone="purple">维度 {dimensionIndex + 1}</Tag>
              <Tag tone="neutral">{dimension.values.length} 个可选值</Tag>
              <Button
                variant="ghost"
                size="sm"
                icon={<IconX size={13} />}
                disabled={dimensions.length <= 1}
                onClick={() => removeDimension(dimensionIndex)}
              >
                删除维度
              </Button>
            </div>
            <div className="tag-dimension-fields">
              <TextField
                value={dimension.key}
                onChange={(next) => updateDimension(dimensionIndex, { key: next })}
                placeholder="维度 key，例如 role_direction"
                aria-label="维度 key"
              />
              <TextField
                value={dimension.label ?? ""}
                onChange={(next) => updateDimension(dimensionIndex, { label: next })}
                placeholder="维度名称，例如 岗位方向"
                aria-label="维度名称"
              />
            </div>
            <div className="tag-value-list">
              <div className="tag-value-header">
                <span>标签值 value</span>
                <span>说明 description（可选）</span>
                <span />
              </div>
              {dimension.values.map((item, valueIndex) => (
                <div className="tag-value-row" key={valueIndex}>
                  <TextField
                    value={item.value}
                    onChange={(next) => updateValue(dimensionIndex, valueIndex, { value: next })}
                    placeholder="标签值"
                    aria-label="标签值"
                  />
                  <TextField
                    value={item.description ?? ""}
                    onChange={(next) =>
                      updateValue(dimensionIndex, valueIndex, { description: next })
                    }
                    placeholder="给模型与 HR 的判定说明"
                    aria-label="标签说明"
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<IconX size={13} />}
                    aria-label="删除标签值"
                    onClick={() => removeValue(dimensionIndex, valueIndex)}
                  />
                </div>
              ))}
            </div>
            <div className="config-card-foot">
              <Button
                variant="secondary"
                size="sm"
                icon={<IconPlus size={13} />}
                onClick={() => addValue(dimensionIndex)}
              >
                添加标签值
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="config-actions-row">
        <Button variant="secondary" size="sm" icon={<IconPlus size={13} />} onClick={addDimension}>
          添加标签维度
        </Button>
      </div>
    </section>
  );
}
