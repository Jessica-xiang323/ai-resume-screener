import { useEffect, useRef, useState } from "react";
import { IconCheck, IconChevronDown } from "../components/Icons";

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
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
  const isSelected = (optionValue: string) => selectedValues.includes(optionValue);

  const displayText = multiple
    ? selectedValues.length > 0
      ? selectedValues
          .map((item) => options.find((option) => option.value === item)?.label ?? item)
          .join("、")
      : placeholder
    : options.find((option) => option.value === value)?.label ?? placeholder;

  function choose(optionValue: string) {
    if (multiple) {
      const next = isSelected(optionValue)
        ? selectedValues.filter((item) => item !== optionValue)
        : [...selectedValues, optionValue];
      onChange(next);
    } else {
      onChange(optionValue);
      setOpen(false);
    }
  }

  return (
    <div className={`ui-select${className ? ` ${className}` : ""}`} ref={rootRef}>
      <button
        type="button"
        className="ui-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((previous) => !previous)}
      >
        <span className={`ui-select-value${selectedValues.length === 0 ? " is-placeholder" : ""}`}>
          {displayText}
        </span>
        <span className={`ui-select-chevron${open ? " is-open" : ""}`}>
          <IconChevronDown size={13} />
        </span>
      </button>
      {open && (
        <div className="ui-select-menu" role="listbox">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={isSelected(option.value)}
              className={`ui-select-option${isSelected(option.value) ? " is-selected" : ""}`}
              onClick={() => choose(option.value)}
            >
              <span className="ui-select-option-copy">
                <span>{option.label}</span>
                {option.hint && <small>{option.hint}</small>}
              </span>
              {isSelected(option.value) && <IconCheck size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
