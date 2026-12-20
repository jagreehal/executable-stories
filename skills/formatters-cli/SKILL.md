---
name: formatters-cli
description: >
  Use when running the executable-stories CLI or formatters API: turning a
  RawRun into a report (Astro, Confluence, HTML, Markdown, JUnit, Cucumber,
  story-report-json, etc.), gating a release, comparing runs, reviewing
  AI-authored changes, driving agent-loop commands (check/triage/goal), or
  sharing a run with a chat LLM (agent-text).
---

# executable-stories-formatters — CLI & API

## Setup

Sources of truth: `packages/executable-stories-formatters/src/cli.ts`,
`packages/executable-stories-formatters/src/index.ts`, and the docs-site
formatters API reference.

Offline: the published package ships every docs-site page as markdown under
`node_modules/executable-stories-formatters/docs/`. Grep there before fetching the site.

```bash
npm install -D executable-stories-formatters
```

### CLI usage

```bash
# The input file defaults to .executable-stories/raw-run.json, then
# reports/raw-run.json — so this works with no path in most projects
executable-stories format --format html

# Generate markdown from raw run JSON
executable-stories format raw-run.json --format markdown --output-dir docs

# Generate multiple formats
executable-stories format raw-run.json --format html,markdown,junit

# Requirement traceability for auditors. CSV includes evidence_grade.
executable-stories format raw-run.json --format traceability-matrix,traceability-csv

# Pasting a run into a chat LLM (a stakeholder asking ChatGPT "what does this
# product do?"): flat token-lean text, ~12x smaller than the HTML report.
# HTML pasted into a chat window silently truncates; agent-text fits.
executable-stories format raw-run.json --format agent-text

# Format presets, instead of remembering which of 15 formats you need:
#   agent -> story-report-json, scenario-index-json, behavior-manifest-json, agent-text
#   ci    -> junit, story-report-json
#   docs  -> html, markdown
executable-stories format --preset agent

# --preset unions with --format when both are given (preset is a starting
# point, not a lock) — this writes junit, story-report-json, AND html:
executable-stories format --preset ci --format html

# Open the HTML report when it's written (no-op with a warning if no html format)
executable-stories format --format html --open

# Publish a report and its screenshots/videos, and print a link to it.
# Key from EXECUTABLE_STORIES_API_KEY, or --key. Takes a reports directory or a
# single report.html / report.json.
executable-stories share reports/

# Restrict it to named people behind a sign-in (default: anyone with the link)
executable-stories share reports/ --emails alex@example.com,sam@example.com

# Put a Share button in the HTML report, which hands the reader this command
executable-stories format reports/raw-run.json --format html --html-share

# Diagnose the run JSON (location, parse, schema version vs CLI, contents).
# Use this FIRST when a non-JS adapter's output won't format: it names the
# cross-language version-drift case instead of failing deep in validation.
executable-stories doctor

# Markdown for a pull request, with the run's screenshots and clips attached.
# Local paths stay as real references (rather than "unavailable"), and the CLI
# prints the `gh pr comment ... --attach` line that uploads them and rewrites
# those references. Needs GitHub CLI 2.99+; nothing else hosts the images.
executable-stories format reports/raw-run.json --format markdown \
  --output-dir reports --output-name index --attach-images

# The architecture the run exercised, from its OTel spans, as mermaid.
# Nodes and edges carry the scenarios that put them there, so blast radius is
# measured rather than inferred. --baseline colours what the diff moved.
# Writes nothing when the run carries no spans.
executable-stories format reports/raw-run.json --format span-graph \
  --output-dir reports --output-name index --baseline last-release/raw-run.json

# Spans from other processes (a service in a container, a dev server), joined
# onto scenarios by trace id: OTLP JSON/NDJSON or an OTLP HTTP readback.
executable-stories format reports/raw-run.json --format html \
  --otel-traces http://127.0.0.1:4318/v1/traces \
  --otel-logs http://127.0.0.1:4318/v1/logs
# --otel-logs puts each log under the span that wrote it in the waterfall.
# --json-summary adds lostContextTraces for traces with no scenario context.

# Which OpenAPI / .proto operations a scenario's server spans reached, and which
# none did. Point at reports/by-file to include --otel-traces spans.
executable-stories coverage api reports/by-file --openapi openapi.yaml --proto shop.proto

# The same architecture as a section inside the HTML report (opt-in: only an
# instrumented run has anything to draw).
executable-stories format reports/raw-run.json --format html --html-architecture

# Link ticket ids wherever they render (HTML, markdown, confluence,
# astro-markdown, story-report-json). Without it a ticket is plain text unless
# the adapter attached a URL. --permalink-base-url does the same for source
# links, --trace-url-template for trace ids.
executable-stories format reports/raw-run.json --format html \
  --ticket-url-template 'https://jira.example.com/browse/{ticket}'

# Any flag above can be a project default in executable-stories.config.mjs
# (or .json, which is how the non-JS adapters configure the CLI). The command
# line still wins; an unknown key or a wrong type is an error naming the key.
#   export default {
#     defaults: {
#       'output-dir': 'docs',
#       'html-title': 'Checkout Stories',
#       'html-architecture': true,
#       'ticket-url-template': 'https://jira.example.com/browse/{ticket}',
#     },
#   };

# Read from stdin
cat raw-run.json | executable-stories format --stdin --format markdown

# Compare two canonical runs for review-friendly output
executable-stories compare baseline.json current.json \
  --input-type canonical \
  --format html,markdown \
  --output-name review-diff
# HTML adds a storyboard to regressed/fixed scenarios when their current
# step docs contain browser-renderable screenshots or state snapshots.

# Behavior changelog between two tagged runs + PR-comment summary
executable-stories compare v1.2-run.json v1.3-run.json \
  --format changelog --output-name release-1.3 \
  --pr-summary-file reports/pr-summary.md

# Persist run history: HTML gets per-scenario timelines, Flaky badges,
# and a "Since last run" strip in the header
executable-stories format raw-run.json --format html \
  --history-file .executable-stories/history.json

# Validate JSON against schema
executable-stories validate raw-run.json

# Shell completion
executable-stories completion zsh > ~/.zsh/completions/_executable-stories

# Publish ADF to Atlassian (dry run first)
executable-stories publish-confluence reports/test-results.adf.json --page-id 12345 --dry-run
executable-stories publish-jira reports/test-results.adf.json --issue PROJ-123 --mode comment --dry-run
```

