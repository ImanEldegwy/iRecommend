/**
 * Lamma's mark: three neighbors gathered around a heart, on a warm sunset tile.
 * `id` keeps gradient ids unique when the logo shows more than once on a page.
 */
export function LogoMark({ size = 36, id = "lm", className = "" }: { size?: number; id?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5a7a" />
          <stop offset=".55" stopColor="#ff7a45" />
          <stop offset="1" stopColor="#ffb020" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx=".3" cy=".2" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${id}-bg)`} />
      <rect width="40" height="40" rx="12" fill={`url(#${id}-glow)`} />
      <circle cx="20" cy="21" r="12.5" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" strokeDasharray="5 3.2" />
      <circle cx="20" cy="8.5" r="3.6" fill="#fff" />
      <circle cx="9.2" cy="27.2" r="3.6" fill="#fff" />
      <circle cx="30.8" cy="27.2" r="3.6" fill="#fff" />
      <path
        d="M20 27.6c-5.6-3.6-6.8-7.6-4.6-9.6 1.6-1.4 3.6-1 4.6.6 1-1.6 3-2 4.6-.6 2.2 2 1 6-4.6 9.6z"
        fill="#fff"
      />
    </svg>
  );
}

/** Mark plus the name, in the rounded display face. */
export function Logo({ name, size = 36, id }: { name: string; size?: number; id?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} id={id} />
      <span className="font-brand text-[1.45rem] font-extrabold leading-none tracking-tight text-foreground">{name}</span>
    </span>
  );
}
