/**
 * Playwright Adapter - Layer 1.
 *
 * Transforms Playwright test results into RawRun.
 */

import type { StoryMeta } from "executable-stories-core/types/story";
import type { RawFeature, RawRun, RawTestCase, RawStatus, RawAttachment } from "executable-stories-core/types/raw";
import { detectCI } from "../../utils/ci-detect";

/** Playwright test status */
export type PlaywrightStatus =
  | "passed"
  | "failed"
  | "skipped"
  | "timedOut"
  | "interrupted";

/** Playwright test error */
export interface PlaywrightError {
  message?: string;
  stack?: string;
}

/** Playwright attachment */
export interface PlaywrightAttachment {
  name: string;
  contentType: string;
  path?: string;
  body?: Buffer;
}

/** Playwright test result */
export interface PlaywrightTestResult {
  status: PlaywrightStatus;
  duration: number;
  errors: Array<PlaywrightError>;
  attachments: Array<PlaywrightAttachment>;
  retry: number;
  /** Optional step events if caller captures Playwright step timing. */
  stepEvents?: Array<{
    index?: number;
    stepId?: string;
    title?: string;
    status?: RawStatus;
    durationMs?: number;
    errorMessage?: string;
  }>;
}

/** Playwright test case annotation */
export interface PlaywrightAnnotation {
  type: string;
  description?: string;
}

/** Playwright test location */
export interface PlaywrightLocation {
  file: string;
  line: number;
  column: number;
}

/** Playwright test case shape (minimal) */
export interface PlaywrightTestCase {
  title: string;
  titlePath: () => Array<string>;
  annotations: Array<PlaywrightAnnotation>;
  location: PlaywrightLocation;
  retries: number;
}

/** Options for Playwright adapter */
export interface PlaywrightAdapterOptions {
  /** Project root directory */
  projectRoot?: string;
  /** Package version */
  packageVersion?: string;
  /** Git SHA */
  gitSha?: string;
  /** Start time (epoch ms) */
  startedAtMs?: number;
  /** Playwright project name */
  projectName?: string;
}

/**
 * Map Playwright status to RawStatus.
 */
function mapPlaywrightStatus(status: PlaywrightStatus): RawStatus {
  switch (status) {
    case "passed":
      return "pass";
    case "failed":
      return "fail";
    case "skipped":
      return "skip";
    case "timedOut":
      return "timeout";
    case "interrupted":
      return "interrupted";
    default:
      return "unknown";
  }
}

/**
 * Adapt Playwright test results to RawRun.
 *
 * @param testResults - Array of [testCase, result] tuples
 * @param options - Adapter options
 * @returns RawRun for ACL processing
 */
export function adaptPlaywrightRun(
  testResults: Array<[PlaywrightTestCase, PlaywrightTestResult]>,
  options: PlaywrightAdapterOptions = {}
): RawRun {
  const testCases: Array<RawTestCase> = [];
  const featuresByFile = new Map<string, RawFeature>();
  const projectRoot = options.projectRoot ?? process.cwd();

  for (const [test, result] of testResults) {
    // Find story-meta annotation
    const storyAnnotation = test.annotations.find((a) => a.type === "story-meta");

    if (!storyAnnotation?.description) {
      continue;
    }

    const featureAnnotation = test.annotations.find((a) => a.type === "story-feature");

    if (featureAnnotation?.description && !featuresByFile.has(test.location.file)) {
      try {
        const declared = JSON.parse(featureAnnotation.description) as RawFeature;

        if (declared?.title) {
          featuresByFile.set(test.location.file, { ...declared, sourceFile: test.location.file });
        }
      } catch {
        // A malformed annotation should not lose the run's test cases.
      }
    }

    let story: StoryMeta;

    try {
      story = JSON.parse(storyAnnotation.description);
    } catch {
      continue; // Skip if annotation is not valid JSON
    }

    if (!story?.scenario || !Array.isArray(story.steps)) {
      continue;
    }

    // Convert attachments
    const attachments = convertAttachments(result.attachments);

    // Get error info
    const error = result.errors?.length
      ? {
          message: result.errors[0].message,
          stack: result.errors[0].stack,
        }
      : undefined;

    const stepEvents =
      result.stepEvents?.length
        ? result.stepEvents
        : story.steps
            .map((step, index) =>
              step.durationMs !== undefined
                ? {
                    index,
                    stepId: step.id,
                    title: step.text,
                    durationMs: step.durationMs,
                  }
                : undefined,
            )
            .filter((e): e is NonNullable<typeof e> => e !== undefined);

    testCases.push({
      externalId: test.titlePath().join(" > "),
      title: story.scenario,
      titlePath: test.titlePath(),
      story,
      sourceFile: test.location.file,
      sourceLine: test.location.line,
      status: mapPlaywrightStatus(result.status),
      durationMs: result.duration,
      error,
      stepEvents: stepEvents.length > 0 ? stepEvents : undefined,
      attachments,
      meta: {
        playwrightStatus: result.status,
        column: test.location.column,
      },
      retry: result.retry,
      retries: test.retries,
      projectName: options.projectName,
    });
  }

  return {
    testCases,
    ...(featuresByFile.size > 0 ? { features: [...featuresByFile.values()] } : {}),
    startedAtMs: options.startedAtMs,
    finishedAtMs: Date.now(),
    projectRoot,
    packageVersion: options.packageVersion,
    gitSha: options.gitSha,
    ci: detectCI(),
  };
}

/**
 * Convert Playwright attachments to raw attachments.
 */
function convertAttachments(
  attachments: Array<PlaywrightAttachment>
): Array<RawAttachment> {
  return attachments.map((att) => ({
    name: att.name,
    mediaType: att.contentType,
    path: att.path,
    body: att.body ? att.body.toString("base64") : undefined,
    encoding: att.body ? "BASE64" as const : undefined,
    byteLength: att.body?.length,
  }));
}
