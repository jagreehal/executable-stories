/**
 * Story types — the shared vocabulary for all framework adapters.
 *
 * These types were previously in executable-stories-core.
 * They now live in formatters so every adapter can import them
 * from the same place that defines RawRun (the output contract).
 */

import type { OtelLog, OtelSpan } from "./otel.js";

// ============================================================================
// Step Keywords
// ============================================================================

/** BDD step keywords for scenario documentation */
export type StepKeyword = "Given" | "When" | "Then" | "And" | "But";

/** Step execution mode for docs rendering */
export type StepMode = "normal" | "skip" | "only" | "todo" | "fails" | "concurrent";

// ============================================================================
// Doc Entry Types
// ============================================================================

/** Phase tracks when the doc entry was added */
export type DocPhase = "static" | "runtime";

/** One step of a statechart walkthrough: the event to send, and what it shows. */
export interface StatechartStep {
  /** The event's type, such as `SUBMIT`. */
  event: string;
  note?: string;
}

/**
 * How a diagram plays in the HTML report. Leave `player` out for the diagram
 * alone; `true` adds a play bar; an object changes the defaults.
 */
export interface MermaidPlayer {
  /**
   * The buttons: `playback`, `viewer` (zoom only), `full`, `none`, or button names separated by spaces,
   * such as `"previous next"`. Defaults to play, restart, previous, next, speed and zoom.
   */
  controls?: string;
  /** `interactive` lets the reader choose the path at each branch. Defaults to `sequential`. */
  mode?: "sequential" | "interactive";
  /** Show each `%% narrate` line under the diagram. Defaults to true. */
  narration?: boolean;
  /** Show "Step 1 of 3". Defaults to true. */
  progress?: boolean;
  /** Show the narration over the diagram, like subtitles. */
  captions?: boolean;
  /** List the steps, each a link to that point. */
  chapters?: boolean;
  /** Highlight each word as it is spoken. */
  karaoke?: boolean;
  minimap?: boolean;
  /** Start when the diagram loads. */
  autoplay?: boolean;
  /** Keep the current step in the middle of the view. */
  autoCenter?: boolean;
  /** Playback speed, up to 10. */
  speed?: number;
  /** Milliseconds per step. */
  stepMs?: number;
  /** The step to open on, counting from 0. */
  step?: number;
  /** Diagram scale: 1 is its natural size. */
  size?: number;
  /** Read the narration aloud in the browser's voice. */
  speak?: boolean;
  /** Part of the browser voice's name. */
  voice?: string;
}

/** The same choice for a statechart: leave `player` out for the chart alone. */
export interface StatechartPlayer {
  /** Show the zoom, pan, reset and full-screen buttons. Defaults to true only when there is no walkthrough. */
  toolbar?: boolean;
  /** Start the walkthrough when the chart loads. */
  autoplay?: boolean;
  /** Read each note aloud in the browser's voice. */
  speak?: boolean;
  /** Part of the browser voice's name. */
  voice?: string;
  /** Speaking rate, 0.1 to 10. */
  rate?: number;
}

/**
 * An XState machine config as plain data: `{ id, initial, states }`. From a live
 * machine pass `machine.config`; `machine.toJSON()` is a different, internal shape.
 * A report draws data only, so inline functions are not run.
 */
export interface StatechartMachine {
  id?: string;
  /** The first state's name. XState also allows a transition object here. */
  initial?: unknown;
  /** "atomic", "compound", "parallel", "final" or "history". A string, so a plain `const` machine type-checks. */
  type?: string;
  /** Each state is a node of the same shape. */
  states?: Record<string, StatechartMachine>;
  on?: Record<string, StatechartTransition | undefined>;
  always?: StatechartTransition;
  after?: Record<string, StatechartTransition | undefined>;
  invoke?: unknown;
  entry?: unknown;
  exit?: unknown;
  context?: unknown;
  description?: string;
  tags?: string | ReadonlyArray<string>;
  meta?: unknown;
  output?: unknown;
  version?: string;
}

/** Where an event leads: a target state, a transition object, or guarded candidates in order. */
export type StatechartTransition =
  | string
  | StatechartTransitionObject
  | ReadonlyArray<string | StatechartTransitionObject | undefined>;

export interface StatechartTransitionObject {
  target?: string | ReadonlyArray<string>;
  guard?: unknown;
  actions?: unknown;
  description?: string;
  reenter?: boolean;
  meta?: unknown;
}