A docs site should read `<outputDir>/by-file/` for a whole local suite; use one
raw-run JSON only for an intentional execution snapshot. For a cross-repository hub, publish each
product's run with the GitHub Action's `mode: publish-run`, then fetch the stable URLs.

### Programmatic usage

```typescript
import {
  canonicalizeRun,
  ReportGenerator,
} from 'executable-stories-formatters';

const rawRun = JSON.parse(await readFile('raw-run.json', 'utf-8'));
const canonical = canonicalizeRun(rawRun);

const generator = new ReportGenerator({
  formats: ['markdown', 'html'],
  outputDir: 'docs',
  outputName: 'user-stories',
  outputNameTimestamp: true, // optional: unique filenames per run (e.g. user-stories-1739123456.md)
  sortTestCases: 'id', // optional: stable order for diff-friendly reports
});

const outputs = await generator.generate(canonical);
// Map<OutputFormat, string[]> — file paths written per format
```

`generate(canonical)` updates canonical per-source state before rendering. When the
input is already assembled—such as `aggregateReports({ dir: "reports/by-file" })`—use
`generate(canonical, { persist: false })` so rendering does not write or restamp state.

### What `format` prints and writes

- **Summary line (stderr).** After a successful `format`, one line reports the
  outcome so an empty or all-failing run never looks like a healthy one, e.g.
  `✖ 12 scenarios (11 passed, 1 failed) → reports/index.html in 84ms`. The icon
  is `✔` only when nothing failed, `✖` otherwise. It goes to stderr (piped
  stdout — the file list — stays clean) and is skipped under `--json-summary`.
  A mixed documentation + execution request prints separate `Documentation` and
  `Execution` lines. `--json-summary` mirrors them as `documented` and `executed`
  groups, each with `files`, `counts`, and optional `unasserted`; the top level also
  includes `ranCount`. `unasserted` is absent when assertion observation is unknown.
