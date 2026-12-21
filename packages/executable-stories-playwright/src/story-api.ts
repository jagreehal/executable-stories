/**
 * Playwright story.* API for executable-stories.
 *
 * Uses native Playwright test() with opt-in documentation:
 *
 * @example
 * ```ts
 * import { test, expect } from '@playwright/test';
 * import { story } from 'executable-stories-playwright';
 *
 * test.describe('Calculator', () => {
 *   test('adds two numbers', async ({ page }, testInfo) => {
 *     story.init(testInfo);
 *
 *     story.given('two numbers 5 and 3');
 *     const a = 5;
 *     const b = 3;
 *
 *     story.when('I add them together');
 *     const result = a + b;
 *
 *     story.then('the result is 8');
 *     expect(result).toBe(8);
 *   });
 * });
 * ```
 */

import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type {
  FileChooser,
  Frame,
  Locator,
  Page,
  PlaywrightTestArgs,
  PlaywrightTestOptions,
  TestInfo,
} from '@playwright/test';
import { buildHtmlDocEntry } from 'executable-stories-core/utils/doc-builders';
import {
  resolveTraceUrl,
  tryGetActiveOtelContext,
} from 'executable-stories-core/utils/otel-detect';
import { isAsyncFunction, runStep } from './step-runner';
import { TRAIL_ANNOTATION, type TrailState } from './step-trail';
import type { TestStepInfo } from './step-runner';
import type {
  AttachmentOptions,
  CodeOptions,
  ConsoleOptions,
  CustomOptions,
  DocEntry,
  FeatureInput,
  HtmlOptions,
  JsonOptions,
  KvOptions,
  LinkOptions,
  MermaidOptions,
  StatechartOptions,
  NormalizedTicket,
  ObservePageErrorsOptions,
  ScopedAttachment,
  ScreenshotOptions,
  SectionOptions,
  StateOptions,
  StepKeyword,
  StoryDocs,
  StoryMeta,
  StoryOptions,
  StoryStep,
  TableOptions,
  TicketInput,
  VideoOptions,
} from './types';

// Re-export types for consumers
export type {
  StoryMeta,
  StoryStep,
  DocEntry,
  StepKeyword,
  StoryDocs,
  StoryOptions,
  AttachmentOptions,
} from './types';

// ============================================================================
// Internal types
// ============================================================================

/** Fixture type for step callbacks: Playwright test args + options; custom extend() fixtures as unknown. */
type PlaywrightFixtures = PlaywrightTestArgs &
  PlaywrightTestOptions &
  Record<string, unknown>;

interface TimerEntry {
  start: number;
  stepIndex?: number;
  stepId?: string;
  consumed: boolean;
}

interface StoryContext {
  meta: StoryMeta;
  currentStep: StoryStep | null;
  stepCounter: number;
  attachments: Array<ScopedAttachment>;
  activeTimers: Map<number, TimerEntry>;
  timerCounter: number;
  fixtures?: Record<string, unknown>;
  /** Trace-link URL template, captured at init for later use by attachSpans. */
  traceUrlTemplate?: string;
  /**
   * Marker step awaiting its assertion count.
   *
   * A marker states the claim and the assertion follows it, so the count is
   * only known once the next step starts or the test ends.
   */
  pendingStep: StoryStep | null;
  /** Assertion counter reading taken when {@link pendingStep} was created. */
  pendingFrom?: number;
  /** Steps a soft assertion failed in. */
  failedSteps: Set<StoryStep>;
  /** The wrapped step whose body threw, until another step starts (the throw was caught). */
  thrownStep?: StoryStep;
  /** How many of `testInfo.errors` have been charged to a step so far. */
  errorsSeen: number;
}

/**
 * Playwright's live per-test assertion counter, or undefined when unreadable.
 *
 * Undefined is not zero: it means we could not observe, and the report must not
 * report an unobserved step as one that asserted nothing.
 */
function readAssertionCount(): number | undefined {
  try {
    // Playwright <= 1.61 kept a live counter on expect's state.
    const state = (
      expect as unknown as {
        getState?: () => { assertionCalls?: number };
      }
    ).getState?.();

    if (typeof state?.assertionCalls === 'number') {
      return state.assertionCalls;
    }

    // 1.62 removed it. Every assertion is still recorded as a step with
    // category 'expect', so the running total is the number of those.
    // This reads a Playwright internal (`_stepMap`), the same bargain the
    // removed counter was. If it goes too, the count degrades to undefined —
    // "unobserved", never a false zero — and the reporter simply omits it.
    const stepMap = (
      test.info() as unknown as {
        _stepMap?: Map<unknown, { category?: string }>;
      }
    )._stepMap;

    if (!stepMap) {
      return undefined;
    }

    let assertions = 0;

    for (const step of stepMap.values()) {
      if (step.category === 'expect') {
        assertions += 1;
      }
    }

    return assertions;
  } catch {
    return undefined;
  }
}

/** Record how many assertions ran between `before` and now. */
function recordAssertions(step: StoryStep, before: number | undefined): void {
  if (before === undefined) {
    return;
  }

  const after = readAssertionCount();

  if (after === undefined || after < before) {
    return;
  }

  step.assertions = after - before;
}

/**
 * Close off the marker step waiting on a count.
 *
 * Registered as a `test.afterEach` below so the last marker in a test still
 * collects the assertions written after it, before the reporter reads the
 * annotation in onTestEnd.
 */
function flushPendingAssertions(): void {
  const ctx = activeContext;

  if (!ctx) {
    return;
  }

  const step = ctx.pendingStep;
  const before = ctx.pendingFrom;
  ctx.pendingStep = null;
  ctx.pendingFrom = undefined;

  if (!step) {
    return;
  }

  recordAssertions(step, before);
  syncAnnotationToTest();
}

try {
  // Registering from this module keeps the hook and the context together; a
  // spec importing the story API is enough to install it.
  test.afterEach(() => {
    flushPendingAssertions();
  });
} catch {
  // Imported outside a Playwright test file (tooling, the reporter): there is
  // no suite to register against and nothing to flush.
}

/**
 * Charge the errors Playwright recorded since the last check to `step`. Soft
 * assertions add to `testInfo.errors` without throwing, so this is how a step
 * whose `expect.soft` failed gets its ✗. A marker owns the errors raised after
 * it, until the next step starts; a wrapped step owns those raised in its body.
 */
function claimErrors(ctx: StoryContext, step: StoryStep | undefined): void {
  const count = activeTestInfo?.errors.length ?? ctx.errorsSeen;

  if (count > ctx.errorsSeen && step) {
    ctx.failedSteps.add(step);
  }

  ctx.errorsSeen = count;
}

/** The last step, when it is a marker: the code after it is checking its claim. */
function lastMarker(ctx: StoryContext): StoryStep | undefined {
  const last = ctx.meta.steps[ctx.meta.steps.length - 1];

  return last && !last.wrapped ? last : undefined;
}

/**
 * A new step started, so a throw from an earlier wrapped step was caught and
 * the test went on: that step no longer owns the failure.
 */
function startStep(ctx: StoryContext): void {
  claimErrors(ctx, lastMarker(ctx));
  ctx.thrownStep = undefined;
}

/** A wrapped body threw. Nested steps keep the innermost one that threw. */
function markThrown(ctx: StoryContext, step: StoryStep): void {
  claimErrors(ctx, step);
  ctx.thrownStep ??= step;
}

// ============================================================================
// Playwright-specific context
// ============================================================================

/** Active story context - set by story.init() */
let activeContext: StoryContext | null = null;

/** Reference to testInfo for attaching metadata */
let activeTestInfo: TestInfo | null = null;

/** Counter to track source order of stories (increments on each story.init call) */
let sourceOrderCounter = 0;

