/**
 * StoryReport — public, frozen contract for UI renderers.
 *
 * Distinct from internal TestRunResult. Pre-grouped feature → scenario tree,
 * with pre-computed summaries at every level. Adapter concerns (rawStatus,
 * projectName, titlePath) are stripped at the toStoryReport boundary.
 *
 * Versioning: semver-style "<major>.<minor>". Additive-only within a major.
 * Source of truth: schemas/story-report-v1.json. Types here must stay in sync.
 */

import type { OtelLog, OtelSpan } from './otel.js';
import type { DocPhase, MermaidPlayer, StatechartPlayer, StatechartStep } from './story.js';

export type StoryReportSchemaVersion = `1.${number}`;

export type TestStatus = 'passed' | 'failed' | 'skipped' | 'pending';

export type StepKeyword = 'Given' | 'When' | 'Then' | 'And' | 'But';

export type StepMode =
  | 'normal'
  | 'skip'
  | 'only'
  | 'todo'
  | 'fails'
  | 'concurrent';

export interface ReportSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  pending: number;
  durationMs: number;
}

export interface ReportTicket {
  id: string;
  url?: string;
}

export interface ReportAttachment {
  name: string;
  mediaType: string;
  body: string;
  contentEncoding: 'BASE64' | 'IDENTITY';
  /** Set when `body` holds the file's path or URL. */
  external?: true;
}

export interface ReportCIInfo {
  name: string;
  url?: string;
  buildNumber?: string;
  branch?: string;
  commitSha?: string;
  prNumber?: string;
}

export interface ReportCoverageSummary {
  linesPct?: number;
  branchesPct?: number;
  functionsPct?: number;
  statementsPct?: number;
}

export type ReportDocEntry =
  | ReportDocNote
  | ReportDocTag
  | ReportDocKv
  | ReportDocCode
  | ReportDocTable
  | ReportDocLink
  | ReportDocSection
  | ReportDocMermaid
  | ReportDocScreenshot
  | ReportDocVideo
  | ReportDocHtml
  | ReportDocState
  | ReportDocStatechart
  | ReportDocCustom;

