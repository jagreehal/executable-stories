/**
 * Cypress story.* API for executable-stories.
 *
 * Uses native Cypress describe/it with opt-in documentation.
 * Story meta is flushed to Node via cy.task from the support file.
 *
 * @example
 * ```ts
 * import { story } from 'executable-stories-cypress';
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

import type {
  StepKeyword,
  StepMode,
  StoryMeta,
  StoryStep,
  DocEntry,
  StoryDocs,
  StoryOptions,
  AttachmentOptions,
  ScopedAttachment,
  RecordMetaPayload,
  NormalizedTicket,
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
  FeatureInput,
} from './types';
import { STEP_TRAIL_MARKER } from './step-trail';
import { buildHtmlDocEntry } from 'executable-stories-core/utils/doc-builders';

// Re-export types for consumers
export type {
  StoryMeta,
  StoryStep,
  DocEntry,
  StepKeyword,
  StoryDocs,
  StoryOptions,
  GlossaryTerm,
  AttachmentOptions,
  NormalizedTicket,
  TicketInput,
} from './types';

export type { RecordMetaPayload, FeatureInput } from './types';

// ============================================================================
// Internal types
// ============================================================================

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
  specRelative: string;
  titlePath: Array<string>;
  otelSpans?: ReadonlyArray<Record<string, unknown>>;
  traceUrlTemplate?: string;
  traceDocAdded: boolean;
  /** The command queue has started: anything failing now is a command, not the test body. */
  queueStarted?: boolean;
  /** The wrapped step whose body threw while the test body ran, until another step starts. */
  failedStep?: StoryStep;
}

type ScenarioBody = () => unknown;

type ItLike = ((title: string, body: ScenarioBody) => unknown) & {
  skip?: (title: string, body: ScenarioBody) => unknown;
  only?: (title: string, body: ScenarioBody) => unknown;
};

// ============================================================================
// Cypress-specific context
// ============================================================================

/**
 * State the spec and the support file both reach. Cypress bundles those two
 * separately, so each loads its own copy of this module. Both run in the same
 * window, so the state lives on it.
 */
interface SharedState {
  /** Active story context - set by story.init() */
  activeContext: StoryContext | null;
  /**
   * The feature the spec being loaded declared. Cypress runs one spec per
   * browser context, so the last declaration seen belongs to the tests after it.
   */
  declaredFeature: FeatureInput | null;
}

const shared: SharedState = ((globalThis as { __executableStoriesCypress?: SharedState })
  .__executableStoriesCypress ??= { activeContext: null, declaredFeature: null });

/** Counter to track source order of stories (increments on each story.init call) */
let sourceOrderCounter = 0;

/**
 * Get the current story context. Throws if story.init() wasn't called.
 */
