/**
 * Unit tests for ReportGenerator.
 *
 * Uses vitest-mock-extended for typed mocks and stubs for test data.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { mock } from "vitest-mock-extended";
import type { Logger, WriteFile } from "../src/types/options";
import { ReportGenerator, canonicalizeRun, type GenerateDeps } from "../src/index";
import { selectTestCases } from "../src/select-test-cases";
import { stubs } from "./stubs";

// ============================================================================
// Test Setup
// ============================================================================

function createMockDeps(): GenerateDeps {
  return {
    logger: mock<Logger>(),
    writeFile: vi.fn().mockResolvedValue(undefined) as WriteFile,
    // An empty filesystem, so accumulated shards from a previous suite run
    // cannot leak in and make these assertions depend on run order.
    readFile: (filePath: string) => {
      throw new Error(`ENOENT: ${filePath}`);
    },
    listDir: () => undefined,
  };
}

function writtenContent(deps: GenerateDeps, filePath: string): string {
  const call = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
    (c) => c[0] === filePath
  );

  if (!call) {
    throw new Error(`writeFile was not called with ${filePath}`);
  }

  return call[1] as string;
}

// ============================================================================
// Tests
// ============================================================================

describe("ReportGenerator", () => {
  beforeEach(() => {
    stubs.setFakerSeed(42);
  });

  describe("generate()", () => {
    it("writes aggregated file when mode is aggregated", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun();
      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      expect(result.get("markdown")).toHaveLength(1);
      expect(result.get("markdown")![0]).toBe("reports/test-results.md");
      expect(deps.writeFile).toHaveBeenCalledWith(
        "reports/test-results.md",
        expect.stringContaining("# User Stories")
      );
    });

    it("writes colocated mirrored files when mode is colocated mirrored", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "executable-stories",
          output: { mode: "colocated", colocatedStyle: "mirrored" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/auth/login.test.ts" }),
          stubs.rawTestCase({ sourceFile: "src/dashboard/stats.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      const paths = result.get("markdown")!;
      expect(paths).toHaveLength(2);
      expect(paths).toContain("reports/src/auth/login.executable-stories.md");
      expect(paths).toContain("reports/src/dashboard/stats.executable-stories.md");
    });

    it("indexes a colocated rule's reports even when the global mode is aggregated", async () => {
      // Arrange — global aggregated, but a rule colocates the integration suite.
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["html"],
          outputDir: "reports",
          outputName: "executable-stories",
          output: {
            mode: "aggregated",
            rules: [
              { match: "src/integration/**", mode: "colocated", colocatedStyle: "mirrored" },
            ],
          },
        },
        deps
      );

      const run = canonicalizeRun(
        stubs.rawRun({
          testCases: [
            stubs.rawTestCase({ sourceFile: "src/integration/api.test.ts" }),
            stubs.rawTestCase({ sourceFile: "src/integration/db.test.ts" }),
            stubs.rawTestCase({ sourceFile: "src/unit/util.test.ts" }),
          ],
        })
      );

      // Act
      const result = await generator.generate(run);

      // Assert — the colocated rule left a folder of per-file reports that needs
      // a front door, so an index is written even though the global mode is
      // aggregated. It lists the colocated files, not the aggregated one.
      expect(result.get("html")).toContain("reports/index.html");
      const indexHtml = writtenContent(deps, "reports/index.html");
      expect(indexHtml).toContain("src/integration/api.test.ts");
      expect(indexHtml).toContain("src/integration/db.test.ts");
      expect(indexHtml).not.toContain("src/unit/util.test.ts");
    });

    it("keeps an aggregated rule's report out of the colocated index", async () => {
      // Arrange — global colocated, but a rule aggregates the legacy suite.
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["html"],
          outputDir: "reports",
          outputName: "executable-stories",
          output: {
            mode: "colocated",
            colocatedStyle: "mirrored",
            rules: [{ match: "src/legacy/**", mode: "aggregated" }],
          },
        },
        deps
      );

      const run = canonicalizeRun(
        stubs.rawRun({
          testCases: [
            stubs.rawTestCase({ sourceFile: "src/legacy/a.test.ts" }),
            stubs.rawTestCase({ sourceFile: "src/legacy/b.test.ts" }),
            stubs.rawTestCase({ sourceFile: "src/modern/x.test.ts" }),
          ],
        })
      );

      // Act
      await generator.generate(run);

      // Assert — the aggregated legacy report covers two files and is its own
      // entry point, so it is not listed (and not mislabeled as belonging only
      // to src/legacy/a.test.ts). Only the colocated file is indexed.
      const indexHtml = writtenContent(deps, "reports/index.html");
      expect(indexHtml).toContain("src/modern/x.test.ts");
      expect(indexHtml).not.toContain("src/legacy/a.test.ts");
      expect(indexHtml).not.toContain("src/legacy/b.test.ts");
    });

    it("does not overwrite the aggregate report when its name collides with the index", async () => {
      // Arrange — global aggregated with the default outputName "index", so the
      // aggregate HTML writes to reports/index.html. A colocated rule would put
      // its front door on the same path.
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["html"],
          outputDir: "reports",
          output: {
            mode: "aggregated",
            rules: [
              { match: "src/integration/**", mode: "colocated", colocatedStyle: "mirrored" },
            ],
          },
        },
        deps
      );

      const run = canonicalizeRun(
        stubs.rawRun({
          testCases: [
            stubs.rawTestCase({ sourceFile: "src/integration/api.test.ts" }),
            stubs.rawTestCase({ sourceFile: "src/unit/util.test.ts" }),
          ],
        })
      );

      // Act
      const result = await generator.generate(run);

      // Assert — reports/index.html is written exactly once (the aggregate). The
      // colocated index is skipped rather than silently clobbering it, and the
      // generator warns so the user can rename one of them.
      const indexWrites = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.filter(
        (c) => c[0] === "reports/index.html"
      );

      expect(indexWrites).toHaveLength(1);
      expect(deps.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("a report already occupies")
      );
      expect(result.get("html")!.filter((p) => p === "reports/index.html")).toHaveLength(1);
    });

    it("writes colocated adjacent files when mode is colocated adjacent", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports", // Should be ignored for adjacent mode
          outputName: "docs",
          output: { mode: "colocated", colocatedStyle: "adjacent" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/auth/login.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      const paths = result.get("markdown")!;
      expect(paths).toHaveLength(1);
      expect(paths[0]).toBe("src/auth/login.docs.md");
    });

    it("filters test cases by include glob", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          include: ["**/auth/**"],
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/auth/login.test.ts" }),
          stubs.rawTestCase({ sourceFile: "src/dashboard/stats.test.ts" }),
          stubs.rawTestCase({ sourceFile: "src/auth/logout.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      expect(deps.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("Filtered 1 test case(s) by include/exclude globs (2 included)")
      );

      const markdownCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      );

      expect(markdownCall).toBeDefined();
      expect(markdownCall![1]).toContain("login");
      expect(markdownCall![1]).toContain("logout");
      expect(markdownCall![1]).not.toContain("stats");
    });

    it("filters test cases by exclude glob", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          exclude: ["**/utils/**"],
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/features/auth/login.test.ts" }),
          stubs.rawTestCase({ sourceFile: "src/utils/helper.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      expect(deps.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("Filtered 1 test case(s) by include/exclude globs (1 included)")
      );

      const markdownCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      );

      expect(markdownCall![1]).toContain("login");
      expect(markdownCall![1]).not.toContain("helper");
    });

    it("generates multiple formats", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown", "html", "junit"],
          outputDir: "reports",
          outputName: "test-results",
          output: { mode: "aggregated" },
        },
        deps
      );

      const run = canonicalizeRun(stubs.rawRun());

      // Act
      const result = await generator.generate(run);

      // Assert
      expect(result.size).toBe(3);
      expect(result.get("markdown")).toHaveLength(1);
      expect(result.get("html")).toHaveLength(1);
      expect(result.get("junit")).toHaveLength(1);
    });

    it("uses correct file extensions for each format", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown", "html", "junit", "cucumber-json"],
          outputDir: "reports",
          outputName: "test-results",
          output: { mode: "aggregated" },
        },
        deps
      );

      const run = canonicalizeRun(stubs.rawRun());

      // Act
      const result = await generator.generate(run);

      // Assert
      expect(result.get("markdown")![0]).toMatch(/\.md$/);
      expect(result.get("html")![0]).toMatch(/\.html$/);
      expect(result.get("junit")![0]).toMatch(/\.junit\.xml$/);
      expect(result.get("cucumber-json")![0]).toMatch(/\.cucumber\.json$/);
    });

    it("warns when colocated mode but test case missing sourceFile", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "docs",
          output: { mode: "colocated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: undefined }), // Missing sourceFile
        ],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      await generator.generate(run);

      // Assert
      expect(deps.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("missing sourceFile")
      );
    });

    it("falls back to aggregated when sourceFile is missing in colocated mode", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          output: { mode: "colocated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: undefined }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      // Should write to aggregated path since sourceFile is unknown
      const paths = result.get("markdown")!;
      expect(paths).toHaveLength(1);
      expect(paths[0]).toBe("reports/test-results.md");
    });

    it("appends run timestamp to output filename when outputNameTimestamp is true", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          outputNameTimestamp: true,
          output: { mode: "aggregated" },
        },
        deps
      );

      // 1739123456000 ms -> UTC seconds 1739123456
      const rawRun = stubs.rawRun({
        startedAtMs: 1739123456000,
        finishedAtMs: 1739123456100,
        testCases: [stubs.rawTestCase()],
      });

      const run = canonicalizeRun(rawRun);

      const result = await generator.generate(run);

      expect(result.get("markdown")).toHaveLength(1);
      expect(result.get("markdown")![0]).toBe("reports/test-results-1739123456.md");
      expect(deps.writeFile).toHaveBeenCalledWith(
        "reports/test-results-1739123456.md",
        expect.stringContaining("# User Stories")
      );
    });

    it("uses timestamped path for empty aggregated run when outputNameTimestamp is true", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          outputNameTimestamp: true,
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        startedAtMs: 1739123456000,
        finishedAtMs: 1739123456100,
        testCases: [],
      });

      const run = canonicalizeRun(rawRun);

      const result = await generator.generate(run);

      expect(result.get("markdown")).toHaveLength(1);
      expect(result.get("markdown")![0]).toBe("reports/test-results-1739123456.md");
    });

    it("appends same timestamp to colocated filenames when outputNameTimestamp is true", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "docs",
          outputNameTimestamp: true,
          output: { mode: "colocated", colocatedStyle: "mirrored" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        startedAtMs: 1739123456000,
        finishedAtMs: 1739123456100,
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/auth/login.test.ts" }),
          stubs.rawTestCase({ sourceFile: "src/dashboard/stats.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      const result = await generator.generate(run);

      const paths = result.get("markdown")!;
      expect(paths).toHaveLength(2);
      expect(paths).toContain("reports/src/auth/login.docs-1739123456.md");
      expect(paths).toContain("reports/src/dashboard/stats.docs-1739123456.md");
    });

    it("sorts test cases by id when sortTestCases is id (deterministic output)", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          sortTestCases: "id",
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({
            sourceFile: "src/z.test.ts",
            story: stubs.storyMeta({ scenario: "Zebra scenario" }),
          }),
          stubs.rawTestCase({
            sourceFile: "src/a.test.ts",
            story: stubs.storyMeta({ scenario: "Alpha scenario" }),
          }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      const firstCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      )!;

      const content1 = firstCall[1];

      vi.mocked(deps.writeFile).mockClear();
      await generator.generate(run);

      const secondCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      )!;

      const content2 = secondCall[1];

      expect(content1).toBe(content2);
    });

    it("sorts test cases by source (file, line) when sortTestCases is source", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          sortTestCases: "source",
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({
            sourceFile: "src/same.test.ts",
            sourceLine: 20,
            story: stubs.storyMeta({ scenario: "Second in file" }),
          }),
          stubs.rawTestCase({
            sourceFile: "src/same.test.ts",
            sourceLine: 10,
            story: stubs.storyMeta({ scenario: "First in file" }),
          }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      const markdownCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      )!;

      const content = markdownCall[1];
      const firstPos = content.indexOf("First in file");
      const secondPos = content.indexOf("Second in file");
      expect(firstPos).toBeGreaterThan(-1);
      expect(secondPos).toBeGreaterThan(-1);
      expect(firstPos).toBeLessThan(secondPos);
    });

    it("preserves incoming order when sortTestCases is none", () => {
      // `sortTestCases` is a run-level selection concern (selectTestCases), not a
      // renderer one. The report renderers (React html, markdown) order scenarios
      // by source position, so raw incoming order is only observable at the
      // selection layer — assert the "none" contract there, where it lives.
      const run = canonicalizeRun(
        stubs.rawRun({
          testCases: [
            stubs.rawTestCase({
              sourceFile: "src/same.test.ts",
              sourceLine: 20,
              story: stubs.storyMeta({ scenario: "Second" }),
            }),
            stubs.rawTestCase({
              sourceFile: "src/same.test.ts",
              sourceLine: 10,
              story: stubs.storyMeta({ scenario: "First" }),
            }),
          ],
        })
      );

      const selected = selectTestCases(
        { testCases: run.testCases, sortTestCases: "none" },
        { logger: { warn: vi.fn() } }
      );

      // With "none", order is unchanged: Second (line 20) then First (line 10),
      // exactly as in the raw run — no re-sort to ascending source line.
      expect(selected.map((tc) => tc.story?.scenario)).toEqual(["Second", "First"]);
    });
  });

  describe("rule matching", () => {
    it("uses first matching rule", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "default",
          output: {
            mode: "aggregated",
            rules: [
              { match: "**/*.stories.*", mode: "colocated", outputName: "story-docs" },
              { match: "**/*", mode: "aggregated", outputName: "all-tests" },
            ],
          },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/Button.stories.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      const paths = result.get("markdown")!;
      expect(paths).toHaveLength(1);
      expect(paths[0]).toContain("story-docs");
    });

    it("matches glob patterns correctly", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "default",
          output: {
            mode: "aggregated",
            rules: [
              { match: "src/features/**/*.test.ts", mode: "colocated", outputName: "feature-docs" },
            ],
          },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/features/auth/login.test.ts" }),
          stubs.rawTestCase({ sourceFile: "src/utils/helper.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      const paths = result.get("markdown")!;
      // Only the feature file should match the rule
      expect(paths.some(p => p.includes("feature-docs"))).toBe(true);
    });

    it("warns when rule sets both adjacent style and outputDir", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "docs",
          output: {
            mode: "aggregated",
            rules: [
              {
                match: "**/*.test.ts",
                mode: "colocated",
                colocatedStyle: "adjacent",
                outputDir: "custom-dir", // Should warn
              },
            ],
          },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [stubs.rawTestCase({ sourceFile: "src/test.test.ts" })],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      await generator.generate(run);

      // Assert
      expect(deps.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("adjacent")
      );
    });
  });

  describe("path normalization", () => {
    it("normalizes Windows paths to posix", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "docs",
          output: { mode: "colocated", colocatedStyle: "mirrored" },
        },
        deps
      );

      // Simulate Windows-style path (already relative)
      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src\\auth\\login.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      const paths = result.get("markdown")!;
      expect(paths).toHaveLength(1);
      // Path should use forward slashes
      expect(paths[0]).not.toContain("\\");
    });

    it("strips test extensions when generating colocated names", async () => {
      // Arrange
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "docs",
          output: { mode: "colocated", colocatedStyle: "mirrored" },
        },
        deps
      );

      const testCases = [
        stubs.rawTestCase({ sourceFile: "src/button.test.ts" }),
        stubs.rawTestCase({ sourceFile: "src/input.spec.tsx" }),
        stubs.rawTestCase({ sourceFile: "src/form.story.test.ts" }),
      ];

      const rawRun = stubs.rawRun({ testCases });
      const run = canonicalizeRun(rawRun);

      // Act
      const result = await generator.generate(run);

      // Assert
      const paths = result.get("markdown")!;
      expect(paths.some(p => p.includes("button.docs.md"))).toBe(true);
      expect(paths.some(p => p.includes("input.docs.md"))).toBe(true);
      expect(paths.some(p => p.includes("form.story.docs.md"))).toBe(true);
      // Should not have double extensions
      expect(paths.every(p => !p.includes(".test.docs.md"))).toBe(true);
    });
  });

  describe("default options", () => {
    it("uses sensible defaults when no options provided", async () => {
      // Arrange
      const deps = createMockDeps();
      const generator = new ReportGenerator({}, deps);

      const run = canonicalizeRun(stubs.rawRun());

      // Act
      const result = await generator.generate(run);

      // Assert
      // Default format is html
      expect(result.has("html")).toBe(true);
      expect(result.get("html")![0]).toBe("reports/index.html");
    });
  });
});

