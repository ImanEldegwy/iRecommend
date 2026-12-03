/** Read-only star display, e.g. 4.3 -> ★★★★☆ */
export function Stars({ value, size = "text-base" }: { value: number; size?: string }) {
  const rounded = Math.round(value);
  return (
    <span className={`${size} tracking-tight`} aria-label={`${value.toFixed(1)} / 5`}>
      <span className="text-star">{"★".repeat(rounded)}</span>
      <span className="text-border">{"★".repeat(5 - rounded)}</span>
    </span>
  );
}

export function RatingBar({ label, value }: { label: string; value: number | null | undefined }) {
  if (value == null || Number.isNaN(value)) return null;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-28 shrink-0 text-muted">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-background">
        <span className="block h-full rounded-full bg-star" style={{ width: `${(value / 5) * 100}%` }} />
      </span>
      <span className="w-8 text-end font-semibold">{value.toFixed(1)}</span>
    </div>
  );
}
