# executable-stories-playwright

## 9.4.1

### Patch Changes

- Updated dependencies [7fff8bb]
  - executable-stories-core@0.37.0
  - executable-stories-formatters@2.5.1

## 9.4.0

### Minor Changes

- 2d457fd: Readers can step through diagrams in the HTML report. `story.statechart({ machine, walkthrough })` draws an XState machine; pass `machine.config` from a live one. Set `player: true` on it or on `story.mermaid` to add a play bar, with `%% narrate` lines captioning each Mermaid step. Pass an object instead to pick the buttons, speed and narration.

  The report header is shorter, so the first feature sits higher on the page. Counts share one panel, ticket links look like links, and filter counts meet AA contrast.

  e2e reports read a `test.step` group as a When step named by its title.

### Patch Changes

- Updated dependencies [2d457fd]
  - executable-stories-core@0.36.0
  - executable-stories-formatters@2.5.0

## 9.3.2

### Patch Changes

- Updated dependencies [7d66142]
  - executable-stories-formatters@2.4.1

## 9.3.1

### Patch Changes

- Updated dependencies [bfa3e6d]
  - executable-stories-formatters@2.4.0

## 9.3.0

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

## 9.2.0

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

### Patch Changes

- Updated dependencies [aca2bb3]
  - executable-stories-formatters@2.3.0
  - executable-stories-core@0.34.0

## 9.1.0

### Minor Changes

- 48af143: Traces across processes, API coverage, and richer recordings.

  - `format --otel-traces <file|url>` and `--otel-logs <file|url>` join spans and logs from other processes onto scenarios by trace id (OTLP JSON, collector NDJSON, or an OTLP HTTP readback). The CLI reports traces that started without a scenario's context; `--json-summary` counts them as `lostContextTraces`.
  - `coverage api <run|reports-dir> --openapi <spec> --proto <file>` lists each OpenAPI operation and gRPC method with the scenarios whose server spans reached it.
  - The trace waterfall shows span events and logs under the span that wrote them, and a Steps lane marks where each step began with its screenshot. Spans carry `kind`; the Vitest collector keeps timing and events.
  - The Playwright reporter reads `otel-spans`, `otel-logs`, and `otel-trace-id` annotations from the test fixture.
  - `executable-stories video` plays still stretches at 8x after 1.5s (`--idle-speed`) and records each page address in the manifest. `--frame` writes a framed copy with click rings, a browser title bar, and a padded background (`--frame-background`).
  - executable-stories-remotion frames recordings with a browser title bar showing the address, draws a fingertip for taps, and fades the pointer while it waits.

### Patch Changes

- Updated dependencies [48af143]
  - executable-stories-formatters@2.2.0
  - executable-stories-core@0.33.0

## 9.0.1

### Patch Changes

- Updated dependencies [be94534]
  - executable-stories-core@0.32.1
  - executable-stories-formatters@2.1.1

## 9.0.0

### Major Changes

- f73fd7d: `docs publish` embeds video slots: an MP4 or WebM replaces the image with a `<video>` in Markdown and a link to the uploaded video in Help Scout and Confluence. `docs add` now points new slots at `reports/video/<slug>.mp4`. Peer ranges now start at the latest releases, including Vitest 5.0.5, Playwright 1.64, Cypress 16, React 19, MSW 3 and Vite 8, and dependencies move to their latest releases.

### Patch Changes

- Updated dependencies [f73fd7d]
  - executable-stories-formatters@2.1.0

## 8.15.2

### Patch Changes

- Updated dependencies [5b8555c]
  - executable-stories-core@0.32.0
  - executable-stories-formatters@2.0.0

## 8.15.1

### Patch Changes

- Updated dependencies [db89b93]
  - executable-stories-formatters@1.32.0

## 8.15.0

### Minor Changes

- 5ee3705: A failing story test lists its steps in the failure output: ✓ for each step it passed, ✗ for the step that failed. Soft assertions in Vitest and Playwright mark the step they ran in, and Cypress marks steps its command queue never reached with `·`. Reports keep the original error message.

  `story.screenshot({ page, aria: true })` records the page's accessibility snapshot beside the image. `executable-stories-core` adds `diffAria`, `summarizeAriaChanges` and `screenFrames`; the `agent-text` format lists what changed on screen at each screenshot, and `executable-stories gif --json` flags steps whose screen matches the frame before (`unchanged`).

  The Playwright reporter stores copied attachments by absolute path, so `executable-stories video` and `gif` find them under any `testDir`.

  The Cypress reporter prints each failed test with its error, and writes reports for every spec, from both the Mocha reporter and `buildRawRunFromCypressResult`. `EXECUTABLE_STORIES_CYPRESS_STORE` sets where a run keeps its recorded stories.

### Patch Changes

- Updated dependencies [5ee3705]
  - executable-stories-core@0.31.0
  - executable-stories-formatters@1.31.0

## 8.14.2

### Patch Changes

- cc8c472: `showCursor` no longer flies off the top of the screen when a menu or popover opens. Radix focuses a popup before positioning it, parked off-screen; the cursor now reads the focused element's box two frames later and ignores one outside the viewport.

  `featureVideo`'s focus points get the same fix, so a video's camera no longer aims above the page when a menu opens.

- executable-stories-formatters@1.30.1

## 8.14.1

### Patch Changes

- Updated dependencies [a48e459]
  - executable-stories-formatters@1.30.0

## 8.14.0

### Minor Changes

