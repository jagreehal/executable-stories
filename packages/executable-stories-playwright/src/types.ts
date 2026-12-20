/**
 * Type definitions for executable-stories-playwright.
 *
 * Shared story types are re-exported from the core package.
 * Playwright-specific types are defined here.
 */

import type { Locator, Page } from '@playwright/test';
import type { MermaidPlayer, StatechartMachine, StatechartPlayer, StatechartStep } from 'executable-stories-core/types/story';

// ============================================================================
// Re-export shared story types from core
// ============================================================================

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
// Playwright-specific doc option types (for inline docs on steps)
// ============================================================================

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
  /**
   * Path to an already-captured screenshot file. Required unless `page` is
   * given. If both are given, the fresh capture is also written to this path
   * (same as passing `path` to `page.screenshot()` directly).
   */
  path?: string;
  alt?: string;
  /**
   * Capture the screenshot directly instead of reading an existing file —
   * pass the `page` fixture and story.screenshot() takes the screenshot
   * itself. This removes the most common cause of a broken/"unavailable"
   * screenshot in reports: a `page.screenshot({ path })` call that was
   * forgotten, mistyped, or drifted out of sync with the `path` passed here.
   * Only supported on the top-level `story.screenshot()` call, not inside
   * inline step docs (`story.then(text, { screenshot: {...} })`), since those
   * run synchronously.
   */
  page?: Page;
  /** Forwarded to `page.screenshot()` when `page` is provided. Defaults to `true`. */
  fullPage?: boolean;
  /**
   * Outline these elements in the capture, e.g. the button the next step clicks.
   * Only with `page`; the page itself is left unchanged.
   */
  highlight?: Locator | Array<Locator>;
  /**
   * Cover these elements with a grey box, so dates, IDs and avatars don't change
   * the image between runs. Forwarded to `page.screenshot({ mask })`. Only with `page`.
   */
  mask?: Array<Locator>;
  /**
   * Milliseconds to stay on this screen after the capture, so a recorded walkthrough
   * holds it long enough to read. Only with `page`, and only while Playwright is
   * recording video for the page; otherwise the step moves on at once. `'auto'` holds
   * until the step has been on screen as long as its line takes to read (at least 1s).
   */
  hold?: number | 'auto';
  /**
   * Also record the page's accessibility snapshot (Playwright's `ariaSnapshot()`) beside the
   * image, so a check can read what each frame shows and what changed since the last one
   * without looking at pixels (`screenFrames` and `diffAria` in executable-stories-core).
   * It reads the page as it looks: content an open menu or dialog hides from assistive
   * technology (`aria-hidden`, `inert`) is still on screen, so it is included. Only with `page`.
   */
  aria?: boolean;
}

export interface VideoOptions {
  /** Path to the video file, relative to the report output (or an http(s) URL). */
  path: string;
  /** Caption shown beneath the player. */
  caption?: string;
  /** Path to a poster image shown before playback. */
  poster?: string;
}

export interface CustomOptions {
  type: string;
  data: unknown;
}

/** Options for html() - HTML embedded in a sandboxed iframe. Exactly one of path/url/content. */
export interface HtmlOptions {
  /** Local HTML file path (inlined into the report by default). */
  path?: string;
  /** Remote URL rendered via iframe src. */
  url?: string;
  /** Inline HTML content rendered via iframe srcdoc. */
  content?: string;
  title?: string;
  /** Iframe height: number → px, string passed through (e.g. '60vh'). Default 400px. */
  height?: number | string;
}

// ============================================================================
// Playwright-specific types
// ============================================================================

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

export interface StoryOptions {
  tags?: Array<string>;
  ticket?: TicketInput | Array<TicketInput>;
  /** Product-code paths/globs this scenario exercises (project-root-relative). */
  covers?: Array<string>;
  meta?: Record<string, unknown>;
  /** URL template for OTel trace links. Uses {traceId} placeholder. Also settable via OTEL_TRACE_URL_TEMPLATE env var. */
  traceUrlTemplate?: string;
  /** Playwright fixtures (first argument of the test callback). When set, step callbacks receive this as their first argument. */
  fixtures?: unknown;
  /**
   * Auto-promote the Playwright screen recording (requires `video: "on"` in the
   * Playwright config) into a featured inline video doc entry. The reporter
   * surfaces the recorded `.webm` so the scenario shows a playable walkthrough
   * with no per-test `story.video()` call.
   *
   * Pass the page too (`story.init({ page }, testInfo, { featureVideo: true })`)
   * and the scenario also records each click and focused field, which
   * `executable-stories video` writes into the video's manifest for zooming.
   */
  featureVideo?: boolean;
}

/** Options for story.console() – captures page console messages as a doc entry. */
export interface ConsoleOptions {
  /** The Playwright Page object (typed as unknown to avoid importing Page here). */
  page: unknown;
  /** Label shown above the console output block. Defaults to "Console". */
  label?: string;
  /** Also capture page errors (uncaught exceptions). Defaults to false. */
  includeErrors?: boolean;
}

/** Options for story.observePageErrors() */
export interface ObservePageErrorsOptions {
  /**
   * The Playwright Page object. Typed as `unknown` to avoid importing
   * `@playwright/test` from this types module; requires Playwright >= 1.56
   * for `page.pageErrors()` and `page.consoleMessages()`.
   */
  page: unknown;
  /** Label shown in docs. Defaults to "Browser Runtime Errors". */
  label?: string;
  /** Regexes for messages to suppress (known non-actionable noise). */
  ignore?: Array<RegExp>;
}

/** Options for story.attach(). */
export interface AttachmentOptions {
  name: string;
  mediaType: string;
  path?: string;
  body?: string | Buffer;
}

/** A scoped attachment stored in context. */
export interface ScopedAttachment {
  name: string;
  mediaType: string;
  path?: string;
  body?: string | Buffer;
  stepId?: string;
}
