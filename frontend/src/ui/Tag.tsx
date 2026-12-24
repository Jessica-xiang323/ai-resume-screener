import type { ReactNode } from "react";
import { Token } from "@astryxdesign/core/Token";

export type TagTone =
  | "neutral"
  | "blue"
  | "green"
  | "orange"
  | "red"
  | "purple"
  | "teal"
  | "yellow";

interface TagProps {
  children: ReactNode;
  tone?: TagTone;
  size?: "sm" | "md";
  className?: string;
}

const COLOR_MAP = {
  neutral: "default",
  blue: "blue",
  green: "green",
  orange: "orange",
  red: "red",
  purple: "purple",
  teal: "teal",
  yellow: "yellow",
} as const;

export function Tag({ children, tone = "neutral", size = "sm", className = "" }: TagProps) {
  return (
    <Token
      label={typeof children === "string" || typeof children === "number" ? String(children) : ""}
      color={COLOR_MAP[tone]}
      size={size}
      className={className || undefined}
    />
  );
}
