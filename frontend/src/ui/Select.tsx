import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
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
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const estimatedHeight = Math.min(280, options.length * 42 + 12);
      const openUp = rect.bottom + estimatedHeight + 12 > viewportHeight && rect.top > estimatedHeight;
      const width = Math.min(Math.max(rect.width, 180), viewportWidth - 16);
      setMenuStyle({
        position: "fixed",
        left: Math.min(Math.max(8, rect.left), viewportWidth - width - 8),
        top: openUp ? undefined : rect.bottom + 6,
        bottom: openUp ? viewportHeight - rect.top + 6 : undefined,
        minWidth: rect.width,
        width,
        zIndex: 1000,
      });
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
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
        ref={triggerRef}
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
      {open &&
        menuStyle &&
        createPortal(
          <div ref={menuRef} className="ui-select-menu" role="listbox" style={menuStyle}>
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
          </div>,
          document.body,
        )}
    </div>
  );
}
