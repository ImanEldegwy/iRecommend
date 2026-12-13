/** Labels for the grade and school-system chips. Plain strings only, so it can go to client components. */
export type LevelLabels = {
  gradesTitle: string;
  systemsTitle: string;
  optional: string;
  grades: { key: string; label: string }[];
  systems: { key: string; label: string }[];
};

const chip =
  "inline-block rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent";

/** Grades and school systems a teacher covers, as tick chips named `levels` and `curricula`. */
export function LevelChips({ t, levels = [], curricula = [] }: { t: LevelLabels; levels?: string[]; curricula?: string[] }) {
  const group = (name: string, title: string, items: { key: string; label: string }[], chosen: string[]) => (
    <fieldset>
      <legend className="label">
        {title} <span className="font-normal text-muted">({t.optional})</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {items.map((it) => (
          <label key={it.key} className="cursor-pointer">
            <input type="checkbox" name={name} value={it.key} defaultChecked={chosen.includes(it.key)} className="peer sr-only" />
            <span className={chip}>{it.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="space-y-3 rounded-2xl border border-accent/30 bg-accent-soft/40 p-3">
      {group("levels", `🎓 ${t.gradesTitle}`, t.grades, levels)}
      {group("curricula", `🏫 ${t.systemsTitle}`, t.systems, curricula)}
    </div>
  );
}
