import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function BaseIcon({ size = 18, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconHome(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3.8 10.7 12 4l8.2 6.7" />
      <path d="M5.6 9.4v9.1a1.5 1.5 0 0 0 1.5 1.5h9.8a1.5 1.5 0 0 0 1.5-1.5V9.4" />
      <path d="M9.7 20v-4.9a1.3 1.3 0 0 1 1.3-1.3h2a1.3 1.3 0 0 1 1.3 1.3V20" />
    </BaseIcon>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="9" cy="8.2" r="3.1" />
      <path d="M3.4 19.8c.5-3.2 2.6-5 5.6-5s5.1 1.8 5.6 5" />
      <path d="M15.5 5.7a3 3 0 0 1 0 5" />
      <path d="M17.3 14.9c1.7.7 2.8 2.3 3.1 4.9" />
    </BaseIcon>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </BaseIcon>
  );
}

export function IconSpark(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M10.8 3.8 12.4 8l4.2 1.6-4.2 1.6-1.6 4.2-1.6-4.2L5 9.6l4.2-1.6 1.6-4.2Z" />
      <path d="m18.2 14.6.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" />
    </BaseIcon>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m16.1 16.1 4.4 4.4" />
    </BaseIcon>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 5v14M5 12h14" />
    </BaseIcon>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="m4.8 12.6 4.5 4.5L19.2 6.8" />
    </BaseIcon>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="m9.2 5.5 6.5 6.5-6.5 6.5" />
    </BaseIcon>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="m5.5 9.2 6.5 6.5 6.5-6.5" />
    </BaseIcon>
  );
}

export function IconSave(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5.2 4h10.3L19 7.5V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 .2-1Z" />
      <path d="M8.2 4v5.2h7V4" />
      <path d="M8.2 20v-6.6h7.6V20" />
    </BaseIcon>
  );
}

export function IconX(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="m6.2 6.2 11.6 11.6M17.8 6.2 6.2 17.8" />
    </BaseIcon>
  );
}

export function IconImport(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3.8v11" />
      <path d="m8.1 11.2 3.9 3.9 3.9-3.9" />
      <path d="M4.5 16.5v2.2a1.8 1.8 0 0 0 1.8 1.8h11.4a1.8 1.8 0 0 0 1.8-1.8v-2.2" />
    </BaseIcon>
  );
}

export function FeishuIcon({ size = 26, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      focusable="false"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="feishu-mark" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#69A9FF" />
          <stop offset="0.55" stopColor="#3370FF" />
          <stop offset="1" stopColor="#1E4FE0" />
        </linearGradient>
        <linearGradient id="feishu-wing" x1="8" y1="7" x2="24" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCE8FF" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#feishu-mark)" />
      <path d="M7.2 10.1 24.6 7.6l-3.4 14.6-5-4.3-3.5 2.7.5-5.2 7.6-6.3-9.1 5-4.5-4Z" fill="url(#feishu-wing)" />
      <path d="M13.2 15.4 21.2 9.7l-6.5 9.4-1.5-3.7Z" fill="#C7D8FF" opacity="0.72" />
    </svg>
  );
}
