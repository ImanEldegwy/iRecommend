"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SectionGlyph, type SectionIcon } from "@/components/icons";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

/** Top-bar link (desktop): icon + label, highlighted on the current section. */
export function TopNavLink({ href, icon, label }: { href: string; icon: SectionIcon; label: string }) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      aria-label={label}
      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${active ? "bg-accent-soft text-accent" : "text-foreground/75 hover:bg-background hover:text-foreground"}`}
    >
      <SectionGlyph name={icon} className="h-[18px] w-[18px]" />
      <span className="hidden lg:inline">{label}</span>
    </Link>
  );
}

/** Bottom tab (phone): icon above a short label. */
export function TabLink({ href, icon, label }: { href: string; icon: SectionIcon; label: string }) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group flex flex-1 flex-col items-center gap-1 pb-1.5 pt-2 text-[11px] font-medium transition ${active ? "text-accent" : "text-muted"}`}
    >
      <SectionGlyph name={icon} className="h-[22px] w-[22px]" />
      {label}
    </Link>
  );
}
