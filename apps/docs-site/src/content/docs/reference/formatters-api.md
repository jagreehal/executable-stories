---
title: Formatters API
description: Programmatic report generation with executable-stories-formatters
---

The **`executable-stories-formatters`** package provides a programmatic API to turn test results into reports. It supports **Cucumber JSON**, **HTML**, **JUnit XML**, **Markdown**, **Astro/Starlight**, and **Confluence (ADF)**. Framework reporters (Vitest, Jest, Playwright) use this package under the hood; you can also use it directly in custom scripts or CI pipelines.

## Installation

Add the formatters package as a dependency (it is typically used alongside a framework package):

```bash
pnpm add -D executable-stories-formatters
```

If you only need adapters in a separate build, you can use the **`/adapters`** subpath:

```ts
import {
  adaptJestRun,
  adaptPlaywrightRun,
  adaptVitestRun,
} from 'executable-stories-formatters/adapters';
```

## Architecture

Three layers:

1. **Adapters**: Convert framework-specific results to a raw run (`RawRun`).
2. **Anti-Corruption Layer (ACL)**: Normalize to a canonical `TestRunResult` via `canonicalizeRun`.
3. **Formatters**: Turn `TestRunResult` into Cucumber JSON, HTML, JUnit, Markdown, Astro, or Confluence (ADF).

The **ReportGenerator** class combines adapters + ACL + formatters: you feed it a canonical `TestRunResult` and options, and it writes files.

## Quick start

Normalize framework results, then generate reports:

```ts
import {
  normalizeVitestResults,
  ReportGenerator,
} from 'executable-stories-formatters';

// After a Vitest run, you have testModules (from the reporter or custom harvest).
const run = normalizeVitestResults(testModules);

const generator = new ReportGenerator({
  formats: ['markdown', 'cucumber-json'],
  outputDir: 'reports',
  output: { mode: 'aggregated' },
});

const written = await generator.generate(run);
// written.get("markdown") → ["reports/index.md"]
// written.get("cucumber-json") → ["reports/index.cucumber.json"]
```

Same idea for Jest or Playwright: use **`normalizeJestResults`** or **`normalizePlaywrightResults`** with the appropriate result shape, then **`ReportGenerator`**.

## Adapters

Adapters turn framework output into **`RawRun`** (input to the ACL).

| Adapter              | Input                                  | Usage                                                      |
| -------------------- | -------------------------------------- | ---------------------------------------------------------- |
| `adaptJestRun`       | Jest aggregated result + story reports | `adaptJestRun(jestResults, storyReports, adapterOptions?)` |
| `adaptVitestRun`     | Vitest test modules                    | `adaptVitestRun(testModules, adapterOptions?)`             |
| `adaptPlaywrightRun` | Playwright test results                | `adaptPlaywrightRun(testResults, adapterOptions?)`         |

Adapter options are framework-specific (e.g. `projectRoot`, `startedAtMs`). See the package types for `JestAdapterOptions`, `VitestAdapterOptions`, `PlaywrightAdapterOptions`.

## Normalizers

Convenience functions that run **adapter + canonicalizeRun** in one step:

- **`normalizeJestResults(jestResults, storyReports, adapterOptions?, canonicalizeOptions?)`** → `TestRunResult`
- **`normalizeVitestResults(testModules, adapterOptions?, canonicalizeOptions?)`** → `TestRunResult`
- **`normalizePlaywrightResults(testResults, adapterOptions?, canonicalizeOptions?)`** → `TestRunResult`

Use these when you have framework results and want a canonical run for **ReportGenerator** or individual formatters.

## ReportGenerator

**ReportGenerator** accepts only a canonical **`TestRunResult`** (create it with normalizers or `canonicalizeRun(rawRun, options)`).

### Options