describe("createReportGenerator factory", () => {
  it("creates a generator with injected dependencies", async () => {
    // This test verifies the factory function works
    // oxlint-disable-next-line stories/no-dynamic-import -- loads the built entry the way a consumer would, which is what this test is about
    const { createReportGenerator, canonicalizeRun } = await import("../src/index.js");

    const mockWriteFile = vi.fn().mockResolvedValue(undefined);
    const mockLogger = { warn: vi.fn() };

    const generator = createReportGenerator(
      { formats: ["markdown"], output: { mode: "aggregated" } },
      { writeFile: mockWriteFile, logger: mockLogger }
    );

    stubs.setFakerSeed(123);
    const run = canonicalizeRun(stubs.rawRun());

    await generator.generate(run);

    expect(mockWriteFile).toHaveBeenCalled();
  });

  // ==========================================================================
  // Tag-based include/exclude filtering
  // ==========================================================================

  describe("tag filtering", () => {
    it("filters test cases by includeTags", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          includeTags: ["smoke"],
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({
            sourceFile: "src/auth/login.test.ts",
            story: stubs.storyMeta({ scenario: "Login test", tags: ["smoke", "auth"] }),
          }),
          stubs.rawTestCase({
            sourceFile: "src/dashboard/stats.test.ts",
            story: stubs.storyMeta({ scenario: "Stats test", tags: ["regression"] }),
          }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      expect(deps.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("Filtered 1 test case(s) by include/exclude tags (1 included)")
      );

      const markdownCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      );

      expect(markdownCall![1]).toContain("Login test");
      expect(markdownCall![1]).not.toContain("Stats test");
    });

    it("filters test cases by excludeTags", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          excludeTags: ["wip"],
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({
            sourceFile: "src/auth/login.test.ts",
            story: stubs.storyMeta({ scenario: "Login test", tags: ["smoke"] }),
          }),
          stubs.rawTestCase({
            sourceFile: "src/wip/draft.test.ts",
            story: stubs.storyMeta({ scenario: "Draft test", tags: ["wip"] }),
          }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      expect(deps.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("Filtered 1 test case(s) by include/exclude tags (1 included)")
      );

      const markdownCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      );

      expect(markdownCall![1]).toContain("Login test");
      expect(markdownCall![1]).not.toContain("Draft test");
    });

    it("excludeTags wins over includeTags", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          includeTags: ["smoke"],
          excludeTags: ["flaky"],
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({
            sourceFile: "src/auth/login.test.ts",
            story: stubs.storyMeta({ scenario: "Stable smoke", tags: ["smoke"] }),
          }),
          stubs.rawTestCase({
            sourceFile: "src/auth/flaky.test.ts",
            story: stubs.storyMeta({ scenario: "Flaky smoke", tags: ["smoke", "flaky"] }),
          }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      const markdownCall = (deps.writeFile as ReturnType<typeof vi.fn>).mock.calls.find(
        (c: [string, string]) => c[0].endsWith(".md")
      );

      expect(markdownCall![1]).toContain("Stable smoke");
      expect(markdownCall![1]).not.toContain("Flaky smoke");
    });

    it("does not filter when tags are empty", async () => {
      const deps = createMockDeps();

      const generator = new ReportGenerator(
        {
          formats: ["markdown"],
          outputDir: "reports",
          outputName: "test-results",
          includeTags: [],
          excludeTags: [],
          output: { mode: "aggregated" },
        },
        deps
      );

      const rawRun = stubs.rawRun({
        testCases: [
          stubs.rawTestCase({ sourceFile: "src/a.test.ts" }),
          stubs.rawTestCase({ sourceFile: "src/b.test.ts" }),
        ],
      });

      const run = canonicalizeRun(rawRun);

      await generator.generate(run);

      // No warning about tag filtering
      const warnCalls = (deps.logger.warn as ReturnType<typeof vi.fn>).mock.calls;

      const tagFilterWarns = warnCalls.filter(
        (c: [string]) => c[0].includes("include/exclude tags")
      );

      expect(tagFilterWarns).toHaveLength(0);
    });
  });
});