- **Colocated index.** With colocated output (one report per source file), the
  generator also writes `index.html` in the output dir linking every per-file
  report, failures first — the front door a bare tree of reports otherwise
  lacks. It is skipped (with a warning) when a report already occupies
  `index.html` (e.g. an aggregated report named `index` in mixed mode).
  Aggregated output needs no index — the single file already is the entry point.

Markdown formatter options (`stepStyle: "gherkin"`, `groupBy`, `includeFrontMatter`, `includeSummaryTable`, heading level and sort order; programmatic only), cloud `push` flags, full CLI flag list, per-formatter API, asset bundling, Atlassian publishing, validation helpers, before/after diffs, and notifications: [REFERENCE.md](REFERENCE.md).

## Core Patterns

### Three-layer pipeline

```
Test code (story.given/when/then)
  → Framework adapter (vitest/jest/playwright/cypress)
    → RawRun JSON (schemaVersion: 1)
      → canonicalizeRun() → TestRunResult
        → Formatters (Astro, Confluence, HTML, Markdown, JUnit, Cucumber JSON/HTML/Messages,
          release-manifest, traceability-matrix, traceability-csv, story-report-json, scenario-index-json, behavior-manifest-json, agent-text)
        → Agent-loop commands (check, triage, goal) read the same TestRunResult
```

## Agent loop commands

Three subcommands turn a run into signals a coding agent (or an unattended loop) can act on. They accept either one RawRun/canonical JSON file or a directory of persistent per-file reports. Pass the current raw run for immediate backpressure, or pass `reports/by-file/` when the decision needs the accumulated catalog. They never switch scopes implicitly.

### check — backpressure signal (run after every change)

Compress success, expand failure. Passing scenarios collapse to a count; each failing scenario expands to its Given/When/Then, the failing step, the error, the assertion's expected and actual values when the host reports them, and the product code it `covers`.

```bash
executable-stories check .executable-stories/raw-run.json --baseline reports/previous.json
# --check-format json  → structured report
# --no-fail            → report only (always exit 0)
# --max-duration <ms>  → name every scenario over the time budget, exit 5
# exits 5 when any scenario failed, so an agent loop reacts before a human
```

### triage — discovery worklist (start of a loop)

Failing scenarios, regressions first, each with the code it `covers`, the error, and tickets. Failures with no `covers` are flagged. Always exits 0 (reports, does not gate).

```bash
executable-stories triage .executable-stories/raw-run.json --baseline reports/last-green.json --triage-format json
# --by-owner → group the worklist by CODEOWNERS, unowned work last
# --limit 1  → only the top item; the order is stable (regressions, file, line, id), so a scheduled loop picks the same target from the same run
```

`--by-owner` routes each failure by the product code it `covers`, falling back to the test
file when a scenario declares none. It reads `CODEOWNERS` from `./`, `.github/`, or `docs/`.

### goal — behavioral definition-of-done (loop stopping condition)

Met when the required scenarios pass, nothing regressed (`--no-regressions`), and no scenario was removed, disabled, or had steps deleted vs `--baseline` (the ratchet, on by default with a baseline; it blocks an agent from faking "done" by deleting the failing scenario, so a `filtered` run cannot satisfy it), and no file failed before declaring its scenarios. Exit 0 = met, 5 = not yet.

```bash
executable-stories goal raw-run.json --require-tickets US-101 --baseline prev.json --no-regressions
# selectors: --require-tags / --require-tickets / --require-scenarios (none → "all scenarios pass")
# --no-ratchet disables the removed/weakened guard; --goal-format json for machines
```

