import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { FEATURES } from "@/lib/features";

/** The Marketplace is hidden for now: every /market page answers "not found". */
export default function MarketLayout({ children }: { children: ReactNode }) {
  if (!FEATURES.market) notFound();
  return children;
}
