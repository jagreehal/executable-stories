/**
 * executable-stories-mcp [--project <dir>] [reports-dir]
 *
 * Serves MCP on stdin/stdout until the client disconnects.
 */
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServerFactory } from './server.js';

const HELP = `executable-stories-mcp [--project <dir>] [reports-dir]

MCP server on stdio for coding agents.
  Tools:  list_scenarios, get_failing_scenarios, get_feature_summary, get_scenario (read-only),
          run_scenarios (runs Vitest, Jest or Playwright in the project)
  Skills: every executable-stories skill, over the Skills extension and as skill:// resources

--project        the package whose tests run_scenarios runs (default: the working directory)
--otlp-endpoint  OTEL_EXPORTER_OTLP_ENDPOINT for test runs, such as autotel-mcp's
                 collector at http://localhost:4318
reports-dir      the per-file reports your test run writes (default: <project>/reports/by-file)
`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    project: { type: 'string' },
    'otlp-endpoint': { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (values.help) {
  process.stdout.write(HELP);
  process.exit(0);
}

const { version } = createRequire(import.meta.url)('../package.json') as {
  version: string;
};

const projectDir = path.resolve(values.project ?? '.');

const reportsDir = path.resolve(
  projectDir,
  positionals[0] ?? 'reports/by-file',
);

// stdout carries the protocol, so anything else goes to stderr.
Object.assign(console, { log: console.error, info: console.error });

const handle = serveStdio(
  await createServerFactory({
    version,
    reportsDir,
    projectDir,
    otlpEndpoint:
      values['otlp-endpoint'] ?? process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  }),
  {
    onerror: (error: Error) =>
      process.stderr.write(`[executable-stories-mcp] ${error.message}\n`),
  },
);

process.stderr.write(
  `executable-stories-mcp on stdio, reading ${reportsDir}\n`,
);

await new Promise<void>((resolve) => {
  process.stdin.once('end', resolve);
  process.stdin.once('close', resolve);
});

await handle.close();