Put `check` and `goal` in `CLAUDE.md`/`AGENTS.md` so the loop runs them without being asked. See the docs guide "Agent loops and backpressure".

### list — scenario discovery / failure triage

```bash
executable-stories list reports/by-file --list-format json   # text (default) | json | csv | markdown-table | feature-map
executable-stories list raw-run.json --list-format json      # this execution only
# supports --include-tags / --exclude-tags, --input-type, --stdin
```

Each JSON entry carries `assertion`: `asserted`, `unasserted` (its Then steps ran and checked nothing), or `unobserved` (the adapter cannot count assertions, which is not zero). `map(select(.assertion == "unasserted"))` lists the claims nothing checked.

`--list-format feature-map` prints the suite as a feature map, one `##` section per story file with Sub-features, How to get to it, Driving it and Gotchas. Agent verify skills (Claude Code's `verify`, pstack's `verify-<app>`) read this shape. Regenerate it after each run; the `stories-verify-skill` skill sets that up.

The discovery index for agents and explorers — one scenario per line (text) or machine-parsable JSON. Use it for triage before reading source tests. Point it at `by-file/` for the accumulated suite; a single run file lists only what that run executed.

### video — MP4s of recorded scenarios

```bash
executable-stories video reports/raw-run.json --json         # → reports/video/<scenario>.mp4 + <scenario>.video.json
```

One MP4 (H.264, `yuv420p`, `+faststart`) per passing scenario Playwright recorded with `story.init({ page }, testInfo, { featureVideo: true })`, with the blank page load cut off the start (`--no-trim` keeps it). Beside each is a `<scenario>.video.json` manifest for `executable-stories-remotion`: size, length, clicks and focused fields, and when each step began, all in ms into the trimmed video. ffmpeg comes from `FFMPEG_PATH`, then `@ffmpeg-installer/ffmpeg` if installed (`npm i -D @ffmpeg-installer/ffmpeg`, about 35 MB), then `PATH`. The prebuilt CLI binary reads `FFMPEG_PATH` or `PATH`.

Video plays in real time by default. `--idle-speed <n>` (8 suits long waits) plays the rest of any stretch where the picture holds still for over 1.5s (a network wait, a spinner, a long read) n times faster, and the manifest's times follow. The manifest also lists each address the page showed (`pages[]`) and marks taps (`touch`). `--frame` writes `<scenario>.framed.mp4` beside each video for places that skip Remotion (a help-centre GIF, a README): a ring on each click, a browser title bar with the address, and a padded background (`--frame-background "#rrggbb"`, `"#rrggbb,#rrggbb"`, a backdrop such as `dusk-corners` or `sky` from `executable-stories-backdrops`, or an image file).

`--sound` mixes a click on every click and a key on every key typed into the MP4 (`--click-volume <n>` / `--key-volume <n>`, 0 to 2, set each, 0 leaves it out, and either turns sound on); the manifest records the keys (`keys[]`) and says `audio: true`. `--narrate` speaks each step with ElevenLabs (`ELEVENLABS_API_KEY`; `--voice <id>` and `--voice-model <id>` choose the voice) and holds each step's last frame until its line is said; spoken lines are cached in `video/.voice-cache`. `--contact-sheet` writes `<scenario>.sheet.jpg`, 24 frames of the video in one image.

`video` names files with `scenarioSlug(title)` from `executable-stories-core` (an apostrophe is dropped: "an artist's" → `an-artists`), and `--json` prints what it wrote and skipped. It warns when Playwright's last run (`test-results/.last-run.json`) is newer than the run file, which means `--reporter` on the command line replaced the stories reporter.

