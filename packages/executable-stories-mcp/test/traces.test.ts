/**
 * The trace tools over a report whose scenarios recorded OpenTelemetry spans, as
 * autotel-vitest or a --otel-traces join leaves them.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import type { StoryReport } from 'executable-stories-core/types/story-report';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServerFactory } from '../src/index.js';
import { findSpans } from '../src/traces.js';

const span = (
  spanId: string,
  name: string,
  startTimeMs: number,
  durationMs: number,
  extra: Record<string, unknown> = {},
) => ({ spanId, name, startTimeMs, durationMs, status: 'ok', ...extra });

const testCase = (
  id: string,
  scenario: string,
  startedAtMs: number,
  durationMs: number,
  otelSpans: unknown[] = [],
  traceId?: string,
) => ({
  id,
  sourceFile: 'src/checkout.story.test.ts',
  sourceLine: 1,
  status: 'passed',
  durationMs,
  attachments: [],
  stepResults: [],
  titlePath: [],
  retry: 0,
  retries: 0,
  tags: [],
  story: {
    scenario,
    startedAtMs,
    steps: [
      {
        keyword: 'When',
        text: 'the customer checks out',
        durationMs: durationMs - 10,
      },
    ],
    otelSpans,
    ...(traceId ? { meta: { otel: { traceId, spanId: 'root' } } } : {}),
  },
  lastRunAtMs: 1000,
});

let dir: string;
let client: Client;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'es-traces-'));
  writeFileSync(
    join(dir, 'checkout.json'),
    JSON.stringify({
      projectRoot: '/repo',
      runId: 'r',
      startedAtMs: 1000,
      finishedAtMs: 2000,
      durationMs: 1000,
      testCases: [
        testCase(
          'c#0',
          'checks out a cart',
          1000,
          300,
          [
            span('root', 'POST /checkout', 1000, 200, { kind: 'server' }),
            span('db', 'SELECT carts', 1010, 40, {
              parentSpanId: 'root',
              attributes: { 'db.system': 'postgresql' },
            }),
            span('pay', 'charge card', 1060, 130, {
              parentSpanId: 'root',
              status: 'error',
              statusMessage: 'card declined',
              events: [
                {
                  name: 'exception',
                  attributes: {
                    'exception.type': 'PaymentError',
                    'exception.message': 'card declined',
                  },
                },
              ],
            }),
          ],
          '4bf92f3577b34da6a3ce929d0e0e4736',
        ),
        testCase('c#1', 'shows the receipt', 1100, 50),
        testCase('c#2', 'emails the receipt', 5000, 20),
      ],
    }),
  );
  const server = (
    await createServerFactory({ version: '0', reportsDir: dir, skillFiles: {} })
  )();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: 'traces', version: '0' });
  await client.connect(clientSide);
});

afterAll(async () => {
  await client.close();
  rmSync(dir, { recursive: true, force: true });
});

/* eslint-disable @typescript-eslint/no-explicit-any -- tool answers are deep JSON the assertions walk freely */
const call = async (
  name: string,
  args: Record<string, unknown>,
): Promise<any> =>
  (await client.callTool({ name, arguments: args })).structuredContent;
/* eslint-enable @typescript-eslint/no-explicit-any */

describe('trace tools', () => {
  it('matches the whole attribute value when it contains equals signs', () => {
    const report = {
      features: [
        {
          scenarios: [
            {
              id: 's',
              title: 'search',
              otelSpans: [
                span('a', 'GET /search', 1000, 1, {
                  attributes: {
                    'url.full': 'https://example.test/search?q=cart',
                  },
                }),
              ],
            },
          ],
        },
      ],
    } as unknown as StoryReport;
    expect(
      findSpans(report, {
        attribute: 'url.full=https://example.test/search?q=cart',
      }).total,
    ).toBe(1);
  });

  it('shows a scenario as a span tree with its critical path and trace id', async () => {
    const { trace } = await call('get_scenario_trace', {
      idOrTitle: 'checks out a cart',
    });
    expect(trace.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
    expect(trace.tree).toHaveLength(1);
    expect(trace.tree[0].children.map((c: { name: string }) => c.name)).toEqual(
      ['SELECT carts', 'charge card'],
    );
    expect(trace.tree[0].children[1].exceptions).toEqual([
      'PaymentError: card declined',
    ]);
    expect(trace.criticalPath.map((s: { name: string }) => s.name)).toEqual([
      'POST /checkout',
      'charge card',
    ]);
    // 300 ms scenario, 200 ms under spans.
    expect(trace.uncoveredMs).toBe(100);
    expect(trace.diagram).toContain('flowchart');
  });

  it('finds spans by attribute and by error', async () => {
    const db = await call('find_spans', { attribute: 'db.system=postgresql' });
    expect(db.spans.map((s: { name: string }) => s.name)).toEqual([
      'SELECT carts',
    ]);
    const errors = await call('find_spans', { errorsOnly: true });
    expect(errors.spans[0]).toMatchObject({
      name: 'charge card',
      statusMessage: 'card declined',
      scenario: { title: 'checks out a cart' },
    });
  });

  it('ranks the slowest scenarios and steps', async () => {
    const result = await call('get_slowest', { top: 2 });
    expect(result.scenarios[0]).toMatchObject({
      title: 'checks out a cart',
      spanCoveredMs: 200,
    });
    expect(result.steps[0].durationMs).toBe(290);
  });

  it('lists the scenarios that ran at the same time', async () => {
    const result = await call('get_concurrent_scenarios', {
      idOrTitle: 'checks out a cart',
    });
    expect(result.concurrent).toEqual([
      expect.objectContaining({ title: 'shows the receipt', overlapMs: 50 }),
    ]);
  });
});
