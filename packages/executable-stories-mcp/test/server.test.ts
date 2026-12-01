/**
 * The MCP server end to end against a real client: the scenario tools over a
 * per-file reports folder, and every skill over the Skills extension.
 */
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  createServerFactory,
  readSkillFiles,
  skillRoots,
} from '../src/index.js';
import { withStringMetadata } from '../src/skills.js';

function shard(
  sourceFile: string,
  cases: Array<{ scenario: string; status: string; errorMessage?: string }>,
) {
  return JSON.stringify({
    projectRoot: '/repo',
    runId: sourceFile,
    startedAtMs: 1000,
    finishedAtMs: 1000,
    durationMs: 0,
    testCases: cases.map(({ scenario, status, errorMessage }, i) => ({
      id: `${sourceFile}#${i}`,
      sourceFile,
      sourceLine: 1,
      status,
      errorMessage,
      durationMs: 1,
      attachments: [],
      stepResults: [],
      titlePath: [],
      retry: 0,
      retries: 0,
      tags: [],
      story: { scenario, steps: [{ keyword: 'Given', text: 'a cart' }] },
      lastRunAtMs: 1000,
    })),
  });
}

async function connect(reportsDir: string): Promise<Client> {
  const server = (
    await createServerFactory({ version: '0.0.0-test', reportsDir })
  )();

  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);

  const client = new Client({
    name: 'executable-stories-mcp-tests',
    version: '0.0.0',
  });

  await client.connect(clientSide);

  return client;
}

const textOf = (result: unknown): string =>
  ((result as { content?: Array<{ text?: string }> }).content ?? [])
    .map((c) => c.text ?? '')
    .join('');

/** Every folder with a SKILL.md in the repository's skill roots. */
const expectedSkills = skillRoots()
  .flatMap((root) =>
    readdirSync(root).filter((name) =>
      existsSync(join(root, name, 'SKILL.md')),
    ),
  )
  .sort();

