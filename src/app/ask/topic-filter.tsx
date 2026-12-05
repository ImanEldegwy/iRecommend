"use client";

import { useRouter } from "next/navigation";

export function TopicFilter({ label, allLabel, topics, value }: {
  label: string;
  allLabel: string;
  topics: { slug: string; label: string }[];
  value: string;
}) {
  const router = useRouter();
  return (
    <select
      aria-label={label}
      className="field max-w-60"
      value={value}
      onChange={(e) => router.push(e.target.value ? `/ask?topic=${e.target.value}` : "/ask")}
    >
      <option value="">{allLabel}</option>
      {topics.map((tp) => <option key={tp.slug} value={tp.slug}>{tp.label}</option>)}
    </select>
  );
}