/**
 * Get the current story context. Throws if story.init() wasn't called.
 */
function getContext(): StoryContext {
  if (!activeContext) {
    throw new Error(
      "story.init(testInfo) must be called first. Use: test('name', async ({ page }, testInfo) => { story.init(testInfo); ... });",
    );
  }

  return activeContext;
}

// ============================================================================
// Helper functions (inlined from core)
// ============================================================================

function normalizeTickets(
  ticket: TicketInput | Array<TicketInput> | undefined,
): Array<NormalizedTicket> | undefined {
  if (!ticket) {
    return undefined;
  }

  const arr = Array.isArray(ticket) ? ticket : [ticket];

  return arr.map((t) => (typeof t === 'string' ? { id: t } : t));
}

function convertStoryDocsToEntries(docs: StoryDocs): Array<DocEntry> {
  const entries: Array<DocEntry> = [];

  if (docs.note) {
    entries.push({ kind: 'note', text: docs.note, phase: 'runtime' });
  }

  if (docs.tag) {
    const names = Array.isArray(docs.tag) ? docs.tag : [docs.tag];
    entries.push({ kind: 'tag', names, phase: 'runtime' });
  }

  if (docs.kv) {
    for (const [label, value] of Object.entries(docs.kv)) {
      entries.push({ kind: 'kv', label, value, phase: 'runtime' });
    }
  }

  if (docs.code) {
    entries.push({
      kind: 'code',
      label: docs.code.label,
      content: docs.code.content,
      lang: docs.code.lang,
      phase: 'runtime',
    });
  }

  if (docs.json) {
    entries.push({
      kind: 'code',
      label: docs.json.label,
      content: JSON.stringify(docs.json.value, null, 2),
      lang: 'json',
      phase: 'runtime',
    });
  }

  if (docs.state) {
    warnIfStateLarge(docs.state.label, docs.state.value);
    entries.push({
      kind: 'state',
      label: docs.state.label,
      value: docs.state.value,
      phase: 'runtime',
    });
  }

  if (docs.table) {
    entries.push({
      kind: 'table',
      label: docs.table.label,
      columns: docs.table.columns,
      rows: docs.table.rows,
      phase: 'runtime',
    });
  }

  if (docs.link) {
    entries.push({
      kind: 'link',
      label: docs.link.label,
      url: docs.link.url,
      phase: 'runtime',
    });
  }

  if (docs.section) {
    entries.push({
      kind: 'section',
      title: docs.section.title,
      markdown: docs.section.markdown,
      phase: 'runtime',
    });
  }

  if (docs.mermaid) {
    entries.push({
      kind: 'mermaid',
      code: docs.mermaid.code,
      title: docs.mermaid.title,
      player: docs.mermaid.player,
      phase: 'runtime',
    });
  }

  if (docs.statechart) {
    entries.push({ kind: 'statechart', ...docs.statechart, phase: 'runtime' });
  }

  if (docs.screenshot) {
    if (docs.screenshot.page) {
      throw new Error(
        'story.screenshot({ page }) is not supported inside inline step docs ' +
          '(e.g. story.then(text, { screenshot: { page } })) because capturing a ' +
          'screenshot is asynchronous and step markers run synchronously. Call ' +
          'story.screenshot({ page, alt }) as its own statement instead.',
      );
    }

    if (!docs.screenshot.path) {
      throw new Error(
        'story docs screenshot requires a `path` (or use story.screenshot({ page }) instead).',
      );
    }

    entries.push({
      kind: 'screenshot',
      // Inline file bytes as a `data:` URI here too — this is the same
      // capture-vs-cleanup race that story.screenshot() guards against, and
      // this path used to skip it, so a screenshot passed via inline step
      // docs would silently never embed no matter how the file was captured.
      path: inlineScreenshotIfPossible(docs.screenshot.path),
      alt: docs.screenshot.alt,
      phase: 'runtime',
    });
  }

  if (docs.video) {
    entries.push({
      kind: 'video',
      path: docs.video.path,
      caption: docs.video.caption,
      poster: docs.video.poster,
      phase: 'runtime',
    });
  }

  if (docs.html) {
    entries.push(buildHtmlEntry(docs.html));
  }

  if (docs.custom) {
    entries.push({
      kind: 'custom',
      type: docs.custom.type,
      data: docs.custom.data,
      phase: 'runtime',
    });
  }

  return entries;
}

/**
 * Capture-time inlining for the html doc kind. Playwright is the only adapter
 * that pre-resolves a source before building the entry; the exactly-one-of rule
 * and the entry shape come from the canonical `buildHtmlDocEntry`.
 *
 * An *absolute* local path (e.g. `/home/runner/work/.../x.html`, or anything
 * under `testInfo.outputPath()`) is read now and inlined as iframe srcdoc: that
 * path 404s once the HTML report is downloaded as a CI artifact and opened on
 * another machine, so we capture the bytes while they exist — the same
 * reasoning as screenshot data-URI inlining.
 *
 * A *relative* path is left as-is so it behaves exactly like the Vitest adapter:
 * the formatter reads it at format time (default), or copies it as a hashed
 * asset under `assetMode: "copy"`. Inlining relative paths early would needlessly
 * foreclose copy mode. The embedded HTML must be self-contained (single-file):
 * relative references to sibling CSS/JS are not rewritten (directory bundling is planned).
 */
function buildHtmlEntry(options: HtmlOptions): DocEntry {
  let { path: htmlPath, content } = options;

  // Only inline when `path` is the lone source: that keeps an invalid
  // multi-source call (e.g. path + content) reaching the canonical validator
  // instead of being silently "fixed" by overwriting content from disk. Listing
  // `htmlPath !== undefined` first in the chain narrows it for the rest.
  if (
    htmlPath !== undefined &&
    options.url === undefined &&
    content === undefined &&
    !/^https?:/i.test(htmlPath) &&
    path.isAbsolute(htmlPath)
  ) {
    try {
      if (fs.existsSync(htmlPath)) {
        content = fs.readFileSync(htmlPath, 'utf8');
        htmlPath = undefined;
      }
    } catch {
      // keep the path — the formatter retries at format time
    }
  }

  return buildHtmlDocEntry({ ...options, path: htmlPath, content });
}

const SCREENSHOT_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
};

/**
 * Read a screenshot file and return a `data:` URI; fall back to the original
 * path on any failure (remote URL, missing file, unknown extension).
 *
 * A missing/unreadable local path almost always means the screenshot was
 * never taken at that path — e.g. `story.screenshot({ path })` called without
 * a preceding `page.screenshot({ path })`, or the two paths drifted apart.
 * That failure otherwise surfaces minutes later as a broken image in a PR
 * comment or a "Screenshot unavailable" placeholder in the HTML report, far
 * from the line that caused it — so warn immediately, at the call site.
 */
