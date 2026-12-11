import type { Metadata } from "next";
import { getDict } from "@/lib/i18n";
import { ProviderForm } from "./provider-form";

export const metadata: Metadata = { title: "El Lamma · For service providers" };

/** Public page (no sign-in): someone who is recommended on El Lamma asks to correct, remove or check a review. */
export default async function ProvidersPage() {
  const { t } = await getDict();
  const p = t.providerHelp;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <article className="card space-y-4">
        <h1 className="text-2xl font-extrabold">🧰 {p.title}</h1>
        <p className="leading-relaxed">{p.intro}</p>
        <section className="space-y-1.5">
          <h2 className="font-bold">{p.howTitle}</h2>
          <ul className="list-disc space-y-1 ps-5 text-sm">{p.how.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>
        <section className="space-y-1.5">
          <h2 className="font-bold">{p.stepsTitle}</h2>
          <ol className="list-decimal space-y-1 ps-5 text-sm">{p.steps.map((line) => <li key={line}>{line}</li>)}</ol>
        </section>
      </article>
      <ProviderForm
        t={{
          phone: p.phone, name: p.name, kind: p.kind, message: p.message, messagePlaceholder: p.messagePlaceholder,
          send: p.send, sent: p.sent, kinds: t.communities.providerKinds,
        }}
      />
    </div>
  );
}
