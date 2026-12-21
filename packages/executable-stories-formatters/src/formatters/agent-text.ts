import { assertNever } from "executable-stories-core/utils/assert-never";
import { toStoryReport } from "executable-stories-core/converters/story-report";
import { statechartSteps } from "executable-stories-core/utils/statechart";
import type { ReportDocEntry, ReportScenario, StoryReport } from "executable-stories-core/types/story-report";
import type { TestRunResult } from "executable-stories-core/types/test-result";
import { diffAria, summarizeAriaChanges } from "executable-stories-core/aria-diff";

/**
 * agent-text — the full behaviour of a run as flat, token-lean plain text for
 * pasting into an LLM. Same content as the Markdown report (steps, doc
 * entries, errors) minus everything a model never reads: ids, hashes,
 * durations, source lines, HTML/Markdown chrome, and JSON punctuation. For a
 * structured contract use story-report-json; this format optimizes tokens,
 * not parseability.
 */

const STATUS_WORD: Record<string, string> = {
  passed: "PASS",
  failed: "FAIL",
  skipped: "SKIP",
  pending: "PEND",
};

export class AgentTextFormatter {
  format(run: TestRunResult): string {
    return toAgentText(toStoryReport(run));
  }
}

export function toAgentText(report: StoryReport): string {
  const s = report.summary;

  const counts = [
    s.passed && `${s.passed} passed`,
    s.failed && `${s.failed} failed`,
    s.skipped && `${s.skipped} skipped`,
    s.pending && `${s.pending} pending`,
  ]
    .filter(Boolean)
    .join(", ");

  const lines: Array<string> = [
    `Test run: ${s.total} scenarios (${counts || "none"}).`,
    "Each block: STATUS Scenario title [tags]. Indented lines are its Given/When/Then steps; deeper lines are docs captured at that step.",
    "",
  ];

  for (const feature of report.features) {
    lines.push(`feature ${feature.title} · ${feature.sourceFile}`);

    for (const scenario of feature.scenarios) {
      lines.push("", ...scenarioLines(scenario));
    }

    lines.push("");
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

function scenarioLines(scenario: ReportScenario): Array<string> {
  const tags = scenario.tags.length ? ` [${scenario.tags.join(" ")}]` : "";
  const lines = [`${STATUS_WORD[scenario.status] ?? scenario.status.toUpperCase()} ${scenario.title}${tags}`];

  for (const ticket of scenario.tickets ?? []) {
    lines.push(`  ticket ${ticket.id}${ticket.url ? ` ${ticket.url}` : ""}`);
  }

  if (scenario.covers?.length) {
    lines.push(`  covers ${scenario.covers.join(", ")}`);
  }

  // The last screen recorded with a screenshot, so each later one says what changed.
  const screen: Screen = {};

  for (const step of scenario.steps) {
    const failed = step.status === "failed" ? " !! FAILED" : "";
    lines.push(`  ${step.keyword} ${step.text}${failed}`);

    if (step.errorMessage) {
      lines.push(indent(step.errorMessage, "    ! "));
    }

    if (step.expected !== undefined) {
      lines.push(indent(`expected: ${step.expected}`, "    ! "));
    }

    if (step.actual !== undefined) {
      lines.push(indent(`actual: ${step.actual}`, "    ! "));
    }

    for (const entry of step.docEntries) {
      lines.push(...docLines(entry, "    ", screen));
    }
  }

  for (const entry of scenario.docEntries) {
    lines.push(...docLines(entry, "  ", screen));
  }

  if (scenario.errorMessage) {
    lines.push(indent(`error: ${scenario.errorMessage}`, "  "));
  }

  return lines;
}

type Screen = { last?: string };

function docLines(entry: ReportDocEntry, pad: string, screen: Screen): Array<string> {
  const lines = ownDocLines(entry, pad);

  if (entry.kind === "screenshot" && entry.aria !== undefined) {
    if (screen.last !== undefined) {
      const changes = summarizeAriaChanges(diffAria(screen.last, entry.aria));
      lines.push(
        changes.length
          ? `${pad}  screen changes:\n${changes.map((c) => `${pad}    ${c}`).join("\n")}`
          : `${pad}  screen unchanged since the last screenshot`,
      );
    }

    screen.last = entry.aria;
  }

  for (const child of entry.children ?? []) {
    lines.push(...docLines(child, pad + "  ", screen));
  }

  return lines;
}

function ownDocLines(entry: ReportDocEntry, pad: string): Array<string> {
  switch (entry.kind) {
    case "note":
      return [indent(entry.text, pad)];
    case "tag":
      // `story.tag()` writes a doc entry and nothing else: it never reaches
      // `scenario.tags`, so returning [] here lost a step-level tag from the
      // one format agents read. A scenario-level tag repeating its own tag
      // line is the cheaper mistake.
      return [`${pad}tag ${entry.names.join(", ")}`];
    case "kv":
      return [`${pad}${entry.label}: ${compact(entry.value)}`];
    case "code":
      return [`${pad}code ${entry.label}${entry.lang ? ` (${entry.lang})` : ""}:`, indent(entry.content, pad + "  ")];
    case "table":
      return [
        `${pad}table ${entry.label}: ${entry.columns.join(" | ")}`,
        ...entry.rows.map((row) => `${pad}  ${row.join(" | ")}`),
      ];
    case "link":
      return [`${pad}link ${entry.label}: ${entry.url}`];
    case "section":
      return [`${pad}section ${entry.title}:`, indent(entry.markdown, pad + "  ")];
    case "mermaid":
      return [`${pad}mermaid${entry.title ? ` ${entry.title}` : ""}:`, indent(entry.code, pad + "  ")];
    case "screenshot":
      return [`${pad}screenshot ${entry.path}${entry.alt ? ` — ${entry.alt}` : ""}`];
    case "video":
      return [`${pad}video ${entry.path}${entry.caption ? ` — ${entry.caption}` : ""}`];
    case "html":
      return [`${pad}html ${entry.title ?? entry.path ?? entry.url ?? "(inline)"}`];
    case "state":
      return [`${pad}state${entry.label ? ` ${entry.label}` : ""}: ${compact(entry.value)}`];
    case "statechart":
      return [
        `${pad}statechart${titled(entry.title)}: ${compact(entry.machine)}`,
        ...statechartSteps(entry.walkthrough).map((step, i) => `${pad}  ${i + 1}. ${step}`),
      ];
    case "custom":
      return [`${pad}custom ${entry.type}: ${compact(entry.data)}`];
    default:
      return assertNever(entry, "agent-text: unhandled doc kind");
  }
}

function titled(title: string | undefined): string {
  return title === undefined ? "" : ` ${title}`;
}

function compact(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function indent(text: string, pad: string): string {
  return text
    .split("\n")
    .map((line) => pad + line)
    .join("\n");
}
