import { requireAdmin } from "@/lib/auth";
import { getDict, formatDate } from "@/lib/i18n";
import { displayPhone, whatsappLink } from "@/lib/validation";
import { decideOwner } from "./actions";

type Pending = {
  id: string;
  full_name: string;
  phone: string;
  building: string;
  unit_number: string;
  email: string;
  proof_path: string | null;
  requested_at: string | null;
  unit_verified_count: number;
};

export default async function AdminPage() {
  const [{ supabase }, { t, lang }] = await Promise.all([requireAdmin(), getDict()]);
  const { data } = await supabase.rpc("list_pending_owners");
  const pending = (data ?? []) as Pending[];

  const proofPaths = pending.map((p) => p.proof_path).filter(Boolean) as string[];
  const { data: signed } = proofPaths.length
    ? await supabase.storage.from("proofs").createSignedUrls(proofPaths, 600)
    : { data: [] };
  const proofUrl = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{t.admin.approvalsTitle}</h1>
      {pending.length === 0 && <p className="card text-muted">{t.admin.none}</p>}
      {pending.map((p) => (
        <article key={p.id} className="card space-y-3">
          <div>
            <p className="text-lg font-bold">{p.full_name}</p>
            <p className="text-sm">{t.admin.unit(p.building, p.unit_number)}</p>
            {p.unit_verified_count > 0 && (
              <p className="text-sm font-semibold text-danger">
                ⚠️ {p.unit_verified_count} {lang === "ar" ? "حساب موثق بالفعل لهذه الوحدة" : "verified account(s) already on this unit"}
              </p>
            )}
            <p className="text-sm text-muted">{p.email}</p>
            <p className="text-sm text-muted" dir="ltr">
              <a href={whatsappLink(p.phone)} target="_blank" rel="noopener noreferrer" className="underline">{displayPhone(p.phone)}</a>
            </p>
            {p.requested_at && <p className="text-xs text-muted">{t.admin.requested(formatDate(p.requested_at, lang, true))}</p>}
          </div>
          {p.proof_path && proofUrl.get(p.proof_path) ? (
            <a href={proofUrl.get(p.proof_path)!} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full">📄 {t.admin.viewProof}</a>
          ) : (
            <p className="text-sm text-muted">{t.admin.noProof}</p>
          )}
          <form action={decideOwner} className="space-y-2">
            <input type="hidden" name="profile_id" value={p.id} />
            <input className="field" name="note" placeholder={t.admin.notePlaceholder} />
            <div className="grid grid-cols-2 gap-2">
              <button name="decision" value="approve" className="btn">✓ {t.admin.approve}</button>
              <button name="decision" value="reject" className="btn-ghost text-danger">✕ {t.admin.reject}</button>
            </div>
          </form>
        </article>
      ))}
    </div>
  );
}