function inlineScreenshotIfPossible(filePath: string): string {
  if (/^(?:https?:|data:)/i.test(filePath)) {
    return filePath;
  }

  const ext = path.extname(filePath).slice(1).toLowerCase();
  const mime = SCREENSHOT_MIME_BY_EXT[ext];

  if (!mime) {
    return filePath;
  }

  try {
    if (!fs.existsSync(filePath)) {
      warnScreenshotUnavailable(filePath);

      return filePath;
    }

    const buf = fs.readFileSync(filePath);

    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch (err) {
    warnScreenshotUnavailable(filePath, err);

    return filePath;
  }
}

function warnScreenshotUnavailable(filePath: string, cause?: unknown): void {
  const causeMessage =
    cause instanceof Error ? cause.message : cause ? String(cause) : undefined;

  console.warn(
    `[executable-stories-playwright] story.screenshot(): could not read "${filePath}" — ` +
      'the report will show a "Screenshot unavailable" placeholder instead of the image. ' +
      'Make sure a screenshot is written to this exact path before story.screenshot() runs ' +
      '(e.g. `await page.screenshot({ path })`), or capture it directly with ' +
      '`story.screenshot({ page, alt })`.' +
      (causeMessage ? ` Cause: ${causeMessage}` : ''),
  );
}

/**
 * story.video() never reads/inlines the file (video bytes are too large for
 * a `data:` URI) — it always defers to the formatter's asset bundler, which
 * runs later, at report-generation time. A *relative* path is legitimately
 * unresolvable yet (the bundler resolves it against the report output), so
 * this only warns for an *absolute* local path missing right now — that can
 * never resolve later either, since it's not relative to anything the
 * bundler controls. The most common cause: passing a path nothing has
 * written to (e.g. a typo, or the video hasn't finished flushing to disk —
 * see Playwright's `page.video()?.path()`, which resolves only after
 * `page.close()`).
 */
function warnIfAbsoluteVideoPathMissing(filePath: string): void {
  if (/^(?:https?:|data:)/i.test(filePath)) {
    return;
  }

  if (!path.isAbsolute(filePath)) {
    return;
  }

  if (fs.existsSync(filePath)) {
    return;
  }

  console.warn(
    `[executable-stories-playwright] story.video(): "${filePath}" does not exist yet. ` +
      'Video bytes are never inlined, so this exact path must resolve to a real file by the time the ' +
      'report is built, or the report will show a "Video unavailable" placeholder instead of the clip.',
  );
}

/**
 * Warn (non-fatal) when a state snapshot serializes past 100KB — the entry is
 * still recorded, but a projection is usually what the storyboard needs.
 */
function warnIfStateLarge(label: string | undefined, value: unknown): void {
  try {
    const len = JSON.stringify(value)?.length ?? 0;

    if (len > 100_000) {
      console.warn(
        `[executable-stories] state "${label ?? ''}" is ${Math.round(len / 1024)}KB — consider capturing a projection`,
      );
    }
  } catch {
    // Non-serializable value: recorded as-is, size unknown.
  }
}

function attachDoc(entry: DocEntry, children?: Array<DocEntry>): DocEntry {
  const ctx = getContext();

  if (children && children.length > 0) {
    entry.children = children;
    const childSet = new Set<DocEntry>(children);

    const filterDocs = (docs: Array<DocEntry>) =>
      docs.filter((d) => !childSet.has(d));

    // Remove children from ALL containers (story-level + every step)
    ctx.meta.docs = filterDocs(ctx.meta.docs ?? []);

    for (const step of ctx.meta.steps) {
      if (step.docs) {
        step.docs = filterDocs(step.docs);
      }
    }
  }

  if (ctx.currentStep) {
    ctx.currentStep.docs ??= [];
    ctx.currentStep.docs.push(entry);
  } else {
    ctx.meta.docs ??= [];
    ctx.meta.docs.push(entry);
  }

  syncAnnotationToTest();

  return entry;
}

// ============================================================================
// Suite path extraction
// ============================================================================

/**
 * Extract the suite path from testInfo.titlePath.
 * Playwright's titlePath includes: [projectName, ...describeTitles, testTitle]
 * We want just the describe titles (excluding project and test name).
 */
function extractSuitePath(testInfo: TestInfo): Array<string> | undefined {
  const titlePath = testInfo.titlePath;

  if (titlePath.length <= 2) {
    return undefined;
  }

  const suitePath = titlePath.slice(1, -1);

  return suitePath.length > 0 ? suitePath : undefined;
}

// ============================================================================
// Step markers
// ============================================================================

function createStepMarker(keyword: StepKeyword) {
  function stepMarker(text: string, docs?: StoryDocs): void;
  function stepMarker(text: string, children: Array<DocEntry>): void;
  function stepMarker<T>(
    text: string,
    body: (fixtures: PlaywrightFixtures, step?: TestStepInfo) => T,
  ): T;
  function stepMarker<T>(
    text: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    docsOrBody?: StoryDocs | Array<DocEntry> | ((...args: Array<any>) => T),
  ): T | void {
    const ctx = getContext();
    const isCallback = typeof docsOrBody === 'function';
    const isChildrenArray = Array.isArray(docsOrBody);

    const resolvedKeyword: StepKeyword =
      (keyword === 'Given' || keyword === 'When' || keyword === 'Then') &&
      ctx.meta.steps.some((s) => s.keyword === keyword)
        ? 'And'
        : keyword;

    let stepDocs: Array<DocEntry> = [];

    if (!isCallback && !isChildrenArray && docsOrBody) {
      stepDocs = convertStoryDocsToEntries(docsOrBody as StoryDocs);
    }

    const step: StoryStep = {
      id: `step-${ctx.stepCounter++}`,
      startedAtMs: Date.now(),
      keyword: resolvedKeyword,
      text,
      docs: stepDocs,
      ...(isCallback ? { wrapped: true } : {}),
    };

    // Close the previous marker before this step's own assertions begin.
    flushPendingAssertions();
    startStep(ctx);

    ctx.meta.steps.push(step);
    ctx.currentStep = step;

    if (!isCallback) {
      ctx.pendingStep = step;
      ctx.pendingFrom = readAssertionCount();
    }

    syncAnnotationToTest();

    // Handle DocEntry[] children: attach as step docs and deduplicate from story-level
    if (isChildrenArray) {
      const children = docsOrBody as Array<DocEntry>;

      if (children.length > 0) {
        const childSet = new Set<DocEntry>(children);
        // Deduplicate from story-level docs
        ctx.meta.docs = (ctx.meta.docs ?? []).filter((d) => !childSet.has(d));

        // Deduplicate from step docs of earlier steps
        for (const prevStep of ctx.meta.steps) {
          if (prevStep !== step && prevStep.docs) {
            prevStep.docs = prevStep.docs.filter((d) => !childSet.has(d));
          }
        }

        step.docs = [...(step.docs ?? []), ...children];
      }

      syncAnnotationToTest();

      return;
    }

    if (!isCallback) {
      return;
    }

    const body = docsOrBody as (
      fixtures?: PlaywrightFixtures,
      stepInfo?: TestStepInfo,
    ) => T;

    const label = `${step.keyword}: ${text}`;
    const start = performance.now();
    const assertionsBefore = readAssertionCount();

    // ── Async or stepInfo-aware callbacks: route through runStep() for Playwright-native integrations ──
    // Integrations: screencast chapters (v1.59), test.step/TestStepInfo (v1.51),
    // tracing.group (v1.49). Activated when fixtures are available AND either:
    //   1. callback is an async function, OR
    //   2. callback expects TestStepInfo (arity >= 2)
    if (
      ctx.fixtures !== undefined &&
      (isAsyncFunction(body) || body.length >= 2)
    ) {
      const fixtures = ctx.fixtures as Record<string, unknown>;

      const result = runStep(
        label,
        body as unknown as (
          fixtures: Record<string, unknown>,
          step?: TestStepInfo,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ) => Promise<any>,
        fixtures,
      );

      return result.then(
        (val: T) => {
          step.durationMs = performance.now() - start;
          claimErrors(ctx, step);
          recordAssertions(step, assertionsBefore);
          syncAnnotationToTest();

          return val;
        },
        (err: unknown) => {
          step.durationMs = performance.now() - start;
          recordAssertions(step, assertionsBefore);
          markThrown(ctx, step);
          syncAnnotationToTest();
          throw err;
        },
      ) as T;
    }

    // ── Sync callbacks or no-fixture context: existing behaviour ─────────────
    try {
      const result =
        ctx.fixtures !== undefined
          ? body(ctx.fixtures as PlaywrightFixtures)
          : body();

      if (result instanceof Promise) {
        return result.then(
          (val) => {
            step.durationMs = performance.now() - start;
            claimErrors(ctx, step);
            recordAssertions(step, assertionsBefore);
            syncAnnotationToTest();

            return val;
          },
          (err) => {
            step.durationMs = performance.now() - start;
            recordAssertions(step, assertionsBefore);
            markThrown(ctx, step);
            syncAnnotationToTest();
            throw err;
          },
        ) as T;
      }

      step.durationMs = performance.now() - start;
      claimErrors(ctx, step);
      syncAnnotationToTest();

      return result;
    } catch (err) {
      step.durationMs = performance.now() - start;
      markThrown(ctx, step);
      syncAnnotationToTest();
      throw err;
    }
  }

  return stepMarker;
}

// ============================================================================
// story.init() - Playwright-specific
// ============================================================================

function isTestInfo(x: unknown): x is TestInfo {
  return (
    typeof x === 'object' &&
    x !== null &&
    'title' in x &&
    'annotations' in x &&
    Array.isArray((x as TestInfo).annotations)
  );
}

/** init(testInfo) or init(fixtures, testInfo) or init(testInfo, { fixtures }). */
function init(
  first: TestInfo | unknown,
  second?: StoryOptions | TestInfo,
  third?: StoryOptions,
): void {
  let testInfo: TestInfo;
  let options: StoryOptions | undefined;
  let fixtures: unknown;

  if (second !== undefined && isTestInfo(second)) {
    fixtures = first;
    testInfo = second;
    options = third;
  } else {
    testInfo = first as TestInfo;
    options = second;
    fixtures = options?.fixtures;
  }

  const meta: StoryMeta = {
    scenario: testInfo.title,
    steps: [],
    suitePath: extractSuitePath(testInfo),
    tags: options?.tags,
    tickets: normalizeTickets(options?.ticket),
    covers: options?.covers,
    meta: options?.meta,
    sourceOrder: sourceOrderCounter++,
    startedAtMs: Date.now(),
  };

  // Flag the scenario so the reporter promotes the Playwright screen recording
  // into a featured inline video doc entry (see reporter onTestEnd).
  if (options?.featureVideo) {
    meta.meta = { ...meta.meta, featureVideo: true };
  }

  // OTel bridge: detect active span, flow data bidirectionally
  const traceUrlTemplate =
    options?.traceUrlTemplate ?? process.env.OTEL_TRACE_URL_TEMPLATE;

  const otelCtx = tryGetActiveOtelContext();

  if (otelCtx) {
    // OTel -> Story: capture traceId + docs from the active span.
    applyTraceToMeta(meta, otelCtx.traceId, otelCtx.spanId, traceUrlTemplate);

    // Story -> OTel: enrich active span with story attributes
    try {
      const reqUrl =
        import.meta.url ??
        (typeof __filename !== 'undefined'
          ? `file://${__filename}`
          : undefined);

      const req = createRequire(reqUrl!);
      const api = req('@opentelemetry/api');
      const span = api.trace?.getActiveSpan?.();

      if (span) {
        span.setAttribute('story.scenario', testInfo.title);

        if (options?.tags?.length) {
          span.setAttribute('story.tags', options.tags);
        }

        if (options?.ticket) {
          const tickets = Array.isArray(options.ticket)
            ? options.ticket
            : [options.ticket];

          span.setAttribute(
            'story.tickets',
            tickets.map((t) => (typeof t === 'string' ? t : t.id)),
          );
        }
      }
    } catch {
      /* OTel not available */
    }
  }

  testInfo.annotations.push({
    type: 'story-meta',
    description: JSON.stringify(meta),
  });
  testInfo.annotations.push({
    type: TRAIL_ANNOTATION,
    description: JSON.stringify({ failed: [], errorsSeen: testInfo.errors.length } satisfies TrailState),
  });

  const declaredFeature =
    declaredFeatures.get(fileKey(testInfo.file)) ??
    declaredFeatures.get(UNRESOLVED_FILE);

  if (declaredFeature) {
    testInfo.annotations.push({
      type: 'story-feature',
      description: JSON.stringify(declaredFeature),
    });
  }

  // ── Feature: Tag sync (v1.43) ─────────────────────────────────────────────
  // Sync story tags to Playwright's native annotation system so they appear in
  // UI Mode tag filters and the HTML reporter's tag display.
  for (const tag of options?.tags ?? []) {
    testInfo.annotations.push({ type: 'tag', description: tag });
  }

  activeContext = {
    meta,
    currentStep: null,
    stepCounter: 0,
    attachments: [],
    activeTimers: new Map(),
    timerCounter: 0,
    fixtures: fixtures as Record<string, unknown> | undefined,
    traceUrlTemplate,
    pendingStep: null,
    failedSteps: new Set(),
    errorsSeen: testInfo.errors.length,
  };
  activeTestInfo = testInfo;

  const page = (fixtures as { page?: Page } | undefined)?.page;

  if (options?.featureVideo && page) {
    recordAttention(page, meta, testInfo);
  }
}

/**
 * Note where the viewer's eye goes while the video records: each click, and
 * each field that takes focus without one (fill, typing). A video editor zooms
 * to them (executable-stories-remotion's `zoomAt`). Registered before the
 * test's first navigation, so call `story.init` before `page.goto`. Points
 * inside iframes are mapped to the page, so they line up with the video.
 */
function recordAttention(page: Page, meta: StoryMeta, testInfo: TestInfo): void {
  const recording: NonNullable<StoryMeta['recording']> = { attention: [] };
  const viewport = page.viewportSize();

  if (viewport) {
    recording.viewport = viewport;
  }

  meta.recording = recording;
  syncAnnotationToTest();

  // The address bar a video editor draws over the recording. Playwright reports
  // history-API route changes as navigations too, so client-side routing counts.
  const pages: NonNullable<typeof recording.pages> = [];
  recording.pages = pages;
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) {
      return;
    }

    const url = frame.url();

    if (url === 'about:blank' || pages.at(-1)?.url === url) {
      return;
    }

    pages.push({ at: Date.now(), url });

    if (activeTestInfo === testInfo) {
      syncAnnotationToTest();
    }
  });

  // Recording starts when the page is created, and the blank page it opens on
  // was made then too. Otherwise the reporter reads Playwright's page-creation step.
  if (page.url() === 'about:blank') {
    page
      .evaluate(() => performance.timeOrigin)
      .then((origin) => {
        recording.startedAtMs = origin;

        if (activeTestInfo === testInfo) {
          syncAnnotationToTest();
        }
      })
      .catch(() => {});
  }

  // Not awaited: init is synchronous.
  page
    .exposeBinding(
      '__executableStoriesAttention',
      async ({ frame }, kind: 'click' | 'focus', x: number, y: number, cover?: number, touch?: boolean) => {
        const at = Date.now();
        // The page's size now: a test can resize it, and the video fits each size differently.
        const size = page.viewportSize();
        const point = await pagePoint(frame, x, y).catch(() => undefined);

        if (!point) {
          return;
        }

        recording.attention.push({
          at,
          ...point,
          kind,
          ...(cover !== undefined ? { cover } : {}),
          ...(size ? { viewport: size } : {}),
          ...(touch ? { touch: true } : {}),
        });
        // Mapping an iframe's point takes a round trip, so points can arrive out of order.
        recording.attention.sort((a, b) => a.at - b.at);

        if (activeTestInfo === testInfo) {
          syncAnnotationToTest();
        }
      },
    )
    .catch(() => {});
  // Typing, for the video's key sounds: one entry per key press, or one per fill with its length.
  const keys: NonNullable<typeof recording.keys> = [];
  recording.keys = keys;
  page
    .exposeBinding('__executableStoriesKey', (_source, key: 'key' | 'space' | 'enter', count?: number) => {
      keys.push({ at: Date.now(), key, ...(count && count > 1 ? { count } : {}) });

      if (activeTestInfo === testInfo) {
        syncAnnotationToTest();
      }
    })
    .catch(() => {});

  // Runs in every frame; each reports in its own coordinates and Node maps them to the page.
  const install = () => {
    // Runs in the page; typed by hand because this package has no DOM lib.
    type Rect = { left: number; top: number; width: number; height: number };

    type El = { getBoundingClientRect?(): Rect; contains?(other: El): boolean; control?: El | null; tagName?: string };

    type Pointer = { clientX: number; clientY: number; target: El | null; pointerType?: string };

    const page = globalThis as unknown as {
      addEventListener(type: string, fn: (e: Pointer) => void, capture: boolean): void;
      __executableStoriesAttention?: (kind: string, x: number, y: number, cover?: number, touch?: boolean) => void;
      __executableStoriesKey?: (key: string, count?: number) => void;
      matchMedia?(query: string): { matches: boolean };
      __executableStoriesAttentionOn?: boolean;
      innerWidth: number;
      innerHeight: number;
      top: unknown;
      document: { activeElement: unknown };
      requestAnimationFrame(fn: () => void): number;
    };

    // Share of the page an element covers. Inside an iframe its viewport is not the page's, so none.
    const cover = (el: El | null) => {
      const r = el?.getBoundingClientRect?.();

      if (!r || page.top !== page) {
        return undefined;
      }

      return Math.min(1, (r.width * r.height) / (page.innerWidth * page.innerHeight));
    };

    if (page.__executableStoriesAttentionOn) {
      return;
    }

    page.__executableStoriesAttentionOn = true;
    // A click focuses what it lands on (or a label's field); that is the click's point, not a second one.
    let pressed: El | null = null;
    page.addEventListener(
      'pointerdown',
      (e) => {
        pressed = e.target;
        // Playwright's click() sends mouse events even on an emulated phone, so a coarse
        // pointer (the device has touch and no mouse) counts as a finger too.
        const touch = e.pointerType === 'touch' || !!page.matchMedia?.('(pointer: coarse)').matches;
        page.__executableStoriesAttention?.('click', e.clientX, e.clientY, cover(e.target), touch);
      },
      true,
    );
    page.addEventListener('pointerup', () => setTimeout(() => (pressed = null)), true);
    // A real key press (press, pressSequentially) sends keydown; fill() inserts its text with an
    // input event and no keydown, so an insert with no key just before it is a fill.
    let keyAt = -Infinity;

    type Typed = { key?: string; repeat?: boolean; inputType?: string; data?: string | null; timeStamp: number; target?: { value?: unknown } | null };

    const on = page.addEventListener as unknown as (type: string, fn: (e: Typed) => void, capture: boolean) => void;
    on('keydown', (e) => {
      keyAt = e.timeStamp;

      if (e.repeat || !e.key || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) {
        return;
      }

      page.__executableStoriesKey?.(e.key === 'Enter' ? 'enter' : e.key === ' ' ? 'space' : 'key');
    }, true);
    on('input', (e) => {
      if (e.timeStamp - keyAt < 50 || !e.inputType?.startsWith('insert')) {
        return;
      }

      // Chromium's insertText (what fill() uses) can leave `data` empty; the field then holds the text.
      const value = e.target?.value;
      const count = e.data?.length || (typeof value === 'string' ? value.length : 0);

      if (count > 0) {
        page.__executableStoriesKey?.('key', count);
      }
    }, true);
    page.addEventListener(
      'focusin',
      (e) => {
        const target = e.target;
        const byClick = !!pressed && (target === pressed || !!target?.contains?.(pressed) || pressed.control === target);

        // An iframe takes focus when something inside it does; that frame reports where.
        if (byClick || target?.tagName === 'IFRAME') {
          return;
        }

        // A popup (Radix menus, popovers) takes focus before it's positioned, parked off-screen until
        // it measures itself: read the box a couple of frames later, and never point off-screen.
        page.requestAnimationFrame(() => page.requestAnimationFrame(() => {
          const r = target?.getBoundingClientRect?.();

          if (!r || page.document.activeElement !== target) {
            return;
          }

          if (r.top + r.height < 0 || r.left + r.width < 0 || r.top > page.innerHeight || r.left > page.innerWidth) {
            return;
          }

          page.__executableStoriesAttention?.('focus', r.left + r.width / 2, r.top + r.height / 2, cover(target));
        }));
      },
      true,
    );
  };

  // Also into the frames already loaded, for a navigation that beat the registration.
  page
    .addInitScript(install)
    .then(() => Promise.all(page.frames().map((f) => f.evaluate(install).catch(() => {}))))
    .catch(() => {});
}

