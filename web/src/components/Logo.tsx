export function Logo({ size = 34 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="13" fill="#0a0a0a" />
        <g stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round">
          <line x1="10" y1="24" x2="14.5" y2="24" opacity="0.4" />
          <line x1="18.5" y1="17" x2="18.5" y2="31" />
          <line x1="24.5" y1="10.5" x2="24.5" y2="37.5" />
          <line x1="30.5" y1="15.5" x2="30.5" y2="32.5" />
          <line x1="36.5" y1="21" x2="36.5" y2="27" opacity="0.7" />
        </g>
      </svg>
      <span className="text-[1.3rem] leading-none font-semibold tracking-tight text-cream">Voxa</span>
    </div>
  );
}
