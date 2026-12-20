/**
 * Jest story.* API for executable-stories.
 *
 * Uses native Jest describe/it/test with opt-in documentation:
 *
 * @example
 * ```ts
 * import { story } from 'executable-stories-jest';
 *
 * describe('Calculator', () => {
 *   it('adds two numbers', () => {
 *     story.init();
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

import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from 'node:module';
import { tryGetActiveOtelContext, resolveTraceUrl } from 'executable-stories-core/utils/otel-detect';
import { buildHtmlDocEntry } from 'executable-stories-core/utils/doc-builders';
import { STEP_TRAIL_MARKER } from './step-trail';
import type {
  DocEntry,
  FeatureInput,
  NormalizedTicket,
  StepKeyword,
  StoryDocs,
  StoryMeta,
  StoryOptions,
  StoryStep,
  ScopedAttachment,
  AttachmentOptions,
  TicketInput,
  KvOptions,
  JsonOptions,
  StateOptions,
  CodeOptions,
  TableOptions,
  LinkOptions,
  SectionOptions,
  MermaidOptions,
  StatechartOptions,
  ScreenshotOptions,
  VideoOptions,
  HtmlOptions,
  CustomOptions,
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
  TicketInput,
  NormalizedTicket,
} from './types';

// ============================================================================
// Story Context
// ============================================================================

/** Internal timer entry */
interface TimerEntry {
  start: number;
  stepIndex?: number;
  stepId?: string;
  consumed: boolean;
}

interface StoryContext {
  /** The story metadata being built */
  meta: StoryMeta;
  /** The current step (for attaching docs) */
  currentStep: StoryStep | null;
  /** Deterministic step counter (resets per test case) */
  stepCounter: number;
  /** Collected attachments with step scope */
  attachments: Array<ScopedAttachment>;
  /** Active timers keyed by token */
  activeTimers: Map<number, TimerEntry>;
  /** Monotonic timer token counter */
  timerCounter: number;
  /** Test file path for registry lookups */
  testPath: string;
  /** Index into the storyRegistry array for this scenario */
  scenarioIndex: number;
  /**
   * Marker step awaiting its assertion count.
   *
   * A marker states the claim and the assertion follows it, so the count is
   * only known once the next step starts or the test ends.
   */
  pendingStep: StoryStep | null;
  /** Assertion counter reading taken when {@link pendingStep} was created. */
  pendingFrom?: number;
  /** The wrapped step whose body threw, until another step starts (the throw was caught). */
  failedStep?: StoryStep;
  /** jest-circus's record of the test that called init, to skip stale contexts. */
  test?: CircusTest;
}

/**
 * Jest's live per-test assertion counter, or undefined when it cannot be read.
 *
 * Undefined is not zero: it means we could not observe, and the report must not
 * report an unobserved step as one that asserted nothing.
 */
