import { useRef } from "react";
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { IconX } from "../components/Icons";

interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "prefix" | "size"> {
  value: string;
  onChange: (value: string) => void;
  prefixIcon?: ReactNode;
  showClear?: boolean;
}

export function TextField({
  value,
  onChange,
  prefixIcon,
  showClear = false,
  className = "",
  placeholder,
  ...rest
}: TextFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldName =
    rest.name ??
    (typeof rest["aria-label"] === "string"
      ? rest["aria-label"]
      : typeof placeholder === "string" && placeholder
        ? placeholder
        : "text-field");

  return (
    <div className={`ui-field${className ? ` ${className}` : ""}`}>
      {prefixIcon && <span className="ui-field-icon">{prefixIcon}</span>}
      <input
        ref={inputRef}
        className="ui-input"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        {...rest}
        name={fieldName}
      />
      {showClear && value && (
        <button
          type="button"
          className="ui-field-clear"
          aria-label="清除"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <IconX size={12} />
        </button>
      )}
    </div>
  );
}

interface TextAreaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

export function TextArea({ value, onChange, className = "", ...rest }: TextAreaProps) {
  const fieldName =
    rest.name ??
    (typeof rest["aria-label"] === "string"
      ? rest["aria-label"]
      : typeof rest.placeholder === "string" && rest.placeholder
        ? rest.placeholder
        : "text-area");

  return (
    <textarea
      className={`ui-textarea${className ? ` ${className}` : ""}`}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      {...rest}
      name={fieldName}
    />
  );
}
