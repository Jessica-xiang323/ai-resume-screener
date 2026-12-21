import { Button, Select, Switch, TextField, Tag } from "../../ui";
import type { ConfigData, HardCondition, HardGroup } from "../../lib/api";
import { IconPlus, IconX } from "../../components/Icons";
import { LIST_OPERATORS, LOGIC_OPTIONS, NUMERIC_OPERATORS, OPERATOR_OPTIONS } from "./configSchema";

interface HardFilterSectionProps {
  value: ConfigData;
  onChange: (next: ConfigData) => void;
}

function valueText(condition: HardCondition): string {
  if (LIST_OPERATORS.has(condition.operator)) {
    return Array.isArray(condition.values) ? condition.values.map(String).join("、") : "";
  }
  if (condition.operator === "exists") return "";
  if (condition.value === null || condition.value === undefined) return "";
  return String(condition.value);
}

function createCondition(): HardCondition {
  return { field: "", operator: "in", values: [], label: "", enabled: true };
}

export function HardFilterSection({ value, onChange }: HardFilterSectionProps) {
  const groups = value.hard_filters.groups;

  function setGroups(next: HardGroup[]) {
    onChange({ ...value, hard_filters: { ...value.hard_filters, groups: next } });
  }

  function updateGroup(index: number, partial: Partial<HardGroup>) {
    setGroups(groups.map((group, current) => (current === index ? { ...group, ...partial } : group)));
  }

  function updateCondition(groupIndex: number, conditionIndex: number, partial: Partial<HardCondition>) {
    updateGroup(groupIndex, {
      conditions: groups[groupIndex].conditions.map((condition, current) =>
        current === conditionIndex ? { ...condition, ...partial } : condition,
      ),
    });
  }

  function handleOperatorChange(
    groupIndex: number,
    conditionIndex: number,
    condition: HardCondition,
    operator: string,
  ) {
    const { value: previousValue, values: _previousValues, ...rest } = condition;
    let next: HardCondition;
    if (LIST_OPERATORS.has(operator)) {
      const currentValues = Array.isArray(condition.values)
        ? condition.values
        : valueText(condition)
            .split(/[,，、]/)
            .map((item) => item.trim())
            .filter(Boolean);
      next = { ...rest, operator, values: currentValues };
    } else if (operator === "exists") {
      next = { ...rest, operator };
    } else {
      next = {
        ...rest,
        operator,
        value:
          previousValue !== undefined && previousValue !== null
            ? previousValue
            : valueText(condition),
      };
    }
    updateGroup(groupIndex, {
      conditions: groups[groupIndex].conditions.map((item, current) =>
        current === conditionIndex ? next : item,
      ),
    });
  }

  function handleValueChange(
    groupIndex: number,
    conditionIndex: number,
    condition: HardCondition,
    text: string,
  ) {
    if (LIST_OPERATORS.has(condition.operator)) {
      const values = text
        .split(/[,，、\n]/)
        .map((item) => item.trim())
        .filter(Boolean);
      updateCondition(groupIndex, conditionIndex, { values });
      return;
    }
    const trimmed = text.trim();
    const numeric = NUMERIC_OPERATORS.has(condition.operator) && trimmed !== "" && Number.isFinite(Number(trimmed));
    updateCondition(groupIndex, conditionIndex, { value: numeric ? Number(trimmed) : text });
  }

  function addCondition(groupIndex: number) {
    updateGroup(groupIndex, {
      conditions: [...groups[groupIndex].conditions, createCondition()],
    });
  }

  function removeCondition(groupIndex: number, conditionIndex: number) {
    updateGroup(groupIndex, {
      conditions: groups[groupIndex].conditions.filter((_, current) => current !== conditionIndex),
    });
  }

  function addGroup() {
    setGroups([...groups, { logic: "and", conditions: [createCondition()] }]);
  }

  function removeGroup(groupIndex: number) {
    setGroups(groups.filter((_, current) => current !== groupIndex));
  }

  return (
    <section className="form-section">
      <div className="form-section-head">
        <h3>硬筛规则</h3>
        <p>
          按规则组评估候选人档案；AND 组全部满足才通过，OR 组任一满足即通过。信息缺失的字段返回“待确认”，不会直接淘汰。
        </p>
      </div>

      <div className="rule-group-list">
        {groups.map((group, groupIndex) => (
          <div className="config-card rule-group" key={groupIndex}>
            <div className="config-card-head rule-group-head">
              <div className="rule-group-title">
                <Tag tone="blue">规则组 {groupIndex + 1}</Tag>
                <Select
                  className="rule-logic-select"
                  ariaLabel="规则组逻辑"
                  value={group.logic}
                  onChange={(next) => updateGroup(groupIndex, { logic: String(next) })}
                  options={LOGIC_OPTIONS}
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                icon={<IconX size={13} />}
                disabled={groups.length <= 1}
                onClick={() => removeGroup(groupIndex)}
              >
                删除组
              </Button>
            </div>
            <div className="rule-conditions">
              {group.conditions.map((condition, conditionIndex) => (
                <div className="rule-condition" key={conditionIndex}>
                  <div className="rule-condition-top">
                    <Switch
                      checked={condition.enabled !== false}
                      onChange={(checked) =>
                        updateCondition(groupIndex, conditionIndex, { enabled: checked })
                      }
                      label="启用条件"
                    />
                    <TextField
                      value={condition.label ?? ""}
                      onChange={(next) =>
                        updateCondition(groupIndex, conditionIndex, { label: next })
                      }
                      placeholder="条件名称，例如 学历层次"
                      aria-label="条件名称"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<IconX size={13} />}
                      aria-label="删除条件"
                      onClick={() => removeCondition(groupIndex, conditionIndex)}
                    />
                  </div>
                  <div className="rule-condition-grid">
                    <TextField
                      value={condition.field}
                      onChange={(next) =>
                        updateCondition(groupIndex, conditionIndex, { field: next })
                      }
                      placeholder="字段，例如 degree / age"
                      aria-label="硬筛字段"
                    />
                    <Select
                      ariaLabel="操作符"
                      value={condition.operator}
                      onChange={(next) =>
                        handleOperatorChange(groupIndex, conditionIndex, condition, String(next))
                      }
                      options={OPERATOR_OPTIONS}
                    />
                    <TextField
                      value={valueText(condition)}
                      onChange={(next) =>
                        handleValueChange(groupIndex, conditionIndex, condition, next)
                      }
                      disabled={condition.operator === "exists"}
                      placeholder={
                        condition.operator === "exists"
                          ? "无需填写值"
                          : LIST_OPERATORS.has(condition.operator)
                            ? "多个值用逗号或顿号分隔"
                            : "比较值"
                      }
                      aria-label="条件值"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="config-card-foot">
              <Button
                variant="secondary"
                size="sm"
                icon={<IconPlus size={13} />}
                onClick={() => addCondition(groupIndex)}
              >
                添加条件
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="config-actions-row">
        <Button variant="secondary" size="sm" icon={<IconPlus size={13} />} onClick={addGroup}>
          添加规则组
        </Button>
      </div>
    </section>
  );
}
