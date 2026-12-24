interface AssistantAvatarProps {
  size?: "sm" | "md" | "lg" | "xl";
}

export function AssistantAvatar({ size = "md" }: AssistantAvatarProps) {
  return (
    <span className={`assistant-avatar assistant-avatar-${size}`} aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
    </span>
  );
}
