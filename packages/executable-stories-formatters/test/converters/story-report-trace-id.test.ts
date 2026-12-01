import { describe, expect, it } from "vitest";
import { toStoryReport } from "executable-stories-core/converters/story-report";
import type { TestRunResult } from "executable-stories-core/types/test-result";
import { validateStoryReport } from "../../src/validation/story-report-validator";

function runWithMeta(meta?: Record<string, unknown>): TestRunResult {
  return {
    runId: "r1",
    startedAtMs: 0,
    finishedAtMs: 1,
    durationMs: 1,
    projectRoot: "/repo",
    summary: { total: 1, passed: 1, failed: 0, skipped: 0, pending: 0, durationMs: 1 },
    testCases: [
      {
        id: "tc1",
        title: "Checkout",
        titlePath: ["Checkout"],
        sourceFile: "src/cart.story.test.ts",
        status: "passed",
        durationMs: 1,
        tags: [],
        stepResults: [],
        attachments: [],
        retry: 0,
        retries: 0,
        story: { scenario: "Checkout", steps: [], meta },
      },
    ],
  } as unknown as TestRunResult;
}

describe("the scenario's trace id flows into the StoryReport", () => {
  it("copies story.meta.otel.traceId onto the scenario, and the report stays valid", () => {
    const report = toStoryReport(
      runWithMeta({ otel: { traceId: "4bf92f3577b34da6a3ce929d0e0e4736", spanId: "00f067aa0ba902b7" } }),
    );

    expect(report.features[0].scenarios[0].traceId).toBe("4bf92f3577b34da6a3ce929d0e0e4736");
    expect(validateStoryReport(report).errors).toEqual([]);
  });

  it("leaves it out when the adapter saw no trace", () => {
    const report = toStoryReport(runWithMeta(undefined));
    expect(report.features[0].scenarios[0]).not.toHaveProperty("traceId");
  });
});
