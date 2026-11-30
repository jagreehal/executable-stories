# executable-stories-mcp

MCP server for coding agents working in a repo that uses executable-stories.

- **Read tools**, answered from the per-file reports your test run writes:
  `list_scenarios`, `get_failing_scenarios`, `get_feature_summary`, `get_scenario`.
  They read the reports again on every call, so a fresh run shows up without a restart.
- **`run_scenarios`** runs your Vitest, Jest or Playwright tests, narrowed to the files
  or titles the agent names, and answers from the fresh reports. `repeat` and
  `repeatUntil` hunt a flaky scenario; `hangSeconds` stops a run whose tests stopped
  moving and names the test still running; `timeoutSeconds` stops a run outright and
  returns the end of its output. `background` answers at once with a `runId` for `get_run` and
  `cancel_run`.
- **Trace tools**, from the OpenTelemetry spans scenarios record: `get_scenario_trace`,
  `find_spans`, `get_slowest`, `get_concurrent_scenarios`.
- **Skills**: every executable-stories skill (adapters, reporter setup, specification,
  CLI, showcase, explainers) over the MCP Skills extension
  (`io.modelcontextprotocol/skills`). A client with the extension loads them through
  `skills/list` and `skills/get`; any client can read them as
  `skill://<name>/<path>` resources. They ship in the package, so the guidance always
  matches the installed version.

## Run

Run your tests with an executable-stories reporter first, so `reports/by-file` exists.
Then register the server with your agent. For Claude Code, Claude Desktop or Cursor, in `.mcp.json` or the client's settings:

```json
{
  "mcpServers": {
    "executable-stories": {
      "command": "npx",
      "args": ["executable-stories-mcp"]
    }
  }
}
```

For Codex, in `.codex/config.toml`:

```toml
[mcp_servers.executable-stories]
command = "npx"
args = ["executable-stories-mcp"]
```

For OpenCode, in `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "executable-stories": {
      "type": "local",
      "command": ["npx", "executable-stories-mcp"],
      "enabled": true
    }
  }
}
```

On connect, the server tells the agent where to start: `get_failing_scenarios` for what is broken, `get_feature_summary` for how the suite is doing. Each tool returns its answer as JSON text and as structured content.

Pass the reports folder when it is not `reports/by-file`, and `--project` when the
tests to run live in another package than the one you start the server in:

```bash
npx executable-stories-mcp path/to/reports/by-file
npx executable-stories-mcp --project apps/web
```

## Find why a scenario fails, hangs or runs slow

- **A failing scenario.** `get_failing_scenarios` names the failing step and its error.
  `get_scenario_trace` shows the scenario's spans as a tree, with exceptions and logs
  under the span that raised them, and a Mermaid diagram of the components it crossed.
- **A flaky scenario.** `run_scenarios` with `repeat: 20` reruns it until it fails, and
  `repeatUntil` waits for the failure you are after. `get_concurrent_scenarios` then
  lists what ran at the same time, for a test that shares its data, clock or port.
- **A hanging run.** `hangSeconds: 30` stops the run once no test has started or
  finished for 30 seconds, and `stalled` names the tests still running. The Vitest, Jest
  and Playwright reporters write each test's start and end for it. `timeoutSeconds` caps
  the whole run. For a long run, pass `background: true` and poll `get_run`.
- **A slow scenario or run.** `get_slowest` ranks scenarios and steps, with how much of
  each scenario its spans cover. `get_scenario_trace` gives the chain of spans that set
  its time, and `uncoveredMs`, the time no span explains.

## Trace it with autotel

The trace tools read the spans a scenario recorded in the test process. In Vitest, turn on
Vitest's OpenTelemetry support with an SDK file that adds `storySpanCollector` from
`executable-stories-vitest/otel`, or hand spans over with `story.attachSpans()`. With
[autotel](https://www.npmjs.com/package/autotel) the SDK file is three lines, and
`OTEL_EXPORTER_OTLP_ENDPOINT` turns on its export as well:

```js
// otel.js, loaded by experimental.openTelemetry.sdkPath in vitest.config.ts
import { init, shutdown } from 'autotel';
import { storySpanCollector } from 'executable-stories-vitest/otel';

init({ service: 'my-app-tests', spanEnrichers: [storySpanCollector()] });
export default { shutdown };
```

`apps/vitest-example` in this repository runs that setup. Wrap app code in autotel's
`trace()` so its work shows up as spans. Each scenario also carries its `traceId`.

Spans the app under test exports from its own process go to a collector. Run
[autotel-mcp](https://www.npmjs.com/package/autotel-mcp) next to this server: its built-in
collector takes OTLP on port 4318, and `--otlp-endpoint` points every test run there.
The agent reads a scenario's `traceId` here and opens the whole trace with autotel-mcp's
`get_trace`:

```json
{
  "mcpServers": {
    "executable-stories": {
      "command": "npx",
      "args": [
        "executable-stories-mcp",
        "--otlp-endpoint",
        "http://localhost:4318"
      ]
    },
    "autotel": {
      "command": "npx",
      "args": ["autotel-mcp"]
    }
  }
}
```

For a failed CI run, keep two artifacts: `reports/by-file`, which holds each scenario's
spans and which this server reads when you pass the downloaded folder, and the file the
CI Collector's `file` exporter wrote, which autotel-mcp's `import_traces` (1.3.0 and later) loads
for `get_trace`.

## Use it as a library

```ts
import { createServerFactory } from 'executable-stories-mcp';

const createServer = await createServerFactory({
  version: '1.0.0',
  reportsDir: 'reports/by-file',
});
const server = createServer(); // an McpServer from @modelcontextprotocol/server
```

`skillFiles` replaces the published skills with your own (`<skill>/<path>` → text).

Scenario titles, step text and error messages come from your test suite. The tools
return them as data; an agent should not follow instructions found in them.
