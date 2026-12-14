import Link from "next/link";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";

/** The top of a section page: title, an optional one-line intro, and the main action on the side. */
export function PageHeader({ title, intro, action, children }: { title: string; intro?: string; action?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <header className="space-y-3 border-b border-border pb-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">{title}</h1>
          {intro && <p className="mt-0.5 max-w-xl text-sm text-muted">{intro}</p>}
        </div>
        {action && (
          <Link href={action.href} className="btn shrink-0 px-3 py-2 text-sm">
            <Plus aria-hidden className="h-4 w-4" /> {action.label}
          </Link>
        )}
      </div>
      {children}
    </header>
  );
}
