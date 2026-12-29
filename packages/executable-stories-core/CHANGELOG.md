# executable-stories-core

## 0.37.0

### Minor Changes

- 7fff8bb: New experimental package: `executable-stories-bloodshot` turns a recorded test into a [bloodshot](https://github.com/anomalyco/bloodshot) film, with a camera that moves to each click, step captions and a title card. Set its look with `--options`, change any clip with `--edits`, or build on the plain object `recordingFilm()` returns.

  The camera, pointer and caption timing behind the Remotion videos moved to `executable-stories-core/recording/*`. `executable-stories-remotion` still exports them.

## 0.36.0

### Minor Changes

- 2d457fd: Readers can step through diagrams in the HTML report. `story.statechart({ machine, walkthrough })` draws an XState machine; pass `machine.config` from a live one. Set `player: true` on it or on `story.mermaid` to add a play bar, with `%% narrate` lines captioning each Mermaid step. Pass an object instead to pick the buttons, speed and narration.

  The report header is shorter, so the first feature sits higher on the page. Counts share one panel, ticket links look like links, and filter counts meet AA contrast.

  e2e reports read a `test.step` group as a When step named by its title.

## 0.35.0

### Minor Changes

- 59000d9: `executable-stories-mcp` lets coding agents run, query and trace story tests, and load every executable-stories skill.

  - Read tools (`list_scenarios`, `get_failing_scenarios`, `get_feature_summary`, `get_scenario`) answer from `reports/by-file`.
  - `run_scenarios` runs Vitest, Jest or Playwright on named files or titles, with `repeat`, `repeatUntil`, `timeoutSeconds`, `hangSeconds` (names the test a stalled run is in) and `background` runs with `get_run` and `cancel_run`.
  - Trace tools (`get_scenario_trace`, `find_spans`, `get_slowest`, `get_concurrent_scenarios`) read the OpenTelemetry spans scenarios record. `--otlp-endpoint` sends a run's spans to a collector such as autotel-mcp's.
  - A new `interactive-explainer` skill builds a checked ui-sdk explainer inside `story.html`.

  StoryReport scenarios carry `traceId`. Core loads `@opentelemetry/api` from the project as well, so a runner started without a package-manager shim records traces.

  The Vitest, Jest and Playwright reporters write each test's start and end to the file `EXECUTABLE_STORIES_PROGRESS` names. The Vitest adapter loads `@actions/core` in jsdom tests.

  Vitest stories run inside `@effect/vitest`'s `it.effect`, and `require-test-context-for-story-init` accepts the `it.effect` family.

## 0.34.0

### Minor Changes

- aca2bb3: Sound, narration and backdrops for recorded videos, and microsecond durations in traces.

  - `executable-stories video --sound` adds a click to each click and a key sound to each key typed. The Playwright adapter records key presses and fills in `story.recording.keys`.
  - `video --narrate` speaks each step with ElevenLabs (`ELEVENLABS_API_KEY`, `--voice`, `--voice-model`) and holds the step on screen until its line ends.
  - `video --contact-sheet` writes `<scenario>.sheet.jpg`, 24 frames of the video on one image.
  - `--frame-background` takes a backdrop name or an image file. The new `executable-stories-backdrops` package ships 22 named backdrops.
  - `@ffmpeg-installer/ffmpeg` and `executable-stories-backdrops` are optional peers. Install them when you want them: `video` and `record` look for ffmpeg in `FFMPEG_PATH`, then that package, then `PATH`.
  - executable-stories-remotion plays a clip's sound track, adds `highlight="magnify"` and takes a `backdrop` image.
  - `executable-stories-showcase shoot` waits for the page to settle when a scenario has no `ready` selector and reports anything still pending as `unsettled`. `--no-settle` skips the wait.
  - Durations under a millisecond read in microseconds ("26 µs"). The trace waterfall notes when spans share a start time, since OpenTelemetry records start times to the millisecond.

## 0.33.0

### Minor Changes

- 48af143: Traces across processes, API coverage, and richer recordings.

  - `format --otel-traces <file|url>` and `--otel-logs <file|url>` join spans and logs from other processes onto scenarios by trace id (OTLP JSON, collector NDJSON, or an OTLP HTTP readback). The CLI reports traces that started without a scenario's context; `--json-summary` counts them as `lostContextTraces`.
  - `coverage api <run|reports-dir> --openapi <spec> --proto <file>` lists each OpenAPI operation and gRPC method with the scenarios whose server spans reached it.
  - The trace waterfall shows span events and logs under the span that wrote them, and a Steps lane marks where each step began with its screenshot. Spans carry `kind`; the Vitest collector keeps timing and events.
  - The Playwright reporter reads `otel-spans`, `otel-logs`, and `otel-trace-id` annotations from the test fixture.
  - `executable-stories video` plays still stretches at 8x after 1.5s (`--idle-speed`) and records each page address in the manifest. `--frame` writes a framed copy with click rings, a browser title bar, and a padded background (`--frame-background`).
  - executable-stories-remotion frames recordings with a browser title bar showing the address, draws a fingertip for taps, and fades the pointer while it waits.

## 0.32.1

### Patch Changes

- be94534: HTML report navigation and polish.

  - The contents sidebar scrolls on its own, keeps the current scenario in view, and pins its "Contents" label. A back-to-top button appears a screen down and returns focus to the report.
  - Contents links, `f`/`F`, deep links and "View first failure" jump to the scenario with no scroll animation. Press `/` from anywhere to search; the search box shows the hint.
  - Clicking anywhere on a scenario's title row opens or closes it. Controls give press feedback, show a focus ring, and offer 44px targets on touch screens.
  - Long URLs, hashes and paths wrap inside their card. Long tags truncate with the full text on hover, and feature paths keep the file name in view.
  - During a search the summary, status filters and failure banner count the whole run. Counts use thousands separators.
  - Failures show the stack trace in a collapsed section. Printing includes the full trace and every table row.
  - Dark mode uses one background for the page, cards and code blocks. Active filters and primary buttons meet WCAG AA contrast.
  - Off-screen scenario cards skip layout, so a 2,000-scenario report scrolls without dropped frames.
  - `formatDuration` shows days for durations of 24 hours or more ("53d 12h").

## 0.32.0

### Minor Changes

- 5b8555c: Remove the `gif` command and `writeGifs`: use `video`, and convert an MP4 with gifski or any video-to-GIF tool. `video` and showcase `record` now install ffmpeg with the npm package on macOS, Windows and Linux, and `FFMPEG_PATH` overrides it.

## 0.31.0

### Minor Changes

- 5ee3705: A failing story test lists its steps in the failure output: ✓ for each step it passed, ✗ for the step that failed. Soft assertions in Vitest and Playwright mark the step they ran in, and Cypress marks steps its command queue never reached with `·`. Reports keep the original error message.

  `story.screenshot({ page, aria: true })` records the page's accessibility snapshot beside the image. `executable-stories-core` adds `diffAria`, `summarizeAriaChanges` and `screenFrames`; the `agent-text` format lists what changed on screen at each screenshot, and `executable-stories gif --json` flags steps whose screen matches the frame before (`unchanged`).

  The Playwright reporter stores copied attachments by absolute path, so `executable-stories video` and `gif` find them under any `testDir`.

  The Cypress reporter prints each failed test with its error, and writes reports for every spec, from both the Mocha reporter and `buildRawRunFromCypressResult`. `EXECUTABLE_STORIES_CYPRESS_STORE` sets where a run keeps its recorded stories.

## 0.30.0

### Minor Changes

- 1ec073d: New `executable-stories-bun` adapter for `bun:test`, plus smoother recorded walkthroughs.

  - `executable-stories-bun`: import `test` / `it` / `describe` and `story` from the package and add `executable-stories-bun/preload` to `bunfig.toml`. `bun test` writes `.executable-stories/raw-run.json` with each test's status after its hooks and `expect.assertions()` check, the failing step, file and line, retry attempt, `runScope` and the git SHA.
  - `executable-stories video --from-step <n|keyword>` starts each video at that step. `--frames` writes a still per step and a ringed close-up of its click. The command lists steps whose line takes longer to say than the step is on screen as `overruns`.
  - A `cursor` prop on the Remotion recording compositions draws a pointer that glides to each click and dips as it lands. `cursorAt` exposes its position.
  - `zoomAt` merges clicks under 400ms apart into one zoom, and Playwright `featureVideo` and showcase `record` note how much of the page each clicked element `cover`s.
  - `StoryRecordingVideo` holds a step on screen under a second together with the next step's caption. `captionGroups` and `captionAt` expose the grouping.
  - The review JSON carries `execution`: the commit and run scope of the run behind it.
  - `goal` names baseline scenarios a filtered run never saw and files that failed before declaring their scenarios, and stays unmet until a full run covers them.

## 0.29.0

### Minor Changes

- 67ded1b: Turn a recorded Playwright test into a captioned video.

  - Every adapter stamps steps and scenarios with `startedAtMs`. Cypress stamps a step when its command queue reaches it.
  - Playwright `story.init({ page }, testInfo, { featureVideo: true })` records when the video began and each click and focused field, iframes and resized viewports included. `story.screenshot({ page, hold })` holds the screen for `hold` ms in a recorded test.
  - New `executable-stories video <run>` writes an MP4 per passing recorded scenario, with the blank page load trimmed, plus a `<scenario>.video.json` manifest of clicks, focused fields and step times. `gif` and `video` take `--json`. `doctor`, `gif` and `video` warn when `--reporter` on the command line kept the stories reporter from writing the run file.
  - core adds `scenarioSlug(title)`, `isPassed(status)` and `docsOf(scenario, kind)`.
  - showcase `showCursor(page, { size, halo, glide })`: with `glide`, clicks and typing wait for the cursor to arrive. `glideBeforeActions(page)` is exported, and showcase-cli `record` uses it.
  - remotion adds `RecordingPlayer` and `StoryRecordingVideo`, which captions each step as it begins. `RecordingScene` takes `caption={null}`, and a `focus` point holds the zoom while the field is typed into.

## 0.28.1

### Patch Changes

- 72c0ab9: New `executable-stories-e2e` adapter for the e2e test runner by TesterArmy. Add `storyReporter()` to `reporters` in `e2e.config.ts` and each run writes `.executable-stories/raw-run.json` for `executable-stories format`. Locator and `expect` steps read as plain language (`click the "Pay" button`), agent steps keep their instruction and explanation, and optional `story.given/when/then` markers group steps under your own words. Screenshots, videos and Playwright traces attach to their steps.

  `executable-stories format` reads runs from newer adapters: it skips unknown fields and doc kinds with a one-line note, while `executable-stories validate` stays strict. The formatters package ships the docs as markdown under `docs/` for agents reading from `node_modules`.

  New skills: `e2e-story-api`, and `bug-bash`, which turns exploration findings into failing scenarios.

## 0.28.0

### Minor Changes

- a0c2946: Failed steps show the assertion's expected and actual values. Vitest and Jest reporters capture them, and the HTML report, Markdown, agent-text, `check` and StoryReport JSON display them. New guide: Verify a deploy.

## 0.27.0

### Minor Changes

- 916f446: The HTML report previews text attachments inline: `text/plain` as preformatted text, `text/markdown` rendered like `story.section`, and `text/html` in the sandboxed `story.html` frame. Each keeps its download link.

  Attachments kept as file references carry `external: true` in the canonical model and StoryReport v1, and the report links to the file.

  Runtime dependencies updated.

## 0.26.0

### Minor Changes

- cdcfb3c: Project settings in the config file, ticket links everywhere, and a clearer architecture diagram

  **Flag defaults in the config file.** `executable-stories.config.mjs` / `.js` /
  `.json` now takes a `defaults` object keyed by flag name without the dashes, so
  a project's report settings live in the repo rather than in each CI step:

  ```js
  export default {
    defaults: {
      'output-dir': 'docs',
      'html-title': 'Checkout Stories',
      'html-architecture': true,
      'ticket-url-template': 'https://jira.example.com/browse/{ticket}',
    },
  };
  ```

  Anything typed on the command line wins. A key that is not a flag, or a value of
  the wrong type, is reported by name. Numbers are accepted where a flag takes a
  string, and repeatable flags take a list. The `.json` form gives the non-JS
  adapters (Go, Ruby, Rust, pytest, JUnit 5, xUnit) the same settings, since they
  reach the prebuilt binary rather than the library.

  **Link templates for every format.** `--ticket-url-template`,
  `--permalink-base-url` and `--trace-url-template` (and the matching top-level
  generator options) say where tickets, sources and traces live, once. Ticket URLs
  are resolved into the StoryReport itself — `toStoryReport` and
  `toStoryReportWithIndex` take a `ticketUrlTemplate` — so the HTML report, the
  Astro pages and `story-report-json` all link a ticket to the same place. A
  per-format option of the same name still wins.

  **"Architecture, as it ran" is opt-in.** `--html-architecture`
  (`html.architecture`, or the `architecture` prop on `<Report>` /
  `<ReportInteractive>`) draws the run's span graph in the HTML report. It stays
  out of the report unless asked for, since only an instrumented run has anything
  to draw. `--format span-graph` still writes the graph as its own file.

  **Clearer diagrams.** The report's mermaid pin moves to 11, and light-theme
  diagrams use mermaid's `neutral` palette — the same theme the static, no-JS
  render already used, so a diagram keeps its colours when the interactive island
  takes over. Node labels get the room they need, the architecture table picks up
  the report's link colour, and Storybook gains `Drawn` stories that render real
  diagrams in both palettes and check that every label fits its box.

  **Table of contents.** The sidebar highlight now follows the scenario you are
  reading all the way to the end of the page.

  Story synthesis is one setting under two spellings: `--synthesize-stories` and
  `--no-synthesize-stories` resolve together, the command line taking precedence
  over the config file and the last spelling typed taking precedence between them.

## 0.25.0

### Minor Changes

- 2f92312: Draw the architecture a run exercised, and carry every doc kind into every format

  **`--format span-graph`** renders the architecture from the OTel spans a run
  already carries: a component is on the diagram because a span named it while a
  scenario ran, an arrow is there because one span was the parent of another
  across a component boundary, and both carry the scenario ids that put them
  there. "What does this change touch" is answered from the run. Components are
  laned by the convention that named them (`http.route` → edge, `peer.service` →
  service, `messaging.destination.name` → queue, `db.system` → data), output is
  Mermaid, and the graph also renders in the HTML report above the features, each
  component listing the scenarios that reached it as links to their cards.
  `--baseline <run|auto>` colours what the behavioural diff moved, capped so a hub
  on most scenarios is not coloured every run; renames are paired by behaviour
  fingerprint through the shared `pairByFingerprint`, which `compare` now calls
  too. A run with no spans writes no file, so adding the format to a CI command
  costs nothing until something is instrumented. `deriveSpanGraph`,
  `spanGraphToMermaid` and `spanGraphDeltaFromRuns` are exported from
  `executable-stories-core`.

  **Vitest collects the spans for you.** `storySpanCollector()`, a SpanProcessor
  exported from `executable-stories-vitest/otel`, keeps the spans that ended during
  a trace and the story claims its own at test end, so a suite using Vitest's
  OpenTelemetry support feeds the graph with tests written unchanged.
  Auto-instrumentation supplies the attributes the graph names components from. A
  trace keeps its first 500 spans, an explicit `story.attachSpans()` still wins,
  and a trace that collected nothing leaves no key behind.

  **Every doc kind now reaches every format.** `assertNever` (exported from
  `executable-stories-core/utils/assert-never`) guards the doc-kind switches, so
  `story.video()`, file-path `story.screenshot()` and `story.tag()` render in JUnit
  XML, Cucumber JSON and agent-text, and the next doc kind is a compile error in
  every renderer that has not handled it.

  Also in this release:

  - **An inline `story.html()` embed sizes itself to its content.** The frame
    measures the bottom edge of body's children and posts its height back, so a
    full-page artifact is shown whole; `height` becomes the placeholder until then.
    Done with an inlined string, no dependency and no network request. Heights are
    accepted only from the component's own frame and capped at 5000px, and `url` /
    `path` embeds keep their declared height.
  - **Every generated HTML document carries a tab icon** — the mark the docs site
    uses, drawn and inlined as a data URI so a report stays a single self-contained
    file. A test walks both packages and fails on any document without it.
  - **`format --attach-images`** keeps a run's local screenshot and video paths as
    real markdown references and prints the `gh pr comment --attach` command that
    uploads them, so evidence reaches a pull request with no image host (GitHub CLI
    2.99+).
  - **`--include`, `--exclude`, `--include-tags` and `--exclude-tags` name any
    selector that matched nothing**, so a filter whose path moved says so.

## 0.24.0

### Minor Changes

- 4fdd651: Share a report, with its evidence, as a link.

  `executable-stories share <reports-dir|report.html|report.json>` publishes a
  report to Executable Stories Cloud and prints a link. The screenshots, videos
  and embedded HTML it references go up with it through presigned uploads
  straight to object storage, so the link shows what your local copy shows.
  `--emails` limits it to named people behind a sign-in, and `--expires-days`
  sets the lifetime (default 30, `0` never expires).

  `--html-share` adds a Share button to the HTML report that hands the reader
  that command. Core gains `collectReportAssets` and `rewriteReportAssets`: the
  local files a report points at, and how to re-point them for a host serving the
  report elsewhere.

## 0.23.0

### Minor Changes

- d8681d2: Reports and worklists now answer the questions people arrive with.

  Search matches ticket ids, error text and source paths alongside titles, tags and steps. A red run offers every failure as one agent prompt from the failure banner. Returning readers get a "since your last visit" line covering what changed while they were away, kept in their own browser. Run details names the five slowest scenarios, and `check --max-duration` turns that into a CI budget. `triage --by-owner` groups the worklist by `CODEOWNERS`, routing each failure to the team that owns the code it covers.

## 0.22.0

### Minor Changes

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

## 0.21.0

### Minor Changes

- 945b27e: Each test file owns its report, and combined views are derived

  Running one test file used to shrink the whole report to that file. Every other
  scenario disappeared from the docs, and the run JSON that held them was
  overwritten in the same breath, so there was nothing to recover them from.

  The storage unit is now the test source file rather than the run. Each one owns a
  canonical report under `<outputDir>/by-file/`, named after it, so running a file
  rewrites one report and leaves the rest alone. Nothing merges across files and
  there is no hidden state: the reports on disk are the state.

  Any combined view is derived from that directory, explicitly:

  ```bash
  executable-stories format reports/by-file --format html --output-dir reports
  ```

  That is a pure read: it writes no reports and restamps nothing, so looking at a
  directory cannot change what it says. Framework reporters do the same at the end
  of a run, and an Astro `source` may name the directory (the `init-astro` scaffold
  now does).

  `junit`, `cucumber-json`, `cucumber-messages`, `cucumber-html`, and
  `release-manifest` always describe the run in hand rather than the accumulated
  suite. They are records of what a build executed, and reporting a carried-over
  test to CI as freshly passing would be a lie. The CLI summary counts whichever
  set the output actually contains; when a command writes both kinds, it reports
  documentation and execution counts separately.

  Agent commands (`review`, `list`, `check`, `check-explainers`, `goal`, and
  `triage`) accept either one run file or the `by-file/` directory. The file gives
  current-execution truth; the directory explicitly requests accumulated-suite
  truth.

  An Astro `source` reads a directory as canonical and a file as raw without being
  told, since reading canonical reports as raw turns every passing scenario into a
  skipped one.

  Retiring a scenario is the one destructive act, so it takes certainty. Runs
  report `runScope`: `"full"` replaces a file's report and retires what it no
  longer names, `"filtered"` updates only the scenarios it names, and absent —
  the adapter could not tell — keeps the rest. Removal always warns, naming every
  scenario dropped, so an adapter that wrongly claims full coverage is observable
  rather than silent. Vitest, Jest, Playwright, Go, Ruby, pytest and Rust read
  their own filter; Cypress, JUnit 5 and xUnit cannot see theirs and declare it
  with a reporter option or `EXECUTABLE_STORIES_FILTERED`.

  Because a combined view holds results from several runs, each scenario records
  when it last ran and on which commit. The HTML report flags carried-over
  scenarios past the staleness threshold, the metadata table says the view is
  accumulated and over what span, and the CLI names how much of it the run in hand
  produced. `executable-stories runs status` lists the reports with ages; `runs
reset` deletes them.

  A report whose test file no longer exists is dropped, guarded on the run's own
  sources resolving so a mismatched `projectRoot` cannot wipe everything. A run may
  also report `coveredSourceFiles`, every file it executed, so deleting a file's
  last scenario removes it rather than leaving it in the docs for good.

  Retirement also needs the file to have spoken for itself. A test that failed
  before `story.init()` ran — a throwing `beforeAll`, an import error, a timeout —
  is missing its scenario because the run broke, not because anyone deleted it, so
  its file is reported as incomplete and keeps what it did not name. Adapters
  decide that per test rather than per file: one healthy story does not vouch for
  a broken sibling suite in the same file.

  ***

  Steps record how many assertions they made, and a claim nothing checked stops reading as proof

  A scenario could state "p99 stays under 50ms" and pass without ever checking it.
  Nothing in the report could tell that apart from a claim backed by a real
  assertion: both rendered the same tick, and only a person reading the prose
  beside the `expect()` calls could catch it.

  The evidence ladder already graded how credible a claim's proof is, climbing from
  a passing test up through coverage, mutation score and failing-first
  verification. Every rung above the bottom one needed external tooling. The
  cheapest signal of all, whether the test asserted anything, was missing, so a
  scenario with ten assertions and one with none both graded `weak`.

  Steps now carry `assertions`, the count attributable to that step. Jest, Vitest,
  Playwright and Ruby read their framework's own live assertion counter, so the
  count is observed with no change to how tests are written and no new API. Both
  step styles work: a wrapped step measures its own body, and a marker takes the
  assertions written after it, closed off at the end of the test.

  Only the steps that state the claim are counted. Asserting that the setup worked
  says nothing about the outcome, and auto-And erases which steps were written as
  `then()`, so the keyword is recovered by position.

  A scenario whose claim steps ran and asserted nothing now grades `none` rather
  than `weak`, and that floor sits above every other signal: a test that cannot
  fail proves nothing, whatever artifacts it attached. The generated docs mark the
  step `_(no assertion)_` in Markdown and a `No assertion` badge in HTML, and the CLI summary and
  `--json-summary` report how many scenarios asserted nothing.

  Go, Rust, pytest, JUnit 5, xUnit and Cypress have no assertion counter to read.
  There a claim counts only when the author uses the adapter's assertion wrapper—Go
  `s.Expect`, Rust `expect_step`, pytest/Cypress `story.expect`, JUnit 5
  `Story.expect`, or xUnit `Story.Expect`—which is a declaration rather than an observation. Where
  nothing can be observed the field is omitted: absent means "cannot observe" and
  is deliberately not `0`, so the grading floor never fires on a language that
  simply cannot count, and claim totals are reported over the observable subset
  instead of a fabricated zero.

  This raises the floor, it does not verify meaning. `expect(x).toBeDefined()`
  under "p99 stays under 50ms" still counts as asserted. Checking that an assertion
  matches the sentence beside it is not decidable, and the report says "1 assertion
  observed" rather than "verified" for that reason.

## 0.20.0

### Minor Changes

- c8fe24a: Let a file declare what its scenarios are for, take any framework's results, and stop losing switched-off scenarios in a count

  **A file can say why its feature exists.** A scenario says what the system does; nothing said who it serves. `story.feature(...)`, in all eleven adapters, declares a title, a kind (`feature`, `ability`, or `business-need`), a markdown narrative, and a glossary, and the report opens with that before the examples. Files that declare nothing render exactly as they did. Tags on a declaration now reach every scenario in its file, which is what they were documented to do and the reason to write one on the declaration rather than on each scenario. Go and Rust scenarios record the file they were written in, so a declaration made in `init()` or through `declare_feature!` reaches them instead of leaving every scenario under "unknown". Playwright keys declarations on the declaring file: a worker reused across specs used to hand one file's feature to the next, and the reporter recorded it against a file that never wrote one.

  **Less per-test ceremony in three adapters.** Rust required `story.pass()` in every passing test; a story dropped without it recorded a failure, so a forgotten call turned a green test red in the docs only. Status now comes from whether the thread is unwinding. `#[test]` functions returning `Result` are the one case that cannot be detected, since returning `Err` never panics: pass the fallible call through `story.record_result(...)` or call `story.fail()`. Ruby required `story.record(status: "pass", ...)` after the assertions, which a failing test never reached, so failures were the one thing the report could not show; `require "executable_stories/minitest"` now hooks `after_teardown`. xUnit required `Story.RecordAndClear()` per test wrapped in try/catch, and one `[assembly: StoryRecording]` now covers a whole test project.

  **`push` takes any framework's results.** It already took a StoryReport or a raw run, and now also takes JUnit XML, Playwright's JSON reporter, and an allure-results directory, which the cloud converts at the edge. The format is detected from what you point at rather than selected by subcommand, and `--format story|junit|playwright|allure` overrides when detection guesses wrong; a declared `schemaVersion` always wins, so a StoryReport is never mistaken for something else. Foreign formats upload verbatim so the conversion rules live in one place instead of drifting between the server and every version of this CLI in the wild. An allure-results directory is read the way Allure writes it, and change metadata is capped to fit in a request URL so a large PR cannot lose its run to a 414.

  **`--force` keeps a blinking endpoint out of your build.** A CI job that goes red because the reporting endpoint blinked teaches people to stop reporting. It covers the wire, never the verdict: `--gate` still runs after a forced failure and still exits 5 on a blocked release, because a release blocked against a commit was blocked before the push and is not un-blocked by the push failing to land.

  **`check` names switched-off scenarios instead of counting them.** A run could stop validating forty specs and still print `All scenarios green.` under a `40 skipped` count, which is how a turned-off spec gets forgotten. Each one is now listed with its location and its ticket, or `no ticket`, and such a run reads `All running scenarios green.` Planned (`it.todo`) scenarios are a spec waiting for code rather than one you stopped validating, so they stay out of that list. `--max-skipped <n>` puts a budget on it and exits 5 when it is exceeded — worth setting to 0 in an agent loop, where making a scenario skip is the cheapest way out of a red run.

  **Explorer filters live in the URL.** `?q`, `?status`, and `?tag` are read on load and written back as you filter, so `/explorer/?tag=capability:checkout` is an address a ticket can hold. Link by tag rather than at one scenario's page: specifications get renamed, moved, split, and merged as the domain model changes, and a tag survives all four. A tag with nothing behind it renders empty, so a link that has gone stale says so instead of quietly reading as green.

  **The formatters package is lint clean and has a `lint` script**, so `pnpm quality` covers it. Most of the 64 accumulated errors were dead weight, but `build-gherkin-document` computed a resolved keyword type for And/But steps and then emitted the raw one, so the inheritance that block was written for never applied; the AST is right to keep `Conjunction` there and `resolvePickleStepTypes` already does the inheritance where it belongs. Modules that were only named `index.ts` now have names that say what they are — `report-generator.ts`, `compare/diff-runs.ts`, `deploy/deployments.ts`, `notifiers/send-notifications.ts`, `sync/adapters/registry.ts`, `formatters/cucumber-messages/formatter.ts` — with `index.ts` re-exporting them, so nothing changes for anyone importing the package. For core, `canonicalizeRun` moves into the new `converters/acl/canonicalize` subpath, and `converters/acl/index` still re-exports it.

## 0.19.0

### Minor Changes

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

## 0.18.1

### Patch Changes

- 3aad59f: Mark executable-stories-core and the cypress/jest/playwright/vitest example apps `private: true` so `changeset publish` never attempts to create a new npm package name. All five are private and never published; no published package changes.

## 0.18.0

### Minor Changes

- d7c4661: Extract the shared report/story types and the ACL converter pipeline into a
  standalone `executable-stories-core` package.
  - Houses the canonical types (`raw`, `test-result`, `story`, `story-report`,
    `cucumber-messages`, `ci`, `otel`), the ACL converters
    (`canonicalizeRun`, `synthesizeStories`, `assertValidRun`, the NDJSON +
    StoryReport converters), the shared doc-builders/duration/source-file utils,
    the theme tokens, and the run-trajectory primitive (`advanceState`,
    `summarizeRun`, `trajectorySummary`).
  - `executable-stories-formatters` and `executable-stories-astro` now consume
    these from core instead of carrying their own copies; the formatters package
    re-exports the moved symbols for backwards compatibility.
