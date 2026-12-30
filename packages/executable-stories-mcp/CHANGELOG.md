# executable-stories-mcp

## 0.7.0

### Minor Changes

- 4ce9a43: Write story tests in Blood with the experimental `executable-stories-blood`: steps, docs and `expect` blocks inside Blood's own `test` blocks, with a reporter that feeds the usual reports. The new `blood-story-api` skill shows an agent how to use it.

## 0.6.4

### Patch Changes

- Updated dependencies [7fff8bb]
  - executable-stories-core@0.37.0
  - executable-stories-formatters@2.5.1

## 0.6.3

### Patch Changes

- Updated dependencies [2d457fd]
  - executable-stories-core@0.36.0
  - executable-stories-formatters@2.5.0

## 0.6.2

### Patch Changes

- 7d66142: `stories-verify-skill` writes a project `verify` skill, so Claude Code's `/verify` proves a change with your story suite, and Claude runs it before each commit.
- Updated dependencies [7d66142]
  - executable-stories-formatters@2.4.1

## 0.6.1

### Patch Changes

- Updated dependencies [bfa3e6d]
  - executable-stories-formatters@2.4.0

## 0.6.0

### Minor Changes

- 59000d9: `executable-stories-mcp` lets coding agents run, query and trace story tests, and load every executable-stories skill.

  - Read tools (`list_scenarios`, `get_failing_scenarios`, `get_feature_summary`, `get_scenario`) answer from `reports/by-file`.
  - `run_scenarios` runs Vitest, Jest or Playwright on named files or titles, with `repeat`, `repeatUntil`, `timeoutSeconds`, `hangSeconds` (names the test a stalled run is in) and `background` runs with `get_run` and `cancel_run`.
  - Trace tools (`get_scenario_trace`, `find_spans`, `get_slowest`, `get_concurrent_scenarios`) read the OpenTelemetry spans scenarios record. `--otlp-endpoint` sends a run's spans to a collector such as autotel-mcp's.
  - A new `interactive-explainer` skill builds a checked ui-sdk explainer inside `story.html`.

  StoryReport scenarios carry `traceId`. Core loads `@opentelemetry/api` from the project as well, so a runner started without a package-manager shim records traces.

  The Vitest, Jest and Playwright reporters write each test's start and end to the file `EXECUTABLE_STORIES_PROGRESS` names. The Vitest adapter loads `@actions/core` in jsdom tests.

  Vitest stories run inside `@effect/vitest`'s `it.effect`, and `require-test-context-for-story-init` accepts the `it.effect` family.

### Patch Changes

- Updated dependencies [59000d9]
  - executable-stories-core@0.35.0
  - executable-stories-formatters@2.3.1

## 0.5.0

### Minor Changes

- 8757d90: **Push.** `executable-stories push` takes `--title` to name the run on the cloud, `--env` to record the environment it reports from, and `--description <text|@file.md>` to show Markdown above the results, so an agent's analysis or a release note travels with the run. Foreign formats carry these in the request URL; a push whose encoded URL would exceed 8 KB is refused before sending, with the fix named. Sharded CI jobs aggregate `reports/by-file` with `format` and push once; two shard reports for the same source file merge.

  **MCP.** `executable-stories-mcp --tools read` (or `EXECUTABLE_STORIES_MCP_TOOLS=read`) registers only the observe tools, for review sessions and long agentic sessions. The hosted server accepts an API key or OAuth 2.1.

  **Report.** The feature glossary and consecutive `story.kv()` entries render as aligned two-column grids. Feature headers count pending (`it.todo`) scenarios separately from skipped, matching the summary card and the Planned badge. `story.section` Markdown is dedented before rendering, so a section written as an indented template literal inside a test renders as prose in the HTML and Markdown reports. `DocKv` takes `entries: ReportDocKv[]`.

  **Skills.** The Vitest, Jest, Playwright and Cypress story-API skills document `story.feature` (narrative, glossary, kind, file-wide tags) and Markdown authoring in `story.section`. The CLI skill documents the Markdown formatter options and the push flags; the agent-loop skill documents the read-only MCP profile.

### Patch Changes

- Updated dependencies [8757d90]
  - executable-stories-formatters@1.20.0

## 0.4.23

### Patch Changes

- executable-stories-formatters@1.19.1

## 0.4.22

### Patch Changes

- Updated dependencies [cdcfb3c]
  - executable-stories-core@0.26.0
  - executable-stories-formatters@1.19.0

## 0.4.21

### Patch Changes

- Updated dependencies [23d6f5a]
  - executable-stories-formatters@1.18.0

