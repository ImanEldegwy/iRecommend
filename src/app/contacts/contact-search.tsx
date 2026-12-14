"use client";

import { useState } from "react";

/** Arabic-aware lowercase: no diacritics, one form of alef / yeh / teh marbuta, Arabic digits as 0-9. */
function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/**
 * Filters the numbers on the page as you type. Each number carries its text in data-search, and each
 * section hides when none of its numbers match. Works on the server-rendered list, so leaders' forms stay as they are.
 */
export function ContactSearch({ label, placeholder, noMatch }: { label: string; placeholder: string; noMatch: string }) {
  const [q, setQ] = useState("");
  const [empty, setEmpty] = useState(false);

  function apply(value: string) {
    setQ(value);
    const words = norm(value).split(/\s+/).filter(Boolean);
    let shown = 0;
    document.querySelectorAll<HTMLElement>("[data-search]").forEach((el) => {
      const hay = norm(el.dataset.search ?? "");
      const hit = words.length === 0 || words.some((w) => hay.includes(w));
      el.hidden = !hit;
      if (hit) shown++;
    });
    document.querySelectorAll<HTMLElement>("[data-block]").forEach((block) => {
      block.hidden = words.length > 0 && block.querySelectorAll("[data-search]:not([hidden])").length === 0;
    });
    setEmpty(words.length > 0 && shown === 0);
  }

  return (
    <div className="card">
      <label className="label" htmlFor="contact-search">🔎 {label}</label>
      <input id="contact-search" className="field" type="search" value={q} onChange={(e) => apply(e.target.value)} placeholder={placeholder} dir="auto" />
      {empty && <p className="mt-2 text-sm text-muted">{noMatch}</p>}
    </div>
  );
}
