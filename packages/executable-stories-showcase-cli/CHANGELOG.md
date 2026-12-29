# executable-stories-showcase-cli

## 0.7.3

### Patch Changes

- Updated dependencies [7fff8bb]
  - executable-stories-core@0.37.0

## 0.7.2

### Patch Changes

- Updated dependencies [2d457fd]
  - executable-stories-core@0.36.0

## 0.7.1

### Patch Changes

- Updated dependencies [59000d9]
  - executable-stories-core@0.35.0

## 0.7.0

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

## 0.6.1

### Patch Changes

- Updated dependencies [48af143]
  - executable-stories-core@0.33.0

## 0.6.0

### Minor Changes

- f73fd7d: `docs publish` embeds video slots: an MP4 or WebM replaces the image with a `<video>` in Markdown and a link to the uploaded video in Help Scout and Confluence. `docs add` now points new slots at `reports/video/<slug>.mp4`. Peer ranges now start at the latest releases, including Vitest 5.0.5, Playwright 1.64, Cypress 16, React 19, MSW 3 and Vite 8, and dependencies move to their latest releases.

### Patch Changes

- Updated dependencies [f73fd7d]
  - executable-stories-showcase@0.4.0

## 0.5.0

### Minor Changes

- 5b8555c: Remove the `gif` command and `writeGifs`: use `video`, and convert an MP4 with gifski or any video-to-GIF tool. `video` and showcase `record` now install ffmpeg with the npm package on macOS, Windows and Linux, and `FFMPEG_PATH` overrides it.

### Patch Changes

- Updated dependencies [5b8555c]
  - executable-stories-core@0.32.0

## 0.4.0

### Minor Changes

- 1ec073d: New `executable-stories-bun` adapter for `bun:test`, plus smoother recorded walkthroughs.

  - `executable-stories-bun`: import `test` / `it` / `describe` and `story` from the package and add `executable-stories-bun/preload` to `bunfig.toml`. `bun test` writes `.executable-stories/raw-run.json` with each test's status after its hooks and `expect.assertions()` check, the failing step, file and line, retry attempt, `runScope` and the git SHA.
  - `executable-stories video --from-step <n|keyword>` starts each video at that step. `--frames` writes a still per step and a ringed close-up of its click. The command lists steps whose line takes longer to say than the step is on screen as `overruns`.
  - A `cursor` prop on the Remotion recording compositions draws a pointer that glides to each click and dips as it lands. `cursorAt` exposes its position.
  - `zoomAt` merges clicks under 400ms apart into one zoom, and Playwright `featureVideo` and showcase `record` note how much of the page each clicked element `cover`s.
  - `StoryRecordingVideo` holds a step on screen under a second together with the next step's caption. `captionGroups` and `captionAt` expose the grouping.
  - The review JSON carries `execution`: the commit and run scope of the run behind it.
  - `goal` names baseline scenarios a filtered run never saw and files that failed before declaring their scenarios, and stays unmet until a full run covers them.

## 0.3.1

### Patch Changes

- 67ded1b: Turn a recorded Playwright test into a captioned video.

  - Every adapter stamps steps and scenarios with `startedAtMs`. Cypress stamps a step when its command queue reaches it.
  - Playwright `story.init({ page }, testInfo, { featureVideo: true })` records when the video began and each click and focused field, iframes and resized viewports included. `story.screenshot({ page, hold })` holds the screen for `hold` ms in a recorded test.
  - New `executable-stories video <run>` writes an MP4 per passing recorded scenario, with the blank page load trimmed, plus a `<scenario>.video.json` manifest of clicks, focused fields and step times. `gif` and `video` take `--json`. `doctor`, `gif` and `video` warn when `--reporter` on the command line kept the stories reporter from writing the run file.
  - core adds `scenarioSlug(title)`, `isPassed(status)` and `docsOf(scenario, kind)`.
  - showcase `showCursor(page, { size, halo, glide })`: with `glide`, clicks and typing wait for the cursor to arrive. `glideBeforeActions(page)` is exported, and showcase-cli `record` uses it.
  - remotion adds `RecordingPlayer` and `StoryRecordingVideo`, which captions each step as it begins. `RecordingScene` takes `caption={null}`, and a `focus` point holds the zoom while the field is typed into.

