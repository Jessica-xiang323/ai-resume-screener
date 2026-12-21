interface NumberFieldProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled,
  id,
  ariaLabel,
  className = "",
}: NumberFieldProps) {
  return (
    <input
      id={id}
      name={ariaLabel ?? id ?? "number-field"}
      type="number"
      className={`ui-number-input${className ? ` ${className}` : ""}`}
      value={Number.isFinite(value) ? value : 0}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      aria-label={ariaLabel}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const raw = event.target.value;
        onChange(raw === "" ? 0 : Number(raw));
      }}
    />
  );
}
