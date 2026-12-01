/**
 * Cypress/Mocha reporter for executable-stories.
 * Builds RawRun (formatters schema) from run results + stored story meta, then generates reports.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import {
  ReportGenerator,
  canonicalizeRun,
  readGitSha,
  readPackageVersion,
  detectCI,
  type RawRun,
  type RawTestCase,
  type RawAttachment,
  type RawStepEvent,
  type RawStatus,
  type FormatterOptions,
} from "executable-stories-formatters";

import { getMeta, getAttachments, getAllMeta, getFeature, getFailureTrail, loadStore, findRunDir, RUN_ENV } from "./store";

// Re-export types from formatters
export type {
  OutputFormat,
  OutputMode,
  ColocatedStyle,
  OutputRule,
  FormatterOptions,
} from "executable-stories-formatters";

// ============================================================================
// Reporter Options
// ============================================================================

export interface StoryReporterOptions extends FormatterOptions {
  /** If set, write raw run JSON (schemaVersion 1) to this path for CLI/binary */
  rawRunPath?: string;
  /** Spec file path (relative to projectRoot) for this run. If omitted, inferred from stored meta when possible. */
  specPath?: string;
  /** Project root. Defaults to process.cwd(). */
  projectRoot?: string;
  /**
   * Declare how much of each spec this run covered.
   *
   * Cypress has no built-in name filter — narrowing by title needs
   * @cypress/grep, which the reporter cannot observe — so unlike the Vitest,
   * Jest and Playwright adapters this cannot be detected. Left unset the run
   * states no scope, and consumers keep what it did not report rather than
   * retiring it on a guess.
   *
   * Set `"filtered"` when running under @cypress/grep. Set `"full"` only when
   * you know the run covered whole specs, since that is what permits a
   * scenario to be removed from the accumulated report.
   */
  runScope?: "full" | "filtered";
}

// ============================================================================
// Mocha Runner / Test types (minimal for reporter)
// ============================================================================

interface MochaSuite {
  title: string;
  suites: Array<MochaSuite>;
  tests: Array<MochaTest>;
  parent?: MochaSuite;
}

interface MochaTest {
  title: string;
  state?: string;
  duration?: number;
  err?: Error & { message?: string; stack?: string };
  parent?: MochaSuite;
  /** Mocha marks both `it.skip(...)` and a bodyless `it("title")` as pending. */
  pending?: boolean;
  /** Absent only when the test was declared with no callback at all. */
  fn?: unknown;
}

/**
 * A bodyless `it("title")` is Mocha's way of writing down behaviour that does
 * not exist yet, which is what a planned scenario is. `it.skip(title, fn)` is
 * also pending but keeps its body: that means "do not run this now", a
 * different claim, so it stays a skip.
 */
function isPlannedTest(test: MochaTest): boolean {
  return test.pending === true && test.fn === undefined;
}

interface MochaRunner {
  suite: MochaSuite;
  startTime?: number;
  on?(event: string, callback: () => void): void;
}

function getTitlePath(test: MochaTest): Array<string> {
  const path: Array<string> = [];
  let current: MochaSuite | MochaTest | undefined = test;

  while (current) {
    const title = "title" in current ? current.title : "";

    if (title) {
      path.unshift(title);
    }

    current = "parent" in current ? current.parent : undefined;
  }

  return path;
}

function collectTests(suite: MochaSuite): Array<MochaTest> {
  const tests = [...suite.tests];

  for (const s of suite.suites) {
    tests.push(...collectTests(s));
  }

  return tests;
}

function mapCypressStateToRaw(state: string | undefined): RawStatus {
  switch (state) {
    case "passed":
      return "pass";
    case "failed":
      return "fail";
    case "pending":
      return "skip";
    default:
      return "unknown";
  }
}

// ============================================================================
// Reporter Implementation
// ============================================================================

const DEFAULT_OPTIONS: Partial<StoryReporterOptions> = {
  projectRoot: process.cwd(),
};

/**
 * Create a Mocha reporter function that Cypress can use (--reporter path/to/reporter).
 * Cypress passes (runner, reporterOptions) with reporterOptions as the second argument directly.
 * Also supports options.reporterOptions for wrapped usage.
 */