/**
 * A point in a frame, in page coordinates. Playwright measures the iframe element
 * on the page, CSS transforms included; comparing that with its layout size gives
 * the scale for its border, padding and the point. Nested iframes come out right
 * because the box is always measured on the page. A rotated or skewed iframe maps
 * to its bounding box.
 */
async function pagePoint(frame: Frame, x: number, y: number): Promise<{ x: number; y: number }> {
  if (!frame.parentFrame()) {
    return { x, y };
  }

  const element = await frame.frameElement();

  const [box, layout] = await Promise.all([
    element.boundingBox(),
    element.evaluate((node) => {
      // In the page; typed by hand because this package has no DOM lib.
      const el = node as unknown as { clientLeft: number; clientTop: number; offsetWidth: number; offsetHeight: number };

      const style = (globalThis as unknown as {
        getComputedStyle(n: unknown): { paddingLeft: string; paddingTop: string };
      }).getComputedStyle(node);

      return {
        left: el.clientLeft + parseFloat(style.paddingLeft),
        top: el.clientTop + parseFloat(style.paddingTop),
        width: el.offsetWidth,
        height: el.offsetHeight,
      };
    }),
  ]);

  if (!box || !layout.width || !layout.height) {
    throw new Error('The iframe is not visible');
  }

  const scaleX = box.width / layout.width;
  const scaleY = box.height / layout.height;

  return { x: box.x + (layout.left + x) * scaleX, y: box.y + (layout.top + y) * scaleY };
}