| Option                 | Type                         | Default             | Description                                                                                                                                                                                                                                                                                    |
| ---------------------- | ---------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formats`              | `OutputFormat[]`             | `["html"]`          | Output formats: `"cucumber-json"`, `"cucumber-html"`, `"cucumber-messages"`, `"html"`, `"junit"`, `"markdown"`, `"release-manifest"`, `"traceability-matrix"`, `"astro-markdown"`, `"confluence"`, `"story-report-json"`, `"scenario-index-json"`, `"behavior-manifest-json"`, `"agent-text"`, `"span-graph"`. |
| `outputDir`            | `string`                     | `"reports"`         | Base directory for output files.                                                                                                                                                                                                                                                               |
| `outputName`           | `string`                     | `"index"`           | Base filename (without extension) for aggregated output.                                                                                                                                                                                                                                       |
| `output`               | `OutputConfig`               | see below           | Output routing (mode, colocated style, rules).                                                                                                                                                                                                                                                 |
| `ticketUrlTemplate`    | `string`                     | —                   | Where tickets live, for every format that renders one. `{ticket}` is the id. Resolves ticket URLs in the StoryReport too, so the HTML report, the Astro pages and `story-report-json` link the same place. A per-format `ticketUrlTemplate` wins where set.                                      |
| `permalinkBaseUrl`     | `string`                     | —                   | Base URL for source permalinks, for every format that renders one (markdown, confluence, astro-markdown). A per-format `permalinkBaseUrl` wins where set.                                                                                                                                        |
| `traceUrlTemplate`     | `string`                     | —                   | URL template for trace links (`{traceId}`), for markdown and astro-markdown. A per-format `traceUrlTemplate` wins where set.                                                                                                                                                                     |
| `cucumberJson`         | `{ pretty?: boolean }`       | `{ pretty: false }` | Cucumber JSON options.                                                                                                                                                                                                                                                                         |
| `html`                 | `HtmlOptions`                | —                   | Title, darkMode, searchable, startCollapsed, embedScreenshots.                                                                                                                                                                                                                                 |
| `junit`                | `JUnitOptions`               | —                   | suiteName, includeOutput.                                                                                                                                                                                                                                                                      |
| `markdown`             | `MarkdownFormatterOptions`   | —                   | title, includeStatusIcons, includeMetadata, includeErrors, scenarioHeadingLevel, stepStyle, groupBy, sortScenarios, includeFrontMatter, includeSummaryTable, permalinkBaseUrl, ticketUrlTemplate, includeSourceLinks, customRenderers.                                                         |
| `confluence`           | `ConfluenceFormatterOptions` | —                   | title, includeStatusIcons, includeMetadata, includeSummaryTable, includeErrors, scenarioHeadingLevel, groupBy, sortScenarios, pretty, permalinkBaseUrl, ticketUrlTemplate.                                                                                                                     |
| `scenarioIndexJson`    | `{ pretty?: boolean }`       | `{ pretty: true }`  | Scenario index (`scenario-index` v1) JSON options.                                                                                                                                                                                                                                             |
| `behaviorManifestJson` | `{ pretty?: boolean }`       | `{ pretty: true }`  | Behavior manifest JSON options.                                                                                                                                                                                                                                                                |

**OutputConfig:**

| Field            | Type                                     | Default        | Description                                                                                                                    |
| ---------------- | ---------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `mode`           | `"aggregated"` \| `"colocated"`          | `"aggregated"` | Single file vs one file per source.                                                                                            |
| `colocatedStyle` | `"mirrored"` \| `"adjacent"` \| `"flat"` | `"mirrored"`   | Colocated: mirrored under `outputDir`, next to the source file, or one cleanly-named page per file directly under `outputDir`. |
| `rules`          | `OutputRule[]`                           | `[]`           | Pattern-based overrides (first match wins).                                                                                    |
| `outputName`     | `string`                                 | —              | Override base filename for rules.                                                                                              |

**OutputRule:** `match` (glob), `mode`, `colocatedStyle`, `outputDir`, `outputName`, `formats`.

### Output routing

- **Aggregated**: All test cases in one file per format under `outputDir` (e.g. `reports/index.md`).
- **Colocated mirrored**: One file per source file, directory structure mirrored under `outputDir`.
- **Colocated adjacent**: One file per source file, written next to the test file (ignores `outputDir` for that rule).
- **Colocated flat**: One cleanly-named page per source file directly under `outputDir` (e.g. `reports/convert-currency.md`), for a browsable docs nav with tidy URLs.

Rules allow different routing per path (e.g. `src/**` colocated, `e2e/**` aggregated).

For **colocated HTML** output, the generator also writes an `index.html` in `outputDir` linking every per-file report, failures first. That is the entry point a bare tree of colocated reports otherwise lacks. It is skipped (with a warning) when a report already occupies `index.html` (for example an aggregated report named `index` in mixed aggregated + colocated output). Aggregated output needs no index page: the single file already is the entry point.

### Per-file reports

Each test source file owns a canonical run under `<outputDir>/by-file/`, named after the file it belongs to. Running one test file rewrites one report; nothing merges across files.

```
reports/by-file/src-checkout.story-report.json
reports/by-file/src-payments.story-report.json
```

They are canonical `TestRunResult`, not StoryReport v1: StoryReport has already grouped scenarios into features with generated ids, so combining those would mean un-grouping and colliding them. `TestRunResult` concatenates.

- **One writer per file.** Parallel test files never contend for the same report.
- **Full run replaces, filtered run updates.** A run that applied a name filter saw part of its own file, so it updates the scenarios it names. A run that determined no filter applied replaces the report, retiring anything it no longer reports.
- **Deleted tests are dropped.** A report whose source file is gone from the working tree is removed, guarded on the run's own sources resolving so a mismatched `projectRoot` cannot wipe everything.
- **Per-scenario freshness.** Each scenario records `lastRunAtMs` and `lastRunGitSha`, so a result carried into a combined view cannot borrow that view's freshness.
- **Readable, stable names.** `src/pay.story.test.ts` becomes `src-pay-1a2b3c.story-report.json`. The digest is always present, not just on collision, so a source file's report name is a pure function of its path and cannot change as other files come and go.
- **Feature declarations follow the scenarios.** A run only retires a file's declaration when it claims the whole file, so a focused rerun cannot drop the feature title, narrative or glossary it never mentioned.
- **A broken run never retires anything.** A run may report `incompleteSourceFiles`: files whose scenarios could not be collected in full, because a hook threw before the story was declared or the module failed to load. Those files look exactly like ones whose scenarios were deleted, so they are merged rather than replaced however authoritative the rest of the run is. Losing documentation because the suite broke is the worst moment to lose it.
- **A file emptied of scenarios loses its report.** Test cases only name files that produced something, so a run may also report `coveredSourceFiles`: every file it executed. Without it, deleting a file's last scenario would leave that scenario in the docs for good.

`executable-stories runs status` lists them with ages; `runs reset` deletes them.

### Combining them

Point `format` at the directory instead of a run file:

```bash
executable-stories format reports/by-file --format html --output-dir reports
```

Programmatically:

```ts
import { aggregateReports } from 'executable-stories-formatters';

const result = aggregateReports({ dir: 'reports/by-file' }, deps);
// result.run          : one TestRunResult, ordered by source file
// result.files        : how many reports went into it
// result.unreadable   : reports that could not be parsed, named not skipped
// result.duplicateIds : scenario ids claimed by more than one report
```

The combined run spans its inputs (`startedAtMs` from the oldest, `finishedAtMs` from the newest) rather than claiming a single moment, and is ordered by source file so the same directory always renders the same document.

Aggregating is a **pure read**. It writes no reports and restamps nothing, so looking at a directory cannot change what it says. That split is explicit in the API: `generate(run)` treats the run as owning the files it covered and updates their reports, while `generate(run, { persist: false })` renders a run that owns nothing.

### Execution formats report the run, not the suite

`junit`, `cucumber-json`, `cucumber-messages`, `cucumber-html`, and `release-manifest` are records of what a build executed, so they are always rendered from the run in hand, never from accumulated reports. A focused run emits only the tests it ran, which is what a CI dashboard and a tested-together manifest need to be true. Documentation formats (`html`, `markdown`, `story-report-json`, `astro-markdown`, and the rest) describe the suite and read the accumulated reports.

When one command requests both kinds, the human summary labels their counts as `Documentation` and `Execution`. With `--json-summary`, the same distinction appears in the `documented` and `executed` objects, each with its own `files` and `counts`; the existing top-level fields remain for compatibility.

### Filtered runs

`RawRun.runScope` says how much of each source file a run covered, which is what decides whether it may retire a scenario it no longer reports.

| Value        | Meaning                                                         | Effect                                                                            |
| ------------ | --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `"full"`     | The adapter determined no name filter applied                   | Replaces the file's report; anything missing is retired, with a warning naming it |
| `"filtered"` | A name filter applied (`vitest -t`)               | Updates only the scenarios it names                                               |
| absent       | The adapter cannot tell                                         | Updates only what it names, and warns that it kept the rest                       |

Absent is the default on purpose. Deleting on a guess is destructive and silent; keeping on a guess is merely stale and visible, and a visible stale report is something you can `ls` and delete.

Adapters report the scope themselves where the runner exposes its filter: Vitest and Jest from `testNamePattern`, Playwright from `grep`/`grepInvert`, Go from `-run`, Ruby through the Minitest plugin options, pytest from `-k`/`-m`, Rust from the test binary's arguments. Three cannot see theirs:

| Adapter | Why it cannot be detected                                                   | How to declare it                                                                                         |
| ------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Cypress | Narrowing by title needs `@cypress/grep`, which the reporter cannot observe | `runScope: "filtered"` reporter option                                                                    |
| JUnit 5 | The JUnit Platform keeps discovery filters from execution listeners         | `EXECUTABLE_STORIES_FILTERED=1`, or `=0` to state a complete run (Maven Surefire's `-Dtest=` is detected) |
| xUnit   | `dotnet test --filter` is applied by the host before the adapter runs       | `EXECUTABLE_STORIES_FILTERED=1`, or `=0` to state a complete run                                          |

### Generate

```ts
const generator = new ReportGenerator(options);
const result: Map<OutputFormat, string[]> = await generator.generate(run);
```

`generate(run)` updates the per-source reports owned by that execution before rendering. Use `generate(run, { persist: false })` when `run` is already an assembled snapshot and rendering must not mutate or restamp persistent state. **result** maps each requested format to the list of written file paths.

## Individual formatters

You can use formatters without **ReportGenerator** if you already have a **`TestRunResult`**:

- **CucumberJsonFormatter**: `formatToString(run)` → string
- **JUnitFormatter**: `format(run)` → string
- **MarkdownFormatter**: `format(run)` → string
- **AstroFormatter**: `format(run)` → string (themed Markdown with Starlight frontmatter)
- **ConfluenceFormatter**: `format(run)` → string (ADF JSON); also `formatToAdf(run)` → the `{ version, type: "doc", content }` object

The HTML report renders via **`executable-stories-react`**: `renderReportToHtml(toStoryReport(run))` from `executable-stories-react/ssr`.

The scenario → Markdown serializer, **`scenarioToMarkdown`**, lives in the internal `executable-stories-core` package (not in formatters). It is the single implementation behind both the HTML report's per-scenario "Copy as Markdown" button (`variant: "compact"`, a paste-sized excerpt) and standalone `<slug>.md` documents (the default full variant), so the two surfaces cannot drift. See [Core types & constants](/reference/core-api/).

Instantiate with the same options as in **ReportGenerator** (e.g. `MarkdownFormatterOptions` for Markdown, `ConfluenceFormatterOptions` for Confluence).

## ACL and validation

- **`canonicalizeRun(rawRun, options?)`**: Normalize `RawRun` to `TestRunResult`. Options: `attachments`, `cucumber`, `defaults`.
- **`validateCanonicalRun(run)`**: Returns validation result; **`assertValidRun(run)`** throws if invalid.

Utilities: **`normalizeStatus`**, **`generateTestCaseId`**, **`generateRunId`**, **`slugify`**, **`scenarioSlug`**, **`deriveStepResults`**, **`mergeStepResults`**, **`resolveAttachment`**, **`resolveAttachments`**.

## Types

Key types exported:

- **Canonical:** `TestRunResult`, `TestCaseResult`, `TestCaseAttempt`, `StepResult`, `Attachment`, `TestStatus`, `CIInfo`, `CoverageSummary`
- **Raw:** `RawRun`, `RawStatus`, `RawAttachment`, `RawStepEvent`, `RawTestCase`, `RawCIInfo`
- **Cucumber JSON:** `IJsonFeature`, `IJsonScenario`, `IJsonStep`, `IJsonStepResult`, etc.
- **Options:** `FormatterOptions`, `ResolvedFormatterOptions`, `OutputFormat`, `OutputMode`, `ColocatedStyle`, `OutputRule`, `CanonicalizeOptions`, `MarkdownFormatterOptions`, `MarkdownRenderers`

## When to use

- **Framework reporters**: Vitest/Jest/Playwright reporters use this package to produce Markdown (and optionally other formats). You configure them in the framework config; no need to call the formatters API directly.
- **Custom scripts**: Harvest test results (e.g. from a framework API or JSON output), then call **normalize\*Results** and **ReportGenerator** to produce HTML, JUnit, or Cucumber JSON in addition to (or instead of) the built-in reporter.
- **CI / tooling**: Generate multiple formats from one run, or merge runs from multiple projects and then format once.

For reporter options (title, output path, front-matter, etc.) when using the framework reporter, see [Vitest reporter options](./vitest-config/), [Jest reporter options](./jest-config/), and [Playwright reporter options](./playwright-config/).

## CLI

The formatters package provides an **`executable-stories`** CLI for generating reports from JSON test results.

**Subcommands:**

- **`executable-stories format [file]`**: Read raw (or canonical) test results and generate reports. **The input `[file]` is optional**: when omitted (and not using `--stdin`), the CLI resolves `.executable-stories/raw-run.json`, then `reports/raw-run.json`, and announces the path it chose on stderr. The first is where the non-JS adapters (Go, Ruby, Rust, pytest, JUnit 5, xUnit) write; the second is where a JS reporter writes when `rawRunPath` is set. Use `--format` to choose one or more of: `html`, `cucumber-html`, `markdown`, `release-manifest`, `traceability-matrix`, `junit`, `cucumber-json`, `cucumber-messages`, `astro-markdown`, `confluence`, `story-report-json`, `scenario-index-json`, `behavior-manifest-json`, `agent-text` (the full run as flat token-lean plain text for pasting into an LLM), `span-graph` (see below). Default format is `html`. `--preset agent|ci|docs` expands to a format bundle (and unions with `--format` when both are given). The `story-report-json` format emits the [StoryReport v1 contract](/reference/react-renderer#the-storyreport-contract) consumed by `executable-stories-react`; `scenario-index-json` and `behavior-manifest-json` emit the agent artifacts described in the [Agent artifact contract](/guides/agent-artifact-contract/); `release-manifest` emits the signed-off scenario manifest used by the [Release confidence](/guides/release-confidence/) workflow; `traceability-matrix` emits a requirement-first matrix (ticket → scenarios → covered code → status), described in [Agent loops and backpressure](/guides/agent-loops/). On success `format` prints a one-line summary to stderr (e.g. `✖ 12 scenarios (11 passed, 1 failed) → reports/index.html in 84ms`); add `--open` to reveal the generated HTML report in the default browser.
- **`executable-stories format --format span-graph`**: The architecture the run exercised, drawn from its OTel spans as a Mermaid flowchart plus a table of the scenarios covering each component. A component is on the diagram because a span named it while a scenario ran, and an arrow is there because one span was the parent of another across a component boundary, so "what does this change touch" is answered from the run rather than inferred from the code. Components are laned by the convention that named them (`http.route` → edge, `peer.service` → service, `messaging.destination.name` → queue, `db.system` → data). `--baseline <path|auto>` colours what the behavioural diff moved: a component every touching scenario is new to is marked added, and the two components the diff moved most of are marked changed (the cap keeps a hub that sits on most scenarios from being coloured on every run). A component whose own span errored is marked failing, and failure outranks the delta colours. It covers instrumented, exercised paths only, so a component no scenario reaches does not appear; **a run with no spans writes no file**, which is why adding it to a CI command costs nothing until something is instrumented. `deriveSpanGraph`, `spanGraphToMermaid` and `spanGraphDeltaFromRuns` are exported from `executable-stories-core` for callers that want the graph rather than the page.
- **`executable-stories doctor [file]`**: Diagnose the run JSON without generating anything: where it is (the same default locations `format` resolves), whether it parses, its `schemaVersion` versus what this CLI supports, whether it carries test cases, and whether it has a `$schema` pointer. Because adapters ship independently of the CLI across six languages, it names the "adapter newer than CLI" drift case explicitly (a `schemaVersion` higher than the CLI supports) instead of letting it surface as a confusing validation error deep in `format`. Add `--json` for machine output. Exit `0` when healthy, `4` otherwise.
- **`executable-stories completion <bash|zsh|fish>`**: Print a shell completion script to stdout (subcommands, common flags, and closed-set flag values). Redirect or `eval` it, e.g. `executable-stories completion zsh > ~/.zsh/completions/_executable-stories`.
- **`executable-stories watch <file>`**: Watch the raw-run file and regenerate the chosen `--format` artifacts on every change (live agent index). Pairs with the framework's own watch mode; long-lived until interrupted.
- **`executable-stories compare <current>`**: Compare two runs and generate a diff report.
- **`executable-stories gate-release <dev-run.json> <rc-run.json>`**: Verify a release candidate against the dev test baseline (RC gate). See [Release confidence](/guides/release-confidence/).
- **`executable-stories review <file|directory> --changed-files <path>`**: Generate an Evidence Review of AI-authored changes, correlating a run to the diff. Add `--patch <file>` (from `git diff --histogram`) plus `--code-diff <sidecar.json>` to embed annotated Code Diff evidence: content-anchored annotations with scenario deep links, rendered after the behavioural explanation. `--strict-code-diff` fails the gate on orphaned anchors or unverified scenario references.
- **`executable-stories list <file|directory>`**: List scenarios from a test run or the accumulated per-file directory.
- **`executable-stories check <file|directory>`**: backpressure summary for coding agents: passing scenarios collapse to a count, each failing scenario expands to its Given/When/Then, failing step, error, and the code it `covers`. Exits non-zero on failures. Scenarios that are switched off are named rather than counted, each skipped scenario is listed with its location and its ticket, or `no ticket`, and a run with any of them reads `All running scenarios green.` instead of green, because a count in a headline is how a turned-off spec gets forgotten. Planned (`it.todo`) scenarios are a spec waiting for code, not a spec you stopped validating, so they stay out of that list. `--max-skipped <n>` puts a budget on that list and exits 5 when it is exceeded, so switching a spec off stays a decision someone makes rather than a habit that accumulates. `--max-duration <ms>` does the same for time: every scenario over the budget is named with its duration and location, and the run exits 5, so a scenario that grew to forty seconds costs one build rather than every build after it. See [Agent loops and backpressure](/guides/agent-loops/).
- **`executable-stories goal <file|directory>`**: Behavioral definition-of-done for agent loops: met when the required scenarios/tags/tickets pass, nothing regressed, and no scenario was removed or weakened versus a baseline. Exit 0 = met, 5 = not yet.
- **`executable-stories triage <file|directory>`**: Discovery worklist for agent loops: failing scenarios, regressions first, each with the code it `covers`, the error, and its tickets. `--by-owner` groups the worklist by the repo's own `CODEOWNERS`: each failure routes by the product code it `covers` (where the fix lands), falling back to its test file when a scenario declares none, and unclaimed failures are listed as `Unowned` last, because they need a decision about who takes them rather than a fix.

With `JEV_API_KEY` set, `triage`, `goal`, and `review` ask Jev (TypeSafe AI) the questions their rules leave open: a suggested `covers` path and failure kind for unrouted failures, ratchet advisories for rewritten scenarios that check less, and an inferred change-type for untagged claims. Each answer carries its probability and none changes an exit code. See [Agent loops](/guides/agent-loops/#jev-judgments-where-the-rules-stop).

`review`, `list`, `check`, `check-explainers`, `goal`, and `triage` aggregate the canonical reports only when their input is a directory. Pass `raw-run.json` for current-execution truth or `reports/by-file/` for accumulated-suite truth.

- **`executable-stories runs status [directory]`**: List persistent per-source reports and their ages. Defaults to `reports/by-file`.
- **`executable-stories runs reset [directory]`**: Delete persistent per-source reports so the next run starts from empty state.
- **`executable-stories validate <file>`**: Validate a JSON file against the schema (no output generated).
- **`executable-stories check-links <dir>`**: Scan docs for broken internal/external links (CI-friendly exit code).
- **`executable-stories push <run.json|results.xml|allure-results/>`**: Send a run to a cloud ingest endpoint without a custom curl script. It takes a StoryReport v1, a raw run JSON, or the output of any other framework: JUnit XML, Playwright's JSON reporter, or an allure-results directory (its `*-result.json` files are collected into one array). The format is detected from what you point at rather than selected by subcommand, and `--format story|junit|playwright|allure` overrides when detection guesses wrong; a declared `schemaVersion` always wins, so a StoryReport is never mistaken for something else. Foreign formats are uploaded verbatim and converted server-side, so the conversion rules live in one place instead of drifting between the server and every version of this CLI in the wild, and nothing in your tests needs a marker or an annotation. `--force` stops a failed push from failing the build (network, auth, a rejected file), because a CI job that goes red when the reporting endpoint blinks teaches people to stop reporting; it covers the wire, never the verdict, so `--gate` still exits 5 on a blocked release. Key via `--key` or `EXECUTABLE_STORIES_API_KEY`; repo/branch/SHA inferred from git, overridable with `--repo`, `--branch`, `--git-sha`. `--base <ref>` attaches the files changed since `<ref>` for change-aware selection, and the response's run URL and recommended scope are printed. `--title <text>` names the run on the cloud and `--env <name>` records the environment it reports from (`staging`, `Browser:Chrome`), filterable there as `env == …`. `--description <text|@file.md>` adds Markdown above the results on the run page, so an agent's analysis or a release note travels with the run; prefix a path with `@` to send a file's contents. Foreign formats carry this metadata in the URL, and a push whose encoded URL exceeds 8 KB is refused before sending, with the fix named. `--gate` asks the endpoint whether the pushed commit is safe to release and exits 5 if it is blocked, naming every blocking reason; a commit with no release recorded against it exits 0, and an unreachable or erroring gate fails rather than passes. Under GitHub Actions it needs no flags: repo/branch/SHA come from the environment, the base commit and PR number from the event payload, the run URL and recommended scope go to the job summary, and the run id is appended to `GITHUB_OUTPUT` as `ingest-run-id`. A pushed run is an event, not a snapshot of the whole suite: a run from a filtered test command carries only the files it ran, and `report.features[].sourceFile` is the set of files it can speak for. Consumers should merge a run into known state per scenario and treat a scenario as gone only when its source file was in that set (or appears deleted in `changedFiles`), otherwise a one-file run reads as a mass deletion.
- **`executable-stories share <reports-dir|report.json>`**: publish a report to Executable Stories Cloud and print a link to it. The screenshots, videos and embedded HTML the report references are uploaded with it, so the link shows the same evidence your local copy does, and the bytes go straight to object storage through one presigned upload each rather than through the app. Point it at the directory you generated into (it looks for `index.html`, then `index.story-report.json`, then any `*.story-report.json`, then `raw-run.json`) or at a report file, the HTML report is preferred because it is the copy the Share button was clicked on and the only one of those whose paths `--asset-mode copy` rewrites. Key via `--key` or `EXECUTABLE_STORIES_API_KEY`. `--emails a@b,c@d` limits the share to named people behind a sign-in; without it anyone holding the link can open it. `--expires-days <n>` sets the lifetime (default 30, `0` never expires), `--title` names it, and `--json` prints the response instead of prose. Assets are stored under names relative to the report, so a file outside the report directory (a Playwright video in `test-results/`, say) lands at `assets/<filename>`, a missing file is renamed the same way, `projectRoot` is blanked, and the share carries no trace of your directory layout. The share becomes visible only once every upload lands. See the [Sharing reports](/guides/sharing-reports/) guide.
- **`executable-stories publish-confluence <file.adf.json>`**: Push an ADF file to a Confluence page. See the [Publishing to Confluence & Jira](/guides/publishing-to-atlassian/) guide.
- **`executable-stories publish-jira <file.adf.json>`**: Push an ADF file to a Jira issue as a comment or description.
- **`executable-stories deploy <record|status|diff>`**: Record deployments, show per-environment status, and detect scenario drift between environments.
- **`traceability-matrix` / `traceability-csv`**: Requirement-first Markdown
  and its flat spreadsheet projection. CSV includes `evidence_grade` using the
  Evidence Review `none` / `weak` / `moderate` / `strong` rubric and emits
  untraced scenarios explicitly.
- **`executable-stories compare <baseline> <current> --format html`**: The HTML
  diff adds a step-screenshot storyboard to regressed and fixed scenarios when
  the current run contains browser-renderable frames.
- **`--partial`** (`compare`, `gate-release`): The current run covers only some
  test files, as a filtered local run or a CI shard does. Baseline scenarios in
  files the run never touched are counted as **not run** and left out of the
  diff instead of being reported as removed, so `--fail-on-removal` does not
  fail a shard for tests it was never asked to run. Off by default: a file
  missing because it was deleted looks identical to one missing because it was
  not selected, and guessing wrong would hide a real deletion from the gate.

**Filtering by source file:**

- **`--include <globs>`**: Comma-separated globs; only test cases whose `sourceFile` matches at least one pattern are included.
- **`--exclude <globs>`**: Comma-separated globs; test cases whose `sourceFile` matches any pattern are excluded (applied after include).

**HTML report options (all enabled by default):**

- Step text in the HTML report highlights **quoted strings** and **standalone numbers** (step parameter highlighting) for readability.
- **View state is in the URL.** Search, status filter, tags, and the documentation toggle are written to the URL fragment (`#?q=login&tags=smoke`), so a refresh keeps the view and a filtered report can be shared as a link. A scenario deep link keeps working and coexists with filters: `#<scenario-id>?q=login`. The fragment is used rather than the query string because a report opened from disk (`file://`) has an opaque origin, where browsers refuse History API URL changes.
- **Mermaid diagrams are validated before rendering** with mermaid's own `parse()`. A diagram with a syntax error shows the error message above its source instead of quietly falling back to a code block. A blocked or offline CDN still falls back silently.
- **`--html-no-syntax-highlighting`**: Disable syntax highlighting in HTML.
- **`--html-no-mermaid`**: Show the source of Mermaid diagrams and statecharts instead of drawing them.
- **`--html-share`**: Show the Share button in the HTML report (hidden by default), so an internal artifact carries no hosted-service prompt unless you ask for one. The `share` subcommand works either way.
- **`--otel-traces <file|url>`**: Join spans that other processes exported onto the scenarios that caused them. Point this at an OTLP JSON file, the NDJSON an OpenTelemetry Collector `file` exporter writes, or an OTLP HTTP readback (`http://127.0.0.1:4318/v1/traces`). Spans join by the trace id each scenario recorded (`story.meta.otel.traceId`), stay in the per-file state, and feed the waterfall, `--format span-graph`, `--html-architecture` and `coverage api`. The same source names **traces that started during the run with no scenario's context**: a root span from a trace no scenario owns, printed on stderr with its service and, when exactly one scenario was running at that moment, that scenario. Roots outside the run's window are ignored. With `--json-summary` the count is `lostContextTraces` (absent when no spans were read).
- **`--otel-logs <file|url>`**: Join log records onto scenarios by the trace id they were written under: OTLP JSON or NDJSON (`resourceLogs`), or an OTLP HTTP readback (`http://127.0.0.1:4318/v1/logs`). In the HTML report each log sits under the span that wrote it in the trace waterfall, with its severity; a log whose span is not in the trace follows the last row. Logs outside a trace are omitted. A collector file export holding both signals can go to `--otel-traces` alone: either flag reads both.
- **`executable-stories coverage api <run.json|reports-dir> --openapi <spec> [--proto <file>] [--json]`**: Every operation in the given OpenAPI 3 / Swagger 2 documents (YAML or JSON) and `.proto` services, each marked with the scenarios whose server spans reached it. A server span counts by `http.route`, `url.path` or `http.target` with `http.request.method` (or legacy `http.method`), matched against the spec's path templates under its `servers` / `basePath` prefix; an rpc counts by `rpc.service` + `rpc.method`. Client spans do not count: calling an endpoint is not proof it handled the call. Routes that spans reached but no spec declares are listed as well. Pass `reports/by-file` after `format --otel-traces` to include spans from other processes.
- **`--html-architecture`**: Draw the "Architecture, as it ran" section (the run's span graph, plus the table of scenarios covering each component) above the features in the HTML report. Off by default: only an instrumented run has anything to draw, and the span picture is a specialist view rather than something every reader wants at the top of every report. `--format span-graph` writes the same graph as its own file and is unaffected by this flag.
- **`--ticket-url-template <url>`**: Where this project's tickets live, e.g. `https://jira.example.com/browse/{ticket}`. Applies wherever a ticket is rendered: the HTML report, markdown, confluence, astro-markdown, and the `story-report-json` contract. Without it a ticket id is plain text unless the adapter attached a URL to it.
- **`--permalink-base-url <url>`**: Base URL for source permalinks in markdown, confluence and astro-markdown, e.g. `https://github.com/org/repo/blob/main`.
- **`--trace-url-template <url>`**: URL template for trace links in markdown and astro-markdown; `{traceId}` is the trace id.
- **`--html-stale-after-days <n>`**: Days before the interactive HTML report shows a "Last verified N days ago" stale warning (default: 7; `0` disables). Fresh reports show a quiet "Verified N ago" line instead.

**CI detection:** When the CLI runs in a CI environment, it auto-detects the provider (GitHub Actions, GitLab, CircleCI, Azure DevOps, Buildkite, Jenkins, Travis) from environment variables and attaches branch, commit SHA, PR number, and build URL to the run. The HTML report shows this in a **CI** meta block. No flags required.

**Notifications:** After generating reports, the CLI can send a summary to Slack, Microsoft Teams, or a generic webhook. Use **`--slack-webhook`** or **`--teams-webhook`** (or `SLACK_WEBHOOK_URL` / `TEAMS_WEBHOOK_URL` env), or **`--webhook-url`** (repeatable) for a generic HTTP endpoint. **`--notify`** controls when: `always`, `on-failure` (default), or `never`. **`--report-url`** supplies a link to the report in notification messages. Optional HMAC signing: **`--webhook-hmac-secret`**, **`--webhook-hmac-header`**, **`--webhook-hmac-timestamp`**.

**Run history:** Use **`--history-file <path>`** to persist run history to a JSON file. The CLI updates it before generating reports (so the current run is the latest entry) and uses it to show **flakiness**, **stability grade** (A–F), and **performance trend**. The interactive HTML report also renders a **per-scenario run timeline**: a dot per recent run on each scenario card, with a tooltip summary like "8/10 runs passed · Passing for the last 5 runs". Scenarios whose recent runs flip between pass and fail get a **Flaky badge** next to the timeline, and the report header shows a **"Since last run" strip** summarizing newly failing, fixed, and first-seen scenarios (with deep links) compared to the previous run in the history. **`--max-history-runs <n>`** (default 10) caps how many runs are kept per test. Omit `--history-file` to disable history.

**Standalone binary:** From the formatters package directory, run `bun run compile` to build a single `executable-stories` binary. CI builds produce platform-specific binaries (e.g. `executable-stories-linux-x64`); the release workflow uploads multi-platform binaries (linux-x64, linux-arm64, darwin-x64, darwin-arm64, windows-x64) as the `formatters-binaries` artifact.

### `format` flags reference

| Flag                            | Type    | Default      | Description                                                                                                                                                                                                                                                         |
| ------------------------------- | ------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--format`                      | string  | `html`       | Output format(s): `html`, `cucumber-html`, `markdown`, `release-manifest`, `traceability-matrix`, `junit`, `cucumber-json`, `cucumber-messages`, `astro-markdown`, `confluence`, `story-report-json`, `scenario-index-json`, `behavior-manifest-json`, `agent-text`, `span-graph` |
| `--preset`                      | string  | —            | Format bundle: `agent` (`story-report-json`, `scenario-index-json`, `behavior-manifest-json`, `agent-text`), `ci` (`junit`, `story-report-json`), or `docs` (`html`, `markdown`). Unions with `--format` when both are given                                        |
| `--open`                        | boolean | `false`      | Open the generated HTML report in the default browser after writing                                                                                                                                                                                                 |
| `--output-dir`                  | string  | `reports`    | Directory to write output files                                                                                                                                                                                                                                     |
| `--output-name`                 | string  | `index`      | Base filename (without extension) for aggregated output                                                                                                                                                                                                             |
| `--input-type`                  | string  | `raw`        | Input type: `raw`, `canonical`, or `ndjson`                                                                                                                                                                                                                         |
| `--sort-test-cases`             | string  | `none`       | Sort scenarios: `id`, `source`, or `none`                                                                                                                                                                                                                           |
| `--include-tags`                | string  | —            | Comma-separated tags to include (any match)                                                                                                                                                                                                                         |
| `--exclude-tags`                | string  | —            | Comma-separated tags to exclude (any match)                                                                                                                                                                                                                         |
| `--include`                     | string  | —            | Glob patterns to include by source file                                                                                                                                                                                                                             |
| `--exclude`                     | string  | —            | Glob patterns to exclude by source file                                                                                                                                                                                                                             |
| `--attach-images`               | boolean | `false`      | Markdown keeps the run's local screenshot/video paths as real references and the CLI prints the `gh pr comment --attach` line that uploads them (GitHub CLI 2.99+)                                                                                                    |
| `--baseline`                    | string  | —            | Prior run (path or `auto`) used by `--format span-graph` to colour the components the behavioural diff moved                                                                                                                                                          |
| `--synthesize-stories`          | boolean | `true`       | Synthesize story metadata for plain tests                                                                                                                                                                                                                           |
| `--no-synthesize-stories`       | boolean | —            | Disable story synthesis (strict mode)                                                                                                                                                                                                                               |
| `--html-no-syntax-highlighting` | boolean | `false`      | Disable syntax highlighting in HTML                                                                                                                                                                                                                                 |
| `--html-no-mermaid`             | boolean | `false`      | Show the source of Mermaid diagrams and statecharts                                                                                                                                                                                                                           |
| `--html-share`                  | boolean | `false`      | Show the Share button in the HTML report (hidden by default)                                                                                                                                                                                                        |
| `--ticket-url-template`         | string  | —            | Link ticket ids everywhere they render (`{ticket}` is the id)                                                                                                                                                                                                        |
| `--permalink-base-url`          | string  | —            | Base URL for source permalinks in markdown/confluence/astro-markdown                                                                                                                                                                                                 |
| `--trace-url-template`          | string  | —            | Link trace ids in markdown/astro-markdown (`{traceId}` is the id)                                                                                                                                                                                                    |
| `--html-architecture`           | boolean | `false`      | Draw the span-derived architecture section in the HTML report (needs an instrumented run)                                                                                                                                                                            |
| `--otel-traces`                 | string  | —            | OTLP JSON/NDJSON file or readback URL whose spans join scenarios by trace id; names traces that started without a scenario's context                                                                                                                                 |
| `--otel-logs`                   | string  | —            | OTLP logs file or readback URL; logs show under the span that wrote them in the trace waterfall                                                                                                                                                                      |
| `--html-stale-after-days`       | number  | `7`          | Days before the HTML report warns it is stale (`0` disables)                                                                                                                                                                                                        |
| `--asset-mode`                  | string  | `none`       | Asset bundling: `none` or `copy`. `copy` copies referenced local media into `assets/` beside the report and rewrites the paths in `html`, `markdown` and `astro-markdown`                                                                                                                                                                                                                                    |
| `--allow-missing-assets`        | boolean | `false`      | Warn instead of fail on missing assets                                                                                                                                                                                                                              |
| `--output-name-timestamp`       | boolean | `false`      | Append UTC timestamp to output filename                                                                                                                                                                                                                             |
| `--emit-canonical`              | string  | —            | Write canonical JSON to given path                                                                                                                                                                                                                                  |
| `--json-summary`                | boolean | `false`      | Print machine-parsable JSON summary; includes `ranCount`, optional `unasserted`, and separate `documented`/`executed` groups for mixed output                                                                                                                       |
| `--history-file`                | string  | —            | Path to run history JSON file                                                                                                                                                                                                                                       |
| `--max-history-runs`            | number  | `10`         | Maximum runs to keep per test in history                                                                                                                                                                                                                            |
| `--slack-webhook`               | string  | —            | Slack webhook URL for notifications                                                                                                                                                                                                                                 |
| `--teams-webhook`               | string  | —            | Microsoft Teams webhook URL for notifications                                                                                                                                                                                                                       |
| `--webhook-url`                 | string  | —            | Generic webhook URL (repeatable)                                                                                                                                                                                                                                    |
| `--notify`                      | string  | `on-failure` | When to send notifications: `always`, `on-failure`, or `never`                                                                                                                                                                                                      |
| `--report-url`                  | string  | —            | Link to the report included in notification messages                                                                                                                                                                                                                |
| `--webhook-hmac-secret`         | string  | —            | HMAC secret for webhook signing                                                                                                                                                                                                                                     |
| `--webhook-hmac-header`         | string  | —            | Header name for HMAC signature                                                                                                                                                                                                                                      |
| `--webhook-hmac-timestamp`      | boolean | `false`      | Include timestamp in HMAC signing                                                                                                                                                                                                                                   |

`--include`, `--exclude`, `--include-tags` and `--exclude-tags` name any selector that
matched no test case, so a filter whose path moved says so instead of quietly
filtering nothing.

`--json-summary` always includes `files`, `counts`, `durationMs`, and `ranCount`.
`unasserted` is present only when at least one scenario came from an adapter that can
observe or declare assertion counts; absence means unknown, not zero. When documentation
and execution formats are requested together, `documented` and `executed` each carry
their own `files`, `counts`, and optional `unasserted`, matching the two human summary
lines.

### Flag defaults in the config file

Any flag in the table above can be given a default in
`executable-stories.config.mjs` / `.js` / `.json`, keyed by its name without the
dashes. Anything typed on the command line wins, so a CI step can still correct
a project setting without editing the repo.

```js
// executable-stories.config.mjs
export default {
  defaults: {
    'output-dir': 'docs',
    'html-title': 'Checkout Stories',
    'html-architecture': true,
    'html-stale-after-days': 14,
    'ticket-url-template': 'https://jira.example.com/browse/{ticket}',
  },
};
```

The same key works in `executable-stories.config.json`, which is how the non-JS
adapters (Go, Ruby, Rust, pytest, JUnit 5, xUnit) configure the CLI: they reach
the prebuilt binary rather than the library, so the file is their only way to set
these. A number is accepted wherever a flag takes a string (`14` reads as `"14"`),
and a repeatable flag such as `--webhook-url` takes a list.

A key that is not a flag, or a value of the wrong type, is an error naming the
key: a setting that silently does nothing is the expensive kind. `config` and
`help` are refused; the first is already resolved by the time the file is read,
the second is not a setting.

`synthesize-stories` and `no-synthesize-stories` are one setting under two
names, so set whichever reads better (`'synthesize-stories': false` and
`'no-synthesize-stories': true` mean the same thing) and either is overridden by
either flag on the command line. Setting both against each other is an error.

### `compare`

Compare two test runs and generate a diff report showing regressions, fixes, and changes.

```bash
executable-stories compare current.json --baseline baseline.json --format html
```

| Flag                | Type    | Default | Description                                                     |
| ------------------- | ------- | ------- | --------------------------------------------------------------- |
| `--baseline`        | string  | —       | Baseline JSON file, or `auto` to pick the most recent prior run |
| `--baseline-dir`    | string  | —       | Directory to scan when using `--baseline auto`                  |
| `--pr-summary`      | boolean | `false` | Print PR-friendly markdown summary to stdout                    |
| `--pr-summary-file` | string  | —       | Write the PR summary to a file                                  |

Inherits all `format` flags. Diff reports support the `html`, `markdown`, and `changelog` formats.

**Behavior changelog:** `--format changelog` writes a release-notes-style Markdown changelog (`<output-name>.changelog.md`) between the two runs, written for the reader of a release rather than the reviewer of a diff. Sections in reader order: **New behavior** (each new scenario listed with its Given/When/Then steps, so the entry reads as a specification), **Fixed**, **Broken**, **Removed**, **Renamed or moved** (rename/move-resilient identity, so refactors don't show up as removed + added), and **Changed**. The header carries each run's `packageVersion`, short commit SHA, and date, tag your runs with a version to get `1.2.0 → 1.3.0` release headers:

```bash
executable-stories compare v1.2.0-run.json v1.3.0-run.json --format changelog --output-name release-1.3.0
```

**Auto-baseline:**

```bash
executable-stories compare current.json \
  --baseline auto \
  --baseline-dir .executable-stories/history/ \
  --format html
```

**PR summary for CI:**

```bash
executable-stories compare current.json \
  --baseline baseline.json \
  --pr-summary-file pr-comment.md
```

### `list`

List scenarios. Pass one run file for the current execution, or `reports/by-file` for the accumulated suite.

```bash
executable-stories list reports/by-file --list-format json   # accumulated suite
executable-stories list raw-run.json                         # this run only
```

| Flag             | Type    | Default | Description                                 |
| ---------------- | ------- | ------- | ------------------------------------------- |
| `--include-tags` | string  | —       | Comma-separated tags to include             |
| `--exclude-tags` | string  | —       | Comma-separated tags to exclude             |
| `--list-format`  | string  | `text`  | `text`, `json`, `csv`, `markdown-table`, or `feature-map` |
| `--json-summary` | boolean | `false` | Output as JSON instead of text table        |
| `--input-type`   | string  | `raw`   | Input type: `raw`, `canonical`, or `ndjson` |
| `--stdin`        | boolean | `false` | Read from stdin                             |

Each JSON entry carries `assertion`: `asserted`, `unasserted` (its Then steps ran and checked nothing) or `unobserved` (the adapter can't count assertions). `jq 'map(select(.assertion == "unasserted"))'` lists the claims nothing checked.

`--list-format feature-map` prints a feature map for agent `verify-<app>` skills: one section per story file with Sub-features, How to get to it (Given and When steps), Driving it (the Then steps that prove it), and Gotchas (failing, pending and unasserted scenarios, plus `story.note()` text).

### `video`

One MP4 per passing scenario that Playwright recorded (`story.init({ page }, testInfo, { featureVideo: true })` with `video: "on"`), for marketing pages and help articles. ffmpeg comes from `FFMPEG_PATH`, then `@ffmpeg-installer/ffmpeg` if installed (`npm i -D @ffmpeg-installer/ffmpeg`, about 35 MB), then `PATH`. The prebuilt CLI binary reads `FFMPEG_PATH` or `PATH`.

```bash
executable-stories video reports/raw-run.json                   # → reports/video/<scenario>.mp4
```

- **Encoding:** H.264 in `yuv420p` with `+faststart`, so it plays in every browser and phone.
- **Lead-in:** Playwright starts recording when the page is created, so a video opens on the blank page while the app loads. The command cuts to the first frame where 2% or more of the picture is not white (a drawn cursor is far less). `--no-trim` keeps it.
- **Manifest:** `<scenario>.video.json` beside each video holds its size and length, each click and focused field (`clicks[]`, with `kind: "click" | "focus"` and `cover`, the share of the page the element covers), when each step began (`steps[]`), and each address the page showed (`pages[]`). Times are ms into the trimmed, idle-shortened video. `executable-stories-remotion` reads it: `RecordingVideo` zooms to the clicks and `StoryRecordingVideo` captions each step.
- **Idle stretches:** video plays in real time by default. With `--idle-speed <n>` (8 suits long waits), where the picture holds still (a wait on the network, a spinner, a page left to read), the first 1.5s plays in real time so the outcome lands, and the rest plays n times faster. Still stretches come from ffmpeg's `freezedetect`, whose noise floor counts a small spinner as still. Every time in the manifest is moved onto the faster timeline, so zooms, the cursor and captions stay in sync, and the text output says how much was sped up.
- **Framed copy:** `--frame` also writes `<scenario>.framed.mp4`, for videos that skip Remotion (a help-centre GIF, a README clip). It rings each click where it lands (a fingertip for a tap), puts the recording under a browser title bar showing the page's address at each moment, and sets it on a padded background: `--frame-background "#rrggbb"`, `"#rrggbb,#rrggbb"` for a diagonal gradient (default a slate gradient), one of the 22 backdrops in `executable-stories-backdrops` by name (`dusk-corners`, `sky`, `glacier-wave` and others; install that package first), or a `.jpg`, `.png` or `.webp` file, scaled to cover. ffmpeg alone. The address needs ffmpeg's `drawtext` filter and a font on the machine; without either the bar is drawn without it and the command warns. Corners are square; Remotion's card is the rounded version.
- **Addresses:** the Playwright adapter notes each address the page shows while recording, including client-side route changes, and the manifest carries them as `pages[]` (`{ t, url }`). `executable-stories-remotion` draws a browser title bar showing the current one.
- **Starting later:** `--from-step <n|keyword>` starts each video at that step, a number from 1 or the first step with that keyword (`--from-step when`), so sign-in and setup in the Givens stay off camera. Earlier steps leave the manifest; a scenario without that step is not cut.
- **Stills to check:** `--frames` writes `<scenario>/step-NN.jpg`, each step's last frame, and `step-NN-click.jpg`, a third-of-the-frame close-up of the step's last click with a magenta ring on it. `--json` lists them under `frames`. An agent reads them to confirm the video shows what each step claims.
- **Narration overruns:** a step whose line takes longer to say (about 170 words a minute) than the step is on screen is printed as a warning and listed in `--json` as `overruns`, before any voiceover is made.
- **Sound:** `--sound` mixes a click on every click and a key on every key typed into the MP4 (and the framed copy). The Playwright adapter notes each key press, and a `fill()` as one entry with its length, which plays as a short burst ending as the text appears. `--click-volume <n>` and `--key-volume <n>` set each kind on its own, from 0 to 2 (default 1, as recorded); 0 leaves that kind out, so `--key-volume 0` gives clicks only. Either flag turns sound on without `--sound`. The manifest lists them as `keys[]` and says `audio: true`, so `executable-stories-remotion` plays the track instead of muting it. The sounds are CC0 recordings from Freesound.
- **Narration:** `--narrate` speaks each step's line ("Given ...") with ElevenLabs and measures how long it runs. A step whose line runs past the next step's start is held on its last frame until the line ends, plus 0.3s, and every later time in the manifest moves to match. The voice is mixed into the MP4. It needs `ELEVENLABS_API_KEY`; `--voice <id>` and `--voice-model <id>` choose the voice and model. Spoken lines are cached in `video/.voice-cache` by voice, model and text, so a re-run pays only for changed steps. `--json` reports `narration: { lines, heldMs }`.
- **Contact sheet:** `--contact-sheet` writes `<scenario>.sheet.jpg`: 24 frames spread over the video in a 4×6 grid, so one image shows whether the whole video went where it should.
- **Naming:** `scenarioSlug(title)` from `executable-stories-core`. `--json` prints what it wrote.

To get a GIF, convert the MP4 with [gifski](https://gif.ski) (a macOS app, plus command-line builds for macOS and Windows) or any video-to-GIF tool. Showcase's `record --format gif` also writes one from a recording.

The command warns when `test-results/.last-run.json` is newer than the run file: Playwright ran, but `--reporter` on the command line replaced the stories reporter, so the run file is from an earlier run.

### `check`

Backpressure summary for coding agents: passing scenarios collapse to one line, each failing scenario expands to its Given/When/Then, the failing step, the error, and the code it `covers`. Exits `5` when any scenario failed, so an agent loop reacts before a human. See [Agent loops and backpressure](/guides/agent-loops/).

```bash
executable-stories check .executable-stories/raw-run.json --baseline reports/previous.json
```

| Flag             | Type    | Default | Description                                                      |
| ---------------- | ------- | ------- | ---------------------------------------------------------------- |
| `--baseline`     | string  | —       | Prior run (path or `auto`) to add "N regressed / N fixed" deltas |
| `--check-format` | string  | `text`  | `text` or `json`                                                 |
| `--no-fail`      | boolean | `false` | Report only, always exit 0 even when scenarios failed            |
| `--stdin`        | boolean | `false` | Read from stdin                                                  |

### `goal`

Behavioral definition-of-done for an agent loop (the `/goal` stopping condition). Met when the required scenarios pass, nothing regressed (`--no-regressions`), no scenario was removed, disabled, or had steps deleted versus `--baseline` (the ratchet, on by default with a baseline; a `filtered` run cannot satisfy it), and no file failed before declaring its scenarios. Exit `0` = met, `5` = not yet, so a loop runs until the verdict flips.

```bash
executable-stories goal raw-run.json --require-tickets US-101 --baseline prev.json --no-regressions
```

| Flag                  | Type    | Default | Description                                                                   |
| --------------------- | ------- | ------- | ----------------------------------------------------------------------------- |
| `--require-tags`      | string  | —       | Every scenario carrying any of these tags must pass                           |
| `--require-tickets`   | string  | —       | Every scenario carrying any of these tickets must pass                        |
| `--require-scenarios` | string  | —       | These scenarios (by id or exact title) must pass                              |
| `--baseline`          | string  | —       | Prior run (path or `auto`) for regression and ratchet checks                  |
| `--no-regressions`    | boolean | `false` | Not met if any scenario regressed vs baseline                                 |
| `--no-ratchet`        | boolean | `false` | Disable the removed/weakened-scenario guard (on by default with `--baseline`) |
| `--goal-format`       | string  | `text`  | `text` or `json`                                                              |
| `--stdin`             | boolean | `false` | Read from stdin                                                               |

### `triage`

Discovery-phase worklist for an agent loop: failing scenarios, regressions first, each with the product code it `covers`, the error, and its tickets. Failures with no `covers` are flagged. Always exits `0`, because it reports work, it does not gate.

```bash
executable-stories triage raw-run.json --baseline reports/last-green.json --triage-format json
```

| Flag              | Type    | Default | Description                                                   |
| ----------------- | ------- | ------- | ------------------------------------------------------------- |
| `--baseline`      | string  | —       | Prior run (path or `auto`) to flag and rank regressions first |
| `--triage-format` | string  | `text`  | `text` or `json`                                              |
| `--by-owner`      | boolean | `false` | Group the worklist by `CODEOWNERS` owner                      |
| `--limit`         | number  | —       | Keep the first n items; the counts still cover every failure  |
| `--stdin`         | boolean | `false` | Read from stdin                                               |

The order is stable: regressions, then file, line and scenario id. `--limit 1` picks the same target from the same run, which a scheduled loop needs.

### `publish-confluence`

Publish an ADF JSON file (generated via `--format confluence`) to a Confluence Cloud page. See the [Publishing to Confluence & Jira](/guides/publishing-to-atlassian/) guide for a full walkthrough.

```bash
executable-stories publish-confluence reports/index.adf.json \
  --page-id 123456 \
  --base-url https://acme.atlassian.net/wiki
```

| Flag          | Type    | Default | Description                                                                              |
| ------------- | ------- | ------- | ---------------------------------------------------------------------------------------- |
| `--page-id`   | string  | —       | Update an existing page (alternative to `--space-id`)                                    |
| `--space-id`  | string  | —       | Create a new page in this space (requires `--title`)                                     |
| `--parent-id` | string  | —       | Parent page ID (for new pages)                                                           |
| `--title`     | string  | —       | Page title (required for create; overrides current title on update)                      |
| `--base-url`  | string  | —       | Confluence base URL, e.g. `https://acme.atlassian.net/wiki` (env: `CONFLUENCE_BASE_URL`) |
| `--email`     | string  | —       | Atlassian account email (env: `CONFLUENCE_EMAIL`)                                        |
| `--token`     | string  | —       | API token (env: `CONFLUENCE_TOKEN`)                                                      |
| `--dry-run`   | boolean | `false` | Validate inputs and print request plan, don't POST                                       |

### `publish-jira`

Publish an ADF JSON file to a Jira Cloud issue as a comment (default, non-destructive) or replace the issue description.

```bash
executable-stories publish-jira reports/index.adf.json \
  --issue PROJ-123 \
  --base-url https://acme.atlassian.net
```

| Flag         | Type    | Default   | Description                                                             |
| ------------ | ------- | --------- | ----------------------------------------------------------------------- |
| `--issue`    | string  | —         | Issue key, e.g. `PROJ-123` (required)                                   |
| `--mode`     | string  | `comment` | `comment` (appends) or `description` (replaces)                         |
| `--base-url` | string  | —         | Jira base URL, e.g. `https://acme.atlassian.net` (env: `JIRA_BASE_URL`) |
| `--email`    | string  | —         | Atlassian account email (env: `JIRA_EMAIL`)                             |
| `--token`    | string  | —         | API token (env: `JIRA_TOKEN`)                                           |
| `--dry-run`  | boolean | `false`   | Validate inputs and print request plan, don't POST                      |

Both publishers are also available as library functions: **`publishConfluencePage(args, deps)`** and **`publishJiraIssue(args, deps)`**. The `deps` object accepts an injected `fetch` for testing.
