import { MultiSelector } from "@astryxdesign/core/MultiSelector";
import { Selector } from "@astryxdesign/core/Selector";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SelectProps {
  options: SelectOption[];
  value: string | string[];
  onChange: (value: string | string[]) => void;
  placeholder?: string;
  multiple?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function Select({
  options,
  value,
  onChange,
  placeholder = "请选择",
  multiple = false,
  className = "",
  ariaLabel,
}: SelectProps) {
  const containerClass = ["ui-select", className].filter(Boolean).join(" ");
  const label = ariaLabel ?? placeholder;

  if (multiple) {
    const selected = Array.isArray(value) ? value : value ? [value] : [];
    return (
      <MultiSelector
        label={label}
        isLabelHidden
        options={options.map((option) => ({ value: option.value, label: option.label }))}
        value={selected}
        onChange={(next) => onChange(next)}
        placeholder={placeholder}
        triggerDisplay="labels"
        containerClassName={containerClass}
      />
    );
  }

  const single = typeof value === "string" && value ? value : undefined;
  return (
    <Selector
      label={label}
      isLabelHidden
      options={options.map((option) => ({
        value: option.value,
        label: option.label,
        description: option.hint,
      }))}
      value={single}
      hasClear={false}
      onChange={(next) => onChange(next ?? "")}
      placeholder={placeholder}
      containerClassName={containerClass}
    />
  );
}