- b7d3602: Help-centre media for teams and agents.

  - `docs review` writes one HTML page showing each slot's current image beside the new GIF or MP4, with the article section and the scenario's steps.
  - `docs approve <slot>…` records who approved each file. With `"approval": true`, `publish` sends only approved files.
  - `docs add <article | link> --image <n>` adds a slot and prints a scenario stub that quotes the article. It accepts a Help Scout or Confluence public link.
  - `docs add`, `review`, `approve` and `publish` take `--json`.
  - `docs list` gains `--images`, `--only gif`, views and update columns, and `--from <dir>` to read a local export (Markdown, HTML or Help Scout `.json`) from any folder.
  - `status --wording` lists published steps the article no longer says. A slot can name its scenario by `tag`.
  - `gif` and `video` resolve media against the run's `projectRoot`.
  - Playwright: `story.upload(trigger, files)`, and `story.screenshot({ hold: 'auto' })` to hold each screen long enough to read.
  - Remotion: `ArticleVideo` `quotes` accepts step numbers; `unmatchedQuotes` lists keys no step has.
  - Showcase: `showCursor` rests the pointer at a focused field's right end, clear of the typed text.

### Patch Changes

- Updated dependencies [b7d3602]
  - executable-stories-formatters@1.29.0

## 8.13.1

### Patch Changes

- Updated dependencies [02b03e6]
- Updated dependencies [490b135]
  - executable-stories-formatters@1.28.0

## 8.13.0

### Minor Changes

- 1ec073d: New `executable-stories-bun` adapter for `bun:test`, plus smoother recorded walkthroughs.

  - `executable-stories-bun`: import `test` / `it` / `describe` and `story` from the package and add `executable-stories-bun/preload` to `bunfig.toml`. `bun test` writes `.executable-stories/raw-run.json` with each test's status after its hooks and `expect.assertions()` check, the failing step, file and line, retry attempt, `runScope` and the git SHA.
  - `executable-stories video --from-step <n|keyword>` starts each video at that step. `--frames` writes a still per step and a ringed close-up of its click. The command lists steps whose line takes longer to say than the step is on screen as `overruns`.
  - A `cursor` prop on the Remotion recording compositions draws a pointer that glides to each click and dips as it lands. `cursorAt` exposes its position.
  - `zoomAt` merges clicks under 400ms apart into one zoom, and Playwright `featureVideo` and showcase `record` note how much of the page each clicked element `cover`s.
  - `StoryRecordingVideo` holds a step on screen under a second together with the next step's caption. `captionGroups` and `captionAt` expose the grouping.
  - The review JSON carries `execution`: the commit and run scope of the run behind it.
  - `goal` names baseline scenarios a filtered run never saw and files that failed before declaring their scenarios, and stays unmet until a full run covers them.

### Patch Changes

- Updated dependencies [1ec073d]
  - executable-stories-formatters@1.27.0
  - executable-stories-core@0.30.0

## 8.12.0

### Minor Changes

- 67ded1b: Turn a recorded Playwright test into a captioned video.

  - Every adapter stamps steps and scenarios with `startedAtMs`. Cypress stamps a step when its command queue reaches it.
  - Playwright `story.init({ page }, testInfo, { featureVideo: true })` records when the video began and each click and focused field, iframes and resized viewports included. `story.screenshot({ page, hold })` holds the screen for `hold` ms in a recorded test.
  - New `executable-stories video <run>` writes an MP4 per passing recorded scenario, with the blank page load trimmed, plus a `<scenario>.video.json` manifest of clicks, focused fields and step times. `gif` and `video` take `--json`. `doctor`, `gif` and `video` warn when `--reporter` on the command line kept the stories reporter from writing the run file.
  - core adds `scenarioSlug(title)`, `isPassed(status)` and `docsOf(scenario, kind)`.
  - showcase `showCursor(page, { size, halo, glide })`: with `glide`, clicks and typing wait for the cursor to arrive. `glideBeforeActions(page)` is exported, and showcase-cli `record` uses it.
  - remotion adds `RecordingPlayer` and `StoryRecordingVideo`, which captions each step as it begins. `RecordingScene` takes `caption={null}`, and a `focus` point holds the zoom while the field is typed into.

### Patch Changes

- Updated dependencies [67ded1b]
  - executable-stories-core@0.29.0
  - executable-stories-formatters@1.26.0

## 8.11.2

### Patch Changes

- Updated dependencies [ae013a7]
  - executable-stories-formatters@1.25.0

## 8.11.1

### Patch Changes

- executable-stories-formatters@1.24.1

## 8.11.0

### Minor Changes

- 29b68de: Screenshots, GIFs and Markdown assets for product docs.

  - `story.screenshot({ page, highlight, mask })` outlines the element a step is about and covers dates, IDs and other changing data with a grey box. Both apply to the capture only.
  - `executable-stories gif <run>` writes one looping GIF per passing scenario from its step screenshots into `<output-dir>/gif`. It needs `ffmpeg` on `PATH`.
  - `--asset-mode copy` writes inline screenshots in Markdown and Astro Markdown output to `assets/` as files, so docs pages stay small.

### Patch Changes

- Updated dependencies [29b68de]
  - executable-stories-formatters@1.24.0

## 8.10.15

### Patch Changes

- Updated dependencies [72c0ab9]
  - executable-stories-formatters@1.23.0
  - executable-stories-core@0.28.1

## 8.10.14

### Patch Changes

- Updated dependencies [a0c2946]
  - executable-stories-core@0.28.0
  - executable-stories-formatters@1.22.0

## 8.10.13

### Patch Changes

- Updated dependencies [916f446]
  - executable-stories-core@0.27.0
  - executable-stories-formatters@1.21.2

## 8.10.12

### Patch Changes

- Updated dependencies [97a3745]
- Updated dependencies [0a3f6e7]
  - executable-stories-formatters@1.21.1

## 8.10.11

### Patch Changes

- Updated dependencies [5c6ca61]
  - executable-stories-formatters@1.21.0

## 8.10.10

### Patch Changes

- Updated dependencies [8757d90]
  - executable-stories-formatters@1.20.0

## 8.10.9

### Patch Changes

- 72fe21b: **Playwright.** `story.attachSpans()` spans reach the report's trace waterfall.
  Relative `rawRunPath` and `history.filePath` resolve from the working directory,
  matching `outputDir` and the Vitest adapter; absolute paths are unchanged.

  **Report.** The share dialog links to docs.executablestories.com.

- executable-stories-formatters@1.19.1

## 8.10.8

### Patch Changes