function createReporter(
  runner: MochaRunner,
  options: StoryReporterOptions | { reporterOptions?: StoryReporterOptions } = {}
) {
  const reporterOpts =
    "reporterOptions" in options && options.reporterOptions
      ? options.reporterOptions
      : (options as StoryReporterOptions);

  const opts: StoryReporterOptions = { ...DEFAULT_OPTIONS, ...reporterOpts };
  const projectRoot = opts.projectRoot ?? process.cwd();
  const specPath = opts.specPath ?? "unknown";
  const startTime = runner.startTime ?? Date.now();

  if (!runner.suite) {
    return;
  }

  runner.on?.("end", () => {
    const tests = collectTests(runner.suite);
    loadStore();
    const rawTestCases: Array<RawTestCase> = [];

    // Without specPath, the spec is the one whose stories were recorded last
    // among those matching this runner's tests.
    const effectiveSpecPath =
      specPath !== "unknown" ? specPath : (latestSpecFor(tests) ?? "unknown");

    printFailures(tests, effectiveSpecPath);

    // Bodyless tests never run story.init(), so they are collected separately
    // and only kept when the spec has real story tests to sit alongside.
    const plannedTests: Array<MochaTest> = [];

    for (const test of tests) {
      const titlePath = getTitlePath(test);
      const meta = getMeta(effectiveSpecPath, titlePath);

      if (!meta) {
        if (isPlannedTest(test)) {
          plannedTests.push(test);
        }

        continue; // only document tests that used story.init()
      }

      const status = mapCypressStateToRaw(test.state);

      // Map stored attachments to RawAttachment[]
      const storedAttachments = getAttachments(effectiveSpecPath, titlePath);

      const attachments: Array<RawAttachment> | undefined = storedAttachments?.map((a) => ({
        name: a.name,
        mediaType: a.mediaType,
        path: a.path,
        body: typeof a.body === 'string' ? a.body : a.body instanceof Buffer ? a.body.toString('base64') : undefined,
        encoding: a.encoding ?? (a.body instanceof Buffer ? 'BASE64' : undefined),
        charset: a.charset,
        fileName: a.fileName,
        stepIndex: a.stepIndex,
        stepId: a.stepId,
      }));

      // Extract step events (timing)
      const stepEvents: Array<RawStepEvent> = meta.steps
        .filter((s: { durationMs?: number }) => s.durationMs !== undefined)
        .map((s: { durationMs?: number; text: string }, i: number) => ({
          index: i,
          title: s.text,
          durationMs: s.durationMs,
        }));

      rawTestCases.push({
        title: meta.scenario,
        titlePath: meta.suitePath ? [...meta.suitePath, meta.scenario] : [meta.scenario],
        story: meta,
        sourceFile: effectiveSpecPath,
        sourceLine: 1,
        status,
        durationMs: test.duration,
        error: test.err
          ? { message: test.err.message, stack: test.err.stack }
          : undefined,
        attachments: attachments && attachments.length > 0 ? attachments : undefined,
        stepEvents: stepEvents.length > 0 ? stepEvents : undefined,
        retry: 0,
        retries: 0,
      });
    }

    if (rawTestCases.length === 0) {
      return;
    }

    for (const test of plannedTests) {
      const titlePath = getTitlePath(test);
      const suitePath = titlePath.slice(0, -1);
      rawTestCases.push({
        title: test.title,
        titlePath,
        story: {
          scenario: test.title,
          steps: [],
          ...(suitePath.length > 0 ? { suitePath } : {}),
        },
        sourceFile: effectiveSpecPath,
        sourceLine: 1,
        status: "todo",
        durationMs: 0,
        retry: 0,
        retries: 0,
      });
    }

    const includeMetadata = opts.markdown?.includeMetadata ?? true;
    const declaredFeature = getFeature(effectiveSpecPath);

    const rawRun: RawRun = {
      testCases: rawTestCases,
      ...(declaredFeature
        ? { features: [{ ...declaredFeature, sourceFile: effectiveSpecPath }] }
        : {}),
      startedAtMs: startTime,
      finishedAtMs: Date.now(),
      projectRoot,
      packageVersion: includeMetadata ? readPackageVersion(projectRoot) : undefined,
      gitSha: includeMetadata ? readGitSha(projectRoot) : undefined,
      ci: detectCI(),
      ...(opts.runScope ? { runScope: opts.runScope } : {}),
    };

    const rawRunPath = opts.rawRunPath;

    if (rawRunPath) {
      const absolutePath = path.isAbsolute(rawRunPath)
        ? rawRunPath
        : path.join(projectRoot, rawRunPath);

      const dir = path.dirname(absolutePath);

      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(absolutePath, JSON.stringify({ schemaVersion: 1, ...rawRun }, null, 2), "utf8");
    }

    const canonicalRun = canonicalizeRun(rawRun);
    const generator = new ReportGenerator(opts);
    generator.generate(canonicalRun).catch((err) => {
      console.error("Failed to generate reports:", err);
    });
  });
}

/**
 * Print each failed test with its error, step checklist included. A Cypress
 * `reporter` replaces Mocha's own, so this reporter prints the failures.
 */
/** The spec of the most recently recorded story matching one of `tests`. */
function latestSpecFor(tests: Array<MochaTest>): string | undefined {
  const titles = new Set(tests.map((t) => getTitlePath(t).join("\0")));
  let latest: { spec: string; at: number } | undefined;

  for (const entry of getAllMeta()) {
    if (!titles.has(entry.titlePath.join("\0"))) {
      continue;
    }

    const at = entry.recordedAt ?? 0;

    if (!latest || at >= latest.at) {
      latest = { spec: entry.specRelative, at };
    }
  }

  return latest?.spec;
}

