/**
 * El Lamma's mark: three arcs closing into a circle around a warm center, people gathering together.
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
      <path d="M22.54 9.81A10.5 10.5 0 0 1 30.09 22.89" fill="none" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M27.55 27.29A10.5 10.5 0 0 1 12.45 27.29" fill="none" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M9.91 22.89A10.5 10.5 0 0 1 17.46 9.81" fill="none" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" />
      <circle cx="20" cy="20" r="3.4" fill="#FFD08A" />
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
