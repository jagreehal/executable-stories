/**
 * Answers from the OpenTelemetry spans a scenario recorded: its span tree, the chain of
 * spans that set its time, spans across the run by name, error or attribute, the slowest
 * scenarios and steps, and the scenarios that ran at the same time as one.
 *
 * The spans are the ones the reports already hold (autotel-vitest or another collector in
 * the test process, plus `--otel-traces` joins). Spans other processes exported stay in
 * their collector; each scenario's traceId finds them there, for example with autotel-mcp.
 */
import {
  deriveSpanGraph,
  spanGraphToMermaid,
} from 'executable-stories-core/span-graph';
import type { OtelSpan } from 'executable-stories-core/types/otel';
import type {
  ReportFeature,
  ReportScenario,
  StoryReport,
} from 'executable-stories-core/types/story-report';

type Located = { feature: ReportFeature; scenario: ReportScenario };

const startOf = (span: OtelSpan): number | undefined =>
  span.startTimeMs ??
  (span.startTimeUnixNano === undefined
    ? undefined
    : span.startTimeUnixNano / 1e6);

const durationOf = (span: OtelSpan): number =>
  span.durationMs ??
  (span.startTimeUnixNano !== undefined && span.endTimeUnixNano !== undefined
    ? (span.endTimeUnixNano - span.startTimeUnixNano) / 1e6
    : 0);

const round = (ms: number) => Math.round(ms * 10) / 10;

export interface SpanNode {
  name: string;
  spanId: string;
  startOffsetMs?: number;
  durationMs: number;
  status: OtelSpan['status'];
  statusMessage?: string;
  attributes?: OtelSpan['attributes'];
  exceptions?: Array<string>;
  logs?: Array<string>;
  children: Array<SpanNode>;
}

/** Spans nested under their parents; a span whose parent is missing becomes a root. */
export function spanTree(scenario: ReportScenario): Array<SpanNode> {
  const spans = scenario.otelSpans ?? [];
  const ids = new Set(spans.map((s) => s.spanId));

  const origin = Math.min(
    ...spans.map((s) => startOf(s) ?? Infinity),
    scenario.startedAtMs ?? Infinity,
  );

  const logsBySpan = new Map<string, Array<string>>();

  for (const log of scenario.otelLogs ?? []) {
    if (!log.spanId) {
      continue;
    }

    const line = log.severity ? `${log.severity} ${log.body}` : log.body;
    logsBySpan.set(log.spanId, [...(logsBySpan.get(log.spanId) ?? []), line]);
  }

  const node = (span: OtelSpan): SpanNode => {
    const start = startOf(span);

    const exceptions = (span.events ?? [])
      .filter((e) => e.name === 'exception')
      .map((e) =>
        [e.attributes?.['exception.type'], e.attributes?.['exception.message']]
          .filter(Boolean)
          .join(': '),
      );

    return {
      name: span.name,
      spanId: span.spanId,
      ...(start !== undefined && Number.isFinite(origin)
        ? { startOffsetMs: round(start - origin) }
        : {}),
      durationMs: round(durationOf(span)),
      status: span.status,
      ...(span.statusMessage ? { statusMessage: span.statusMessage } : {}),
      ...(span.attributes ? { attributes: span.attributes } : {}),
      ...(exceptions.length ? { exceptions } : {}),
      ...(logsBySpan.has(span.spanId)
        ? { logs: logsBySpan.get(span.spanId) }
        : {}),
      children: spans
        .filter((s) => s.parentSpanId === span.spanId)
        .sort((a, b) => (startOf(a) ?? 0) - (startOf(b) ?? 0))
        .map(node),
    };
  };

  return spans
    .filter((s) => !s.parentSpanId || !ids.has(s.parentSpanId))
    .sort((a, b) => (startOf(a) ?? 0) - (startOf(b) ?? 0))
    .map(node);
}

/**
 * The chain of spans that set the scenario's time: from the longest root, the child that
 * ends last, then its child that ends last, and so on.
 */
export function criticalPath(
  roots: Array<SpanNode>,
): Array<{ name: string; durationMs: number }> {
  const end = (n: SpanNode) => (n.startOffsetMs ?? 0) + n.durationMs;
  const path: Array<{ name: string; durationMs: number }> = [];
  let current = [...roots].sort((a, b) => b.durationMs - a.durationMs)[0];

  while (current) {
    path.push({ name: current.name, durationMs: current.durationMs });
    current = [...current.children].sort((a, b) => end(b) - end(a))[0];
  }

  return path;
}

/** Milliseconds of the scenario that some span covers: the union of the root spans. */
function coveredMs(roots: Array<SpanNode>): number {
  const intervals = roots
    .filter((r) => r.startOffsetMs !== undefined)
    .map((r) => [r.startOffsetMs!, r.startOffsetMs! + r.durationMs] as const)
    .sort((a, b) => a[0] - b[0]);

  let total = 0;
  let reach = -Infinity;

  for (const [from, to] of intervals) {
    if (to <= reach) {
      continue;
    }

    total += to - Math.max(from, reach);
    reach = to;
  }

  return intervals.length
    ? total
    : roots.reduce((sum, r) => sum + r.durationMs, 0);
}