function printFailures(tests: Array<MochaTest>, specPath: string): void {
  const failed = tests.filter((t) => t.state === "failed");

  if (failed.length === 0) {
    return;
  }

  const lines = ["", "  Failures:", ""];
  failed.forEach((test, i) => {
    const titlePath = getTitlePath(test);
    lines.push(`  ${i + 1}) ${titlePath.join(" > ")}`);
    const message = (test.err?.message ?? "(no error message)") + (getFailureTrail(specPath, titlePath) ?? "");

    for (const line of message.split("\n")) {
      lines.push(`     ${line}`);
    }

    lines.push("");
  });
  process.stdout.write(lines.join("\n") + "\n");
}

/**
 * Alternative: build RawRun from Cypress Module API results + stored meta.
 * Use this when not using the Mocha reporter (e.g. in after:run plugin).
 * Call recordMeta via plugin during the run, then call this with cypress.run() result.
 */
export interface CypressRunResultTest {
  title: Array<string>;
  state?: string;
  displayError?: string;
  duration?: number;
  attempts?: Array<{
    state?: string;
    duration?: number;
    error?: { message?: string; stack?: string };
  }>;
}

export interface CypressRunResultRun {
  spec?: { relative?: string; absolute?: string };
  tests?: Array<CypressRunResultTest>;
}

export interface CypressRunResult {
  runs?: Array<CypressRunResultRun>;
  config?: { projectRoot?: string; env?: Record<string, unknown> };
  /** ISO timestamps `cypress.run()` reports for the run's tests. */
  startedTestsAt?: string;
  endedTestsAt?: string;
}

/** The store directory of the run `result` describes. */
function runDirFor(result: CypressRunResult): string | undefined {
  const id = result.config?.env?.[RUN_ENV];

  if (typeof id === "string") {
    return id;
  }

  const time = (iso?: string) => (iso ? Date.parse(iso) : undefined);

  const found = findRunDir({
    projectRoot: result.config?.projectRoot,
    specs: result.runs?.map((r) => r.spec?.relative ?? "").filter(Boolean) ?? [],
    startedAt: time(result.startedTestsAt),
    endedAt: time(result.endedTestsAt),
  });

  if (!found.dir && found.candidates.length > 1) {
    console.warn(
      `executable-stories-cypress: ${found.candidates.length} runs of these specs overlapped, so no stories were read. ` +
        "Return registerExecutableStoriesPlugin(on, config) from setupNodeEvents to identify the run.",
    );
  }

  return found.dir;
}

export function buildRawRunFromCypressResult(
  result: CypressRunResult,
  options: StoryReporterOptions = {}
): RawRun {
  // With no run found, this caller's own (absent) directory leaves the store empty.
  loadStore(runDirFor(result));
  const projectRoot = options.projectRoot ?? result.config?.projectRoot ?? process.cwd();
  const rawTestCases: Array<RawTestCase> = [];

  for (const run of result.runs ?? []) {
    const specRelative = run.spec?.relative ?? "unknown";

    for (const test of run.tests ?? []) {
      const titlePath = test.title ?? [];
      const meta = getMeta(specRelative, titlePath);

      if (!meta) {
        continue;
      }

      const lastAttempt = test.attempts?.length
        ? test.attempts[test.attempts.length - 1]
        : undefined;

      const state = lastAttempt?.state ?? test.state;
      const err = lastAttempt?.error ?? (test.displayError ? { message: test.displayError } : undefined);
      const duration = lastAttempt?.duration ?? test.duration;

      rawTestCases.push({
        title: meta.scenario,
        titlePath: meta.suitePath ? [...meta.suitePath, meta.scenario] : [meta.scenario],
        story: meta,
        sourceFile: specRelative,
        sourceLine: 1,
        status: mapCypressStateToRaw(state),
        durationMs: duration,
        error: err ? { message: err.message, stack: err.stack } : undefined,
      });
    }
  }

  const includeMetadata = options.markdown?.includeMetadata ?? true;

  return {
    testCases: rawTestCases,
    startedAtMs: undefined,
    finishedAtMs: Date.now(),
    projectRoot,
    packageVersion: includeMetadata ? readPackageVersion(projectRoot) : undefined,
    gitSha: includeMetadata ? readGitSha(projectRoot) : undefined,
    ci: detectCI(),
    ...(options.runScope ? { runScope: options.runScope } : {}),
  };
}

/**
 * Generate reports from a RawRun (e.g. after buildRawRunFromCypressResult).
 */
export async function generateReportsFromRawRun(
  rawRun: RawRun,
  options: FormatterOptions
): Promise<void> {
  if (rawRun.testCases.length === 0) {
    return;
  }

  const canonicalRun = canonicalizeRun(rawRun);
  const generator = new ReportGenerator(options);
  await generator.generate(canonicalRun);
}

export default createReporter;