There is no `gif` command. For a GIF, convert the MP4 with [gifski](https://gif.ski) or any video-to-GIF tool.

### watch — keep agent artifacts fresh

```bash
executable-stories watch raw-run.json --format story-report-json,scenario-index-json --output-dir reports
```

Regenerates the chosen reports whenever the raw-run file changes — keeps the live agent index (StoryReport JSON + scenario index) up to date during a coding loop without re-invoking `format` by hand.

The remaining subcommands (`compare`, `gate-release`, `review`, `deploy`): [REFERENCE.md](REFERENCE.md).

## Each test file owns a report

`format <run.json>` writes one canonical report per source file into `<outputDir>/by-file/`,
named after the file, then renders. Running one test file rewrites one report; nothing
merges across files.

Point `format` at that directory to build a combined view from every test file:

```bash
executable-stories format reports/by-file --format html --output-dir reports
```

That is a pure read of the directory, so the same reports always render the same document.
The summary names how much of it the run in hand produced:

```
✔ 27 scenarios (27 passed) → reports/index.md in 120ms
  1 from this run, 26 carried over from earlier runs
```

`runs status` lists the reports with ages; `runs reset` deletes them.

Ignore the directory. Each report carries a `runId` and per-step durations, so committing
them leaves a dirty tree after every run, and a release gate like `git diff --exit-code`
then fails forever while reading as though someone forgot to commit generated docs:

```gitignore
**/<outputDir>/by-file/
```

The `**/` matters: a bare `docs/by-file/` is anchored where it sits and will not match
`packages/anything/docs/by-file/` in a monorepo. This applies to every language — the
directory is written by `format`, not by any adapter.

A run reports `runScope`. `"full"` means the adapter determined no name filter applied, so
it replaces the file's report and retires anything missing, naming it in a warning.
`"filtered"` updates only the scenarios it names. Absent means the adapter could not tell,
which keeps the rest and warns — stale beats missing.

JUnit, Cucumber, and `release-manifest` always render the execution in hand. Other
formats render the accumulated suite. This keeps CI and tested-together evidence honest
without making a focused docs run erase unrelated stories.

## Common Mistakes

### HIGH Passing invalid RawRun JSON

Wrong:

```json
{ "tests": [{ "name": "my test" }] }
```

Correct:

```json
{
  "schemaVersion": 1,
  "projectRoot": "/abs/path/to/project",
  "testCases": [
    {
      "title": "my test",
      "sourceFile": "test/example.test.ts",
      "status": "pass"
    }
  ]
}
```

The CLI validates against the RawRun schema (`additionalProperties: false`, so unknown keys are rejected — including a field an adapter has learned to emit but the schema does not yet declare). Invalid input exits with code 1. Required at the top level: `schemaVersion`, `testCases`, and `projectRoot`. On each test case only `status` is required; the human-readable name field is `title` (not `name`). Valid `status` values: `pass`, `fail`, `skip`, `todo`, `pending`, `timeout`, `interrupted`, `unknown`. For arbitrary runner data use the optional `meta` object — there is no top-level `metadata` field.

Source: packages/executable-stories-formatters/src/cli.ts

### MEDIUM Tests without story metadata silently filtered

```typescript
// This test has no story.init() — it will be excluded from reports
it('adds numbers', () => {
  expect(add(2, 3)).toBe(5);
});
```

`canonicalizeRun()` filters out test cases where `story == null` by default. Use `--synthesize-stories` (enabled by default) to include non-story tests with synthesized metadata, or add `story.init()` to your tests.

Source: packages/executable-stories-formatters/src/index.ts

### MEDIUM Exit codes not checked in CI

```bash
# Wrong — ignores failures
executable-stories format raw-run.json --format markdown || true
```

```bash
# Correct — CI fails on error
executable-stories format raw-run.json --format markdown
# Exit 0: success
# Exit 1: schema validation failure
# Exit 2: canonical validation failure
# Exit 3: formatter/generation failure
# Exit 4: bad arguments
# Exit 5: compare/review/check gate failed, or goal not met
# Exit 6: release gate failed (gate-release)
```

Source: packages/executable-stories-formatters/src/cli.ts