/**
 * Update the story-meta annotation on testInfo with the current meta (including steps).
 * Called after each step/doc so the reporter sees the full story in onTestEnd.
 */
function syncAnnotationToTest(): void {
  if (!activeTestInfo || !activeContext) {
    return;
  }

  const ctx = activeContext;

  const annotation = activeTestInfo.annotations.find(
    (a) => a.type === 'story-meta',
  );

  if (annotation) {
    annotation.description = JSON.stringify(ctx.meta);
  }

  // The reporter builds the failure's step checklist from this, so it works in
  // every spec file a worker runs, not only where this module's hook registered.
  const trail = activeTestInfo.annotations.find((a) => a.type === TRAIL_ANNOTATION);

  if (trail) {
    const failed = [...ctx.failedSteps, ...(ctx.thrownStep ? [ctx.thrownStep] : [])].flatMap((s) => (s.id ? [s.id] : []));
    trail.description = JSON.stringify({ failed, errorsSeen: ctx.errorsSeen } satisfies TrailState);
  }
}

/**
 * Bridge an OTel trace into the story's meta + docs: structured `otel` meta, a
 * "Trace ID" key-value, and a "View Trace" link when the template resolves.
 * Idempotent — once a traceId is recorded it is not overwritten, so the
 * active-span path in init() and the explicit path in attachSpans() compose
 * without duplicating entries.
 */