export interface ReportDocNote {
  kind: 'note';
  text: string;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocTag {
  kind: 'tag';
  names: Array<string>;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocKv {
  kind: 'kv';
  label: string;
  value: unknown;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocCode {
  kind: 'code';
  label: string;
  content: string;
  lang?: string;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocTable {
  kind: 'table';
  label: string;
  columns: Array<string>;
  rows: Array<Array<string>>;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocLink {
  kind: 'link';
  label: string;
  url: string;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocSection {
  kind: 'section';
  title: string;
  markdown: string;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocMermaid {
  kind: 'mermaid';
  code: string;
  title?: string;
  /** Left out, the diagram alone. `true` or options add a play bar. */
  player?: boolean | MermaidPlayer;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocScreenshot {
  kind: 'screenshot';
  path: string;
  alt?: string;
  /** The page's accessibility snapshot when the screenshot was taken (`story.screenshot({ aria: true })`). */
  aria?: string;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocVideo {
  kind: 'video';
  path: string;
  caption?: string;
  poster?: string;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocHtml {
  kind: 'html';
  /** Local HTML file path (exactly one of path/url/content) */
  path?: string;
  /** Remote URL rendered via iframe src (exactly one of path/url/content) */
  url?: string;
  /** Inline HTML content rendered via iframe srcdoc (exactly one of path/url/content) */
  content?: string;
  title?: string;
  /** Iframe height: number → px, string passed through (e.g. "60vh"). Default 400px. */
  height?: number | string;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocState {
  kind: 'state';
  /** Entity name ("Basket") — diff identity across steps. Unlabeled states share one lane. */
  label?: string;
  /** JSON-serializable snapshot of the state at this step. */
  value: unknown;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocStatechart {
  kind: 'statechart';
  /** The machine as an XState JSON definition: `{ id, initial, states }`. */
  machine: unknown;
  title?: string;
  /** Events to step through, each with a note. */
  walkthrough?: Array<StatechartStep>;
  /** Left out, the chart alone. `true` or options make it live. */
  player?: boolean | StatechartPlayer;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportDocCustom {
  kind: 'custom';
  type: string;
  data: unknown;
  phase: DocPhase;
  children?: Array<ReportDocEntry>;
}

export interface ReportStep {
  id: string;
  index: number;
  keyword: StepKeyword;
  text: string;
  status: TestStatus;
  durationMs: number;
  /** When the step started (epoch ms), when the adapter records it. */
  startedAtMs?: number;
  /**
   * Assertions observed or declared for this step. Absent means the adapter
   * cannot observe assertions; zero means it observed that none ran.
   */
  assertions?: number;
  errorMessage?: string;
  /** Serialized expected value of the failed assertion, when the host reports one. */
  expected?: string;
  /** Serialized actual (observed) value of the failed assertion, when the host reports one. */
  actual?: string;
  mode?: StepMode;
  docEntries: Array<ReportDocEntry>;
}

export interface ReportScenario {
  id: string;
  title: string;
  status: TestStatus;
  /**
   * True for scenarios authored with the framework's todo modifier
   * (e.g. `it.todo`): specified behavior with no implementation yet.
   * Canonical status stays "pending"; this flags why.
   */
  planned?: boolean;
  durationMs: number;
  /** When the scenario started (epoch ms), when the adapter records it. */
  startedAtMs?: number;
  tags: Array<string>;
  tickets?: Array<ReportTicket>;
  /** Product-code paths/globs this scenario exercises (project-root-relative). */
  covers?: Array<string>;
  sourceLine?: number;
  errorMessage?: string;
  errorStack?: string;
  retry: number;
  retries: number;
  docEntries: Array<ReportDocEntry>;
  steps: Array<ReportStep>;
  attachments: Array<ReportAttachment>;
  /**
   * The OTel trace the scenario ran in, when the adapter saw one. Spans other
   * processes exported under it live in the collector that received them.
   */
  traceId?: string;
  /** OTel spans for the trace waterfall (carried through from the run). */
  otelSpans?: Array<OtelSpan>;
  /** OTel logs from the scenario's trace, shown under the span that wrote them. */
  otelLogs?: Array<OtelLog>;
  /**
   * When this scenario last actually ran (epoch ms), and the commit it ran on.
   * Present when the report was assembled from accumulated runs, where the
   * run-level timestamp no longer describes every scenario in it.
   */
  lastRunAtMs?: number;
  lastRunGitSha?: string;
}

/** One entry in a feature's glossary. */
export interface ReportGlossaryTerm {
  term: string;
  definition: string;
}

export interface ReportFeature {
  id: string;
  title: string;
  sourceFile: string;
  summary: ReportSummary;
  scenarios: Array<ReportScenario>;
  /**
   * How the feature was declared. Absent when the title was derived from the
   * file name, which is what happens with no `story.feature(...)` call.
   */
  kind?: 'feature' | 'ability' | 'business-need';
  /** Markdown explaining why the feature exists and who it serves. */
  narrative?: string;
  /** Terms this feature defines. */
  glossary?: Array<ReportGlossaryTerm>;
}

export interface StoryReport {
  schemaVersion: StoryReportSchemaVersion;
  runId: string;
  startedAtMs: number;
  finishedAtMs: number;
  durationMs: number;
  projectRoot: string;
  packageVersion?: string;
  gitSha?: string;
  ci?: ReportCIInfo;
  coverage?: ReportCoverageSummary;
  summary: ReportSummary;
  features: Array<ReportFeature>;
}

export const STORY_REPORT_SCHEMA_VERSION: StoryReportSchemaVersion = '1.0';
export const STORY_REPORT_SCHEMA_MAJOR = 1 as const;