## 0.4.20

### Patch Changes

- Updated dependencies [3b0cd47]
  - executable-stories-formatters@1.17.1

## 0.4.19

### Patch Changes

- Updated dependencies [2f92312]
  - executable-stories-core@0.25.0
  - executable-stories-formatters@1.17.0

## 0.4.18

### Patch Changes

- Updated dependencies [c535490]
- Updated dependencies [9e8e515]
- Updated dependencies [7b063d6]
- Updated dependencies [c24e579]
  - executable-stories-formatters@1.16.1

## 0.4.17

### Patch Changes

- Updated dependencies [4fdd651]
  - executable-stories-core@0.24.0
  - executable-stories-formatters@1.16.0

## 0.4.16

### Patch Changes

- Updated dependencies [d8681d2]
  - executable-stories-core@0.23.0
  - executable-stories-formatters@1.15.0

## 0.4.15

### Patch Changes

- 96b5a37: Let a browser agent read and drive the HTML report (WebMCP)

  The report already served coding agents through the MCP server and StoryReport
  JSON, both of which need a filesystem. This adds a channel for the reader who has
  neither: someone with a browser agent open on a shared report URL.

  The interactive report registers WebMCP tools on `document.modelContext`.
  `list_scenarios`, `get_failing_scenarios`, `get_feature_summary` and
  `get_scenario` answer from the run already embedded in the page;
  `filter_scenarios` sets the search, status and tag filters, and a dismissible
  strip tells the reader an agent did it. The four reads mirror the MCP server's
  names, sharing new projections in `executable-stories-core/report-queries` so the
  two transports cannot drift. `get_scenario_index`, `get_behavior_manifest` and
  `run_scenario` stay MCP-only — the first two hash with `node:crypto`, and a
  static page has no backend.

  Every payload carries the run's id, commit, branch and age in days, and every
  scenario carries `assertionState` (`asserted` / `unasserted` / `unobserved`) plus
  per-step `assertions` counts, so neither a stale report nor a passing scenario
  that checked nothing can be relayed as proof. Both fields are new on the
  `scenario-index` artifact too, additive within schema v1.

  `getScenario` now searches every scenario id before any title, so an id wins over
  a scenario merely titled the same. The run JSON embedded in the HTML is emitted
  even without the interactive island, keeping a JS-less report parseable.

  Progressive: without `document.modelContext` nothing registers and nothing
  changes.

- Updated dependencies [5754182]
- Updated dependencies [96b5a37]
  - executable-stories-formatters@1.14.0
  - executable-stories-core@0.22.0

## 0.4.14

### Patch Changes

- Updated dependencies [945b27e]
  - executable-stories-formatters@1.13.0
  - executable-stories-core@0.21.0

## 0.4.13

### Patch Changes

- Updated dependencies [c8fe24a]
  - executable-stories-core@0.20.0
  - executable-stories-formatters@1.12.0

## 0.4.12

### Patch Changes

- Updated dependencies [57e9ea1]
  - executable-stories-formatters@1.11.0

## 0.4.11

### Patch Changes

- Updated dependencies [01df811]
  - executable-stories-formatters@1.10.0

## 0.4.10

### Patch Changes

- 6ce9ac2: Consume `executable-stories-core` as a published dependency instead of bundling it.

  `executable-stories-core` is now published to npm, so the packages that share its
  types and converters declare it as a real dependency rather than inlining it at
  build time. This removes the `noExternal` / `dts.resolve` workarounds from five
  tsup configs and the `paths` aliases from two tsconfigs, and it stops five
  published dists from each shipping their own copy of the ACL and converter code
  (a copy that could silently diverge when packages released at different times
  were installed together).

  The framework adapters (Vitest, Jest, Playwright, Cypress) now take their shared
  story types, `STORY_META_KEY`, and the OTel/doc-builder helpers from
  `executable-stories-core` instead of routing them through
  `executable-stories-formatters`. The Jest, Playwright, and Cypress story APIs no
  longer load the formatters package at test time at all; Cypress in particular no
  longer needs its special-case import to keep `node:fs` out of the browser bundle.

  `tryGetActiveOtelContext`, `resolveTraceUrl`, and `OtelTraceContext` moved from
  `executable-stories-formatters` into `executable-stories-core/utils/otel-detect`.
  They are still re-exported from `executable-stories-formatters`, so no public API
  changes.

- Updated dependencies [6ce9ac2]
  - executable-stories-core@0.19.0
  - executable-stories-formatters@1.9.2

## 0.4.9

### Patch Changes

- executable-stories-formatters@1.9.1

