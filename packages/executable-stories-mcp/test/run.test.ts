/**
 * run_scenarios against a fake runner: which command it builds, how repeat hunts a
 * flaky failure, and what it says when a run times out or writes no report.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createServerFactory,
  detectRunner,
  execTests,
  testCommand,
  type Exec,
  type ExecResult,
} from '../src/index.js';

/** A package that depends on executable-stories-vitest, so vitest resolves from it. */
const vitestProject = resolve(
  fileURLToPath(new URL('.', import.meta.url)),
  '../../../apps/vitest-example',
);

const shard = (status: string) =>
  JSON.stringify({
    projectRoot: '/repo',
    runId: 'r',
    startedAtMs: Date.now(),
    finishedAtMs: Date.now(),
    durationMs: 0,
    testCases: [
      {
        id: 'cart#0',
        sourceFile: 'src/cart.story.test.ts',
        sourceLine: 1,
        status,
        errorMessage: status === 'failed' ? 'expected 2 items' : undefined,
        durationMs: 1,
        attachments: [],
        stepResults: [],
        titlePath: [],
        retry: 0,
        retries: 0,
        tags: [],
        story: { scenario: 'adds an item', steps: [] },
        lastRunAtMs: Date.now(),
      },
    ],
  });

let dir: string;

afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A runner that plays the given results in turn and writes a report for each. */
function fakeRunner(results: Array<Partial<ExecResult>>) {
  const calls: Array<{ argv: Array<string>; env: Record<string, string> }> = [];

  const exec: Exec = async (argv, { env }) => {
    calls.push({ argv, env });
    const result = results[Math.min(calls.length, results.length) - 1]!;

    if (result.output !== 'no report') {
      writeFileSync(
        join(dir, 'cart.json'),
        shard(result.exitCode === 0 ? 'passed' : 'failed'),
      );
    }

    return { exitCode: 0, output: '', timedOut: false, ...result };
  };

  return { exec, calls };
}

async function connect(exec: Exec, projectDir = vitestProject) {
  const server = (
    await createServerFactory({
      version: '0.0.0-test',
      reportsDir: dir,
      projectDir,
      exec,
      skillFiles: {},
    })
  )();

  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'run-tests', version: '0.0.0' });
  await client.connect(clientSide);

  return client;
}

async function run(client: Client, args: Record<string, unknown>) {
  const result = await client.callTool({
    name: 'run_scenarios',
    arguments: args,
  });

  const text = (result.content as Array<{ text: string }>)[0]!.text;

  return {
    isError: result.isError,
    text,
    body: result.isError ? undefined : JSON.parse(text),
  };
}

describe('run_scenarios', () => {
  it('runs the project runner on the named files and titles and answers from the fresh report', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));
    const { exec, calls } = fakeRunner([{ exitCode: 0 }]);

    const { body } = await run(await connect(exec), {
      files: ['src/cart'],
      titles: ['adds an item'],
    });

    expect(calls[0]!.argv.slice(2)).toEqual([
      'run',
      'src/cart',
      '-t',
      'adds an item',
    ]);
    expect(calls[0]!.env).toEqual({ EXECUTABLE_STORIES_FILTERED: '1' });
    expect(body).toMatchObject({ status: 'passed', attempts: 1, total: 1 });
    expect(body.scenarios[0]).toMatchObject({
      title: 'adds an item',
      status: 'passed',
    });
    expect(body).not.toHaveProperty('warnings');
  });

  it('repeats until the first failing run, to catch a flaky scenario', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));

    const { exec, calls } = fakeRunner([
      { exitCode: 0 },
      { exitCode: 0 },
      { exitCode: 1, output: 'expected 2 items' },
    ]);

    const { body } = await run(await connect(exec), { repeat: 10 });
    expect(calls).toHaveLength(3);
    expect(body).toMatchObject({
      status: 'failed',
      attempts: 3,
      output: 'expected 2 items',
    });
    expect(body.scenarios[0].status).toBe('failed');
  });

  it('with repeatUntil, runs past failures that do not match', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));

    const { exec, calls } = fakeRunner([
      { exitCode: 1, output: 'expected 2 items' },
      { exitCode: 1, output: 'TimeoutError: page closed' },
    ]);

    const { body } = await run(await connect(exec), {
      repeat: 5,
      repeatUntil: 'timeout',
    });

    expect(calls).toHaveLength(2);
    expect(body.output).toContain('TimeoutError');
  });

  it('reports a hanging run as timed-out', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));

    const { exec } = fakeRunner([
      { exitCode: null, timedOut: true, output: 'no report' },
    ]);

    const { body } = await run(await connect(exec), { timeoutSeconds: 1 });
    expect(body.status).toBe('timed-out');
    expect(body.warnings).toEqual([
      expect.stringContaining('No per-file reports'),
    ]);
  });

  it('with hangSeconds, stops a run whose tests stopped moving and names the test still running', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));

    const exec: Exec = (_argv, { env, signal }) => {
      const progress = env.EXECUTABLE_STORIES_PROGRESS!;

      const line = (event: string, id: string, title: string) =>
        JSON.stringify({ event, id, title, file: 'src/cart.story.test.ts' }) +
        '\n';

      writeFileSync(
        progress,
        line('start', '1', 'adds an item') +
          line('end', '1', 'adds an item') +
          line('start', '2', 'pays'),
      );

      return new Promise((done) =>
        signal!.addEventListener('abort', () =>
          done({ exitCode: null, output: 'no report', timedOut: false }),
        ),
      );
    };

    const { body } = await run(await connect(exec), { hangSeconds: 0.3 });
    expect(body.status).toBe('hung');
    expect(body.stalled).toEqual([
      { title: 'pays', file: 'src/cart.story.test.ts' },
    ]);
  });

  it('warns when the run wrote no report, so old results do not pass as fresh', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));
    writeFileSync(join(dir, 'cart.json'), shard('passed'));
    const { exec } = fakeRunner([{ exitCode: 0, output: 'no report' }]);
    const { body } = await run(await connect(exec), {});
    expect(body.warnings).toEqual([
      expect.stringContaining('wrote no per-file report'),
    ]);
  });

  it('says which runners it supports when the project has none', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));
    const { exec, calls } = fakeRunner([{ exitCode: 0 }]);
    const result = await run(await connect(exec, dir), {});
    expect(result.isError).toBe(true);
    expect(result.text).toContain('No Vitest, Jest or Playwright');
    expect(calls).toHaveLength(0);
  });
});

