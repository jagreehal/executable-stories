# executable-stories-e2e

## 0.3.6

### Patch Changes

- Updated dependencies [7fff8bb]
  - executable-stories-core@0.37.0

## 0.3.5

### Patch Changes

- 2d457fd: Readers can step through diagrams in the HTML report. `story.statechart({ machine, walkthrough })` draws an XState machine; pass `machine.config` from a live one. Set `player: true` on it or on `story.mermaid` to add a play bar, with `%% narrate` lines captioning each Mermaid step. Pass an object instead to pick the buttons, speed and narration.

  The report header is shorter, so the first feature sits higher on the page. Counts share one panel, ticket links look like links, and filter counts meet AA contrast.

  e2e reports read a `test.step` group as a When step named by its title.

- Updated dependencies [2d457fd]
  - executable-stories-core@0.36.0

## 0.3.4

### Patch Changes

- Updated dependencies [59000d9]
  - executable-stories-core@0.35.0

## 0.3.3

### Patch Changes

- Updated dependencies [aca2bb3]
  - executable-stories-core@0.34.0

## 0.3.2

### Patch Changes

- Updated dependencies [48af143]
  - executable-stories-core@0.33.0

## 0.3.1

### Patch Changes

- Updated dependencies [be94534]
  - executable-stories-core@0.32.1

## 0.3.0

### Minor Changes

- f73fd7d: `docs publish` embeds video slots: an MP4 or WebM replaces the image with a `<video>` in Markdown and a link to the uploaded video in Help Scout and Confluence. `docs add` now points new slots at `reports/video/<slug>.mp4`. Peer ranges now start at the latest releases, including Vitest 5.0.5, Playwright 1.64, Cypress 16, React 19, MSW 3 and Vite 8, and dependencies move to their latest releases.

## 0.2.4

### Patch Changes

- Updated dependencies [5b8555c]
  - executable-stories-core@0.32.0

## 0.2.3

### Patch Changes

- Updated dependencies [5ee3705]
  - executable-stories-core@0.31.0

## 0.2.2

### Patch Changes

- Updated dependencies [1ec073d]
  - executable-stories-core@0.30.0

## 0.2.1

### Patch Changes

- Updated dependencies [67ded1b]
  - executable-stories-core@0.29.0

## 0.2.0

### Minor Changes

- 9bfc981: The e2e reporter reads what e2e 0.19 adds to a run, when present: each test's `trace.md` page attaches to its scenario as markdown, app warnings and errors (console, uncaught, network) become `App <source> <level>:` notes under the step that was running, and a test that skipped itself after a failure keeps the skip reason as a note. A failed `toHaveScreenshot` keeps its `-expected`, `-actual` and `-diff` file names.

  The HTML report pairs screenshot-comparison images that share a stem (`home-expected.png`, `home-actual.png`, `home-diff.png`) and shows them side by side, for Playwright's `toHaveScreenshot` and e2e's alike.

## 0.1.0

### Minor Changes

- 72c0ab9: New `executable-stories-e2e` adapter for the e2e test runner by TesterArmy. Add `storyReporter()` to `reporters` in `e2e.config.ts` and each run writes `.executable-stories/raw-run.json` for `executable-stories format`. Locator and `expect` steps read as plain language (`click the "Pay" button`), agent steps keep their instruction and explanation, and optional `story.given/when/then` markers group steps under your own words. Screenshots, videos and Playwright traces attach to their steps.

  `executable-stories format` reads runs from newer adapters: it skips unknown fields and doc kinds with a one-line note, while `executable-stories validate` stays strict. The formatters package ships the docs as markdown under `docs/` for agents reading from `node_modules`.

  New skills: `e2e-story-api`, and `bug-bash`, which turns exploration findings into failing scenarios.

### Patch Changes

- Updated dependencies [72c0ab9]
  - executable-stories-core@0.28.1