/** Union type for all documentation entry kinds */
export type DocEntry =
  | { kind: "note"; text: string; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "tag"; names: Array<string>; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "kv"; label: string; value: unknown; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "code"; label: string; content: string; lang?: string; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "table"; label: string; columns: Array<string>; rows: Array<Array<string>>; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "link"; label: string; url: string; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "section"; title: string; markdown: string; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "mermaid"; code: string; title?: string; player?: boolean | MermaidPlayer; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "screenshot"; path: string; alt?: string; aria?: string; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "video"; path: string; caption?: string; poster?: string; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "html"; path?: string; url?: string; content?: string; title?: string; height?: number | string; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "state"; label?: string; value: unknown; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "statechart"; machine: unknown; title?: string; walkthrough?: Array<StatechartStep>; player?: boolean | StatechartPlayer; phase: DocPhase; children?: Array<DocEntry> }
  | { kind: "custom"; type: string; data: unknown; phase: DocPhase; children?: Array<DocEntry> };

// ============================================================================
// Story Step
// ============================================================================

/**
 * A single step in a scenario with its documentation entries.
 */
export interface StoryStep {
  /** Stable internal ID (auto-generated at creation, e.g., "step-0") */
  id?: string;
  /** The BDD keyword (Given, When, Then, And, But) */
  keyword: StepKeyword;
  /** The step description text */
  text: string;
  /** Step execution mode for docs rendering */
  mode?: StepMode;
  /** Rich documentation entries attached to this step */
  docs?: Array<DocEntry>;
  /** Opt-in step duration in milliseconds */
  durationMs?: number;
  /** When the step started (epoch ms), so it can be lined up with a recording */
  startedAtMs?: number;
  /** Whether this step wrapped a function body (step.fn / step.step) vs a text marker */
  wrapped?: boolean;
  /**
   * Assertions observed while this step ran.
   *
   * Absent means the adapter cannot see assertions at all, which is not the
   * same as having seen none: `0` is a finding, absent is a capability gap.
   */
  assertions?: number;
}

// ============================================================================
// Ticket Reference
// ============================================================================

/** A ticket reference with an optional direct URL */
export interface NormalizedTicket {
  /** Ticket identifier (e.g., "JIRA-123", "PAY-1042") */
  id: string;
  /** Direct URL to the ticket (overrides ticketUrlTemplate) */
  url?: string;
}

// ============================================================================
// Story Metadata
// ============================================================================

/**
 * Metadata for a complete scenario, attached to test metadata.
 * Used by reporters to generate documentation.
 */
export interface StoryMeta {
  /** The scenario title (from test name) */
  scenario: string;
  /** All steps in this scenario */
  steps: Array<StoryStep>;
  /** Tags for filtering and categorization */
  tags?: Array<string>;
  /** Ticket/issue references (normalized to array) */
  tickets?: Array<NormalizedTicket>;
  /** Product-code paths/globs this scenario exercises (project-root-relative). */
  covers?: Array<string>;
  /** User-defined metadata */
  meta?: Record<string, unknown>;
  /** Parent describe/suite names for hierarchical grouping */
  suitePath?: Array<string>;
  /** Story-level docs (before any steps) */
  docs?: Array<DocEntry>;
  /** Order in which story.init() was called (for source ordering) */
  sourceOrder?: number;
  /** OTel spans from autotel for trace waterfall rendering */
  otelSpans?: Array<OtelSpan>;
  /** OTel logs from the scenario's trace, rendered under the span that wrote them */
  otelLogs?: Array<OtelLog>;
  /** When the scenario started (epoch ms): `story.init()` */
  startedAtMs?: number;
  /** Set when the scenario was screen-recorded (Playwright `featureVideo`) */
  recording?: StoryRecording;
}

/** Where the viewer's eye goes in a recording: a click, or a field taking focus (fill, typing). */
export interface AttentionPoint {
  /** Epoch ms */
  at: number;
  /** CSS pixels in the page */
  x: number;
  y: number;
  kind: "click" | "focus";
  /** Share of the page (0 to 1) the clicked or focused element covers; a video skips zooming to a big one. Absent inside iframes */
  cover?: number;
  /** The page size when it happened; a test can resize the page partway through */
  viewport?: { width: number; height: number };
  /** A finger, not a mouse: a tap, or any click on a touch device. A video draws a fingertip, not an arrow */
  touch?: boolean;
}

/** A key typed while recording, for a video's typing sounds. */
export interface KeyPress {
  /** Epoch ms */
  at: number;
  key: "key" | "space" | "enter";
  /** Characters a fill put in at once; absent for a single key press */
  count?: number;
}

/** What a screen recording needs to line up with its scenario. */
export interface StoryRecording {
  /** When recording began (epoch ms) */
  startedAtMs?: number;
  /** Page size in CSS pixels at the start; a point's own `viewport` wins */
  viewport?: { width: number; height: number };
  attention: Array<AttentionPoint>;
  /** Keys typed while recording: one per key press, or one per fill with how many characters it put in */
  keys?: Array<KeyPress>;
  /** Each address the page showed, from when it showed it (epoch ms): navigations and client-side route changes */
  pages?: Array<{ at: number; url: string }>;
}

/** Key used to store StoryMeta in test metadata */
export const STORY_META_KEY = "story";
