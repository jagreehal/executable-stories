---
'executable-stories-mcp': minor
'executable-stories-core': minor
'executable-stories-vitest': minor
'executable-stories-jest': minor
'executable-stories-playwright': minor
'eslint-plugin-executable-stories-vitest': minor
---

`executable-stories-mcp` lets coding agents run, query and trace story tests, and load every executable-stories skill.

- Read tools (`list_scenarios`, `get_failing_scenarios`, `get_feature_summary`, `get_scenario`) answer from `reports/by-file`.
- `run_scenarios` runs Vitest, Jest or Playwright on named files or titles, with `repeat`, `repeatUntil`, `timeoutSeconds`, `hangSeconds` (names the test a stalled run is in) and `background` runs with `get_run` and `cancel_run`.
- Trace tools (`get_scenario_trace`, `find_spans`, `get_slowest`, `get_concurrent_scenarios`) read the OpenTelemetry spans scenarios record. `--otlp-endpoint` sends a run's spans to a collector such as autotel-mcp's.
- A new `interactive-explainer` skill builds a checked ui-sdk explainer inside `story.html`.

StoryReport scenarios carry `traceId`. Core loads `@opentelemetry/api` from the project as well, so a runner started without a package-manager shim records traces.

The Vitest, Jest and Playwright reporters write each test's start and end to the file `EXECUTABLE_STORIES_PROGRESS` names. The Vitest adapter loads `@actions/core` in jsdom tests.

Vitest stories run inside `@effect/vitest`'s `it.effect`, and `require-test-context-for-story-init` accepts the `it.effect` family.