## 0.4.8

### Patch Changes

- Updated dependencies [075d71e]
  - executable-stories-formatters@1.9.0

## 0.4.7

### Patch Changes

- Updated dependencies [50b564a]
- Updated dependencies [73f486c]
  - executable-stories-formatters@1.8.0

## 0.4.6

### Patch Changes

- Updated dependencies [a0aeaf6]
  - executable-stories-formatters@1.7.0

## 0.4.5

### Patch Changes

- Updated dependencies [28ea159]
  - executable-stories-formatters@1.6.0

## 0.4.4

### Patch Changes

- Updated dependencies [ff9dfe1]
  - executable-stories-formatters@1.5.0

## 0.4.3

### Patch Changes

- Updated dependencies [feada36]
  - executable-stories-formatters@1.4.0

## 0.4.2

### Patch Changes

- Updated dependencies [a536e42]
  - executable-stories-formatters@1.3.0

## 0.4.1

### Patch Changes

- 393b095: Relicense from MIT to Apache-2.0.

  All packages are now published under the Apache License, Version 2.0, and
  every package tarball ships its own LICENSE file. Several packages
  (`executable-stories-astro`, `-cypress`, `-demo`, `-jest`, `-playwright`)
  previously published with no `license` field at all; that is fixed.

  Versions published before this change remain available under MIT. The
  Executable Stories name and logo are trademarks and are not granted by the
  code licence — see TRADEMARKS.md in the repository.

- Updated dependencies [393b095]
  - executable-stories-formatters@1.2.1

## 0.4.0

### Minor Changes

- af026d1: Explainer contract v1 + typography-grade markdown rendering.

  Explainers (output of the new `explain-change` skill) are markdown docs whose
  frontmatter carries a machine-readable provenance block citing scenarios by id,
  title, and content hash (hash is mandatory in v1 — id-only citations cannot
  detect drift and are rejected as invalid).
  - **core** (private, bundled into the packages above — no version bump of its
    own): new `executable-stories-core/explainer` module — `scenarioContentHash`
    (title + steps digest, status excluded), `checkExplainerRef` (fresh/changed/
    renamed/missing per citation), `explainerRefFromFrontmatter`.
  - **formatters**: new `check-explainers` subcommand audits a directory of
    explainers against a run (exit 5 when stale/invalid, `--no-fail` to report
    only); `explainer-v1.json` schema; scenario-index items now carry `hash` so
    agents can stamp frontmatter without inventing values.
  - **astro**: `authoredDocsLoader({ explainers: config })` injects a fresh/stale
    banner with story-page deep links into any doc carrying an `explainer` block;
    the init-astro template enables this by default.
  - **Astro-first onboarding**: `init-astro --install` scaffolds AND installs in
    one command (package manager detected from your lockfile), and `format`
    prints a one-line stderr tip pointing at `init-astro` on first contact with
    an output directory (when it writes the artifacts README) if no docs site
    exists yet — never on later runs, and never for `--json-summary` agent
    pipelines.
  - **DX**: the Vitest bootstrap template now uses the `createStoryReporter()`
    factory (no `createRequire`, no `as unknown as Reporter` cast) and the
    Playwright template uses the plain reporter module id; new
    `executable-stories dev` runs the docs site in one command
    (finds `./story-docs`, installs deps if missing, hands off to the dev
    server); `format` drops a write-once README into the output dir explaining
    each artifact; the CLI no longer misreads a docs-site
    `executable-stories.config.mjs` as plugin config.
  - **Rename**: the scenario-index artifact now matches its format and schema
    name — files are `*.scenario-index.json` (was `*.scenarios-index.json`) and
    the MCP HTTP route is `/scenario-index` (was `/scenarios-index`). Update any
    pipeline that globs the old name.
  - **react**: `story.section` markdown now renders through
    `@tailwindcss/typography` (`prose prose-sm`), with the prose palette mapped to
    the report theme tokens so it follows light/dark automatically.

### Patch Changes

- Updated dependencies [af026d1]
  - executable-stories-formatters@1.2.0

## 0.3.15

### Patch Changes

