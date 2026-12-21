import type { ReportSummary as ReportSummaryT } from "executable-stories-core";
import { useReport } from "../hooks/useReport";
import { cn, formatCount } from "@/lib/utils";

export interface ReportSummaryProps {
  className?: string;
}

export function ReportSummary({ className }: ReportSummaryProps) {
  const report = useReport();

  return (
    <ReportSummaryView
      summary={report.summary}
      {...(className !== undefined && { className })}
      ariaLabel="Run summary"
    />
  );
}

export interface ReportSummaryViewProps {
  summary: ReportSummaryT;
  className?: string;
  ariaLabel?: string;
}

/**
 * The status *number* carries the colour (`--es-pass/fail/skip/pend`, mapped to
 * Tailwind in tailwind.css) with a matching leading dot. All counts share one
 * panel: label and number sit side by side where a cell is wide enough, and
 * stack where it is not.
 */
const TONE = {
  total: { num: "text-foreground", dot: "bg-muted-foreground/50" },
  passed: { num: "text-pass", dot: "bg-pass" },
  failed: { num: "text-fail", dot: "bg-fail" },
  skipped: { num: "text-skip", dot: "bg-skip" },
  pending: { num: "text-pend", dot: "bg-pend" },
} as const;

export function ReportSummaryView({ summary, className, ariaLabel }: ReportSummaryViewProps) {
  const cards: Array<{ status: keyof typeof TONE; label: string; value: number }> = [
    { status: "total", label: "Total", value: summary.total },
    { status: "passed", label: "Passed", value: summary.passed },
    { status: "failed", label: "Failed", value: summary.failed },
    { status: "skipped", label: "Skipped", value: summary.skipped },
  ];

  if (summary.pending > 0) {
    cards.push({ status: "pending", label: "Pending", value: summary.pending });
  }

  return (
    <dl
      className={cn(
        "@container grid grid-cols-2 overflow-hidden rounded-lg border bg-card",
        // Columns follow the count so the row is always full: 5 statuses
        // (pending present) never leave a lone orphan below a row of four.
        cards.length === 5 ? "sm:grid-cols-5" : "sm:grid-cols-4",
        className,
      )}
      aria-label={ariaLabel}
    >
      {cards.map((c) => {
        const tone = TONE[c.status];

        return (
          <div
            key={c.status}
            data-status={c.status}
            className="flex flex-col gap-x-3 gap-y-1 px-4 py-2.5 sm:not-first:border-l @4xl:flex-row @4xl:flex-wrap @4xl:items-center"
          >
            <dt className="flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <span className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} aria-hidden="true" />
              {c.label}
            </dt>
            {/* Zero counts stay muted. */}
            <dd className={cn("text-2xl font-semibold leading-none tracking-tight tabular-nums", c.value === 0 ? "text-muted-foreground" : tone.num)}>
              {formatCount(c.value)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