function applyTraceToMeta(
  meta: StoryMeta,
  traceId: string,
  spanId: string | undefined,
  template: string | undefined,
): void {
  const existing = (meta.meta as { otel?: { traceId?: string } } | undefined)
    ?.otel;

  if (existing?.traceId) {
    return;
  }

  meta.meta = { ...meta.meta, otel: { traceId, spanId } };
  meta.docs = meta.docs ?? [];
  meta.docs.push({
    kind: 'kv',
    label: 'Trace ID',
    value: traceId,
    phase: 'runtime',
  });
  const url = resolveTraceUrl(template, traceId);

  if (url) {
    meta.docs.push({
      kind: 'link',
      label: 'View Trace',
      url,
      phase: 'runtime',
    });
  }
}

// ============================================================================
// story.fn() and story.expect()
// ============================================================================

/**
 * Wrap a function as a step with timing and error capture.
 * Records the step with `wrapped: true` and `durationMs`.
 */
function fn<T>(
  keyword: StepKeyword,
  text: string,
  body: (fixtures: PlaywrightFixtures) => T,
): T;
function fn<T>(
  keyword: StepKeyword,
  text: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: (...args: Array<any>) => T,
): T {
  const ctx = getContext();

  const resolvedKeyword: StepKeyword =
    (keyword === 'Given' || keyword === 'When' || keyword === 'Then') &&
    ctx.meta.steps.some((s) => s.keyword === keyword)
      ? 'And'
      : keyword;

  const step: StoryStep = {
    id: `step-${ctx.stepCounter++}`,
    startedAtMs: Date.now(),
    keyword: resolvedKeyword,
    text,
    docs: [],
    wrapped: true,
  };

  startStep(ctx);
  ctx.meta.steps.push(step);
  ctx.currentStep = step;
  syncAnnotationToTest();

  const start = performance.now();

  try {
    const result =
      ctx.fixtures !== undefined
        ? body(ctx.fixtures as PlaywrightFixtures)
        : body();

    if (result instanceof Promise) {
      return result.then(
        (val) => {
          step.durationMs = performance.now() - start;
          claimErrors(ctx, step);
          syncAnnotationToTest();

          return val;
        },
        (err) => {
          step.durationMs = performance.now() - start;
          markThrown(ctx, step);
          syncAnnotationToTest();
          throw err;
        },
      ) as T;
    }

    step.durationMs = performance.now() - start;
    claimErrors(ctx, step);
    syncAnnotationToTest();

    return result;
  } catch (err) {
    step.durationMs = performance.now() - start;
    markThrown(ctx, step);
    syncAnnotationToTest();
    throw err;
  }
}

/**
 * Wrap an assertion as a Then step with timing and error capture.
 * Shorthand for `story.fn('Then', text, body)`.
 */
function storyExpect<T>(text: string, body: () => T): T {
  return fn('Then', text, body);
}

// ============================================================================
// Playwright-specific attach
// ============================================================================

function playwrightAttach(options: AttachmentOptions): void {
  const ctx = getContext();
  ctx.attachments.push({
    ...options,
    stepId: ctx.currentStep?.id,
  });
  syncAnnotationToTest();

  if (activeTestInfo) {
    const attachOptions: {
      name: string;
      contentType: string;
      path?: string;
      body?: string | Buffer;
    } = {
      name: options.name,
      contentType: options.mediaType,
    };

    if (options.path) {
      attachOptions.path = options.path;
    }

    if (options.body) {
      attachOptions.body = options.body;
    }

    activeTestInfo.attach(options.name, attachOptions);
  }
}

// ============================================================================
// story.screenshot() — capture-and-attach, or attach-an-existing-file
// ============================================================================

/**
 * Two ways to attach a screenshot:
 *  - `story.screenshot({ page, alt })` captures a fresh screenshot and inlines
 *    it directly from the in-memory buffer — no filesystem round-trip, so
 *    there's no path to fall out of sync and nothing for Playwright's output
 *    cleanup to delete before the report is built. Prefer this form.
 *  - `story.screenshot({ path, alt })` attaches a screenshot that already
 *    exists on disk (e.g. one taken earlier for another purpose). The caller
 *    is responsible for making sure something wrote a file to `path` first.
 */
const HIGHLIGHT_ATTR = 'data-executable-stories-highlight';

/**
 * Takes the screenshot. Highlights are marked with an attribute and outlined by CSS
 * that Playwright applies only during the capture, so the page is left as it was.
 */
async function capture(page: Page, options: ScreenshotOptions): Promise<Buffer> {
  const highlight = options.highlight === undefined ? [] : [options.highlight].flat();

  const mark = (on: boolean) =>
    Promise.all(
      highlight.map((locator) =>
        locator.evaluateAll(
          (els, [attr, add]) => els.forEach((el) => (add ? el.setAttribute(attr, '') : el.removeAttribute(attr))),
          [HIGHLIGHT_ATTR, on] as const,
        ),
      ),
    );

  await mark(true);

  try {
    return await page.screenshot({
      path: options.path,
      fullPage: options.fullPage ?? true,
      mask: options.mask,
      // Neutral grey suits product docs better than Playwright's default magenta.
      maskColor: '#d1d5db',
      style: highlight.length
        ? `[${HIGHLIGHT_ATTR}] { outline: 3px solid #e11d48 !important; outline-offset: 3px !important; border-radius: 4px; }`
        : undefined,
    });
  } finally {
    await mark(false);
  }
}

const UNHIDDEN_ATTR = 'data-executable-stories-unhidden';

/**
 * The screen as text: the page's aria snapshot as it looks, not as a screen reader hears it. A menu
 * or dialog that opens marks the rest of the page `aria-hidden` or `inert`, though it is still
 * in the picture, so those marks come off for the read (only on elements with text, which leaves
 * decorative icons hidden) and go back after it.
 */
async function screenText(page: Page): Promise<string> {
  await page.locator('[aria-hidden="true"], [inert]').evaluateAll((els, attr) => {
    for (const el of els) {
      if (!el.textContent?.trim()) {
        continue;
      }

      el.setAttribute(attr, JSON.stringify({ ariaHidden: el.getAttribute('aria-hidden'), inert: el.hasAttribute('inert') }));
      el.removeAttribute('aria-hidden');
      el.removeAttribute('inert');
    }
  }, UNHIDDEN_ATTR);

  try {
    return await page.locator('body').ariaSnapshot();
  } finally {
    await page.locator(`[${UNHIDDEN_ATTR}]`).evaluateAll((els, attr) => {
      for (const el of els) {
        const was = JSON.parse(el.getAttribute(attr)!) as { ariaHidden: string | null; inert: boolean };

        if (was.ariaHidden !== null) {
          el.setAttribute('aria-hidden', was.ariaHidden);
        }

        if (was.inert) {
          el.setAttribute('inert', '');
        }

        el.removeAttribute(attr);
      }
    }, UNHIDDEN_ATTR);
  }
}

/** Speaking pace a viewer reads a caption at; `executable-stories video` warns at the same pace. */
const WORDS_PER_MINUTE = 170;

/** The least an `'auto'` hold stays, so a short step's screen is still seen. */
const MIN_AUTO_HOLD_MS = 1000;

/**
 * `'auto'` holds until the current step has been on screen as long as its line takes to read
 * ("When ..." at 170 words a minute), and at least a second.
 */
function holdMs(hold: number | 'auto'): number {
  if (hold !== 'auto') {
    return hold;
  }

  const step = activeContext?.meta.steps.at(-1);

  if (!step) {
    return MIN_AUTO_HOLD_MS;
  }

  const words = `${step.keyword} ${step.text}`.trim().split(/\s+/).length;
  const needMs = (words / WORDS_PER_MINUTE) * 60_000;
  const shownMs = Date.now() - (step.startedAtMs ?? Date.now());

  return Math.max(MIN_AUTO_HOLD_MS, Math.round(needMs - shownMs));
}

