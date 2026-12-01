import type { ReportDocKv } from "executable-stories-core";

function formatValue(value: unknown): string {
  if (value === null) {
    return "null";
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Consecutive `story.kv()` entries share one two-column grid so the values
 * line up whatever the label lengths; a lone entry is just a one-row grid.
 * `ReportDocEntries` groups the runs. Labels take at most 40% of the row and
 * wrap past that, so the value keeps its column on a phone.
 */
export function DocKv({ entries }: { entries: ReadonlyArray<ReportDocKv> }) {
  return (
    <dl className="my-2 grid grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
      {entries.map((entry, i) => (
        <div key={i} className="contents">
          <dt className="font-semibold text-muted-foreground">{entry.label}</dt>
          <dd className="min-w-0 font-mono text-foreground">{formatValue(entry.value)}</dd>
        </div>
      ))}
    </dl>
  );
}