describe('executable-stories-mcp', () => {
  let dir: string;
  let client: Client;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'es-mcp-'));
    writeFileSync(
      join(dir, 'cart.json'),
      shard('src/cart.story.test.ts', [
        { scenario: 'adds an item', status: 'passed' },
        {
          scenario: 'rejects a negative quantity',
          status: 'failed',
          errorMessage: 'expected -1 to be rejected',
        },
      ]),
    );
    writeFileSync(
      join(dir, 'login.json'),
      shard('src/login.story.test.ts', [
        { scenario: 'signs in', status: 'passed' },
      ]),
    );
    client = await connect(dir);
  });

  afterAll(async () => {
    await client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('lists the read tools, and the run tools that change state', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'cancel_run',
      'find_spans',
      'get_concurrent_scenarios',
      'get_failing_scenarios',
      'get_feature_summary',
      'get_run',
      'get_scenario',
      'get_scenario_trace',
      'get_slowest',
      'list_scenarios',
      'run_scenarios',
    ]);

    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(
        !['run_scenarios', 'cancel_run'].includes(tool.name),
      );
    }
  });

  it('tells the agent where to start when it connects', () => {
    expect(client.getInstructions()).toContain('get_failing_scenarios');
  });

  it('returns each answer as structured content too', async () => {
    const result = await client.callTool({
      name: 'get_failing_scenarios',
      arguments: {},
    });

    expect(result.structuredContent).toEqual(JSON.parse(textOf(result)));
  });

  it('answers what is broken from the per-file reports', async () => {
    const body = JSON.parse(
      textOf(
        await client.callTool({ name: 'get_failing_scenarios', arguments: {} }),
      ),
    );

    expect(body.total).toBe(1);
    expect(body.scenarios[0]).toMatchObject({
      title: 'rejects a negative quantity',
      status: 'failed',
    });
    expect(body.run).toBeDefined();
  });

  it('filters scenarios by source file', async () => {
    const result = await client.callTool({
      name: 'list_scenarios',
      arguments: { sourceFiles: ['login'] },
    });

    expect(
      JSON.parse(textOf(result)).scenarios.map(
        (s: { title: string }) => s.title,
      ),
    ).toEqual(['signs in']);
  });

  it('gets one scenario by title and says so when none matches', async () => {
    const found = await client.callTool({
      name: 'get_scenario',
      arguments: { idOrTitle: 'signs in' },
    });

    expect(JSON.parse(textOf(found)).scenario.title).toBe('signs in');

    const missing = await client.callTool({
      name: 'get_scenario',
      arguments: { idOrTitle: 'nope' },
    });

    expect(missing.isError).toBe(true);
    expect(textOf(missing)).toContain('list_scenarios');
  });

  it('reads the reports again on every call, so a new run shows up without a restart', async () => {
    writeFileSync(
      join(dir, 'search.json'),
      shard('src/search.story.test.ts', [
        { scenario: 'finds a product', status: 'passed' },
      ]),
    );

    const summary = JSON.parse(
      textOf(
        await client.callTool({ name: 'get_feature_summary', arguments: {} }),
      ),
    );

    expect(summary.summary.total).toBe(4);
    rmSync(join(dir, 'search.json'));
  });

  it('tells the agent to run the tests when there are no reports', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'es-mcp-empty-'));
    const other = await connect(empty);

    const result = await other.callTool({
      name: 'get_failing_scenarios',
      arguments: {},
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('No per-file reports');
    await other.close();
    rmSync(empty, { recursive: true, force: true });
  });

  it('does not report an empty successful suite when every report is unreadable', async () => {
    const broken = mkdtempSync(join(tmpdir(), 'es-mcp-unreadable-'));
    writeFileSync(join(broken, 'cart.json'), '{');
    const other = await connect(broken);

    try {
      const result = await other.callTool({
        name: 'get_failing_scenarios',
        arguments: {},
      });

      expect(result.isError).toBe(true);
    } finally {
      await other.close();
      rmSync(broken, { recursive: true, force: true });
    }
  });

  it('names unreadable reports in a warning when the rest still answer', async () => {
    writeFileSync(join(dir, 'broken.json'), '{');

    try {
      const body = JSON.parse(
        textOf(
          await client.callTool({
            name: 'get_failing_scenarios',
            arguments: {},
          }),
        ),
      );

      expect(body.total).toBe(1);
      expect(body.warnings).toEqual([expect.stringContaining('broken.json')]);

      const one = JSON.parse(
        textOf(
          await client.callTool({
            name: 'get_scenario',
            arguments: { idOrTitle: 'signs in' },
          }),
        ),
      );

      expect(one.warnings).toEqual([expect.stringContaining('Partial result')]);
    } finally {
      rmSync(join(dir, 'broken.json'));
    }

    const clean = JSON.parse(
      textOf(
        await client.callTool({ name: 'get_failing_scenarios', arguments: {} }),
      ),
    );

    expect(clean).not.toHaveProperty('warnings');
  });

  it('names unreadable reports when a scenario cannot be found in a partial suite', async () => {
    writeFileSync(join(dir, 'broken.json'), '{');

    try {
      const result = await client.callTool({
        name: 'get_scenario',
        arguments: { idOrTitle: 'a scenario from the unreadable report' },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain('broken.json');
    } finally {
      rmSync(join(dir, 'broken.json'));
    }
  });

  it('publishes every skill in the repository, the showcase CLI included', async () => {
    const list = await client.request(
      { method: 'skills/list', params: {} } as never,
      z.looseObject({ skills: z.array(z.looseObject({ uri: z.string() })) }),
    );

    expect(list.skills.map((s) => s.uri).sort()).toEqual(
      expectedSkills.map((name) => `skill://${name}/SKILL.md`).sort(),
    );
    expect(expectedSkills).toEqual(
      expect.arrayContaining([
        'interactive-explainer',
        'vitest-story-api',
        'executable-stories-showcase',
      ]),
    );
  });

  it('serves a skill and its other files as skill:// resources', async () => {
    const read = await client.readResource({
      uri: 'skill://interactive-explainer/SKILL.md',
    });

    expect((read.contents[0] as { text: string }).text).toContain('story.html');

    const reference = await client.readResource({
      uri: 'skill://formatters-cli/REFERENCE.md',
    });

    expect(
      (reference.contents[0] as { text: string }).text.length,
    ).toBeGreaterThan(0);
  });
});

describe('readSkillFiles', () => {
  it('turns a metadata list into a string, as the Skills extension requires', () => {
    const md =
      '---\nname: x\ndescription: y\nmetadata:\n  library: lib\n  sources:\n    - "a.ts"\n    - "b.ts"\n---\n\n# X\n';

    expect(withStringMetadata(md)).toBe(
      '---\nname: x\ndescription: y\nmetadata:\n  library: lib\n  sources: a.ts, b.ts\n---\n\n# X\n',
    );
    const plain = '---\nname: x\ndescription: y\n---\nbody';
    expect(withStringMetadata(plain)).toBe(plain);
  });

  it('leaves out folders that are not skills', () => {
    const names = new Set(
      Object.keys(readSkillFiles()).map((path) => path.split('/')[0]),
    );

    expect(names.has('spec-shared')).toBe(false);
    expect(names.has('_artifacts')).toBe(false);
  });
});