function screenshotImpl(
  options: ScreenshotOptions & { page: Page },
  children?: Array<DocEntry>,
): Promise<DocEntry>;
function screenshotImpl(
  options: ScreenshotOptions & { path: string; page?: undefined },
  children?: Array<DocEntry>,
): DocEntry;
function screenshotImpl(
  options: ScreenshotOptions,
  children?: Array<DocEntry>,
): DocEntry | Promise<DocEntry> {
  if (options.page) {
    const page = options.page;

    return capture(page, options)
      .then(async (buffer) => {
        // Read before the hold, so the text matches the picture.
        const aria = options.aria ? await screenText(page) : undefined;

        // Hold the screen in the video, and only there: a run that isn't recording stays fast.
        if (options.hold && page.video()) {
          await page.waitForTimeout(holdMs(options.hold));
        }

        const dataUri = `data:image/png;base64,${buffer.toString('base64')}`;

        return attachDoc(
          {
            kind: 'screenshot',
            path: dataUri,
            alt: options.alt,
            ...(aria !== undefined && { aria }),
            phase: 'runtime',
          },
          children,
        );
      });
  }

  if (!options.path) {
    throw new Error(
      'story.screenshot() requires either `path` (an existing file) or `page` (to capture one).',
    );
  }

  // Inline file bytes as a `data:` URI so the screenshot survives Playwright's
  // per-test outputDir cleanup (passing tests have their `test-results/<test>/`
  // directory deleted before the formatter runs). Falls back to the original
  // path for remote URLs or unreadable files.
  const resolvedPath = inlineScreenshotIfPossible(options.path);

  return attachDoc(
    {
      kind: 'screenshot',
      path: resolvedPath,
      alt: options.alt,
      phase: 'runtime',
    },
    children,
  );
}

// ============================================================================
// Export story object
// ============================================================================

export const story = {
  init,
  feature,

  // BDD step markers
  given: createStepMarker('Given'),
  when: createStepMarker('When'),
  then: createStepMarker('Then'),
  and: createStepMarker('And'),
  but: createStepMarker('But'),

  // AAA pattern aliases
  arrange: createStepMarker('Given'),
  act: createStepMarker('When'),
  assert: createStepMarker('Then'),

  // Additional aliases
  setup: createStepMarker('Given'),
  context: createStepMarker('Given'),
  execute: createStepMarker('When'),
  action: createStepMarker('When'),
  verify: createStepMarker('Then'),

  // Standalone doc methods
  note(text: string, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'note', text, phase: 'runtime' }, children);
  },

  tag(name: string | Array<string>, children?: Array<DocEntry>): DocEntry {
    const names = Array.isArray(name) ? name : [name];

    return attachDoc({ kind: 'tag', names, phase: 'runtime' }, children);
  },

  kv(options: KvOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(
      {
        kind: 'kv',
        label: options.label,
        value: options.value,
        phase: 'runtime',
      },
      children,
    );
  },

  json(options: JsonOptions, children?: Array<DocEntry>): DocEntry {
    const content = JSON.stringify(options.value, null, 2);

    return attachDoc(
      {
        kind: 'code',
        label: options.label,
        content,
        lang: 'json',
        phase: 'runtime',
      },
      children,
    );
  },

  /**
   * Capture what the world looks like at this step: a JSON-serializable data
   * snapshot that becomes a storyboard frame. Consecutive states with the same
   * label are diffed downstream, so snapshot the same projection at each step.
   *
   * A step can carry BOTH a screenshot and a state — the screen and the
   * backend record for the same moment:
   *
   * @example
   * story.when('the user completes checkout');
   * await story.screenshot({ page, alt: 'Payment form' });
   * story.state({ label: 'order', value: { id: 1042, status: 'paid', total: '£25' } });
   */
  state(options: StateOptions, children?: Array<DocEntry>): DocEntry {
    warnIfStateLarge(options.label, options.value);

    return attachDoc(
      {
        kind: 'state',
        label: options.label,
        value: options.value,
        phase: 'runtime',
      },
      children,
    );
  },

  code(options: CodeOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(
      {
        kind: 'code',
        label: options.label,
        content: options.content,
        lang: options.lang,
        phase: 'runtime',
      },
      children,
    );
  },

  table(options: TableOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(
      {
        kind: 'table',
        label: options.label,
        columns: options.columns,
        rows: options.rows,
        phase: 'runtime',
      },
      children,
    );
  },

  link(options: LinkOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(
      {
        kind: 'link',
        label: options.label,
        url: options.url,
        phase: 'runtime',
      },
      children,
    );
  },

  section(options: SectionOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(
      {
        kind: 'section',
        title: options.title,
        markdown: options.markdown,
        phase: 'runtime',
      },
      children,
    );
  },

  mermaid(options: MermaidOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(
      {
        kind: 'mermaid',
        code: options.code,
        title: options.title,
        player: options.player,
        phase: 'runtime',
      },
      children,
    );
  },

  /**
   * Draw an XState machine as a statechart the reader can step through.
   *
   * @example
   * story.statechart({
   *   title: 'Order lifecycle',
   *   machine: { id: 'order', initial: 'cart', states: { cart: { on: { SUBMIT: { target: 'paid' } } }, paid: {} } },
   *   walkthrough: [{ event: 'SUBMIT', note: 'The shopper checks out' }],
   * })
   */
  statechart(options: StatechartOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'statechart', ...options, phase: 'runtime' }, children);
  },

  screenshot: screenshotImpl,

  /**
   * Pick a file the way a user does: click the control that opens the file picker, then
   * choose `files` in it. A recording shows the click; the operating system's picker is
   * never filmed, so assert the chosen file's name on the page next.
   *
   * @example
   * await story.upload(page.getByText('Click to upload'), 'fixtures/contacts.xlsx');
   * await expect(page.getByText('contacts.xlsx')).toBeVisible();
   */
  async upload(trigger: Locator, files: Parameters<FileChooser['setFiles']>[0]): Promise<void> {
    const chooser = trigger.page().waitForEvent('filechooser');
    await trigger.click();
    await (await chooser).setFiles(files);
  },

  video(options: VideoOptions, children?: Array<DocEntry>): DocEntry {
    // Unlike screenshots, video bytes are never inlined as a data URI — they're
    // too large. The path is kept as-is so the formatter's asset bundler copies
    // the file into the report/docs site. Pass a path relative to the output, or
    // use `featureVideo: true` on story.init() to auto-promote the Playwright
    // recording instead.
    warnIfAbsoluteVideoPathMissing(options.path);

    return attachDoc(
      {
        kind: 'video',
        path: options.path,
        caption: options.caption,
        poster: options.poster,
        phase: 'runtime',
      },
      children,
    );
  },

  /**
   * Embed HTML in a sandboxed iframe in the current step or story-level docs.
   * Exactly one of path/url/content is required. Local files are inlined so
   * the report stays self-contained — the HTML must therefore be
   * self-contained too (use your tool's single-file mode); relative sub-asset
   * references won't resolve.
   * @example story.html({ path: './coverage/index.html', title: 'Coverage' })
   * @example story.html({ url: 'https://dash.example.com/run/42', height: 600 })
   * @example story.html({ content: chartHtml, title: 'Latency chart' })
   */
  html(options: HtmlOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(buildHtmlEntry(options), children);
  },

  custom(options: CustomOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(
      {
        kind: 'custom',
        type: options.type,
        data: options.data,
        phase: 'runtime',
      },
      children,
    );
  },

  // ── Feature: Console capture (v1.56) ────────────────────────────────────
  /**
   * Snapshot the current page console messages (and optionally page errors)
   * and attach them as a code doc entry.
   *
   * Uses page.consoleMessages() and page.pageErrors() introduced in Playwright v1.56.
   * Safe to call on any Playwright version – silently produces empty output if the
   * APIs are not present.
   *
   * @example
   * story.when('the form is submitted', async ({ page }) => {
   *   await page.click('#submit');
   *   story.console({ page, label: 'Submit console output' });
   * });
   */
  console(options: ConsoleOptions, children?: Array<DocEntry>): DocEntry {
    const p = options.page as {
      consoleMessages?: () => Array<{ type(): string; text(): string }>;
      pageErrors?: () => Array<Error>;
    };

    const lines: Array<string> = [];

    if (typeof p?.consoleMessages === 'function') {
      for (const msg of p.consoleMessages()) {
        lines.push(`[${msg.type()}] ${msg.text()}`);
      }
    }

    if (options.includeErrors === true && typeof p?.pageErrors === 'function') {
      for (const err of p.pageErrors()) {
        lines.push(`[error] ${err.message}`);
      }
    }

    return attachDoc(
      {
        kind: 'code',
        label: options.label ?? 'Console',
        content: lines.length > 0 ? lines.join('\n') : '(no console output)',
        lang: 'log',
        phase: 'runtime',
      },
      children,
    );
  },

  /**
   * Capture current page runtime errors and attach as a structured doc entry.
   *
   * Collects from Playwright v1.56+ page.pageErrors() and page.consoleMessages().
   * This is intentionally snapshot-based so tests can call it at critical points
   * (after submit, after navigation) and keep evidence near relevant steps.
   */
  observePageErrors(
    options: ObservePageErrorsOptions,
    children?: Array<DocEntry>,
  ): DocEntry {
    const p = options.page as {
      consoleMessages?: () => Array<{ type(): string; text(): string }>;
      pageErrors?: () => Array<Error>;
    };

    const ignore = options.ignore ?? [];
    const lines: Array<string> = [];

    if (typeof p?.pageErrors === 'function') {
      for (const err of p.pageErrors()) {
        const msg = err?.message ?? String(err);

        if (!ignore.some((rx) => rx.test(msg))) {
          lines.push(`[pageerror] ${msg}`);
        }
      }
    }

    if (typeof p?.consoleMessages === 'function') {
      for (const msg of p.consoleMessages()) {
        if (msg.type() !== 'error') {
          continue;
        }

        const text = msg.text();

        if (!ignore.some((rx) => rx.test(text))) {
          lines.push(`[console.error] ${text}`);
        }
      }
    }

    return attachDoc(
      {
        kind: 'code',
        label: options.label ?? 'Browser Runtime Errors',
        content:
          lines.length > 0 ? lines.join('\n') : '(no runtime errors observed)',
        lang: 'log',
        phase: 'runtime',
      },
      children,
    );
  },

  // Attachments
  attach: playwrightAttach,

  // OTel span attachment
  attachSpans(
    spans: ReadonlyArray<Record<string, unknown>>,
    options?: { traceId?: string; spanId?: string },
  ): void {
    if (!activeTestInfo) {
      return;
    }

    const existing = activeTestInfo.annotations.find(
      (a) => a.type === 'story-otel-spans',
    );

    const description = JSON.stringify(spans);

    if (existing) {
      existing.description = description;
    } else {
      activeTestInfo.annotations.push({
        type: 'story-otel-spans',
        description,
      });
    }

    // Capture-then-attach: wire the trace badge + "View Trace" link when the
    // trace was created after init() (so the init-time bridge couldn't see it).
    if (options?.traceId && activeContext) {
      applyTraceToMeta(
        activeContext.meta,
        options.traceId,
        options.spanId,
        activeContext.traceUrlTemplate,
      );
      syncAnnotationToTest();
    }
  },

  // Step timing
  startTimer(): number {
    const ctx = getContext();
    const token = ctx.timerCounter++;

    const stepIndex = ctx.currentStep
      ? ctx.meta.steps.indexOf(ctx.currentStep)
      : undefined;

    ctx.activeTimers.set(token, {
      start: performance.now(),
      stepIndex:
        stepIndex !== undefined && stepIndex >= 0 ? stepIndex : undefined,
      stepId: ctx.currentStep?.id,
      consumed: false,
    });
    syncAnnotationToTest();

    return token;
  },

  endTimer(token: number): void {
    const ctx = getContext();
    const entry = ctx.activeTimers.get(token);

    if (!entry || entry.consumed) {
      return;
    }

    entry.consumed = true;
    const durationMs = performance.now() - entry.start;

    let step: StoryStep | undefined;

    if (entry.stepId) {
      step = ctx.meta.steps.find((s) => s.id === entry.stepId);
    }

    if (!step && entry.stepIndex !== undefined) {
      step = ctx.meta.steps[entry.stepIndex];
    }

    if (step) {
      step.durationMs = durationMs;
    }

    syncAnnotationToTest();
  },

  // Step wrappers
  fn,
  expect: storyExpect,
};

