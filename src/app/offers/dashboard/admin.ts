import { redirect } from "next/navigation";
import { requireLogin } from "@/lib/auth";

/** Platform admins only (profiles.role = 'admin'): they run offers and collect commission. */
export async function requirePlatformAdmin() {
  const viewer = await requireLogin();
  if (viewer.profile?.role !== "admin") redirect("/");
  return viewer;
}