- Updated dependencies [cdcfb3c]
  - executable-stories-core@0.26.0
  - executable-stories-formatters@1.19.0

## 8.10.7

### Patch Changes

- Updated dependencies [23d6f5a]
  - executable-stories-formatters@1.18.0

## 8.10.6

### Patch Changes

- Updated dependencies [3b0cd47]
  - executable-stories-formatters@1.17.1

## 8.10.5

### Patch Changes

- Updated dependencies [2f92312]
  - executable-stories-core@0.25.0
  - executable-stories-formatters@1.17.0

## 8.10.4

### Patch Changes

- Updated dependencies [c535490]
- Updated dependencies [9e8e515]
- Updated dependencies [7b063d6]
- Updated dependencies [c24e579]
  - executable-stories-formatters@1.16.1

## 8.10.3

### Patch Changes

- Updated dependencies [4fdd651]
  - executable-stories-core@0.24.0
  - executable-stories-formatters@1.16.0

## 8.10.2

### Patch Changes

- Updated dependencies [d8681d2]
  - executable-stories-core@0.23.0
  - executable-stories-formatters@1.15.0

## 8.10.1

### Patch Changes

- 96b5a37: Keep counting assertions on Playwright 1.62

  Playwright 1.62 removed `expect.getState().assertionCalls`, the live counter
  the per-step assertion count was read from. Nothing failed loudly — the count
  simply became unobservable, and every report quietly stopped showing how many
  assertions stood behind a claim.

  The reader now falls back to counting the `expect`-category steps Playwright
  still records on the test, and keeps using the old counter where it exists, so
  the behaviour is identical on 1.59 through 1.62. When neither is readable the
  count stays `undefined` — unobserved, never a false zero.

- Updated dependencies [5754182]
- Updated dependencies [96b5a37]
  - executable-stories-formatters@1.14.0
  - executable-stories-core@0.22.0

## 8.10.0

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

### Patch Changes

- Updated dependencies [945b27e]
  - executable-stories-formatters@1.13.0
  - executable-stories-core@0.21.0

## 8.9.0

### Minor Changes

- c8fe24a: Let a file declare what its scenarios are for, take any framework's results, and stop losing switched-off scenarios in a count

  **A file can say why its feature exists.** A scenario says what the system does; nothing said who it serves. `story.feature(...)`, in all eleven adapters, declares a title, a kind (`feature`, `ability`, or `business-need`), a markdown narrative, and a glossary, and the report opens with that before the examples. Files that declare nothing render exactly as they did. Tags on a declaration now reach every scenario in its file, which is what they were documented to do and the reason to write one on the declaration rather than on each scenario. Go and Rust scenarios record the file they were written in, so a declaration made in `init()` or through `declare_feature!` reaches them instead of leaving every scenario under "unknown". Playwright keys declarations on the declaring file: a worker reused across specs used to hand one file's feature to the next, and the reporter recorded it against a file that never wrote one.

  **Less per-test ceremony in three adapters.** Rust required `story.pass()` in every passing test; a story dropped without it recorded a failure, so a forgotten call turned a green test red in the docs only. Status now comes from whether the thread is unwinding. `#[test]` functions returning `Result` are the one case that cannot be detected, since returning `Err` never panics: pass the fallible call through `story.record_result(...)` or call `story.fail()`. Ruby required `story.record(status: "pass", ...)` after the assertions, which a failing test never reached, so failures were the one thing the report could not show; `require "executable_stories/minitest"` now hooks `after_teardown`. xUnit required `Story.RecordAndClear()` per test wrapped in try/catch, and one `[assembly: StoryRecording]` now covers a whole test project.

  **`push` takes any framework's results.** It already took a StoryReport or a raw run, and now also takes JUnit XML, Playwright's JSON reporter, and an allure-results directory, which the cloud converts at the edge. The format is detected from what you point at rather than selected by subcommand, and `--format story|junit|playwright|allure` overrides when detection guesses wrong; a declared `schemaVersion` always wins, so a StoryReport is never mistaken for something else. Foreign formats upload verbatim so the conversion rules live in one place instead of drifting between the server and every version of this CLI in the wild. An allure-results directory is read the way Allure writes it, and change metadata is capped to fit in a request URL so a large PR cannot lose its run to a 414.

  **`--force` keeps a blinking endpoint out of your build.** A CI job that goes red because the reporting endpoint blinked teaches people to stop reporting. It covers the wire, never the verdict: `--gate` still runs after a forced failure and still exits 5 on a blocked release, because a release blocked against a commit was blocked before the push and is not un-blocked by the push failing to land.

  **`check` names switched-off scenarios instead of counting them.** A run could stop validating forty specs and still print `All scenarios green.` under a `40 skipped` count, which is how a turned-off spec gets forgotten. Each one is now listed with its location and its ticket, or `no ticket`, and such a run reads `All running scenarios green.` Planned (`it.todo`) scenarios are a spec waiting for code rather than one you stopped validating, so they stay out of that list. `--max-skipped <n>` puts a budget on it and exits 5 when it is exceeded — worth setting to 0 in an agent loop, where making a scenario skip is the cheapest way out of a red run.

  **Explorer filters live in the URL.** `?q`, `?status`, and `?tag` are read on load and written back as you filter, so `/explorer/?tag=capability:checkout` is an address a ticket can hold. Link by tag rather than at one scenario's page: specifications get renamed, moved, split, and merged as the domain model changes, and a tag survives all four. A tag with nothing behind it renders empty, so a link that has gone stale says so instead of quietly reading as green.

  **The formatters package is lint clean and has a `lint` script**, so `pnpm quality` covers it. Most of the 64 accumulated errors were dead weight, but `build-gherkin-document` computed a resolved keyword type for And/But steps and then emitted the raw one, so the inheritance that block was written for never applied; the AST is right to keep `Conjunction` there and `resolvePickleStepTypes` already does the inheritance where it belongs. Modules that were only named `index.ts` now have names that say what they are — `report-generator.ts`, `compare/diff-runs.ts`, `deploy/deployments.ts`, `notifiers/send-notifications.ts`, `sync/adapters/registry.ts`, `formatters/cucumber-messages/formatter.ts` — with `index.ts` re-exporting them, so nothing changes for anyone importing the package. For core, `canonicalizeRun` moves into the new `converters/acl/canonicalize` subpath, and `converters/acl/index` still re-exports it.

