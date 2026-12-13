"use client";

import { useRouter } from "next/navigation";

export function TopicFilter({ label, allLabel, topics, value, filter }: {
  label: string;
  allLabel: string;
  topics: { slug: string; label: string }[];
  value: string;
  filter: string;
}) {
  const router = useRouter();
  return (
    <select
      aria-label={label}
      className="field max-w-60"
      value={value}
      onChange={(e) => {
        const p = new URLSearchParams();
        if (e.target.value) p.set("topic", e.target.value);
        if (filter) p.set("filter", filter);
        router.push(p.size ? `/ask?${p}` : "/ask");
      }}
    >
      <option value="">{allLabel}</option>
      {topics.map((tp) => <option key={tp.slug} value={tp.slug}>{tp.label}</option>)}
    </select>
  );
}
