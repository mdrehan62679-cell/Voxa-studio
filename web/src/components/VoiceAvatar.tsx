export function VoiceAvatar({
  name,
  hue,
  size = 44,
  className = "",
}: {
  name: string;
  hue: number;
  size?: number;
  className?: string;
}) {
  const initials = name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-[30%] ring-1 ring-white/10 ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        background: `linear-gradient(145deg, hsl(${hue} 62% 58% / 0.95) 0%, hsl(${(hue + 48) % 360} 55% 34% / 0.95) 100%)`,
        boxShadow: `inset 0 2px 6px rgba(255,255,255,0.35), inset 0 -6px 12px rgba(0,0,0,0.35), 0 6px 18px -6px hsl(${hue} 60% 40% / 0.5)`,
      }}
    >
      <span
        className="font-display font-semibold italic text-white/95"
        style={{ textShadow: "0 1px 4px rgba(0,0,0,0.45)" }}
      >
        {initials || "V"}
      </span>
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(120% 90% at 30% 15%, rgba(255,255,255,0.4), transparent 55%)" }}
      />
    </div>
  );
}