describe('background runs', () => {
  it('returns a terminal error when project detection throws', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));
    writeFileSync(join(dir, 'package.json'), '{');
    const { exec } = fakeRunner([{ exitCode: 0 }]);
    const client = await connect(exec, dir);

    try {
      const { body } = await run(client, { background: true });

      const result = await client.callTool({
        name: 'get_run',
        arguments: { runId: body.runId },
      });

      expect(result.isError).toBe(true);
    } finally {
      await client.close();
    }
  });

  it('answers at once, reports progress, and stops a run on cancel', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));

    const exec: Exec = (_argv, { signal }) =>
      new Promise((resolve) => {
        started();
        signal?.addEventListener('abort', () =>
          resolve({ exitCode: null, output: 'stopped', timedOut: false }),
        );
      });

    const client = await connect(exec);
    const { body } = await run(client, { background: true });
    expect(body).toMatchObject({ runId: 'run-1', status: 'running' });
    await running;

    const progress = await client.callTool({
      name: 'get_run',
      arguments: { runId: 'run-1' },
    });

    expect(progress.structuredContent).toMatchObject({ status: 'running' });
    await client.callTool({
      name: 'cancel_run',
      arguments: { runId: 'run-1' },
    });
    await expect
      .poll(
        async () =>
          (
            await client.callTool({
              name: 'get_run',
              arguments: { runId: 'run-1' },
            })
          ).structuredContent,
      )
      .toMatchObject({ status: 'cancelled', output: 'stopped' });
  });
});

describe('testCommand', () => {
  it('runs the runner bin under node and matches titles literally', () => {
    expect(detectRunner(vitestProject)).toBe('vitest');

    const argv = testCommand('vitest', vitestProject, {
      titles: ['a (b)', 'c'],
    });

    expect(argv[0]).toBe(process.execPath);
    expect(argv[1]).toMatch(/vitest/);
    expect(argv.slice(2)).toEqual(['run', '-t', 'a \\(b\\)|c']);
  });
});

describe('execTests', () => {
  it('stops a run that outlives its timeout', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));

    const result = await execTests(
      [
        process.execPath,
        '-e',
        'console.log("started"); setTimeout(() => {}, 10000)',
      ],
      { cwd: dir, env: {}, timeoutMs: 500 },
    );

    expect(result).toMatchObject({ timedOut: true });
    expect(result.output).toContain('started');
  });

  it('stops a run when its signal aborts', async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-run-'));
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 200);

    const result = await execTests(
      [process.execPath, '-e', 'setTimeout(() => {}, 10000)'],
      { cwd: dir, env: {}, timeoutMs: 10000, signal: controller.signal },
    );

    expect(result).toMatchObject({ timedOut: false });
    expect(result.exitCode).not.toBe(0);
  });
});
