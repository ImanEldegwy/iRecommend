"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || (pathname.startsWith("/workers") && pathname !== "/workers/new");
  return pathname === href || pathname.startsWith(href + "/");
}

/** Top-bar link (desktop): icon + label, highlighted on the current section. */
export function TopNavLink({ href, icon, label }: { href: string; icon: string; label: string }) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${active ? "bg-accent/10 text-accent" : "hover:bg-background"}`}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </Link>
  );
}

/** Bottom tab (phone): icon above a short label. */
export function TabLink({ href, icon, label }: { href: string; icon: string; label: string }) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? "text-accent" : "text-muted"}`}
    >
      <span aria-hidden className="text-lg leading-none">{icon}</span>
      {label}
    </Link>
  );
}
