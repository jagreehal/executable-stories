import { describe, it, expect, beforeEach } from "vitest";
import { listScenarios } from "../src/list-scenarios";
import { stubs } from "./stubs";

describe("listScenarios", () => {
  beforeEach(() => {
    stubs.setFakerSeed(42);
  });

  it("outputs text format with scenario details", () => {
    const tc = stubs.testCaseResult({
      status: "passed",
      sourceFile: "src/auth/login.test.ts",
      sourceLine: 42,
      story: stubs.storyMeta({ scenario: "Login with valid credentials", tags: ["smoke", "auth"] }),
      tags: ["smoke", "auth"],
    });

    const result = listScenarios({ testCases: [tc], format: "text" }, {});

    expect(result).toContain("Review summary:");
    expect(result).toContain("Priority:");
    expect(result).toContain("passed");
    expect(result).toContain("Login with valid credentials");
    expect(result).toContain("src/auth/login.test.ts:42");
    expect(result).toContain("smoke, auth");
  });

  it("minify produces single-line JSON; pretty is multi-line, same data", () => {
    const tc = stubs.testCaseResult({
      status: "passed",
      sourceFile: "src/auth/login.test.ts",
      story: stubs.storyMeta({ scenario: "Login", tags: ["smoke"] }),
      tags: ["smoke"],
    });

    const pretty = listScenarios({ testCases: [tc], format: "json" }, {});
    const min = listScenarios({ testCases: [tc], format: "json", minify: true }, {});

    expect(min).not.toContain("\n");
    expect(pretty).toContain("\n");
    expect(min.length).toBeLessThan(pretty.length);
    expect(JSON.parse(min)).toEqual(JSON.parse(pretty)); // identical data
  });

  it("orders failures first in text output", () => {
    const failed = stubs.testCaseResult({
      status: "failed",
      sourceFile: "src/auth/failure.test.ts",
      sourceLine: 2,
      story: stubs.storyMeta({ scenario: "Failure", tags: [] }),
      tags: [],
    });

    const passed = stubs.testCaseResult({
      status: "passed",
      sourceFile: "src/auth/success.test.ts",
      sourceLine: 1,
      story: stubs.storyMeta({ scenario: "Success", tags: [] }),
      tags: [],
    });

    const result = listScenarios({ testCases: [passed, failed], format: "text" }, {});
    const failurePos = result.indexOf("Failure");
    const successPos = result.indexOf("Success");
    expect(failurePos).toBeGreaterThan(-1);
    expect(successPos).toBeGreaterThan(-1);
    expect(failurePos).toBeLessThan(successPos);
  });

  it("outputs JSON format", () => {
    const tc = stubs.testCaseResult({
      id: "abc123",
      status: "failed",
      sourceFile: "src/auth/login.test.ts",
      sourceLine: 42,
      durationMs: 125,
      errorMessage: "Expected login to fail",
      story: stubs.storyMeta({
        scenario: "Login fails",
        suitePath: ["Auth"],
        steps: [
          {
            id: "step-0",
            keyword: "Given",
            text: "a suspended account",
            docs: [{ kind: "note", phase: "runtime", text: "fixture: suspended user" }],
          },
          { id: "step-1", keyword: "Then", text: "login is blocked" },
        ],
        tickets: [{ id: "AUTH-123" }],
        docs: [{ kind: "link", phase: "runtime", label: "Policy", url: "https://example.com" }],
      }),
      tags: ["smoke"],
      stepResults: [
        { index: 0, stepId: "step-0", status: "passed", durationMs: 5 },
        { index: 1, stepId: "step-1", status: "failed", durationMs: 9, errorMessage: "blocked assertion failed" },
      ],
    });

    const result = listScenarios({ testCases: [tc], format: "json" }, {});
    const parsed = JSON.parse(result);

    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      scenario: "Login fails",
      status: "failed",
      sourceFile: "src/auth/login.test.ts",
      sourceLine: 42,
      tags: ["smoke"],
      id: "abc123",
      suitePath: ["Auth"],
      tickets: [{ id: "AUTH-123" }],
      durationMs: 125,
      error: { message: "Expected login to fail" },
      docKinds: ["link", "note"],
    });
    expect(parsed[0].steps).toEqual([
      {
        id: "step-0",
        index: 0,
        keyword: "Given",
        text: "a suspended account",
        status: "passed",
        durationMs: 5,
        docKinds: ["note"],
      },
      {
        id: "step-1",
        index: 1,
        keyword: "Then",
        text: "login is blocked",
        status: "failed",
        durationMs: 9,
        errorMessage: "blocked assertion failed",
        docKinds: [],
      },
    ]);
  });

  it("JSON says whether each scenario's claim was checked, so a loop can pick an unasserted one", () => {
    const scenario = (id: string, thenAssertions?: number) =>
      stubs.testCaseResult({
        id,
        story: stubs.storyMeta({
          steps: [
            { keyword: "Given", text: "a cart", assertions: 2 },
            { keyword: "Then", text: "the total is shown", ...(thenAssertions === undefined ? {} : { assertions: thenAssertions }) },
          ],
        }),
      });

    const parsed = JSON.parse(
      listScenarios({ testCases: [scenario("checked", 1), scenario("empty", 0), scenario("uncounted")], format: "json" }, {}),
    );

    // An assertion in Given proves the setup, not the claim.
    expect(parsed.map((s: { id: string; assertion: string }) => [s.id, s.assertion])).toEqual([
      ["checked", "asserted"],
      ["empty", "unasserted"],
      ["uncounted", "unobserved"],
    ]);
  });

  it("handles empty test cases", () => {
    const result = listScenarios({ testCases: [], format: "text" }, {});
    expect(result).toBe("No scenarios found.");
  });

  it("handles empty test cases in JSON", () => {
    const result = listScenarios({ testCases: [], format: "json" }, {});
    expect(JSON.parse(result)).toEqual([]);
  });

  it("outputs CSV format with headers and escaped values", () => {
    const tc = stubs.testCaseResult({
      id: "abc123",
      status: "passed",
      sourceFile: "src/auth/login.test.ts",
      sourceLine: 42,
      story: stubs.storyMeta({ scenario: "Login with valid credentials", tags: ["smoke", "auth"] }),
      tags: ["smoke", "auth"],
    });

    const result = listScenarios({ testCases: [tc], format: "csv" }, {});
    const lines = result.split("\n");

    expect(lines[0]).toBe("id,scenario,status,sourceFile,sourceLine,tags");
    expect(lines[1]).toBe('abc123,Login with valid credentials,passed,src/auth/login.test.ts,42,smoke auth');
  });

  it("CSV escapes values containing commas", () => {
    const tc = stubs.testCaseResult({
      id: "x1",
      status: "failed",
      sourceFile: "src/auth.test.ts",
      sourceLine: 1,
      story: stubs.storyMeta({ scenario: 'User clicks "submit, please"', tags: [] }),
      tags: [],
    });

    const result = listScenarios({ testCases: [tc], format: "csv" }, {});
    const lines = result.split("\n");
    expect(lines[1]).toBe('x1,"User clicks ""submit, please""",failed,src/auth.test.ts,1,');
  });

  it("outputs markdown-table format", () => {
    const tc = stubs.testCaseResult({
      status: "passed",
      sourceFile: "src/auth/login.test.ts",
      sourceLine: 42,
      story: stubs.storyMeta({ scenario: "Login with valid credentials", tags: ["smoke"] }),
      tags: ["smoke"],
    });

    const result = listScenarios({ testCases: [tc], format: "markdown-table" }, {});
    const lines = result.split("\n");

    expect(lines[0]).toBe("| Status | Scenario | Location | Tags |");
    expect(lines[1]).toBe("|--------|----------|----------|------|");
    expect(lines[2]).toContain("✅");
    expect(lines[2]).toContain("Login with valid credentials");
    expect(lines[2]).toContain("src/auth/login.test.ts:42");
    expect(lines[2]).toContain("@smoke");
  });

  it("markdown-table leaves tags cell blank when no tags", () => {
    const tc = stubs.testCaseResult({
      status: "failed",
      sourceFile: "src/auth.test.ts",
      sourceLine: 1,
      story: stubs.storyMeta({ scenario: "Fails gracefully", tags: [] }),
      tags: [],
    });

    const result = listScenarios({ testCases: [tc], format: "markdown-table" }, {});
    expect(result).toContain("|  |");
  });

  it("feature-map groups scenarios by story file into the four verify-skill sections", () => {
    const steps = [
      { keyword: "Given" as const, text: "a signed-in user", docs: [] },
      { keyword: "When" as const, text: "they check out", docs: [] },
      { keyword: "Then" as const, text: "the order is placed", assertions: 0, docs: [] },
    ];

    const passed = stubs.testCaseResult({
      status: "passed",
      sourceFile: "src/checkout.story.test.ts",
      sourceLine: 3,
      titlePath: ["Checkout", "Places an order"],
      story: stubs.storyMeta({
        scenario: "Places an order",
        suitePath: ["Checkout"],
        steps,
        docs: [{ kind: "note", text: "Needs the payments stub", phase: "runtime" }],
      }),
    });

    const failed = stubs.testCaseResult({
      status: "failed",
      sourceFile: "src/checkout.story.test.ts",
      sourceLine: 9,
      errorMessage: "expected 200\nstack",
      story: stubs.storyMeta({ scenario: "Rejects an empty cart", suitePath: ["Checkout"], steps: [] }),
    });

    const result = listScenarios({ testCases: [passed, failed], format: "feature-map" }, {});

    expect(result).toContain("- Checkout: `src/checkout.story.test.ts` (2 scenarios, 1 failing)");
    expect(result.match(/^## Checkout$/gm)).toHaveLength(1);

    for (const heading of [
      "### Sub-features",
      "### How to get to it (user POV)",
      "### Driving it with the story suite",
      "### Gotchas",
    ]) {
      expect(result).toContain(heading);
    }

    expect(result).toContain("- Places an order: Given a signed-in user; When they check out");
    expect(result).toContain("- Places an order: proven by Then the order is placed");
    expect(result).toContain("- Rejects an empty cart: failing in this run: expected 200");
    expect(result).toContain("- Places an order: its Then steps asserted nothing, so a pass proves nothing.");
    expect(result).toContain("- Places an order: Needs the payments stub");
  });
});
