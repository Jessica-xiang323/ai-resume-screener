import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Button as AstryxButton } from "@astryxdesign/core/Button";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  block?: boolean;
  loading?: boolean;
}

const VARIANT_MAP = {
  primary: "primary",
  secondary: "secondary",
  ghost: "ghost",
  danger: "destructive",
} as const;

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  block = false,
  loading = false,
  className = "",
  children,
  disabled,
  type = "button",
  onClick,
  id,
  name,
  form,
  value,
  style,
  ...rest
}: ButtonProps) {
  const text =
    typeof children === "string" || typeof children === "number"
      ? String(children)
      : typeof rest["aria-label"] === "string"
        ? rest["aria-label"]
        : "";
  const ariaProps = Object.fromEntries(
    Object.entries(rest).filter(([key]) => key.startsWith("aria-") || key.startsWith("data-")),
  );

  return (
    <AstryxButton
      label={text}
      variant={VARIANT_MAP[variant]}
      size={size}
      icon={icon}
      isLoading={loading}
      isDisabled={disabled}
      type={type}
      onClick={onClick}
      id={id}
      name={name}
      form={form}
      value={value}
      style={style}
      width={block ? "100%" : undefined}
      className={className || undefined}
      {...ariaProps}
    >
      {children}
    </AstryxButton>
  );
}
