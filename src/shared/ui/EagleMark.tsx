export function EagleMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M4 7.5H23.5L18.8 12.2H9.2L4 7.5Z" fill="var(--ink-strong)" />
      <path d="M7.5 14.2H20.5L16.4 18.6H7.5V14.2Z" fill="var(--accent-primary)" />
      <path d="M7.5 20.6H13.6L11 23.5H7.5V20.6Z" fill="var(--ink-primary)" />
    </svg>
  );
}
