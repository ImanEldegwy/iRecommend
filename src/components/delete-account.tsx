import type { Dict } from "@/lib/i18n";
import { deleteAccount } from "@/app/communities/actions";

/** Folded away so nobody deletes by accident; the checkbox must be ticked before the button works. */
export function DeleteAccount({ t }: { t: Dict }) {
  return (
    <details className="card border-danger/40">
      <summary className="cursor-pointer font-bold text-danger">🗑️ {t.privacy.deleteTitle}</summary>
      <form action={deleteAccount} className="mt-3 space-y-3">
        <p className="text-sm">{t.privacy.deleteHint}</p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirm" value="yes" required className="mt-1 size-4 shrink-0 accent-accent" />
          <span>{t.privacy.deleteConfirm}</span>
        </label>
        <button className="btn w-full !bg-danger">{t.privacy.deleteButton}</button>
      </form>
    </details>
  );
}
