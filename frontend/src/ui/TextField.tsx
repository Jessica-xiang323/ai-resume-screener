import type { FocusEventHandler, KeyboardEventHandler, ReactNode } from "react";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea as AstryxTextArea } from "@astryxdesign/core/TextArea";

interface TextFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  prefixIcon?: ReactNode;
  showClear?: boolean;
  className?: string;
  type?: "text" | "password" | "email" | "search" | "tel" | "url" | "number";
  id?: string;
  name?: string;
  disabled?: boolean;
  readOnly?: boolean;
  autoComplete?: string;
  spellCheck?: boolean;
  autoFocus?: boolean;
  "aria-label"?: string;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
  onFocus?: FocusEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
}

export function TextField({
  value,
  onChange,
  label,
  placeholder,
  prefixIcon,
  showClear = false,
  className = "",
  type = "text",
  id,
  name,
  disabled,
  readOnly,
  autoComplete,
  spellCheck,
  autoFocus,
  ...rest
}: TextFieldProps) {
  const ariaLabel = rest["aria-label"];
  const fieldLabel = label ?? ariaLabel ?? placeholder ?? "输入";
  const containerClass = ["ui-field", className].filter(Boolean).join(" ");

  return (
    <TextInput
      label={fieldLabel}
      isLabelHidden={!label}
      value={value}
      onChange={(next) => onChange(next)}
      placeholder={placeholder}
      type={type === "number" ? "text" : type}
      inputMode={type === "number" ? "numeric" : undefined}
      id={id}
      htmlName={name}
      isDisabled={disabled}
      isReadOnly={readOnly}
      autoComplete={autoComplete}
      hasSpellCheck={spellCheck}
      hasAutoFocus={autoFocus}
      hasClear={showClear}
      startIcon={prefixIcon}
      containerClassName={containerClass}
      onKeyDown={rest.onKeyDown}
      onFocus={rest.onFocus}
      onBlur={rest.onBlur}
      aria-label={ariaLabel}
    />
  );
}

interface TextAreaProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  rows?: number;
  className?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  readOnly?: boolean;
  spellCheck?: boolean;
  "aria-label"?: string;
}

export function TextArea({
  value,
  onChange,
  label,
  placeholder,
  rows = 3,
  className = "",
  id,
  name,
  disabled,
  readOnly,
  spellCheck,
  ...rest
}: TextAreaProps) {
  const ariaLabel = rest["aria-label"];
  const fieldLabel = label ?? ariaLabel ?? placeholder ?? "输入";
  const containerClass = ["ui-textarea", className].filter(Boolean).join(" ");

  return (
    <AstryxTextArea
      label={fieldLabel}
      isLabelHidden={!label}
      value={value}
      onChange={(next) => onChange(next)}
      placeholder={placeholder}
      rows={rows}
      id={id}
      htmlName={name}
      isDisabled={disabled}
      isReadOnly={readOnly}
      hasSpellCheck={spellCheck}
      containerClassName={containerClass}
      aria-label={ariaLabel}
    />
  );
}
