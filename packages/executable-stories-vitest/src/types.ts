/**
 * Type definitions for executable-stories-vitest.
 *
 * Shared story types (StepKeyword, DocEntry, StoryStep, StoryMeta, etc.)
 * are imported from executable-stories-core — the single source of truth.
 * This module re-exports them and adds Vitest-specific types.
 */

import type { MermaidPlayer, StatechartMachine, StatechartPlayer, StatechartStep } from 'executable-stories-core/types/story';

// Re-export shared story types from core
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

export { STORY_META_KEY } from 'executable-stories-core/types/story';

// ============================================================================
// Ticket Input Types
// ============================================================================

/** A ticket reference: either a plain string ID or an object with id and optional url */
export type TicketInput = string | { id: string; url?: string };

// ============================================================================
// Vitest-specific Types
// ============================================================================

/**
 * Inline documentation options for step markers.
 * Pass to story.given(), story.when(), story.then() as second argument.
 *
 * @example
 * ```ts
 * story.given('valid credentials', {
 *   json: { label: 'Credentials', value: { email: 'test@example.com', password: '***' } },
 *   note: 'Password is masked for security'
 * });
 * ```
 */
export interface StoryDocs {
  /** Add a free-text note */
  note?: string;
  /** Add tag(s) for categorization */
  tag?: string | Array<string>;
  /** Add key-value pairs */
  kv?: Record<string, unknown>;
  /** Add a code block with label and optional language */
  code?: { label: string; content: string; lang?: string };
  /** Add a JSON data block with label */
  json?: { label: string; value: unknown };
  /** Capture a data snapshot of the world at this step (storyboard frame) */
  state?: { label?: string; value: unknown };
  /** Add a markdown table with label */
  table?: { label: string; columns: Array<string>; rows: Array<Array<string>> };
  /** Add a hyperlink */
  link?: { label: string; url: string };
  /** Add a titled section with markdown content */
  section?: { title: string; markdown: string };
  /** Add a Mermaid diagram with optional title */
  mermaid?: { code: string; title?: string; player?: boolean | MermaidPlayer };
  /** Draw an XState machine (its JSON definition) as a statechart with an optional walkthrough */
  statechart?: { machine: StatechartMachine; title?: string; walkthrough?: Array<StatechartStep>; player?: boolean | StatechartPlayer };
  /** Add a screenshot reference */
  screenshot?: { path: string; alt?: string };
  /** Add a video reference with optional caption and poster image */
  video?: { path: string; caption?: string; poster?: string };
  /** Embed HTML in a sandboxed iframe. Exactly one of path/url/content. */
  html?: { path?: string; url?: string; content?: string; title?: string; height?: number | string };
  /** Add a custom documentation entry */
  custom?: { type: string; data: unknown };
}

/**
 * Options for configuring a story via story.init().
 *
 * @example
 * ```ts
 * it('admin deletes user', ({ task }) => {
 *   story.init(task, {
 *     tags: ['admin', 'destructive'],
 *     ticket: 'JIRA-456'
 *   });
 * });
 * ```
 */
/** One entry in a feature's glossary. */
export interface GlossaryTerm {
  /** The term as it appears in scenario and step text. */
  term: string;
  /** What it means, in one or two sentences. */
  definition: string;
}

/** What {@link Story.feature} accepts. */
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

export interface StoryOptions {
  /** Tags for filtering and categorizing stories */
  tags?: Array<string>;
  /** Ticket/issue reference(s) for requirements traceability */
  ticket?: TicketInput | Array<TicketInput>;
  /** Product-code paths/globs this scenario exercises (project-root-relative). */
  covers?: Array<string>;
  /** Arbitrary user-defined metadata */
  meta?: Record<string, unknown>;
  /** URL template for OTel trace links. Uses {traceId} placeholder. Also settable via OTEL_TRACE_URL_TEMPLATE env var. */
  traceUrlTemplate?: string;
}

// ============================================================================
// Vitest Task Type (minimal interface)
// ============================================================================

/** Minimal Vitest suite interface for suite path extraction */
export interface VitestSuite {
  /** Suite name */
  name?: string;
  /** Parent suite (optional) */
  suite?: VitestSuite;
}

/**
 * Minimal Vitest task interface for story.init().
 * This is the { task } from it('name', ({ task }) => { ... }).
 *
 * Uses generic type parameter to be compatible with Vitest's actual TaskMeta type.
 */
export interface VitestTask<TMeta = Record<string, unknown>> {
  /** The test/task name */
  name: string;
  /** Task metadata object where we store story data */
  meta: TMeta;
  /** Parent suite (optional) */
  suite?: VitestSuite;
  /** The test file (optional) */
  file?: { name?: string };
}
