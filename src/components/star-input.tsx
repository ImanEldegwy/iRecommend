"use client";

import { useState } from "react";

/** Five tappable stars backed by a radio group, so it works with plain form submission. */
export function StarInput({ name, label, required = true }: { name: string; label: string; required?: boolean }) {
  const [value, setValue] = useState(0);
  return (
    <fieldset className="flex items-center justify-between gap-3">
      <legend className="sr-only">{label}</legend>
      <span className="text-sm font-semibold">{label}</span>
      <span className="flex" dir="ltr">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer px-0.5 text-3xl leading-none">
            <input
              type="radio"
              name={name}
              value={n}
              required={required}
              className="sr-only"
              onChange={() => setValue(n)}
            />
            <span className={n <= value ? "text-star" : "text-border"}>★</span>
          </label>
        ))}
      </span>
    </fieldset>
  );
}
