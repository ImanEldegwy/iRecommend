"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type GalleryLabels = { open: string; close: string; next: string; prev: string; /** Template with {i} and {n}; a plain string so it can cross to the client. */
  photoOf: string };

/**
 * Thumbnails that open a full-screen viewer: tap to enlarge, swipe or arrows to move,
 * Esc / tap outside / ✕ to close. Signed private URLs, so plain <img> (next/image can't cache them).
 */
export function PhotoGallery({
  urls,
  labels,
  variant = "strip",
}: {
  urls: string[];
  labels: GalleryLabels;
  variant?: "strip" | "grid";
}) {
  const [open, setOpen] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const n = urls.length;
  const photoOf = (i: number) => labels.photoOf.replace("{i}", String(i)).replace("{n}", String(n));

  const move = useCallback((d: number) => setOpen((i) => (i == null ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open == null) return;
    // RTL pages: "forward" is to the left. (‹ › are bidi-mirrored, so the buttons need no flipping.)
    const rtl = document.documentElement.dir === "rtl";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      else if (e.key === "ArrowRight") move(rtl ? -1 : 1);
      else if (e.key === "ArrowLeft") move(rtl ? 1 : -1);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, move]);

  if (n === 0) return null;

  const thumbs =
    variant === "grid" ? (
      <div className={`grid gap-1.5 ${n === 1 ? "grid-cols-1" : n === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {urls.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`${labels.open}: ${photoOf(i + 1)}`}
            className={`group relative overflow-hidden rounded-xl bg-background ${n === 1 ? "aspect-[16/10]" : "aspect-square"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
            <span className="absolute bottom-1.5 end-1.5 rounded-full bg-black/55 px-1.5 text-xs text-white opacity-80">⤢</span>
          </button>
        ))}
      </div>
    ) : (
      <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
        {urls.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`${labels.open}: ${photoOf(i + 1)}`}
            className="group relative h-32 w-32 shrink-0 snap-start overflow-hidden rounded-2xl bg-background shadow-sm"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
            <span className="absolute bottom-1.5 end-1.5 rounded-full bg-black/55 px-1.5 text-xs text-white opacity-80">⤢</span>
          </button>
        ))}
      </div>
    );

  return (
    <>
      {thumbs}
      {open != null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={photoOf(open + 1)}
          className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(null);
          }}
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current == null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) < 50) return;
            const rtl = document.documentElement.dir === "rtl";
            // Swipe left = next in LTR, previous in RTL.
            move((dx < 0) !== rtl ? 1 : -1);
          }}
        >
          <div className="flex items-center justify-between p-3">
            <span className="text-sm font-semibold" aria-live="polite">{photoOf(open + 1)}</span>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setOpen(null)}
              aria-label={labels.close}
              className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-xl hover:bg-white/25"
            >
              ✕
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-6" onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={urls[open]} src={urls[open]} alt="" className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" />
            {n > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => move(-1)}
                  aria-label={labels.prev}
                  className="absolute start-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl hover:bg-white/25"
                >
                  <span aria-hidden>‹</span>
                </button>
                <button
                  type="button"
                  onClick={() => move(1)}
                  aria-label={labels.next}
                  className="absolute end-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl hover:bg-white/25"
                >
                  <span aria-hidden>›</span>
                </button>
              </>
            )}
          </div>
          {n > 1 && (
            <div className="flex justify-center gap-1.5 pb-5">
              {urls.map((u, i) => (
                <span key={u} className={`h-1.5 rounded-full transition-all ${i === open ? "w-5 bg-white" : "w-1.5 bg-white/40"}`} />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
