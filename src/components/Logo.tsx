export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="16" fill="#f97316" />
      <path d="M16 20h32v8H36v20h-8V28H16z" fill="#fff" />
      <circle cx="46" cy="46" r="4" fill="#0b0f19" />
    </svg>
  );
}
export function Logo({ size = 36, showText = true }: { size?: number; showText?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={size} />
      {showText && <span className="font-display text-xl font-extrabold tracking-tight">PORTit</span>}
    </div>
  );
}