- Updated dependencies [67ded1b]
  - executable-stories-showcase@0.3.0

## 0.3.0

### Minor Changes

- 8a25254: New package `executable-stories-remotion`. `<StoryVideo>` renders a passed scenario as a Remotion video: one scene per storyboard frame, step text as captions, `story.state()` changes animated. `<RecordingVideo>` cuts showcase recordings into one captioned video that zooms to each click. `executable-stories-showcase record` now writes `<name>.video.json` beside each video with its size, length, description and clicks, iframe clicks included.
- ae013a7: Scheduled agent loops and before-and-after UI evidence for pull requests.

  **executable-stories-formatters**

  - `triage --limit <n>` keeps the top n items of the worklist. Ties break on scenario id, so a scheduled loop picks the same target from the same run.
  - `list --list-format json` gives each scenario an `assertion` field: `asserted`, `unasserted` or `unobserved`. A loop can pick a claim nothing checked.
  - Piped output arrives in full, however large: `list --list-format json | jq` reads the whole list.

  **executable-stories-showcase**

  - `showCursor(page, { pointer, color })` draws a pulsing arrow that ripples on each click. Pass `'dot'` or your own SVG markup as `pointer`, and any CSS color.
  - The cursor follows focus during `fill()` and keyboard steps, draws once in the top frame while it follows the mouse into iframes, and starts mid-screen.

  **executable-stories-showcase-cli**

  - `record` takes `--cursor arrow|dot|file.svg` and `--cursor-color`, and each `locator.click()` waits for the cursor to reach its target.
  - `affected` lists the scenarios a branch can affect, with the reason for each: a changed scenario file, a scenario it extends, a map row's Source column, an endpoint or a route.
  - `shoot --compare <dir>` writes a before | after | changed image for each state that differs from an earlier run.
  - `coverage` counts the scenario map's states by status and exits 1 when the map names a scenario that doesn't exist.
  - `publish` pushes images to a `scenario-shots` branch without touching your checkout and prints Markdown image links for a PR.
  - Two new skills: `scenario-pr` writes a PR description with before and after screenshots, and `scenario-coverage-loop` sets up a scheduled agent that adds missing states one PR at a time. The scenario map gains a Source column.

### Patch Changes

- Updated dependencies [ae013a7]
  - executable-stories-showcase@0.2.0

## 0.2.0

### Minor Changes

- bf28008: `record` adds `--width`, `--fps` and `--hold <ms>` to set a video's size, frame rate and time on the last frame. A steps entry can be `{ element, steps }`, so each scenario in one run gets its own crop.

## 0.1.0

### Minor Changes

- 8a681f2: First release. Open a running app in any state from a URL. A scenario is a JSON file of network fixtures, URL params and store state. `startScenarios` applies it before the app renders, a dev panel switches and saves scenarios, and `openScenario` opens one in a Playwright test.

  - `executable-stories-showcase`: the runtime, the panel, store adapters (Zustand, Redux, XState, TanStack Query, cookies), Playwright helpers, and Vite and Next.js routes that save scenarios into your project. Share links open on localhost, or anywhere you pass `allowLinks: true`.
  - `executable-stories-showcase-cli`: `shoot` for screenshots, `record` for MP4, GIF or WebM clips, `doctor` to check your setup, and `mcp` so a coding agent can open, drive and save scenarios. `init` installs the skills.
  - `executable-stories-showcase-react`: `useScenarioState` for React and Preact components.

### Patch Changes

- Updated dependencies [8a681f2]
  - executable-stories-showcase@0.1.0
