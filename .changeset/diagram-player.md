---
'executable-stories-core': minor
'executable-stories-formatters': minor
'executable-stories-react': minor
'executable-stories-vitest': minor
'executable-stories-jest': minor
'executable-stories-playwright': minor
'executable-stories-cypress': minor
'executable-stories-e2e': patch
---

Readers can step through diagrams in the HTML report. `story.statechart({ machine, walkthrough })` draws an XState machine; pass `machine.config` from a live one. Set `player: true` on it or on `story.mermaid` to add a play bar, with `%% narrate` lines captioning each Mermaid step. Pass an object instead to pick the buttons, speed and narration.

The report header is shorter, so the first feature sits higher on the page. Counts share one panel, ticket links look like links, and filter counts meet AA contrast.

e2e reports read a `test.step` group as a When step named by its title.