### Patch Changes

- Updated dependencies [c8fe24a]
  - executable-stories-core@0.20.0
  - executable-stories-formatters@1.12.0

## 8.8.3

### Patch Changes

- Updated dependencies [57e9ea1]
  - executable-stories-formatters@1.11.0

## 8.8.2

### Patch Changes

- Updated dependencies [01df811]
  - executable-stories-formatters@1.10.0

## 8.8.1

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

## 8.8.0

### Minor Changes

- 4c1cd51: Narrative blocks, planned scenarios in every adapter, and marked authorship

  **Narrative blocks.** Two `story.custom` types render in every report surface with
  no setup: `file-tree` (directories derived from a flat path list) and
  `data-model` (fields as a table). They ride the existing custom-entry API, so all
  eleven adapters can emit them without an adapter change. Both take an optional
  `change` of `added` / `modified` / `removed` / `renamed`, rendered as an
  uncoloured badge, because colour in this report means test status and a green
  "added" beside a failing scenario would misread. A payload that does not parse
  renders as its raw data marked "unrecognised shape" rather than vanishing.
  Exported as `FileTreeBlock`, `DataModelBlock`, and `narrativeBlockRenderers`; a
  `customRenderers` entry for the same type still wins.

  **Marked authorship.** `authored: "agent"` on either payload renders
  "AI-authored, not verified by a run". A block drawn from a diff never executed,
  and left unmarked it would sit beside real evidence looking equally trustworthy.

  **Planned scenarios everywhere.** `RawStatus` has always had `todo`, the ACL has
  always turned it into `scenario.planned`, and both formatters have always
  rendered it. Only Vitest and Jest ever emitted one. Playwright now reads
  `test.fixme("title")` off the suite in `onEnd`, and Cypress reads a bodyless
  `it("title")`, which Mocha reports as pending with no `fn`. `it.skip(title, fn)`
  keeps its body and stays a skip. Both keep the rule that only files containing
  real story tests contribute.

  The six non-JS adapters gain an explicit call: `es.Planned(t, "…")` in Go,
  `ExecutableStories.planned` in Ruby, `Story::planned` in Rust, `story.planned` in
  pytest, `Story.planned` in JUnit 5, and `Story.Planned` in xUnit. They take a
  call rather than reusing `t.Skip`, `@Disabled`, `#[ignore]`, or `Skip = "…"`,
  because those mean "do not run this now", which is a different claim from "we
  have not built this yet". Conflating them would drop every quarantined test into
  your plan.

  A planned declaration only becomes `todo` when the test itself came out clean.
  Code after the declaration can still fail, and reporting that failure as
  "planned" would hide a broken test behind a plan, so pytest, JUnit 5, and Go keep
  the real outcome. Ruby, Rust, and xUnit record at the point of the call because
  their hosts offer no later hook; their docs say so.

  Playwright deduplicates by test id, and its planned cases carry `projectName`
  like every other scenario. A story that runs and then calls `test.fixme()` is
  already collected as skipped and would otherwise have been counted a second time
  as planned; eligibility is keyed on project plus source file, so a spec with
  story tests under one project does not vouch for another. Ruby fills the source
  location from the caller, so a planned scenario sits with the rest of its file
  instead of under an unknown feature.

  Each example app now declares a planned scenario, and `validate_raw_run` fails
  any adapter whose run contains none, so the parity cannot quietly rot.

### Patch Changes

- executable-stories-formatters@1.9.1

## 8.7.2

### Patch Changes

- Updated dependencies [075d71e]
  - executable-stories-formatters@1.9.0

## 8.7.1

### Patch Changes

- Updated dependencies [50b564a]
- Updated dependencies [73f486c]
  - executable-stories-formatters@1.8.0

## 8.7.0

### Minor Changes

- a0aeaf6: State snapshots, persona-lens follow-ups, and an LLM-paste output format.

  **New `state` doc kind** — `story.state({ label?, value })` captures what the world looks like at a step as a JSON-serializable snapshot (e.g. the Basket after adding an item). Storyboards are no longer screenshot-only: a step carrying a screenshot or state docs becomes a filmstrip frame, consecutive same-label snapshots render as diffs derived at render time (`items[0].qty: 1 → 2`), and multiple labels appear as side-by-side lanes. Journey pages show each chapter's final state card, and `/states` gives non-UI scenarios data-card thumbnails. HTML and Astro render diff-first cards, Markdown shows compact diff summaries with a collapsed snapshot, and story-report-json/MCP carry the entries via the schema; JS adapters warn above ~100KB per snapshot.

  **Design context strip** (`executable-stories-astro`) — `story.link()` docs pointing at a design tool (Figma, Zeplin, Sketch) or labelled "Design ..." now render as a **Design** strip at the top of story pages and journey pages, so designers land on the mockup next to the proof. Pure presentation over existing docs, no new story API. New exports: `designLinks()`, `isDesignLink()`, `<DesignContext/>`.

  **Journey run history** (`executable-stories-astro`) — point the config's new `historyFile` at the store the CLI's `--history-file` maintains and journey pages show a journey-level badge ("7/10 recent runs passed · flaky"), aggregated from the member scenarios' histories: a journey fails a run when ANY member failed it. Same status-transition flakiness classification as the CLI and report island. New exports: `journeyRunHistory()`, `aggregateJourneyHistory()`, `readHistoryStore()`.

  **Environment drift page** (`executable-stories-astro`) — sites with two or more `sources` (staging vs production, one run per repo in a docs hub) get a `/drift` page: every scenario's status per source side by side, mismatches floated to the top, including scenarios absent from one source. Injected automatically with ≥2 sources; `injectDrift`/`driftBase` override. New exports: `extractDrift()`, `driftEnabled()`.

  **Evidence grade in the traceability CSV** (`executable-stories-formatters`) — `traceability-csv` gains an `evidence_grade` column: the same weak → strong grading the Evidence Review applies (screenshot, OTEL trace, mutation score, failing-first verification), so the auditor spreadsheet says not just "passed" but how credible the proof is.

  **Regression storyboards in `compare`** (`executable-stories-formatters`) — the run-diff HTML report now renders a step-screenshot filmstrip on every scenario whose status flipped (regressed or fixed), so triage starts from what the product looked like, not a stack trace. Frames come from the same step-attached screenshots the report filmstrip uses.

  **New `agent-text` output format** (`executable-stories-formatters`) — the full run (steps, doc entries, errors) as flat, token-lean plain text for pasting into an LLM. Same content as the Markdown report minus everything a model never reads (ids, hashes, durations, source lines, JSON punctuation), with a self-describing header so the model knows how to read the block. ~12x smaller than the HTML report on a real 74-scenario run. Added to the `agent` preset; writes `<name>.agent.txt`.

