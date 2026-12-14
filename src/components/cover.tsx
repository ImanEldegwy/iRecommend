import { CalendarDays, HandHeart } from "lucide-react";

/** A plain stand-in for a post without a photo: the theme's soft color with one line icon. */
export function PlainCover({ kind, className = "" }: { kind: "event" | "campaign"; className?: string }) {
  const Icon = kind === "campaign" ? HandHeart : CalendarDays;
  return (
    <div aria-hidden className={`flex h-full items-center justify-center bg-background text-muted/60 ${className}`}>
      <Icon className="h-10 w-10" strokeWidth={1.4} />
    </div>
  );
}
