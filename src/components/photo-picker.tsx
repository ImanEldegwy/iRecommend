"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Uploaded = { path: string; sha256: string; preview: string };

const MAX_SIDE = 1600;

/** Re-draws the image on a canvas: shrinks it and drops EXIF data such as GPS location. */
async function resize(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("resize failed"))), "image/jpeg", 0.82),
  );
}

async function sha256(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function PhotoPicker({
  userId,
  max,
  labels,
  bucket = "review-photos",
}: {
  userId: string;
  max: number;
  bucket?: "review-photos" | "listing-photos" | "event-photos";
  labels: { add: string; uploading: string; error: string };
}) {
  const [photos, setPhotos] = useState<Uploaded[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])].slice(0, max - photos.length);
    e.target.value = "";
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    try {
      for (const file of files) {
        const blob = await resize(file);
        const hash = await sha256(blob);
        const path = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await supabase.storage
          .from(bucket)
          .upload(path, blob, { contentType: "image/jpeg" });
        if (upErr) throw upErr;
        setPhotos((prev) => [...prev, { path, sha256: hash, preview: URL.createObjectURL(blob) }]);
      }
    } catch {
      setError(labels.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {photos.map((p) => (
          <div key={p.path} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt="" className="h-20 w-20 rounded-lg object-cover" />
            <button
              type="button"
              aria-label="Remove"
              onClick={() => setPhotos((prev) => prev.filter((x) => x.path !== p.path))}
              className="absolute -end-2 -top-2 h-6 w-6 rounded-full bg-foreground text-xs font-bold text-background"
            >
              ✕
            </button>
            <input type="hidden" name="photo_path" value={p.path} />
            <input type="hidden" name="photo_hash" value={p.sha256} />
          </div>
        ))}
        {photos.length < max && (
          <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-border text-3xl text-muted hover:border-accent">
            {busy ? "…" : "＋"}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={onPick} disabled={busy} aria-label={labels.add} />
          </label>
        )}
      </div>
      {busy && <p className="hint">{labels.uploading}</p>}
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
