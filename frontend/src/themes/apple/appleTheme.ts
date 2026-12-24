import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

export const appleTheme = defineTheme({
  name: "apple",
  extends: neutralTheme,
  tokens: {
    "--color-accent": "#0071e3",
    "--color-accent-muted": "rgba(0, 113, 227, 0.1)",
    "--color-on-accent": "#ffffff",
    "--color-background-body": "#f5f5f7",
    "--color-background-surface": "#ffffff",
    "--color-background-card": "#ffffff",
    "--color-background-popover": "#ffffff",
    "--color-background-muted": "#f2f2f4",
    "--color-text-primary": "#1d1d1f",
    "--color-text-secondary": "#515154",
    "--color-text-disabled": "#86868b",
    "--color-text-accent": "#0071e3",
    "--color-border": "#e5e5ea",
    "--color-border-emphasized": "#d2d2d7",
    "--color-border-control": "#d2d2d7",
    "--color-info": "#0071e3",
    "--color-success": "#34c759",
    "--color-error": "#ff3b30",
    "--color-warning": "#ff9500",
    "--radius-inner": "6px",
    "--radius-element": "8px",
    "--radius-container": "12px",
    "--radius-page": "16px",
    "--size-element-sm": "28px",
    "--size-element-md": "34px",
    "--size-element-lg": "38px",
    "--font-family-body":
      '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    "--font-family-heading":
      '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", sans-serif',
  },
  typography: {
    scale: { base: 13, ratio: 1.2 },
    body: {
      family: "-apple-system",
      fallbacks: 'BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    },
    heading: {
      family: "-apple-system",
      fallbacks: 'BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", sans-serif',
    },
  },
});

export const colorModes = ["light"] as const;
