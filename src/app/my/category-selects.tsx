"use client";

import { useState } from "react";

type Option = { value: string; label: string };

/** Category, then sub-category: picking a category limits the second list to its sub-categories. Each pick searches at once. */
export function CategorySelects({ categories, subs, cat, sub, labels }: {
  categories: Option[];
  subs: (Option & { cat: string })[];
  cat: string;
  sub: string;
  labels: { category: string; sub: string; allCategories: string; allSubs: string };
}) {
  const [current, setCurrent] = useState(cat);
  const [subValue, setSubValue] = useState(sub);
  const options = subs.filter((s) => s.cat === current);
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-xs font-semibold text-muted">
        <span>{labels.category}</span>
        <select
          className="field w-full text-sm" name="cat" value={current}
          onChange={(e) => { const form = e.target.form; setCurrent(e.target.value); setSubValue(""); setTimeout(() => form?.requestSubmit()); }}
        >
          <option value="">{labels.allCategories}</option>
          {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      <label className="space-y-1 text-xs font-semibold text-muted">
        <span>{labels.sub}</span>
        <select
          className="field w-full text-sm" name="sub" value={subValue} disabled={!current}
          onChange={(e) => { const form = e.target.form; setSubValue(e.target.value); setTimeout(() => form?.requestSubmit()); }}
        >
          <option value="">{labels.allSubs}</option>
          {options.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>
    </div>
  );
}
