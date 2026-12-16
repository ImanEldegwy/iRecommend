import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { FEATURES } from "@/lib/features";

/** Events are hidden for now: every /events page answers "not found". */
export default function EventsLayout({ children }: { children: ReactNode }) {
  if (!FEATURES.events) notFound();
  return children;
}