function getContext(): StoryContext {
  if (!shared.activeContext) {
    throw new Error(
      "story.init() must be called first. Use: it('name', () => { story.init(); ... });"
    );
  }

  return shared.activeContext;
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
    entries.push({
      kind: 'screenshot',
      path: docs.screenshot.path,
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
    entries.push(buildHtmlDocEntry(docs.html));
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

/**
 * Extract suite path from Cypress.currentTest.titlePath (describe blocks only).
 * titlePath is [describe1, describe2, ..., testTitle] — we want everything except the last.
 */
function extractSuitePath(titlePath: Array<string>): Array<string> | undefined {
  if (titlePath.length <= 1) {
    return undefined;
  }

  const suitePath = titlePath.slice(0, -1);

  return suitePath.length > 0 ? suitePath : undefined;
}

function extractTraceIdFromSpans(
  spans: ReadonlyArray<Record<string, unknown>>,
): string | undefined {
  for (const span of spans) {
    const direct = span.traceId;

    if (typeof direct === 'string' && direct.length > 0) {
      return direct;
    }

    const context = span.context;

    if (context && typeof context === 'object' && context !== null) {
      const nested = (context as { traceId?: unknown }).traceId;

      if (typeof nested === 'string' && nested.length > 0) {
        return nested;
      }
    }
  }

  return undefined;
}

// ============================================================================
// Step markers
// ============================================================================

export type StepMarker = {
  (text: string, docs?: StoryDocs): void;
  (text: string, children: Array<DocEntry>): void;
  <T>(text: string, body: () => T): T;
  skip: StepMarker;
  only: StepMarker;
  todo: StepMarker;
  fails: StepMarker;
  concurrent: StepMarker;
};

function createStepMarker(keyword: StepKeyword, mode?: StepMode): StepMarker {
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
      keyword: resolvedKeyword,
      text,
      docs: stepDocs,
      ...(mode ? { mode } : {}),
      ...(isCallback ? { wrapped: true } : {}),
    };

    ctx.failedStep = undefined;
    ctx.meta.steps.push(step);
    ctx.currentStep = step;
    stampWhenReached(step);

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

    try {
      const result = body();

      if (result instanceof Promise) {
        return result.then(
          (val) => { step.durationMs = performance.now() - start;

 return val; },
          (err) => { step.durationMs = performance.now() - start; ctx.failedStep ??= step; throw err; },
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

  const marker = stepMarker as StepMarker;
  marker.skip = mode ? marker : createStepMarker(keyword, 'skip');
  marker.only = mode ? marker : createStepMarker(keyword, 'only');
  marker.todo = mode ? marker : createStepMarker(keyword, 'todo');
  marker.fails = mode ? marker : createStepMarker(keyword, 'fails');
  marker.concurrent = mode ? marker : createStepMarker(keyword, 'concurrent');

  return marker;
}

/**
 * Stamp when the step starts. A Cypress test body only queues its commands, which
 * run after it returns, so the step starts when the queue reaches this point, not
 * when `story.given()` is called. A queued `cy.then` notes that moment; it does not
 * show in the Command Log or change the subject. Outside a running test (no `cy`)
 * nothing is stamped, which the doc model reads as "cannot observe".
 */
function stampWhenReached(step: StoryStep): void {
  if (typeof cy === 'undefined') {
    return;
  }

  cy.then(() => {
    step.startedAtMs = Date.now();
  });
}

// ============================================================================
// story.init() - Cypress-specific
// ============================================================================

function init(options?: StoryOptions, scenarioOverride?: string): void {
  const currentTest = Cypress.currentTest;
  const spec = Cypress.spec;

  if (!currentTest) {
    throw new Error("story.init() must be called inside an it() block so Cypress.currentTest is available.");
  }

  const titlePath = currentTest.titlePath ?? [currentTest.title];
  const scenario = scenarioOverride ?? currentTest.title;
  const suitePath = extractSuitePath(titlePath);
  const specRelative = spec?.relative ?? "unknown";

  const meta: StoryMeta = {
    scenario,
    steps: [],
    suitePath,
    tags: options?.tags,
    tickets: normalizeTickets(options?.ticket),
    covers: options?.covers,
    meta: options?.meta,
    sourceOrder: sourceOrderCounter++,
    startedAtMs: Date.now(),
  };

  shared.activeContext = {
    meta,
    currentStep: null,
    stepCounter: 0,
    attachments: [],
    activeTimers: new Map(),
    timerCounter: 0,
    specRelative,
    titlePath,
    traceUrlTemplate: options?.traceUrlTemplate,
    traceDocAdded: false,
  };
  const ctx = shared.activeContext;

  if (typeof cy !== 'undefined') {
    cy.then(() => { ctx.queueStarted = true; });
  }
}

function runScenario(mode: 'normal' | 'skip' | 'only', title: string, body: ScenarioBody, options?: StoryOptions): unknown {
  const globalIt = (globalThis as { it?: ItLike }).it;

  if (!globalIt) {
    throw new Error('Global it() is not available. Use story.skip/story.only inside Cypress spec files.');
  }

  const runner =
    mode === 'skip'
      ? globalIt.skip
      : mode === 'only'
        ? globalIt.only
        : globalIt;

  if (!runner) {
    throw new Error(`Global it.${mode}() is not available in this environment.`);
  }

  return runner(title, () => {
    init(options);

    return body();
  });
}

/**
 * The story's steps as a checklist for a failure message, so a red test shows
 * how far the story got without opening the report. Empty with no story.
 *
 * A Cypress test body only queues commands, then the queue runs them. A
 * failure before the queue starts came from the body itself: the wrapped step
 * that threw, else the last step written. After it starts, the failing step is
 * the last one the queue reached (`startedAtMs`), and the rest never ran (·).
 */
export function stepTrail(): string {
  const ctx = shared.activeContext;
  const steps = ctx?.meta.steps ?? [];

  if (!ctx || steps.length === 0) {
    return '';
  }

  const reached = steps.filter((s) => s.startedAtMs !== undefined);

  const failed = ctx.queueStarted
    ? reached[reached.length - 1]
    : (ctx.failedStep ?? steps[steps.length - 1]);

  const at = failed ? steps.indexOf(failed) : -1;
  const lines = steps.map((s, i) => `  ${i < at ? '✓' : i === at ? '✗' : '·'} ${s.keyword} ${s.text}`);

  if (!failed) {
    lines.unshift('  ✗ (failed before the first step)');
  }

  return STEP_TRAIL_MARKER + lines.join('\n');
}

/**
 * Get the current story meta and clear the active context.
 * Called by the support file after each test to send meta to Node via cy.task.
 * Returns null if story.init() was never called for this test.
 */
export function getAndClearMeta(): RecordMetaPayload | null {
  if (!shared.activeContext) {
    return null;
  }

  const payload: RecordMetaPayload = {
    specRelative: shared.activeContext.specRelative,
    titlePath: shared.activeContext.titlePath,
    meta: shared.activeContext.meta,
    attachments: shared.activeContext.attachments.length > 0 ? shared.activeContext.attachments : undefined,
    otelSpans: shared.activeContext.otelSpans,
    ...(shared.declaredFeature ? { feature: shared.declaredFeature } : {}),
  };

  shared.activeContext = null;

  return payload;
}

// ============================================================================
// story.fn() and story.expect()
// ============================================================================

/**
 * Wrap a function as a step with timing and error capture.
 * Records the step with `wrapped: true` and `durationMs`.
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
    keyword: resolvedKeyword,
    text,
    docs: [],
    wrapped: true,
    // Wrapping a claim is the only signal Cypress can give that the step
    // checked something: its assertions are queued commands, so there is no
    // per-step counter to read. Setup steps arrange, so only a claim counts —
    // tested against the keyword as written, since auto-And rewrites a repeated
    // Then before the step is stored.
    ...(keyword === 'Then' ? { assertions: 1 } : {}),
  };

  ctx.failedStep = undefined;
  ctx.meta.steps.push(step);
  ctx.currentStep = step;
  stampWhenReached(step);

  const start = performance.now();

  try {
    const result = body();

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
 * Wrap an assertion as a Then step with timing and error capture.
 * Shorthand for `story.fn('Then', text, body)`.
 */
function storyExpect<T>(text: string, body: () => T): T {
  return fn('Then', text, body);
}

// ============================================================================
// Export story object
// ============================================================================

export const story = {
  init,
  feature,
  skip(title: string, body: ScenarioBody, options?: StoryOptions): unknown {
    return runScenario('skip', title, body, options);
  },
  only(title: string, body: ScenarioBody, options?: StoryOptions): unknown {
    return runScenario('only', title, body, options);
  },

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
    return attachDoc({ kind: 'kv', label: options.label, value: options.value, phase: 'runtime' }, children);
  },

  json(options: JsonOptions, children?: Array<DocEntry>): DocEntry {
    const content = JSON.stringify(options.value, null, 2);

    return attachDoc({ kind: 'code', label: options.label, content, lang: 'json', phase: 'runtime' }, children);
  },

  /**
   * Capture what the world looks like at this step: a JSON-serializable data
   * snapshot that becomes a storyboard frame. Consecutive states with the same
   * label are diffed downstream, so snapshot the same projection at each step.
   */
  state(options: StateOptions, children?: Array<DocEntry>): DocEntry {
    warnIfStateLarge(options.label, options.value);

    return attachDoc({ kind: 'state', label: options.label, value: options.value, phase: 'runtime' }, children);
  },

  code(options: CodeOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'code', label: options.label, content: options.content, lang: options.lang, phase: 'runtime' }, children);
  },

  table(options: TableOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'table', label: options.label, columns: options.columns, rows: options.rows, phase: 'runtime' }, children);
  },

  link(options: LinkOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'link', label: options.label, url: options.url, phase: 'runtime' }, children);
  },

  section(options: SectionOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'section', title: options.title, markdown: options.markdown, phase: 'runtime' }, children);
  },

  mermaid(options: MermaidOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'mermaid', code: options.code, title: options.title, player: options.player, phase: 'runtime' }, children);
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

  screenshot(options: ScreenshotOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'screenshot', path: options.path, alt: options.alt, phase: 'runtime' }, children);
  },

  video(options: VideoOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'video', path: options.path, caption: options.caption, poster: options.poster, phase: 'runtime' }, children);
  },

  html(options: HtmlOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc(buildHtmlDocEntry(options), children);
  },

  custom(options: CustomOptions, children?: Array<DocEntry>): DocEntry {
    return attachDoc({ kind: 'custom', type: options.type, data: options.data, phase: 'runtime' }, children);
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
    ctx.otelSpans = spans;

    if (ctx.traceDocAdded) {
      return;
    }

    const traceId = extractTraceIdFromSpans(spans);

    if (!traceId) {
      return;
    }

    ctx.meta.meta = {
      ...ctx.meta.meta,
      otel: { traceId },
    };
    ctx.meta.docs ??= [];
    ctx.meta.docs.push({ kind: 'kv', label: 'Trace ID', value: traceId, phase: 'runtime' });

    const template = ctx.traceUrlTemplate;

    if (template) {
      const url = template.replace('{traceId}', traceId);
      ctx.meta.docs.push({ kind: 'link', label: 'View Trace', url, phase: 'runtime' });
    }

    ctx.traceDocAdded = true;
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

  // Step wrappers
  fn,
  expect: storyExpect,
};

const stepCallbacks = {
  given: story.given,
  when: story.when,
  then: story.then,
  and: story.and,
  but: story.but,
  arrange: story.arrange,
  act: story.act,
  assert: story.assert,
  setup: story.setup,
  context: story.context,
  execute: story.execute,
  action: story.action,
  verify: story.verify,
};

function docStory(title: string): void;
function docStory(title: string, callback: (steps: typeof stepCallbacks) => void): void;
function docStory(title: string, callback?: (steps: typeof stepCallbacks) => void): void {
  init(undefined, title);

  if (callback) {
    callback(stepCallbacks);
  }
}

export const doc = {
  story: docStory,
};

export type Story = typeof story;

/**
 * Declare what the spec's scenarios are for, before any of them run.
 *
 * Scenarios say what the system does. This says why the feature exists and who
 * it serves, so a reader meets the intent before the examples. Call it once per
 * spec file, at module scope or at the top of the outermost `describe`.
 */
function feature(input: FeatureInput): void {
  shared.declaredFeature = input;
}