### Patch Changes

- Updated dependencies [a0aeaf6]
  - executable-stories-formatters@1.7.0

## 8.6.7

### Patch Changes

- Updated dependencies [28ea159]
  - executable-stories-formatters@1.6.0

## 8.6.6

### Patch Changes

- Updated dependencies [ff9dfe1]
  - executable-stories-formatters@1.5.0

## 8.6.5

### Patch Changes

- Updated dependencies [feada36]
  - executable-stories-formatters@1.4.0

## 8.6.4

### Patch Changes

- Updated dependencies [a536e42]
  - executable-stories-formatters@1.3.0

## 8.6.3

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

## 8.6.2

### Patch Changes

- Updated dependencies [af026d1]
  - executable-stories-formatters@1.2.0

## 8.6.1

### Patch Changes

- Updated dependencies [fe8cd62]
  - executable-stories-formatters@1.1.0

## 8.6.0

### Minor Changes

- b905ea9: Fix broken screenshots surfacing as raw `/home/runner/work/...` image links in
  PR comments and a bare, un-labeled broken `<img>` in HTML reports — plus a new
  `story.screenshot({ page, alt })` form that removes the root cause.
  - **executable-stories-playwright**: `story.screenshot({ path })` now warns
    (`console.warn`) at the call site when the file can't be read, instead of
    silently falling back to the raw path and only surfacing the problem minutes
    later as a broken image in CI. The far more common cause is a missing
    `page.screenshot({ path })` call, or a `path` that doesn't match — the
    warning names the exact path and suggests the fix.
    Add `story.screenshot({ page, alt })`: captures the screenshot itself from
    the in-memory buffer and inlines it as a `data:` URI directly, with no
    filesystem round-trip at all — so there's no path for the two calls to fall
    out of sync, and nothing for Playwright's per-test output cleanup to delete
    before the report is built. `path` is still accepted alongside `page` if you
    also want the file written to disk. The existing `{ path }`-only form still
    works unchanged for screenshots captured elsewhere.
    Inline step docs (`story.then(text, { screenshot: { path } })`) now inline
    existing files as `data:` URIs too, matching `story.screenshot()` — this
    path previously never embedded the file no matter how it was captured.
    `story.video()` also now warns when given an absolute path that doesn't
    exist yet — video bytes are never inlined (too large for a `data:` URI),
    so it had no equivalent signal at all before; a relative path (resolved
    later by the asset bundler) is unaffected.
  - **executable-stories-formatters**: the Markdown formatter no longer emits
    `![alt](path)` / `<source src="path">` for a screenshot or video whose path
    is a bare local filesystem path rather than a `data:`/`http(s):` URI or a
    bundler-resolvable relative path. `story.video()` never inlines (video
    bytes are too large) and only ever resolves through a downstream asset
    bundler, so an absolute path reaching Markdown means that step didn't run —
    most commonly because the Markdown was posted straight to a GitHub PR
    comment, with no bundling step in between. Embedding it verbatim guarantees
    a broken reference everywhere that Markdown is rendered. Both now render a
    plain "Screenshot/Video unavailable" note naming the path instead.
  - **executable-stories-react**: restore the "Screenshot unavailable" /
    "Video unavailable" placeholder for local-filesystem screenshot/video paths
    that the HTML report's asset bundler couldn't resolve — a regression from
    the React rendering rewrite where `DocScreenshot` rendered a bare `<img
src>` and `DocVideo` a bare `<video src>` with no fallback for either. Also
    route `DocScreenshot`'s `src` through the same scheme allow-list already
    used by `DocVideo`/`DocHtml` (`data:image/*`, `http(s):`, or relative only)
    instead of passing the report-supplied path straight into the DOM.

### Patch Changes

- Updated dependencies [b905ea9]
  - executable-stories-formatters@1.0.1

## 8.5.7

### Patch Changes

- Updated dependencies [d7c4661]
- Updated dependencies [d7c4661]
  - executable-stories-formatters@1.0.0

## 8.5.6

### Patch Changes

- Updated dependencies [99072d1]
  - executable-stories-formatters@0.17.0

## 8.5.5

### Patch Changes

- Updated dependencies [31cce46]
  - executable-stories-formatters@0.16.0

## 8.5.4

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

## 8.5.3

### Patch Changes

- Updated dependencies [424b22c]
  - executable-stories-formatters@0.15.0

## 8.5.2

### Patch Changes

- Updated dependencies [6374d1b]
  - executable-stories-formatters@0.14.0

## 8.5.1

### Patch Changes

- Updated dependencies [e75d26f]
  - executable-stories-formatters@0.13.0

## 8.5.0

### Minor Changes