describe("ReportGenerator history embedding", () => {
  it("joins the history store onto scenario ids and embeds it in the HTML report", async () => {
    const deps = createMockDeps();
    const run = canonicalizeRun(stubs.rawRun());
    const tcId = run.testCases[0].id;

    const generator = new ReportGenerator(
      {
        formats: ["html"],
        outputDir: "reports",
        outputName: "index",
        historyStore: {
          version: 1,
          maxRuns: 10,
          lastUpdated: 0,
          tests: {
            [tcId]: {
              testId: tcId,
              testName: "whatever",
              sourceFile: "src/foo.test.ts",
              entries: [
                { runId: "r1", timestamp: 1000, status: "failed", durationMs: 5 },
                { runId: "r2", timestamp: 2000, status: "passed", durationMs: 4, ci: { branch: "main", commitSha: "abc1234" } },
              ],
            },
          },
        },
      },
      deps
    );

    await generator.generate(run);

    const writeFile = deps.writeFile as ReturnType<typeof vi.fn>;
    const html = writeFile.mock.calls.find((c) => String(c[0]).endsWith(".html"))?.[1] as string;
    expect(html).toContain('id="es-report-history"');

    const match = html.match(/<script type="application\/json" id="es-report-history">([\s\S]*?)<\/script>/);
    expect(match).toBeTruthy();
    const embedded = JSON.parse(match![1]) as Record<string, Array<{ status: string; commitSha?: string }>>;
    const keys = Object.keys(embedded);
    expect(keys).toHaveLength(1);
    // Keys are report scenario ids (slugs), not canonical test-case ids.
    expect(keys[0]).toMatch(/^feature-.+--/);
    expect(keys[0]).not.toBe(tcId);
    expect(embedded[keys[0]]).toEqual([
      { runId: "r1", timestamp: 1000, status: "failed", durationMs: 5 },
      { runId: "r2", timestamp: 2000, status: "passed", durationMs: 4, branch: "main", commitSha: "abc1234" },
    ]);
  });

  it("omits the history script when no store is configured", async () => {
    const deps = createMockDeps();
    const run = canonicalizeRun(stubs.rawRun());

    const generator = new ReportGenerator(
      { formats: ["html"], outputDir: "reports", outputName: "index" },
      deps
    );

    await generator.generate(run);

    const writeFile = deps.writeFile as ReturnType<typeof vi.fn>;
    const html = writeFile.mock.calls.find((c) => String(c[0]).endsWith(".html"))?.[1] as string;
    expect(html).not.toContain('id="es-report-history"');
  });
});
