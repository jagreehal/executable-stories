# executable-stories-remotion

## 0.8.3

### Patch Changes

- 7fff8bb: New experimental package: `executable-stories-bloodshot` turns a recorded test into a [bloodshot](https://github.com/anomalyco/bloodshot) film, with a camera that moves to each click, step captions and a title card. Set its look with `--options`, change any clip with `--edits`, or build on the plain object `recordingFilm()` returns.

  The camera, pointer and caption timing behind the Remotion videos moved to `executable-stories-core/recording/*`. `executable-stories-remotion` still exports them.

- Updated dependencies [7fff8bb]
  - executable-stories-core@0.37.0

## 0.8.2

### Patch Changes

- Updated dependencies [2d457fd]
  - executable-stories-core@0.36.0

## 0.8.1

### Patch Changes

- Updated dependencies [59000d9]
  - executable-stories-core@0.35.0

## 0.8.0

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
  - executable-stories-core@0.34.0

## 0.7.0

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
  - executable-stories-core@0.33.0

## 0.6.0

### Minor Changes

- f73fd7d: `docs publish` embeds video slots: an MP4 or WebM replaces the image with a `<video>` in Markdown and a link to the uploaded video in Help Scout and Confluence. `docs add` now points new slots at `reports/video/<slug>.mp4`. Peer ranges now start at the latest releases, including Vitest 5.0.5, Playwright 1.64, Cypress 16, React 19, MSW 3 and Vite 8, and dependencies move to their latest releases.

## 0.5.2

### Patch Changes

- Updated dependencies [5b8555c]
  - executable-stories-core@0.32.0

## 0.5.1

### Patch Changes

- Updated dependencies [5ee3705]
  - executable-stories-core@0.31.0

## 0.5.0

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

## 0.4.0

### Minor Changes

- 02b03e6: Help-centre media from your scenarios.

  - `<ArticleVideo>` plays a Playwright recording beside the article it illustrates: a title card, an optional table scene, the recording with the article's steps (the one on screen highlighted), and an outro linking the article. `quotes` maps step text to the article's wording; `articleVideoFrames` sizes the composition.
  - `executable-stories docs list | status | publish` keeps help-centre GIFs and videos in step with the scenarios that record them, in Markdown files, Help Scout Docs or Confluence. `docs.json` names each slot; `publish` replaces exactly one image per slot, only for passing scenarios, and records each placement in `docs.lock.json`. `list --csv` gives the backlog of images no slot covers yet.
  - New `article-walkthrough` skill: from an article to a recorded, reviewed and published GIF or video.

## 0.3.0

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
  - executable-stories-core@0.30.0

## 0.2.0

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

## 0.1.0

### Minor Changes

- 8a25254: New package `executable-stories-remotion`. `<StoryVideo>` renders a passed scenario as a Remotion video: one scene per storyboard frame, step text as captions, `story.state()` changes animated. `<RecordingVideo>` cuts showcase recordings into one captioned video that zooms to each click. `executable-stories-showcase record` now writes `<name>.video.json` beside each video with its size, length, description and clicks, iframe clicks included.
