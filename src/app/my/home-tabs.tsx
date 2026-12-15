"use client";

import { useState, type ReactNode } from "react";

/** One card with two tabs, "Find someone trusted" and "Ask", so the home page starts with one clear box. */
export function HomeTabs({ tabs }: { tabs: { key: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.key);
  return (
    <section className="card space-y-3 border-accent/40 bg-accent-soft/40">
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 ring-1 ring-border">
        {tabs.map((tab) => (
          <button
            key={tab.key} type="button" role="tab" aria-selected={active === tab.key}
            onClick={() => setActive(tab.key)}
            className={`rounded-lg px-3 py-2 text-sm font-bold transition ${active === tab.key ? "bg-accent text-white shadow-sm dark:text-black" : "text-muted hover:text-foreground"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.key} role="tabpanel" hidden={active !== tab.key}>{tab.content}</div>
      ))}
    </section>
  );
}
