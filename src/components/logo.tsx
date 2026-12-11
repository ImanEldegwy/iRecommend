/**
 * El Lamma's mark, "under one roof": neighbors gathered under one roof, on teal with a gold accent.
 * `id` keeps gradient ids unique when the logo shows more than once on a page.
 */
export function LogoMark({ size = 36, id = "lm", className = "" }: { size?: number; id?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1E8C7A" />
          <stop offset="1" stopColor="#0F5E57" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill={`url(#${id}-bg)`} />
      <path d="M8 19.5 20 9.5l12 10" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="13.6" cy="24.6" r="3.1" fill="#fff" />
      <circle cx="26.4" cy="24.6" r="3.1" fill="#fff" />
      <circle cx="20" cy="21.4" r="3.4" fill="#FFC864" />
      <path d="M9.4 32.5a4.4 4.4 0 0 1 8.4 0M22.2 32.5a4.4 4.4 0 0 1 8.4 0" fill="#fff" />
      <path d="M15.3 30a4.8 4.8 0 0 1 9.4 0" fill="#FFC864" />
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
