import type { ReactNode } from "react";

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

export function Tag({ children, tone = "neutral", size = "sm", className = "" }: TagProps) {
  return (
    <span className={`ui-tag ui-tag-${tone} ui-tag-${size}${className ? ` ${className}` : ""}`}>
      {children}
    </span>
  );
}
