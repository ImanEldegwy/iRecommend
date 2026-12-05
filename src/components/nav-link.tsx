"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

/** Top-bar link (desktop): icon + label, highlighted on the current section. */
export function TopNavLink({ href, icon, label }: { href: string; icon: string; label: string }) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      aria-label={label}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 transition ${active ? "bg-accent text-white shadow-sm dark:text-black" : "text-foreground/80 hover:bg-accent-soft hover:text-accent"}`}
    >
      <span aria-hidden>{icon}</span>
      <span className="hidden lg:inline">{label}</span>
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
      className={`group flex flex-1 flex-col items-center gap-0.5 pb-1.5 pt-1.5 text-[11px] font-semibold transition ${active ? "text-accent" : "text-muted"}`}
    >
      <span
        aria-hidden
        className={`flex h-8 w-12 items-center justify-center rounded-full text-lg leading-none transition ${
          active ? "bg-accent-soft scale-105" : "group-hover:bg-background"
        }`}
      >
        {icon}
      </span>
      {label}
    </Link>
  );
}