export type Story = typeof story;

/**
 * Declarations by the spec file that made them.
 *
 * A worker loads one spec file at a time, but it is reused across files. A
 * single "last declaration wins" slot therefore hands file A's feature to file
 * B when B declares none of its own, and the reporter keys features by
 * `test.location.file`, so B ends up with a feature it never wrote. Keying on
 * the declaring file is what stops that.
 */
const declaredFeatures = new Map<string, FeatureInput>();

/**
 * One canonical key for a spec file, whichever way it reached us.
 *
 * Under ESM a V8 stack frame carries a file: URL, so the declaring file
 * arrives as `file:///C:/app/spec.ts` while `testInfo.file` is `C:\app\spec.ts`.
 * Compared as text those never match and the declaration is silently dropped.
 * Windows paths are also case-insensitive, and the two sources do not always
 * agree on the drive letter's case.
 */
function fileKey(raw: string): string {
  let file = raw;

  if (file.startsWith('file://')) {
    try {
      file = fileURLToPath(file);
    } catch {
      // Not a URL we can decode; fall through with the raw text.
    }
  }

  const resolved = path.resolve(file);

  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Best-effort source file of whoever called into this module.
 *
 * `story.feature(...)` runs at module scope, before any test is running, so
 * the stack is the only place the spec file is available at that point.
 */
function callerFile(): string | undefined {
  const stack = new Error().stack;

  if (!stack) {
    return undefined;
  }

  const files = stack
    .split('\n')
    .slice(1)
    .map((line) => {
      const match =
        /\(((?:file:\/\/)?[^()]+?):\d+:\d+\)/.exec(line) ??
        /at ((?:file:\/\/)?[^()\s]+?):\d+:\d+/.exec(line);

      const file = match?.[1];

      // node: builtins are not files and must not be normalized into one.
      return file && !file.startsWith('node:') ? fileKey(file) : undefined;
    });

  // The first frame is this function, so its file is this module — in a build
  // that could be dist/index.js or src/story-api.ts. Comparing against it
  // beats matching the package name, which would also exclude a spec file
  // living inside this package (its own tests) or any user path that happens
  // to contain it.
  const self = files[0];

  return files.find((file) => file !== undefined && file !== self);
}

/**
 * Declare what the file's scenarios are for, before any of them run.
 *
 * Scenarios say what the system does. This says why the feature exists and who
 * it serves, so a reader meets the intent before the examples. Call it once per
 * spec file, at module scope or at the top of the outermost `test.describe`.
 *
 * @example
 * ```ts
 * story.feature({
 *   kind: 'ability',
 *   title: 'Shoppers can check out without an account',
 *   narrative: 'Forcing a signup before payment is where most carts are abandoned.',
 * });
 * ```
 */
function feature(input: FeatureInput): void {
  const file = callerFile();
  // Unresolvable file: keep the declaration rather than lose it silently, and
  // let the next test claim it. That is the old behaviour, now the exception.
  declaredFeatures.set(file ?? UNRESOLVED_FILE, input);
}

/** Bucket for a declaration whose file the stack could not name. */
const UNRESOLVED_FILE = '\0unresolved';