export function scenarioTrace({ feature, scenario }: Located) {
  const tree = spanTree(scenario);
  const covered = round(coveredMs(tree));
  const diagram = spanGraphToMermaid(deriveSpanGraph([scenario]));

  return {
    id: scenario.id,
    title: scenario.title,
    status: scenario.status,
    sourceFile: feature.sourceFile,
    ...(scenario.traceId ? { traceId: scenario.traceId } : {}),
    durationMs: scenario.durationMs,
    spanCount: scenario.otelSpans?.length ?? 0,
    // Time no span explains: setup, waiting on a lock, work without instrumentation.
    uncoveredMs: Math.max(0, round(scenario.durationMs - covered)),
    criticalPath: criticalPath(tree),
    tree,
    ...(diagram ? { diagram } : {}),
  };
}

export interface SpanQuery {
  name?: string;
  errorsOnly?: boolean;
  /** `key` or `key=value`. */
  attribute?: string;
  limit?: number;
}

export function findSpans(report: StoryReport, query: SpanQuery) {
  const at = query.attribute?.indexOf('=') ?? -1;
  const key = at === -1 ? query.attribute : query.attribute?.slice(0, at);
  const value = at === -1 ? undefined : query.attribute?.slice(at + 1);
  const name = query.name?.toLowerCase();
  const found = [];
  let total = 0;

  for (const feature of report.features) {
    for (const scenario of feature.scenarios) {
      for (const span of scenario.otelSpans ?? []) {
        if (name && !span.name.toLowerCase().includes(name)) {
          continue;
        }

        if (query.errorsOnly && span.status !== 'error') {
          continue;
        }

        if (key) {
          const actual = span.attributes?.[key];

          if (actual === undefined) {
            continue;
          }

          if (value !== undefined && String(actual) !== value) {
            continue;
          }
        }

        total++;

        if (found.length >= (query.limit ?? 50)) {
          continue;
        }

        found.push({
          scenario: { id: scenario.id, title: scenario.title },
          ...(scenario.traceId ? { traceId: scenario.traceId } : {}),
          name: span.name,
          spanId: span.spanId,
          durationMs: round(durationOf(span)),
          status: span.status,
          ...(span.statusMessage ? { statusMessage: span.statusMessage } : {}),
          ...(span.attributes ? { attributes: span.attributes } : {}),
        });
      }
    }
  }

  return { total, spans: found };
}

export function slowest(report: StoryReport, top = 10) {
  const scenarios = report.features.flatMap((feature) =>
    feature.scenarios.map((scenario) => ({ feature, scenario })),
  );

  return {
    scenarios: [...scenarios]
      .sort((a, b) => b.scenario.durationMs - a.scenario.durationMs)
      .slice(0, top)
      .map(({ feature, scenario }) => {
        const spans = scenario.otelSpans?.length
          ? { spanCoveredMs: round(coveredMs(spanTree(scenario))) }
          : {};

        return {
          id: scenario.id,
          title: scenario.title,
          sourceFile: feature.sourceFile,
          status: scenario.status,
          durationMs: scenario.durationMs,
          ...spans,
        };
      }),
    steps: scenarios
      .flatMap(({ scenario }) =>
        scenario.steps.map((step) => ({
          scenario: { id: scenario.id, title: scenario.title },
          step: `${step.keyword} ${step.text}`,
          status: step.status,
          durationMs: step.durationMs,
        })),
      )
      .sort((a, b) => b.durationMs - a.durationMs)
      .slice(0, top),
  };
}

/** Scenarios whose run overlapped this one's, which a flaky failure may have raced. */
export function concurrentScenarios(
  report: StoryReport,
  { scenario }: Located,
) {
  if (scenario.startedAtMs === undefined) {
    return undefined;
  }

  const from = scenario.startedAtMs;
  const to = from + scenario.durationMs;

  return report.features
    .flatMap((feature) =>
      feature.scenarios.map((other) => ({ feature, other })),
    )
    .filter(
      ({ other }) =>
        other.id !== scenario.id &&
        other.startedAtMs !== undefined &&
        other.startedAtMs < to &&
        other.startedAtMs + other.durationMs > from,
    )
    .map(({ feature, other }) => ({
      id: other.id,
      title: other.title,
      sourceFile: feature.sourceFile,
      status: other.status,
      overlapMs: round(
        Math.min(to, other.startedAtMs! + other.durationMs) -
          Math.max(from, other.startedAtMs!),
      ),
    }))
    .sort((a, b) => b.overlapMs - a.overlapMs);
}