- 46c17b9: Add the `story.html({ path | url | content, title?, height? })` doc kind for embedding generated HTML (charts, single-file reports, and skill/agent output such as `teach` lessons or architecture reviews) directly in story reports. Exactly one of `path` / `url` / `content` is required.
  - **HTML report:** rendered inside an always-sandboxed `<iframe sandbox="allow-scripts">` (no `allow-same-origin`) with a title bar and an open-in-new-tab control. Embedded scripts run (Tailwind/Mermaid CDN charts work) but cannot reach the report DOM, cookies, or storage. Local files are inlined as `srcdoc` by default so the report stays self-contained; under `--asset-mode copy` they are copied as hashed assets. `height` accepts a number (px) or string (e.g. `"60vh"`), default 400px.
  - **Other formats degrade gracefully:** Markdown (link / collapsible code block), JUnit (text line), Cucumber JSON (`text/html` embedding), Confluence (link / code block).
  - **Adapters:** `story.html(...)` plus the inline `html` key on step docs across Vitest, Jest, Playwright, and Cypress. Playwright inlines local files at capture time so they survive per-test `outputDir` cleanup.
  - **Cross-language parity:** the Go, Ruby, Rust, pytest, JUnit 5, and xUnit adapters gain the same `html` doc kind (published via their own registries), each enforcing the exactly-one-source rule idiomatically.

  See the [Embedding skill & agent HTML output](https://github.com/jagreehal/executable-stories) guide for the sandbox-safe authoring contract and `content`-vs-`path` source guidance.

### Patch Changes

- Updated dependencies [46c17b9]
  - executable-stories-formatters@0.12.0

## 8.4.5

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

## 8.4.2

### Patch Changes

- 8ed660b: attachSpans() now accepts optional `{ traceId, spanId }` for the capture-then-attach trace path. When a test wraps work in its own root span after init(), the trace badge and "View Trace" link can be wired via attachSpans. Also extracts applyTraceToMeta into a shared idempotent helper — once a traceId is recorded it is not overwritten, so the active-span path in init() and the explicit path in attachSpans() compose without duplicating entries.

## 8.4.1

### Patch Changes

- Updated dependencies [c6890c9]
  - executable-stories-formatters@0.11.1

## 8.4.0

### Minor Changes

- 00854ee: First-class video support and an expanded docs/agent toolchain.
  - **Adapters (Vitest, Jest, Playwright, Cypress):** add `story.video({ path, caption?, poster? })` doc kind and the `covers` story option (product-code paths/globs a scenario exercises). Playwright also auto-attaches its recorded run video.
  - **Formatters:** render the new `video` doc entry across HTML, Markdown, Confluence, and Astro outputs.
  - **Formatters CLI:** new `build-docs`, `check-links`, `watch`, `scaffold-doc`, and `import-openapi` commands.
  - **Formatters artifacts:** add the behavior-manifest JSON, scenario-index JSON, and coverage-index outputs alongside StoryReport v1.
  - **Astro template:** new Explorer page plus `HealthDashboard`, `VerifiedBy`, `VerifiedStep`, `ApiOperations`, `Checklist`, and `PageTitle` components, with verification/report-health helpers and global token styles.

### Patch Changes

- Updated dependencies [00854ee]
  - executable-stories-formatters@0.11.0

## 8.3.0

### Minor Changes

- f790128: Add agent-oriented artifacts, an MCP server, and cross-language code→behavior linking.
  - **executable-stories-formatters:** Two output formats — `scenario-index-json` (Storybook-like scenario index, schema v1) and `behavior-manifest-json` (source-file rollups, tag index, doc coverage, debugger warnings). New scenario field **`covers`** (product-code paths/globs) carried through the StoryReport contract, plus `scenariosCoveringPaths` (code→scenario) and `diffStoryReports` (behavior diff) helpers. The behavior manifest gains a `missing-covers` debugger warning; `executable-stories list --list-format json` now includes `covers`. New **`watch`** subcommand (and `startWatch`/`regenerateArtifacts` API) regenerates agent artifacts whenever the raw-run file changes — a live, language-agnostic behavior index. The scaffolded **Scenario Explorer** gains code→scenario search (matches `covers` file paths) and shows covered paths per scenario.
  - **executable-stories-mcp:** New package. Read-only MCP tools over StoryReport v1 (`list_scenarios` with status/tag/source filters, `get_scenario`, `get_failing_scenarios`, `get_scenarios_for_paths`, `get_feature_summary`, `get_scenario_index`, `get_behavior_manifest`, `get_behavior_diff`) plus `run_scenario` (behind an extensible runner registry). Optional HTTP transport via `executable-stories-mcp/http`.
  - **executable-stories-{vitest,jest,playwright,cypress}:** New `covers` story option, beside `tags`/`tickets`, so code→scenario lookup works across frameworks. (Ruby, Go, Rust, pytest, JUnit5, and xUnit adapters gain the same `covers` field.)
  - **eslint plugins:** Documentation and metadata updates only.

### Patch Changes

- Updated dependencies [f790128]
  - executable-stories-formatters@0.10.0

## 8.2.14

### Patch Changes

- Updated dependencies [203692c]
  - executable-stories-formatters@0.9.0

## 8.2.13

### Patch Changes

- Updated dependencies [7f1f13d]
  - executable-stories-formatters@0.8.0

## 8.2.12

### Patch Changes

- Updated dependencies [6c87c1f]
  - executable-stories-formatters@0.7.15

## 8.2.11

### Patch Changes

- e8ae8c1: Propagate stable step IDs through the adapter → ACL → formatter pipeline so step results survive index reordering. Preserve original adapter `rawStatus` (e.g. `timeout`, `interrupted`) on `TestCaseResult` and surface it as a dedicated outcome tag in HTML and Markdown reports. Add a `visual` custom doc renderer (baseline/actual/diff) for HTML, Markdown, and Cucumber JSON. Add `story.observePageErrors()` to the Playwright adapter for snapshotting page runtime errors and console errors with an ignore list. Gate Playwright reporter diagnostics behind a new `debug` option.
- Updated dependencies [e8ae8c1]
  - executable-stories-formatters@0.7.14

## 8.2.10

### Patch Changes

- 5273dbb: Propagate stable step IDs through the adapter → ACL → formatter pipeline so step results survive index reordering. Preserve original adapter `rawStatus` (e.g. `timeout`, `interrupted`) on `TestCaseResult` and surface it as a dedicated outcome tag in HTML and Markdown reports. Add a `visual` custom doc renderer (baseline/actual/diff) for HTML, Markdown, and Cucumber JSON. Add `story.observePageErrors()` to the Playwright adapter for snapshotting page runtime errors and console errors with an ignore list. Gate Playwright reporter diagnostics behind a new `debug` option.
- Updated dependencies [5273dbb]
  - executable-stories-formatters@0.7.13

## 8.2.9

### Patch Changes

- 73c8fa6: Fix broken screenshots, videos, and garbled error output in HTML reports
  generated on GitHub Actions and other CI runners.

  **Screenshots (`story.screenshot()`).** The path passed to `story.screenshot()`
  (typically `testInfo.outputPath(...)`) lives inside Playwright's per-test
  `test-results/` directory, which Playwright cleans up between runs. By the
  time the formatter (or a downstream artifact-only job) generated the HTML,
  those files were gone and reports shipped `<img src="/home/runner/work/...">`
  that 404'd against whatever host served the page. `story.screenshot()` now
  reads the file synchronously at the call site and inlines it as a `data:` URI,
  so the bytes are captured the moment they exist. Remote URLs and unreadable
  paths fall back to the original behavior.

  **Videos, traces, and auto-attachments.** Playwright videos and other
  path-based attachments hit the same cleanup race. The Playwright reporter now
  persists each path-based attachment at `onTestEnd`: files at or below
  `attachments.inlineMaxBytes` (default 1 MB) are base64-encoded into
  `raw-run.json`, larger files are copied to
  `<outputDir>/attachments/<test-id>/<filename>` and the path is rewritten to
  that stable location. Configurable via the new
  `StoryReporterOptions.attachments` field; pass `{ enabled: false }` for the
  previous behavior.

  **Error rendering.** Playwright supplies failure messages with embedded ANSI
  color codes (e.g. `\x1B[2mexpect(\x1B[22m...`). The reporter now strips ANSI
  from `error.message` and `error.stack` before they reach raw-run, and the HTML
  error-box renderer strips defensively as well so other adapters benefit.

  **Defensive HTML rendering.** When the formatter still cannot read a local
  absolute path at format time (POSIX `/foo` or Windows `C:\foo`), screenshots
  and attachments now render a "Screenshot/Attachment unavailable" placeholder
  showing the original path instead of emitting a broken `<img>`/`<video>` tag.
  Relative paths, remote URLs, and reports with `embedScreenshots: false` keep
  the legacy `<img>`/`<video>`/`<a>` output so users handling assets externally
  are unaffected.

- Updated dependencies [73c8fa6]
  - executable-stories-formatters@0.7.12

## 8.2.8

### Patch Changes

- 4e99541: Fix 404s on screenshots when HTML reports are downloaded as CI artifacts.

  `story.screenshot({ path })` previously emitted the absolute on-runner path
  (e.g. `/home/runner/work/repo/test-results/foo.png`) directly as `<img src>`
  in the generated HTML. When the artifact was downloaded and opened locally,
  those paths no longer existed.

  The HTML formatter now inlines local screenshot files as `data:` URIs at
  render time when `embedScreenshots` is true (the default), making reports
  self-contained. Remote `http(s)`/`data:` URLs and missing files pass through
  unchanged. Disable per-report with `html: { embedScreenshots: false }`.

- Updated dependencies [4e99541]
  - executable-stories-formatters@0.7.11

## 8.2.7

### Patch Changes

- 4f84253: Update dependencies. Align `@playwright/test` peer/dev versions across packages and example apps to `^1.59.1` to avoid loading two Playwright copies in the same process.
- Updated dependencies [4f84253]
  - executable-stories-formatters@0.7.10

## 8.2.6

### Patch Changes

- Updated dependencies [6778e30]
  - executable-stories-formatters@0.7.9

## 8.2.5

### Patch Changes

- Updated dependencies [e4953df]
  - executable-stories-formatters@0.7.8

## 8.2.4

### Patch Changes

- Updated dependencies [f64a4f2]
  - executable-stories-formatters@0.7.7

## 8.2.3

### Patch Changes

- Updated dependencies [650706c]
  - executable-stories-formatters@0.7.6

## 8.2.2

### Patch Changes

- Updated dependencies [0ec25fb]
  - executable-stories-formatters@0.7.5

## 8.2.1

### Patch Changes

- 63b9b70: Updated deps
- Updated dependencies [63b9b70]
  - executable-stories-formatters@0.7.4

## 8.2.0

### Minor Changes

- 2eedbbd: Add Playwright-native integrations for screencast chapters (v1.59), tracing groups (v1.49), and TestStepInfo injection (v1.51). Async and stepInfo-aware callbacks are now routed through a dedicated step runner that integrates with these APIs, with graceful degradation on older Playwright versions. Also adds story.console() for capturing page console messages and tag sync to Playwright annotations.

## 8.1.4

### Patch Changes

- d1bd61d: Repository `.gitignore` now allows `packages/**/bin/intent.js` to be tracked while other `**/bin/` paths stay ignored.
- Updated dependencies [d1bd61d]
  - executable-stories-formatters@0.7.3

## 8.1.3

### Patch Changes

- ad335f4: fix: move executable-stories-formatters from peerDependencies to dependencies

  All JS adapters runtime-require executable-stories-formatters. Using workspace:\*
  in dependencies ensures pnpm resolves it locally during development and replaces
  it with the real version at publish time. Prevents changesets from bumping to
  unpublished versions.

## 8.1.2

### Patch Changes

- 046fd1a: fix: use createRequire for StoryReporter in vitest configs to avoid Vite bundling @cucumber/html-formatter CJS code
  - Move executable-stories-formatters from peerDependencies to dependencies in all JS adapters
  - Fix "Dynamic require of fs is not supported" in all vitest.config.ts files
  - Remove skipped tests documenting unsupported features in jest, vitest, and playwright examples

- Updated dependencies [046fd1a]
  - executable-stories-formatters@0.7.2

## 8.1.1

### Patch Changes

- cda1ba6: Added story groupings
- Updated dependencies [cda1ba6]
  - executable-stories-formatters@0.7.1

## 8.1.0

### Minor Changes

- 9c03b99: Add `story.attachSpans()` API to all framework adapters for attaching OTel spans to stories, enabling trace waterfall rendering in HTML reports. Fix Jest adapter span and attachment registries to key by scenario index instead of scenario name, preventing data overwrites when multiple stories share the same title.

## 8.0.0

### Patch Changes

- 4a285ef: - **formatters:** Add `--html-theme` with six built-in themes (default, corporate, terminal, minimal, dashboard, playful). Add run-diff formatters (HTML and Markdown) for comparing baseline vs current runs, plus `diffRuns`, `listScenarios`, and `selectTestCases` APIs. Add failure-summary renderer in HTML report.
  - **playwright, vitest, jest:** Align story API and reporter output with formatters (themes, run-diff, scenario listing).
- Updated dependencies [4a285ef]
  - executable-stories-formatters@0.7.0

## 7.0.2

### Patch Changes

- dcf42c1: Add lint and type-check configuration across ESLint plugins and framework packages; align build/test tooling and add skills and quality checks for non-JS packages (Go, JUnit5, pytest, Rust, xunit).
- Updated dependencies [dcf42c1]
  - executable-stories-formatters@0.6.2

## 7.0.1

### Patch Changes

- 43572f6: Updated tag html display
- Updated dependencies [43572f6]
  - executable-stories-formatters@0.6.1

## 7.0.0

### Minor Changes

- 1dc53b3: - **ESLint plugins (Jest, Playwright, Vitest):** Use `context.sourceCode` instead of deprecated `context.getSourceCode()` for ESLint 9 compatibility.
  - **Dependency updates** across packages and example apps.

### Patch Changes

- Updated dependencies [1dc53b3]
  - executable-stories-formatters@0.6.0

## 6.1.0

### Minor Changes

- 14ae91e: **Step callbacks and Auto-And (Jest, Vitest, Playwright, Cypress)**
  - **Step callbacks**: `story.given("text", () => value)` / `story.when("text", async () => value)` — optional callback runs after the step is recorded; return value is passed through; step gets `wrapped: true` and `durationMs`. Marker-only and inline-docs usage unchanged.
  - **Auto-And**: Repeated Given/When/Then in the same story render as "And" (first occurrence keeps Given/When/Then). Explicit `and()` / `but()` unchanged.
  - **Jest & Playwright**: Top-level exports `given`, `when`, `then`, `and`, `but` (framework contract).
  - **Playwright**: `story.init(fixtures, testInfo)` or `story.init(testInfo, { fixtures })` so step callbacks receive the test’s fixtures as first argument.

  **ESLint**
  - `no-restricted-syntax` (no dynamic `import()`) moved into `eslint-config-executable-stories` with an exception for `reporter.ts` and `__tests__/error-handling.test.ts`. Root config adds exceptions for `__tests__/story-api.test.ts` (and error-handling test) where needed.

## 6.0.0

### Minor Changes

- 453d17d: **executable-stories-formatters**
  - **CI detection**: Auto-detect CI environment (GitHub Actions, GitLab, CircleCI, Azure DevOps, Buildkite, Jenkins, Travis) and attach branch, commit SHA, PR number, and build URL to reports.
  - **Notifications**: Slack and Microsoft Teams webhooks; generic webhook with optional HMAC-SHA256 signing. CLI flags `--slack-webhook`, `--teams-webhook`, `--notify` (always | on-failure | never), `--report-url`, `--webhook-url` / `--webhook-hmac-*`.
  - **History**: Optional run history via `--history-file` and `--max-history-runs`. Enables flakiness, stability grade, and performance trend metrics for the HTML report.
  - **HTML report**: CI meta block, history/stability/flakiness in scenario rendering, and updated styles.

  **executable-stories-playwright**
  - **OpenTelemetry**: Reporter can emit spans for story steps and scenarios when `autotel` is available (optional; lazy-loaded). Supports trace waterfall and framework-native observability.

  **executable-stories-vitest**
  - **Reporter**: Emit CI and run metadata so formatter CLI can attach CI info and history when generating reports.

### Patch Changes

- Updated dependencies [453d17d]
  - executable-stories-formatters@0.5.0

## 5.0.0

### Minor Changes

- 68af01a: Add trace view to HTML reports: scenarios can display an OpenTelemetry-style trace waterfall when span data is attached. Formatters gain a trace-view renderer and OTEL types; Playwright and Vitest reporters pass trace/span data into the report.

### Patch Changes

- Updated dependencies [68af01a]
  - executable-stories-formatters@0.4.0

## 4.0.0

### Minor Changes

- ab652d1: - **Repository metadata:** Add or fix repository metadata in each package for correct monorepo deployment (npm, changelog, docs links).
  - **OpenTelemetry:** Integrate OpenTelemetry support across adapter packages for trace links and observability.
  - **HTML report:** Step parameter highlighting — quoted strings and standalone numbers in step text are now visually highlighted in the HTML report for readability.
  - **Documentation:** Update READMEs and docs to describe HTML report features (step params, syntax highlighting, Mermaid, Markdown), fix formatters CLI flag docs (use `--html-no-*` disable flags; features are on by default), and add step parameter highlighting to the formatters API reference.

### Patch Changes

- Updated dependencies [ab652d1]
  - executable-stories-formatters@0.3.0

## 3.1.0

### Minor Changes

- 4df97de: Add or fix `repository.directory` in each package for correct monorepo metadata and deployment (npm, changelog, docs links).

## 3.0.0

### Patch Changes

- Updated dependencies [bc9b2fe]
  - executable-stories-formatters@0.2.0
