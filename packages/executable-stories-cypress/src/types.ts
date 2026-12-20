/**
 * Shared types between browser (story-api) and Node (store, reporter).
 * No Cypress or Node-only imports so both environments can use them.
 */

// Import shared types for local use and re-export
import type {
  MermaidPlayer,
  StatechartMachine,
  StatechartPlayer,
  StatechartStep,
  StepKeyword as _StepKeyword,
  StoryMeta as _StoryMeta,
} from 'executable-stories-core/types/story';

// Re-export shared types for convenience (type-only to keep browser-safe)
export type {
  StepKeyword,
  StepMode,
  DocPhase,
  DocEntry,
  StoryStep,
  StoryMeta,
  NormalizedTicket,
  MermaidPlayer,
  StatechartMachine,
  StatechartPlayer,
  StatechartStep,
} from 'executable-stories-core/types/story';

// ============================================================================
// Ticket Input Types
// ============================================================================

/** A ticket reference: either a plain string ID or an object with id and optional url */
export type TicketInput = string | { id: string; url?: string };

// Local aliases for use within this file
type StoryMeta = _StoryMeta;

/** Scoped attachment stored in context. */
export interface ScopedAttachment {
  name: string;
  mediaType: string;
  path?: string;
  body?: string | Buffer;
  encoding?: 'BASE64' | 'IDENTITY';
  charset?: string;
  fileName?: string;
  stepIndex?: number;
  stepId?: string;
}

/** Payload sent from browser to Node via cy.task for the reporter to merge with run results */
/** One entry in a feature's glossary. */
export interface GlossaryTerm {
  /** The term as it appears in scenario and step text. */
  term: string;
  /** What it means, in one or two sentences. */
  definition: string;
}

/** What `story.feature(...)` accepts. */
export interface FeatureInput {
  /** Heading for the feature. */
  title: string;
  /**
   * How to introduce it. `ability` frames the feature as something a person can
   * now do; `business-need` covers cross-cutting concerns like security or
   * performance that no single user asks for. Defaults to `feature`.
   */
  kind?: "feature" | "ability" | "business-need";
  /** Markdown explaining why the feature exists and who it serves. */
  narrative?: string;
  /** Tags applied to every scenario in the file. */
  tags?: Array<string>;
  /** Terms this feature defines, linked wherever they appear in the report. */
  glossary?: Array<GlossaryTerm>;
}

export interface RecordMetaPayload {
  specRelative: string;
  titlePath: Array<string>;
  meta: StoryMeta;
  attachments?: Array<ScopedAttachment>;
  otelSpans?: ReadonlyArray<Record<string, unknown>>;
  /** Feature declaration from story.feature(), when the spec made one. */
  feature?: FeatureInput;
  /** The story's step checklist, sent for a failed test so the reporter can print it. */
  failureTrail?: string;
  /** The Cypress project that ran the test, so a run's stories can be told from another checkout's. */
  projectRoot?: string;
}

/** All inline doc options that can be passed to step markers. */
export interface StoryDocs {
  note?: string;
  tag?: string | Array<string>;
  kv?: Record<string, unknown>;
  json?: JsonOptions;
  state?: StateOptions;
  table?: TableOptions;
  link?: LinkOptions;
  code?: CodeOptions;
  section?: SectionOptions;
  mermaid?: MermaidOptions;
  statechart?: StatechartOptions;
  screenshot?: ScreenshotOptions;
  video?: VideoOptions;
  html?: HtmlOptions;
  custom?: CustomOptions;
}

/** Options for story.init(). */
export interface StoryOptions {
  tags?: Array<string>;
  ticket?: TicketInput | Array<TicketInput>;
  /** Product-code paths/globs this scenario exercises (project-root-relative). */
  covers?: Array<string>;
  meta?: Record<string, unknown>;
  traceUrlTemplate?: string;
}

/** Options for story.attach(). */
export interface AttachmentOptions {
  name: string;
  mediaType: string;
  path?: string;
  body?: string | Buffer;
}

export interface KvOptions {
  label: string;
  value: unknown;
}

export interface JsonOptions {
  label: string;
  value: unknown;
}

export interface StateOptions {
  /** Optional snapshot name. Consecutive states with the same label are diffed downstream. */
  label?: string;
  /** JSON-serializable snapshot of the world at this step. */
  value: unknown;
}

export interface CodeOptions {
  label: string;
  content: string;
  lang?: string;
}

export interface TableOptions {
  label: string;
  columns: Array<string>;
  rows: Array<Array<string>>;
}

export interface LinkOptions {
  label: string;
  url: string;
}

export interface SectionOptions {
  title: string;
  markdown: string;
}

export interface MermaidOptions {
  code: string;
  title?: string;
  /** Left out, the diagram alone. `true` adds a play bar; an object changes it. */
  player?: boolean | MermaidPlayer;
}

/** Options for statechart() - an XState machine readers can step through */
export interface StatechartOptions {
  /** The machine as an XState config: `{ id, initial, states }`. From a live machine, pass `machine.config`. */
  machine: StatechartMachine;
  title?: string;
  /** Events to step through, each with an optional note. */
  walkthrough?: Array<StatechartStep>;
  /** Left out, the chart alone. `true` makes it live; an object changes it. */
  player?: boolean | StatechartPlayer;
}

export interface ScreenshotOptions {
  path: string;
  alt?: string;
}

export interface VideoOptions {
  path: string;
  caption?: string;
  poster?: string;
}

/** Options for html() - HTML embedded in a sandboxed iframe. Exactly one of path/url/content. */
export interface HtmlOptions {
  /** Local HTML file path (inlined into the report by default) */
  path?: string;
  /** Remote URL rendered via iframe src */
  url?: string;
  /** Inline HTML content rendered via iframe srcdoc */
  content?: string;
  title?: string;
  /** Iframe height: number → px, string passed through (e.g. '60vh'). Default 400px. */
  height?: number | string;
}

export interface CustomOptions {
  type: string;
  data: unknown;
}
