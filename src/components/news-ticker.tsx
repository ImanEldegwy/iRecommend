import Link from "next/link";

export type TickerItem = { icon: string; text: string; href?: string };

/**
 * A running strip of community news, like the subtitles at the bottom of a TV channel.
 * The list is drawn twice so the loop is seamless; the copy is hidden from screen readers.
 * It pauses when hovered or focused, runs the other way in Arabic, and stands still
 * (scrollable by hand) for people who turned off motion on their device.
 */
export function NewsTicker({ items, label }: { items: TickerItem[]; label: string }) {
  if (items.length === 0) return null;
  // Roughly constant reading speed whatever the number of items.
  const seconds = Math.max(20, items.reduce((n, i) => n + i.text.length, 0) * 0.22);
  const row = (copy: boolean) => (
    <ul className="ticker-row" aria-hidden={copy || undefined}>
      {items.map((item, i) => (
        <li key={i} className="flex shrink-0 items-center gap-2 px-4">
          <span aria-hidden>{item.icon}</span>
          {item.href ? (
            <Link href={item.href} tabIndex={copy ? -1 : undefined} className="font-semibold hover:underline" dir="auto">
              {item.text}
            </Link>
          ) : (
            <span className="font-semibold" dir="auto">{item.text}</span>
          )}
          <span aria-hidden className="ps-4 text-accent/40">•</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section
      aria-label={label}
      className="ticker flex items-center gap-2 overflow-hidden rounded-full border border-accent/15 bg-accent-soft/60 p-1 text-sm shadow-sm"
    >
      <span className="z-10 flex shrink-0 items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,var(--hero-from),var(--hero-to))] px-3 py-1.5 text-xs font-extrabold text-white shadow">
        <span aria-hidden className="ticker-dot" />
        {label}
      </span>
      <div className="ticker-viewport relative min-w-0 flex-1 overflow-hidden py-1.5">
        <div className="ticker-track" style={{ animationDuration: `${seconds}s` }}>
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
}
