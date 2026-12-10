export type ShareProps = { others: { id: string; name: string }[]; title: string; hint: string };

/** "Also post in": shown only to members of more than one community. Nothing is ticked by default. */
export function ShareChoice({ share }: { share?: ShareProps }) {
  if (!share || share.others.length === 0) return null;
  return (
    <fieldset className="space-y-2 rounded-xl border border-border bg-background p-3">
      <legend className="px-1 text-sm font-bold">🔁 {share.title}</legend>
      <div className="flex flex-wrap gap-2">
        {share.others.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-semibold has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input type="checkbox" name="also_in" value={c.id} className="size-4 accent-accent" />
            <span dir="auto">{c.name}</span>
          </label>
        ))}
      </div>
      <p className="hint">{share.hint}</p>
    </fieldset>
  );
}