function readAssertionCount(): number | undefined {
  try {
    const state = (expect as unknown as {
      getState?: () => { assertionCalls?: number };
    }).getState?.();

    return typeof state?.assertionCalls === "number" ? state.assertionCalls : undefined;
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
 * Flush at the end of every test, registered from this module.
 *
 * tsup bundles a separate copy of this file into `dist/setup.js`, so a hook
 * registered from the setup entry would flush a different module instance with
 * its own empty context. Registering here keeps the hook and the state
 * together. Runs at import time, which in a Jest test file is inside the root
 * describe scope.
 */
try {
  // The global, not a static @jest/globals import: this module is also bundled
  // into the reporter entry, which runs outside any test context.
  const registerAfterEach = (globalThis as {
    afterEach?: (fn: () => void) => void;
  }).afterEach;

  registerAfterEach?.(() => {
    flushPendingAssertions();
    annotateFailure();
  });
} catch {
  // Imported outside a Jest test context (the reporter, tooling): nothing to
  // register against, and nothing to flush.
}

/** The parts of jest-circus's running-test record the failure trail uses. */
interface CircusTest {
  errors: Array<unknown>;
}

/**
 * jest-circus's record of the running test.
 *
 * Jest has no onTestFailed, and afterEach is not told about failures, but the
 * circus state lives on the test global under a private symbol and its
 * `currentlyRunningTest.errors` already holds the test body's errors when
 * afterEach runs. They are formatted from `error.stack` after the hooks.
 */
function currentCircusTest(): CircusTest | undefined {
  // Found by the symbol's description; with no match there is no checklist.
  const sym = Object.getOwnPropertySymbols(globalThis).find(
    (s) => s.description === 'JEST_STATE_SYMBOL',
  );

  const state = sym
    ? (globalThis as unknown as Record<symbol, { currentlyRunningTest?: CircusTest | null }>)[sym]
    : undefined;

  return state?.currentlyRunningTest ?? undefined;
}

/**
 * The story's steps as a checklist for the failure message, so a red test
 * shows how far the story got without opening the report.
 *
 * The failing step is the wrapped step that threw, else the last step: a
 * marker states a claim and the assertion that broke follows it. When the
 * last step is a wrapped body that finished, the failure came after it.
 */
function formatStepTrail(ctx: StoryContext): string {
  const steps = ctx.meta.steps;

  if (steps.length === 0) {
    return '';
  }

  const last = steps[steps.length - 1];
  const failed = ctx.failedStep ?? (last.wrapped ? undefined : last);

  const lines = steps.map(
    (s) => `  ${s === failed ? '✗' : '✓'} ${s.keyword} ${s.text.replace(/\n/g, ' ')}`,
  );

  if (!failed) {
    lines.push('  ✗ (failed after the last step)');
  }

  return STEP_TRAIL_MARKER + lines.join('\n');
}

/** Append the step checklist to the running test's errors, message and stack. */
function annotateFailure(): void {
  const ctx = activeContext;
  const test = currentCircusTest();

  if (!ctx || !test || ctx.test !== test || test.errors.length === 0) {
    return;
  }

  const trail = formatStepTrail(ctx);

  if (!trail) {
    return;
  }

  for (const entry of test.errors) {
    // circus stores either the error or an [error, asyncError] pair. A timeout
    // is a string paired with the asyncError circus prints it with.
    if (Array.isArray(entry) && typeof entry[0] === 'string') {
      if (!entry[0].includes(STEP_TRAIL_MARKER)) {
        entry[0] += trail;
      }

      continue;
    }

    const err = (Array.isArray(entry) ? entry[0] : entry) as
      | { message?: unknown; stack?: unknown }
      | undefined;

    if (!err || typeof err !== 'object' || typeof err.message !== 'string') {
      continue;
    }

    if (err.message.includes(STEP_TRAIL_MARKER)) {
      continue;
    }

    const message = err.message;

    if (typeof err.stack === 'string') {
      err.stack = err.stack.includes(message)
        ? err.stack.replace(message, () => message + trail)
        : message + trail + '\n' + err.stack;
    }

    err.message = message + trail;
  }
}

/**
 * Close off the marker step waiting on a count.
 *
 * Called from the `afterEach` registered above, so the last marker in a test
 * still collects the assertions written after it.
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
}

// ============================================================================
// File-based story collection (works across Jest worker processes)
// ============================================================================

// Use globalThis to ensure the registry is shared across module instances
// This is needed because Jest may load the setup file and test files as separate module instances
declare global {
  var __jestExecutableStoriesRegistry: Map<string, Array<StoryMeta>> | undefined;
  var __jestExecutableStoriesExitHandler: boolean | undefined;
}

/** Feature declarations, keyed by test file path */
const featureRegistry = new Map<string, FeatureInput>();

/** Stories collected during test execution, keyed by test file path */
const storyRegistry: Map<string, Array<StoryMeta>> = globalThis.__jestExecutableStoriesRegistry ??= new Map();

/** Attachments collected per story, keyed by test file path → scenario index → attachments */
const attachmentRegistry = new Map<string, Map<number, Array<ScopedAttachment>>>();

/** OTel spans collected per story, keyed by test file path → scenario index → spans */
const otelSpansRegistry = new Map<string, Map<number, ReadonlyArray<Record<string, unknown>>>>();

/** Track if we've registered the process exit handler */
let exitHandlerRegistered = globalThis.__jestExecutableStoriesExitHandler ?? false;

/** Get the output directory for story JSON files */
function getOutputDir(): string {
  const baseDir = process.env.JEST_STORY_DOCS_DIR ?? ".jest-executable-stories";

  return path.resolve(process.cwd(), baseDir);
}

/** Flush all collected stories to JSON files */
function flushStories(): void {
  if (storyRegistry.size === 0) {
    return;
  }

  const workerId = process.env.JEST_WORKER_ID ?? "0";
  const outputDir = path.join(getOutputDir(), `worker-${workerId}`);
  fs.mkdirSync(outputDir, { recursive: true });

  for (const [testFilePath, scenarios] of storyRegistry) {
    if (!scenarios.length) {
      continue;
    }

    const hash = createHash("sha1").update(testFilePath).digest("hex").slice(0, 12);
    const baseName = testFilePath === "unknown" ? "unknown" : path.basename(testFilePath);
    const outFile = path.join(outputDir, `${baseName}.${hash}.json`);

    // Include attachments and otelSpans per scenario (keyed by index, not name)
    const fileAttachments = attachmentRegistry.get(testFilePath);
    const fileOtelSpans = otelSpansRegistry.get(testFilePath);

    const scenariosWithAttachments = scenarios.map((s, i) => ({
      ...s,
      _attachments: fileAttachments?.get(i) ?? [],
      ...(fileOtelSpans?.get(i) ? { _otelSpans: fileOtelSpans.get(i) } : {}),
    }));

    const declared = featureRegistry.get(testFilePath);

    const payload = {
      testFilePath,
      ...(declared ? { feature: declared } : {}),
      scenarios: scenariosWithAttachments,
    };

    fs.writeFileSync(outFile, JSON.stringify(payload, null, 2) + "\n", "utf8");
  }

  storyRegistry.clear();
  attachmentRegistry.clear();
  otelSpansRegistry.clear();
  featureRegistry.clear();
}

/** Register process exit handler to flush stories (once per worker) */
function registerExitHandler(): void {
  if (exitHandlerRegistered) {
    return;
  }

  exitHandlerRegistered = true;
  globalThis.__jestExecutableStoriesExitHandler = true;
  // Use 'exit' event - always fired when Node.js is about to exit
  // Note: Only sync operations work here, which is fine for fs.writeFileSync
  process.on("exit", () => {
    flushStories();
  });
}

// ============================================================================
// Jest-specific context
// ============================================================================

/** Active story context - set by story.init() */
let activeContext: StoryContext | null = null;

/** Counter to track source order of stories (increments on each story.init call) */
let sourceOrderCounter = 0;

/**
 * Get the current story context. Throws if story.init() wasn't called.
 */
function getContext(): StoryContext {
  if (!activeContext) {
    throw new Error(
      "story.init() must be called first. Use: it('name', () => { story.init(); ... });"
    );
  }

  return activeContext;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Normalize ticket option to array of NormalizedTicket objects.
 */
function normalizeTickets(
  ticket: TicketInput | Array<TicketInput> | undefined,
): Array<NormalizedTicket> | undefined {
  if (!ticket) {
    return undefined;
  }

  const arr = Array.isArray(ticket) ? ticket : [ticket];

  return arr.map((t) => (typeof t === 'string' ? { id: t } : t));
}

/**
 * Extract the suite path from Jest's currentTestName.
 * Jest's currentTestName is formatted as: "describe1 > describe2 > test name"
 */
function extractSuitePath(currentTestName: string): { suitePath?: Array<string>; testName: string } {
  const parts = currentTestName.split(" > ");

  if (parts.length <= 1) {
    return { testName: currentTestName };
  }

  const testName = parts[parts.length - 1];
  const suitePath = parts.slice(0, -1);

  return { suitePath, testName };
}

/**
 * Convert StoryDocs inline options to DocEntry array.
 */
function convertStoryDocsToEntries(docs: StoryDocs): Array<DocEntry> {
  const entries: Array<DocEntry> = [];

  if (docs.note) {
    entries.push({ kind: "note", text: docs.note, phase: "runtime" });
  }

  if (docs.tag) {
    const names = Array.isArray(docs.tag) ? docs.tag : [docs.tag];
    entries.push({ kind: "tag", names, phase: "runtime" });
  }

  if (docs.kv) {
    for (const [label, value] of Object.entries(docs.kv)) {
      entries.push({ kind: "kv", label, value, phase: "runtime" });
    }
  }

  if (docs.code) {
    entries.push({ kind: "code", label: docs.code.label, content: docs.code.content, lang: docs.code.lang, phase: "runtime" });
  }

  if (docs.json) {
    entries.push({ kind: "code", label: docs.json.label, content: JSON.stringify(docs.json.value, null, 2), lang: "json", phase: "runtime" });
  }

  if (docs.state) {
    warnIfLargeState(docs.state.label, docs.state.value);
    entries.push({ kind: "state", label: docs.state.label, value: docs.state.value, phase: "runtime" });
  }

  if (docs.table) {
    entries.push({ kind: "table", label: docs.table.label, columns: docs.table.columns, rows: docs.table.rows, phase: "runtime" });
  }

  if (docs.link) {
    entries.push({ kind: "link", label: docs.link.label, url: docs.link.url, phase: "runtime" });
  }

  if (docs.section) {
    entries.push({ kind: "section", title: docs.section.title, markdown: docs.section.markdown, phase: "runtime" });
  }

  if (docs.mermaid) {
    entries.push({ kind: "mermaid", code: docs.mermaid.code, title: docs.mermaid.title, player: docs.mermaid.player, phase: "runtime" });
  }

  if (docs.statechart) {
    entries.push({ kind: "statechart", ...docs.statechart, phase: "runtime" });
  }

  if (docs.screenshot) {
    entries.push({ kind: "screenshot", path: docs.screenshot.path, alt: docs.screenshot.alt, phase: "runtime" });
  }

  if (docs.video) {
    entries.push({ kind: "video", path: docs.video.path, caption: docs.video.caption, poster: docs.video.poster, phase: "runtime" });
  }

  if (docs.html) {
    entries.push(buildHtmlDocEntry(docs.html));
  }

  if (docs.custom) {
    entries.push({ kind: "custom", type: docs.custom.type, data: docs.custom.data, phase: "runtime" });
  }

  return entries;
}

/** Warn (non-fatal) when a state snapshot is suspiciously large. */
function warnIfLargeState(label: string | undefined, value: unknown): void {
  try {
    const length = JSON.stringify(value)?.length ?? 0;

    if (length > 100_000) {
      console.warn(
        `[executable-stories] state "${label ?? 'state'}" is ${Math.round(length / 1024)}KB — consider capturing a projection of the entity instead of the whole thing`,
      );
    }
  } catch {
    /* non-serializable value; still recorded */
  }
}

// ============================================================================
// Helper to attach doc entry to current step or story-level
// ============================================================================

function attachDoc(entry: DocEntry, children?: Array<DocEntry>): DocEntry {
  const ctx = getContext();

  if (children && children.length > 0) {
    entry.children = children;
    const childSet = new Set<DocEntry>(children);
    const filterDocs = (docs: Array<DocEntry>) => docs.filter((d) => !childSet.has(d));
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

  return entry;
}

// ============================================================================
// Step Markers
// ============================================================================

function createStepMarker(keyword: StepKeyword) {
  function stepMarker(text: string, docs?: StoryDocs): void;
  function stepMarker(text: string, children: Array<DocEntry>): void;
  function stepMarker<T>(text: string, body: () => T): T;
  function stepMarker<T>(text: string, docsOrBody?: StoryDocs | Array<DocEntry> | (() => T)): T | void {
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
    ctx.failedStep = undefined;

    ctx.meta.steps.push(step);
    ctx.currentStep = step;

    if (!isCallback) {
      ctx.pendingStep = step;
      ctx.pendingFrom = readAssertionCount();
    }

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

      return;
    }

    if (!isCallback) {
      return;
    }

    const body = docsOrBody as () => T;
    const start = performance.now();
    const assertionsBefore = readAssertionCount();

    try {
      const result = body();

      if (result instanceof Promise) {
        return result.then(
          (val) => { step.durationMs = performance.now() - start; recordAssertions(step, assertionsBefore);

 return val; },
          (err) => { step.durationMs = performance.now() - start; recordAssertions(step, assertionsBefore); ctx.failedStep ??= step; throw err; },
        ) as T;
      }

      step.durationMs = performance.now() - start;
      recordAssertions(step, assertionsBefore);

      return result;
    } catch (err) {
      step.durationMs = performance.now() - start;
      recordAssertions(step, assertionsBefore);
      ctx.failedStep ??= step;
      throw err;
    }
  }

  return stepMarker;
}

// ============================================================================
// story.init() - Jest-specific
// ============================================================================

/**
 * Initialize a story for the current test.
 * Must be called at the start of each test that wants documentation.
 *
 * @param options - Optional story configuration (tags, ticket, meta)
 *
 * @example
 * ```ts
 * it('adds two numbers', () => {
 *   story.init();
 *   // ... rest of test
 * });
 * ```
 */
/**
 * Declare what the file's scenarios are for, before any of them run.
 *
 * Scenarios say what the system does. This says why the feature exists and who
 * it serves, so a reader meets the intent before the examples. Call it once per
 * test file, at module scope or at the top of the outermost `describe`.
 *
 * @example
 * ```ts
 * story.feature({
 *   kind: 'ability',
 *   title: 'Employees can secure their passwords',
 *   narrative: 'Weak passwords are how most accounts get taken over.',
 * });
 * ```
 */
function feature(input: FeatureInput): void {
  // Jest only knows the current file once a test is running, so resolve it the
  // same way `init` does and fall back to the module that called us.
  const testPath = expect.getState().testPath || callerFile() || "unknown";
  featureRegistry.set(testPath, input);
  registerExitHandler();
}

/**
 * Best-effort source file of whoever called into this module.
 *
 * `story.feature(...)` usually runs at module scope, where Jest has not yet set
 * `testPath`. The stack is the only place the file name is available then.
 */
function callerFile(): string | undefined {
  const stack = new Error().stack;

  if (!stack) {
    return undefined;
  }

  for (const line of stack.split("\n").slice(1)) {
    const match = /\((?:file:\/\/)?([^()]+?):\d+:\d+\)/.exec(line)
      ?? /at (?:file:\/\/)?([^()\s]+?):\d+:\d+/.exec(line);

    const file = match?.[1];

    if (file && !file.includes("executable-stories-jest") && !file.startsWith("node:")) {
      return file;
    }
  }

  return undefined;
}

function init(options?: StoryOptions): void {
  // Get current test info from Jest globals
  const state = expect.getState();
  const currentTestName = state.currentTestName || "Unknown test";
  const testPath = state.testPath || "unknown";

  const { suitePath, testName } = extractSuitePath(currentTestName);

  const meta: StoryMeta = {
    scenario: testName,
    steps: [],
    suitePath,
    tags: options?.tags,
    tickets: normalizeTickets(options?.ticket),
    covers: options?.covers,
    meta: options?.meta,
    sourceOrder: sourceOrderCounter++,
    startedAtMs: Date.now(),
  };

  // OTel bridge: detect active span, flow data bidirectionally
  const otelCtx = tryGetActiveOtelContext();

  if (otelCtx) {
    // OTel -> Story: capture traceId in structured meta
    meta.meta = { ...meta.meta, otel: { traceId: otelCtx.traceId, spanId: otelCtx.spanId } };

    // OTel -> Story: inject human-readable doc entries
    meta.docs = meta.docs ?? [];
    meta.docs.push({ kind: 'kv', label: 'Trace ID', value: otelCtx.traceId, phase: 'runtime' });

    const template = options?.traceUrlTemplate ?? process.env.OTEL_TRACE_URL_TEMPLATE;
    const url = resolveTraceUrl(template, otelCtx.traceId);

    if (url) {
      meta.docs.push({ kind: 'link', label: 'View Trace', url, phase: 'runtime' });
    }

    // Story -> OTel: enrich active span with story attributes
    try {
      const reqUrl = import.meta.url
        ?? (typeof __filename !== 'undefined' ? `file://${__filename}` : undefined);

      const req = createRequire(reqUrl!);
      const api = req('@opentelemetry/api');
      const span = api.trace?.getActiveSpan?.();

      if (span) {
        span.setAttribute('story.scenario', testName);

        if (options?.tags?.length) {
          span.setAttribute('story.tags', options.tags);
        }

        if (options?.ticket) {
          const tickets = Array.isArray(options.ticket) ? options.ticket : [options.ticket];
          span.setAttribute('story.tickets', tickets.map((t) => typeof t === 'string' ? t : t.id));
        }
      }
    } catch { /* OTel not available */ }
  }

  // Store in registry for this file
  const existing = storyRegistry.get(testPath);
  let scenarioIndex: number;

  if (existing) {
    scenarioIndex = existing.length;
    existing.push(meta);
  } else {
    scenarioIndex = 0;
    storyRegistry.set(testPath, [meta]);
  }

  // Register exit handler to flush stories when worker exits
  registerExitHandler();

  // Set active context
  activeContext = {
    meta,
    currentStep: null,
    stepCounter: 0,
    attachments: [],
    activeTimers: new Map(),
    timerCounter: 0,
    testPath,
    scenarioIndex,
    pendingStep: null,
    test: currentCircusTest(),
  };

  // Link attachments to the registry for this test file + scenario index
  if (!attachmentRegistry.has(testPath)) {
    attachmentRegistry.set(testPath, new Map());
  }

  attachmentRegistry.get(testPath)!.set(scenarioIndex, activeContext.attachments);
}

// ============================================================================
// Step Wrappers: story.fn() and story.expect()
// ============================================================================

/**
 * Wrap a function body as a step. Records the step with timing and `wrapped: true`.
 * Supports both sync and async functions. Returns whatever the function returns.
 *
 * @param keyword - The BDD keyword (Given, When, Then, And, But)
 * @param text - Step description
 * @param body - The function to execute
 * @returns The return value of body (or a Promise of it if body is async)
 *
 * @example
 * ```ts
 * const data = story.fn('Given', 'setup data', () => ({ a: 5, b: 3 }));
 * const result = await story.fn('When', 'call API', async () => fetch('/api'));
 * ```
 */
function fn<T>(keyword: StepKeyword, text: string, body: () => T): T {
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

  ctx.failedStep = undefined;
  ctx.meta.steps.push(step);
  ctx.currentStep = step;

  const start = performance.now();

  try {
    const result = body();

    // Handle async functions
    if (result instanceof Promise) {
      return result.then(
        (val) => {
          step.durationMs = performance.now() - start;

          return val;
        },
        (err) => {
          step.durationMs = performance.now() - start;
          ctx.failedStep ??= step;
          throw err;
        },
      ) as T;
    }

    step.durationMs = performance.now() - start;

    return result;
  } catch (err) {
    step.durationMs = performance.now() - start;
    ctx.failedStep ??= step;
    throw err;
  }
}

/**
 * Wrap an assertion as a Then step. Shorthand for `story.fn('Then', text, body)`.
 *
 * @param text - Step description
 * @param body - The assertion function to execute
 *
 * @example
 * ```ts
 * story.expect('the result is 8', () => { expect(result).toBe(8); });
 * ```
 */
function storyExpect<T>(text: string, body: () => T): T {
  return fn('Then', text, body);
}

// ============================================================================
// Export story object
// ============================================================================

/**
 * The main story API object for Jest.
 *
 * @example
 * ```ts
 * import { story } from 'executable-stories-jest';
 *
 * describe('Calculator', () => {
 *   it('adds two numbers', () => {
 *     story.init();
 *
 *     story.given('two numbers 5 and 3');
 *     const a = 5, b = 3;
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
export const story = {
  // Jest-specific init
  init,
  feature,

  // BDD step markers
  given: createStepMarker("Given"),
  when: createStepMarker("When"),
  then: createStepMarker("Then"),
  and: createStepMarker("And"),
  but: createStepMarker("But"),

  // AAA pattern aliases
  arrange: createStepMarker("Given"),
  act: createStepMarker("When"),
  assert: createStepMarker("Then"),

  // Additional aliases
  setup: createStepMarker("Given"),
  context: createStepMarker("Given"),
  execute: createStepMarker("When"),
  action: createStepMarker("When"),
  verify: createStepMarker("Then"),

  // Standalone doc methods
  note(text: string, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "note", text, phase: "runtime" }, children);
  },

  tag(name: string | Array<string>, children?: Array<DocEntry>): DocEntry {
    const names = Array.isArray(name) ? name : [name];

    return attachDoc({ kind: "tag", names, phase: "runtime" }, children);
  },

  kv(options: KvOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "kv", label: options.label, value: options.value, phase: "runtime" }, children);
  },

  json(options: JsonOptions, children?: Array<DocEntry>): DocEntry {
    const content = JSON.stringify(options.value, null, 2);

    return attachDoc({ kind: "code", label: options.label, content, lang: "json", phase: "runtime" }, children);
  },

  /**
   * Capture what the world looks like at this step — a data snapshot that
   * becomes a storyboard frame in generated docs. Consecutive snapshots with
   * the same label get diffed downstream. The value must be JSON-serializable.
   * @example
   * ```ts
   * story.given('an empty basket');
   * story.state({ label: 'Basket', value: { items: [], total: 0 } });
   * story.when('a widget is added');
   * story.state({ label: 'Basket', value: { items: ['widget'], total: 49.99 } });
   * ```
   */
  state(options: StateOptions, children?: Array<DocEntry>): DocEntry {
    warnIfLargeState(options.label, options.value);

    return attachDoc({ kind: "state", label: options.label, value: options.value, phase: "runtime" }, children);
  },

  code(options: CodeOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "code", label: options.label, content: options.content, lang: options.lang, phase: "runtime" }, children);
  },

  table(options: TableOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "table", label: options.label, columns: options.columns, rows: options.rows, phase: "runtime" }, children);
  },

  link(options: LinkOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "link", label: options.label, url: options.url, phase: "runtime" }, children);
  },

  section(options: SectionOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "section", title: options.title, markdown: options.markdown, phase: "runtime" }, children);
  },

  mermaid(options: MermaidOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "mermaid", code: options.code, title: options.title, player: options.player, phase: "runtime" }, children);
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
    return attachDoc({ kind: "statechart", ...options, phase: "runtime" }, children);
  },

  screenshot(options: ScreenshotOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "screenshot", path: options.path, alt: options.alt, phase: "runtime" }, children);
  },

  video(options: VideoOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "video", path: options.path, caption: options.caption, poster: options.poster, phase: "runtime" }, children);
  },

  html(options: HtmlOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(buildHtmlDocEntry(options), children);
  },

  custom(options: CustomOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: "custom", type: options.type, data: options.data, phase: "runtime" }, children);
  },

  // Attachments
  attach(options: AttachmentOptions): void {
    const ctx = getContext();

    const stepIndex = ctx.currentStep
      ? ctx.meta.steps.indexOf(ctx.currentStep)
      : undefined;

    ctx.attachments.push({
      ...options,
      stepIndex: stepIndex !== undefined && stepIndex >= 0 ? stepIndex : undefined,
      stepId: ctx.currentStep?.id,
    });
  },

  // OTel span attachment
  attachSpans(spans: ReadonlyArray<Record<string, unknown>>): void {
    const ctx = getContext();

    if (!otelSpansRegistry.has(ctx.testPath)) {
      otelSpansRegistry.set(ctx.testPath, new Map());
    }

    otelSpansRegistry.get(ctx.testPath)!.set(ctx.scenarioIndex, spans);
  },

  // Step wrappers
  fn,
  expect: storyExpect,

  // Step timing
  startTimer(): number {
    const ctx = getContext();
    const token = ctx.timerCounter++;

    const stepIndex = ctx.currentStep
      ? ctx.meta.steps.indexOf(ctx.currentStep)
      : undefined;

    ctx.activeTimers.set(token, {
      start: performance.now(),
      stepIndex: stepIndex !== undefined && stepIndex >= 0 ? stepIndex : undefined,
      stepId: ctx.currentStep?.id,
      consumed: false,
    });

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
  },
};

export type Story = typeof story;

// ============================================================================
// Internal exports for setup file
// ============================================================================

/**
 * Internal API for the setup file and tests. Not for public use.
 * @internal
 */
export const _internal = {
  flushStories,
  flushPendingAssertions,
  currentCircusTest,
  /** Clear active context (for tests that assert getContext() throws). */
  clearContext(): void {
    activeContext = null;
  },
};
