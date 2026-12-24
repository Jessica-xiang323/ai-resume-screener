import { SegmentedControl as AstryxSegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
}: SegmentedControlProps<T>) {
  return (
    <div className={`ui-segmented${className ? ` ${className}` : ""}`}>
      <AstryxSegmentedControl
        label={ariaLabel ?? "切换"}
        value={value}
        onChange={(next) => onChange(next as T)}
      >
        {options.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value} label={option.label} />
        ))}
      </AstryxSegmentedControl>
    </div>
  );
}
