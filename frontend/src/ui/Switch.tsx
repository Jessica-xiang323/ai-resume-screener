import { Switch as AstryxSwitch } from "@astryxdesign/core/Switch";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
}

export function Switch({ checked, onChange, disabled = false, label }: SwitchProps) {
  return (
    <AstryxSwitch
      label={label ?? "切换"}
      isLabelHidden={!label}
      value={checked}
      onChange={(next) => onChange(next)}
      isDisabled={disabled}
    />
  );
}