- fe8cd62: **Self-contained packaging (publish fix).** `executable-stories-core` is now an
  internal, unpublished workspace package: every package that used it now bundles
  its code into their own dist (via tsup `noExternal`) and lists it under
  `devDependencies` instead of `dependencies`. Published packages no longer carry
  a runtime dependency on `executable-stories-core`, so `npm install` resolves
  without it. This releases fixed versions of `executable-stories-formatters`,
  `executable-stories-react`, `executable-stories-mcp`, `executable-stories-astro`,
  and `executable-stories-cypress` (and, via their internal ranges,
  `executable-stories-vitest`, `executable-stories-jest`, and
  `executable-stories-playwright`). No API or behavior change.

  Living-docs trust and change-awareness features: freshness and provenance
  chrome, a per-scenario run timeline, flakiness badges, a "Since last run"
  header strip, a behavior changelog for `compare`, and planned scenarios from
  bodyless `it.todo`.
  - **Freshness + provenance chrome (HTML report)**: the interactive report
    header shows a quiet "Verified N ago" line, escalating to a stale-warning
    banner past `--html-stale-after-days` (default 7; `0` disables). Report
    metadata now links branch, PR, and commit when CI detection resolves them,
    and the converters share the comprehensive `detectCI` (GitHub Actions,
    GitLab, CircleCI, Azure DevOps, Buildkite, Jenkins, Travis).
  - **Per-scenario run timeline**: with `--history-file <path>` (updated before
    report generation, so the current run is the latest entry), each scenario
    card renders a dot per recent run with a tooltip summary like "8/10 runs
    passed · Passing for the last 5 runs". `--max-history-runs <n>` (default 10)
    caps retention. History is presentation-layer only — the StoryReport v1
    contract is unchanged.
  - **Flaky badge (executable-stories-react)**: scenarios whose recent runs flip
    between pass and fail get a **Flaky** badge next to the timeline, judged
    over the same window the dots show (same status-transition thresholds as
    the CLI history module).
  - **"Since last run" strip (executable-stories-react)**: one line in the
    report header summarizing newly failing (deep-linked), fixed, and
    first-seen scenarios against the previous run in the history. A quiet run
    states "no behavior changes"; the first run with history renders nothing.
  - **Behavior changelog (executable-stories-formatters)**: new
    `compare --format changelog` writes a release-notes-style changelog
    (`<output-name>.changelog.md`) between two runs — New behavior (each new
    scenario listed with its Given/When/Then steps so the entry reads as a
    specification), Fixed, Broken, Removed, Renamed or moved (rename/move-
    resilient identity, so refactors don't show as removed + added), and
    Changed. Headers carry each run's `packageVersion`, short commit SHA, and
    date. `RunDiffChangelogFormatter` is exported for programmatic use. The
    Markdown formatter also renders raw-`todo` scenarios with an _(planned)_
    heading suffix.
  - **Planned scenarios (core, vitest, jest, react)**: a bodyless
    `it.todo("title")` — which never runs `story.init()` and previously
    vanished from the docs — is now emitted as a planned scenario (raw status
    `todo`, title only, no steps) when its file contains at least one story
    test; files containing only todos still produce nothing. `ReportScenario`
    gains an optional `planned?: boolean` (schema-additive, no breaking change
    for StoryReport v1 consumers), and the HTML report shows a **Planned**
    badge instead of Pending.

- Updated dependencies [fe8cd62]
  - executable-stories-formatters@1.1.0

## 0.3.14

### Patch Changes

- Updated dependencies [b905ea9]
  - executable-stories-formatters@1.0.1

## 0.3.13

### Patch Changes

- Updated dependencies [d7c4661]
- Updated dependencies [d7c4661]
- Updated dependencies [d7c4661]
  - executable-stories-core@0.18.0
  - executable-stories-formatters@1.0.0

## 0.3.12

### Patch Changes

- Updated dependencies [99072d1]
  - executable-stories-formatters@0.17.0

## 0.3.11

### Patch Changes

- Updated dependencies [31cce46]
  - executable-stories-formatters@0.16.0

## 0.3.10

### Patch Changes

- e3f8c5b: Harden the living-docs workflow and align adapter documentation with current APIs.
  - **`executable-stories-formatters`**: refuse `build-docs` when `--site-dir` is not a scaffolded Astro site (requires `astro.config.mjs`); share the same `isScaffoldedAstroSite` check with `init-astro --update`; ship `templates/` in the published package and restore `.gitignore` from the npm-safe `gitignore` template filename; clarify CLI help for the init-astro → test → build-docs flow and that `format --format astro` is a single-page primitive
  - **`executable-stories-jest`**: fix `setup` docs to reference `executable-stories-jest` reporter paths and modern `formats` / `outputDir` / `outputName` options
  - **`executable-stories-cypress`**: widen the Cypress peer dependency to `>=13.0.0`; document the `reporter.cjs` entry for Mocha reporter usage
  - **`executable-stories-playwright`**: clarify install instructions and that scenario modifiers should use Playwright's native `test.skip` / `test.only` / etc.
  - **`executable-stories-vitest`**: document the `covers` scenario option in the README
  - **`executable-stories-mcp`**: document the raw-run → StoryReport flow, MCP client registration snippet, and `get_deployment_status` / `get_environment_drift` tools

- Updated dependencies [e3f8c5b]
  - executable-stories-formatters@0.15.1

## 0.3.9

### Patch Changes

- Updated dependencies [424b22c]
  - executable-stories-formatters@0.15.0

## 0.3.8

### Patch Changes

- Updated dependencies [6374d1b]
  - executable-stories-formatters@0.14.0

## 0.3.7

### Patch Changes

- Updated dependencies [e75d26f]
  - executable-stories-formatters@0.13.0

## 0.3.6

### Patch Changes

- Updated dependencies [46c17b9]
  - executable-stories-formatters@0.12.0

## 0.3.5

### Patch Changes

- bed366d: chore: update dependencies

  Routine dependency refresh via npm-check-updates (3-day publish cooldown). Notable changes:
  - **executable-stories-init**: `commander` 14 → 15, `@clack/prompts` 1.3 → 1.5
  - **executable-stories-react**: `marked` 15 → 18, `zod` 4.0 → 4.4; `react`/`react-dom` peer raised to `>=19.2.7`
  - **executable-stories-mcp**: `zod` 4.0 → 4.4
  - **executable-stories-formatters**: `yaml` 2.8 → 2.9
  - Peer-minimum raises: `cypress >=15.16.0`, `jest >=30.4.2`, `@playwright/test >=1.60.0`, `autotel >=3.4.4`

  Also migrated the workspace build/test tooling to **vite 8** (`vite: ^8` pnpm override; `@vitejs/plugin-react` 4 → 6). vitest 4.1.8 and storybook-vite 10.4.2 already support vite 8, and the astro example/docs apps build cleanly on it. `@types/estree` is pinned to `1.0.9` via a pnpm override to dedupe with eslint 10.4.1 (a split `1.0.8`/`1.0.9` otherwise breaks the eslint-plugin type-checks).

  (Dev-tooling-only bumps — eslint, vitest, turbo, storybook, @types/node, vite — are not released as they don't affect consumers of the published packages.)

- Updated dependencies [bed366d]
  - executable-stories-formatters@0.11.4

## 0.3.2

### Patch Changes

- c6890c9: Add release confidence workflows: gate-release CLI subcommand, deployment tracking (record/status/diff), ReleaseManifestFormatter, and new MCP tools for deployment status and environment drift.
- Updated dependencies [c6890c9]
  - executable-stories-formatters@0.11.1

## 0.3.1

### Patch Changes

- Updated dependencies [00854ee]
  - executable-stories-formatters@0.11.0

## 0.3.0

### Minor Changes

- f790128: Add agent-oriented artifacts, an MCP server, and cross-language code→behavior linking.
  - **executable-stories-formatters:** Two output formats — `scenario-index-json` (Storybook-like scenario index, schema v1) and `behavior-manifest-json` (source-file rollups, tag index, doc coverage, debugger warnings). New scenario field **`covers`** (product-code paths/globs) carried through the StoryReport contract, plus `scenariosCoveringPaths` (code→scenario) and `diffStoryReports` (behavior diff) helpers. The behavior manifest gains a `missing-covers` debugger warning; `executable-stories list --list-format json` now includes `covers`. New **`watch`** subcommand (and `startWatch`/`regenerateArtifacts` API) regenerates agent artifacts whenever the raw-run file changes — a live, language-agnostic behavior index. The scaffolded **Scenario Explorer** gains code→scenario search (matches `covers` file paths) and shows covered paths per scenario.
  - **executable-stories-mcp:** New package. Read-only MCP tools over StoryReport v1 (`list_scenarios` with status/tag/source filters, `get_scenario`, `get_failing_scenarios`, `get_scenarios_for_paths`, `get_feature_summary`, `get_scenario_index`, `get_behavior_manifest`, `get_behavior_diff`) plus `run_scenario` (behind an extensible runner registry). Optional HTTP transport via `executable-stories-mcp/http`.
  - **executable-stories-{vitest,jest,playwright,cypress}:** New `covers` story option, beside `tags`/`tickets`, so code→scenario lookup works across frameworks. (Ruby, Go, Rust, pytest, JUnit5, and xUnit adapters gain the same `covers` field.)
  - **eslint plugins:** Documentation and metadata updates only.

### Patch Changes

- Updated dependencies [f790128]
  - executable-stories-formatters@0.10.0
