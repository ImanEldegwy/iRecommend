/**
 * Lamma's mark: a rounded "L" that turns toward a warm dot, someone joining the circle.
 * `id` keeps gradient ids unique when the logo shows more than once on a page.
 */
export function LogoMark({ size = 36, id = "lm", className = "" }: { size?: number; id?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E4572E" />
          <stop offset="1" stopColor="#B83B1E" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill={`url(#${id}-bg)`} />
      <path d="M14 9.5v14.5a6.5 6.5 0 0 0 6.5 6.5H27" fill="none" stroke="#fff" strokeWidth="4.4" strokeLinecap="round" />
      <circle cx="25.5" cy="17" r="3.2" fill="#FFD08A" />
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
