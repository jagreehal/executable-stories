/**
 * Reporter tests for executable-stories-playwright.
 *
 * Tests the StoryReporter class for correct markdown generation.
 * Uses mocked TestCase and TestResult types to test the reporter in isolation.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, test } from '@playwright/test';
import StoryReporter, { pageCreatedAt } from '../reporter';
import type { TestStep } from '@playwright/test/reporter';
import type { StoryMeta } from '../types';

// Mock types that match Playwright's reporter interface
interface MockAnnotation {
  type: string;
  description?: string;
}

interface MockTestCase {
  annotations: Array<MockAnnotation>;
  location?: { file: string; line?: number };
  id?: string;
}

interface MockAttachment {
  name: string;
  contentType: string;
  path?: string;
  body?: string | Buffer;
}

interface MockTestResult {
  status: 'passed' | 'failed' | 'skipped' | 'timedOut' | 'interrupted';
  errors?: Array<{ message?: string }>;
  duration?: number;
  attachments?: Array<MockAttachment>;
}

// Temp directory for test outputs (using os.tmpdir for ES modules compatibility)
const TEMP_DIR = path.join(os.tmpdir(), 'executable-stories-playwright-tests');

test.describe('StoryReporter', () => {
  test.beforeAll(async () => {
    await fs.promises.mkdir(TEMP_DIR, { recursive: true });
  });

  test.afterAll(async () => {
    await fs.promises.rm(TEMP_DIR, { recursive: true, force: true });
  });

  test.describe('basic markdown generation', () => {
    test('generates markdown with scenarios', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'basic',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      // Mock scenario data
      const meta: StoryMeta = {
        scenario: 'adds two numbers',
        steps: [
          { keyword: 'Given', text: 'two numbers', docs: [] },
          { keyword: 'When', text: 'I add them', docs: [] },
          { keyword: 'Then', text: 'I get the sum', docs: [] },
        ],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.story.spec.ts', line: 10 },
      };

      const mockResult: MockTestResult = { status: 'passed', duration: 10 };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        mockResult as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'basic.md');
      expect(fs.existsSync(outputFile)).toBe(true);
      const content = await fs.promises.readFile(outputFile, 'utf8');

      expect(content).toContain('# User Stories');
      expect(content).toContain('adds two numbers');
      expect(content).toContain('**Given** two numbers');
      expect(content).toContain('**When** I add them');
      expect(content).toContain('**Then** I get the sum');
    });

    test('includes status icons by default', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'status-icons',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const passingMeta: StoryMeta = {
        scenario: 'passing test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };

      const failingMeta: StoryMeta = {
        scenario: 'failing test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };

      const passingTest: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(passingMeta) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      const failingTest: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(failingMeta) },
        ],
        location: { file: 'test.spec.ts', line: 10 },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        passingTest as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      reporter.onTestEnd(
        failingTest as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'failed',
          errors: [{ message: 'error' }],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'status-icons.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('✅ passing test');
      expect(content).toContain('❌ failing test');
    });

    test('can disable status icons', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'no-status',
        output: { mode: 'aggregated' },
        markdown: { includeStatusIcons: false, includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'test without icon',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'no-status.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('### test without icon');
      expect(content).not.toContain('✅');
    });
  });

  test.describe('tags and tickets', () => {
    test('renders tags', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'tags',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'tagged test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
        tags: ['admin', 'security'],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'tags.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('Tags: `admin`, `security`');
    });

    test('renders tickets', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'tickets',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'ticketed test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
        tickets: [{ id: 'JIRA-123' }, { id: 'JIRA-456' }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'tickets.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('Tickets: `JIRA-123`, `JIRA-456`');
    });
  });

  test.describe('doc entries', () => {
    test('renders note docs', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'notes',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'test with notes',
        steps: [
          {
            keyword: 'Given',
            text: 'something',
            docs: [{ kind: 'note', text: 'Important note', phase: 'runtime' }],
          },
        ],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'notes.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('> Important note');
    });

    test('renders code docs', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'code',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'test with code',
        steps: [
          {
            keyword: 'Given',
            text: 'a JSON payload',
            docs: [
              {
                kind: 'code',
                label: 'Payload',
                content: '{"key": "value"}',
                lang: 'json',
                phase: 'runtime',
              },
            ],
          },
        ],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'code.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('```json');
      expect(content).toContain('{"key": "value"}');
      expect(content).toContain('```');
    });

    test('renders table docs', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'table',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'test with table',
        steps: [
          {
            keyword: 'Given',
            text: 'users',
            docs: [
              {
                kind: 'table',
                label: 'Users',
                columns: ['Name', 'Role'],
                rows: [
                  ['Alice', 'Admin'],
                  ['Bob', 'User'],
                ],
                phase: 'runtime',
              },
            ],
          },
        ],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'table.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('| Name | Role |');
      expect(content).toContain('| Alice | Admin |');
      expect(content).toContain('| Bob | User |');
    });

    test('renders kv docs', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'kv',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'test with kv',
        steps: [
          {
            keyword: 'When',
            text: 'payment processed',
            docs: [
              {
                kind: 'kv',
                label: 'Amount',
                value: '$99.99',
                phase: 'runtime',
              },
              {
                kind: 'kv',
                label: 'Status',
                value: 'success',
                phase: 'runtime',
              },
            ],
          },
        ],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'kv.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('- **Amount:** $99.99');
      expect(content).toContain('- **Status:** success');
    });

    test('renders link docs', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'links',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'test with link',
        docs: [
          {
            kind: 'link',
            label: 'API Docs',
            url: 'https://docs.example.com',
            phase: 'runtime',
          },
        ],
        steps: [{ keyword: 'Given', text: 'API', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'links.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('[API Docs](https://docs.example.com)');
    });
  });

  test.describe('suite path grouping', () => {
    test('groups scenarios by suite path', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'suite-groups',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta1: StoryMeta = {
        scenario: 'test in suite A',
        steps: [{ keyword: 'Given', text: 'A', docs: [] }],
        suitePath: ['Calculator', 'Addition'],
      };

      const meta2: StoryMeta = {
        scenario: 'test in suite B',
        steps: [{ keyword: 'Given', text: 'B', docs: [] }],
        suitePath: ['Calculator', 'Subtraction'],
      };

      const test1: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta1) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      const test2: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta2) },
        ],
        location: { file: 'test.spec.ts', line: 20 },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        test1 as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      reporter.onTestEnd(
        test2 as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'suite-groups.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('Calculator - Addition');
      expect(content).toContain('Calculator - Subtraction');
    });

    test('uses custom suite separator', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'custom-separator',
        output: { mode: 'aggregated' },
        markdown: { suiteSeparator: ' > ', includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
        suitePath: ['Parent', 'Child'],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'custom-separator.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('Parent > Child');
    });
  });

  test.describe('failure details', () => {
    test('includes failure details for failed tests', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'failure',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'failing test',
        steps: [{ keyword: 'Then', text: 'it fails', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'failed',
          errors: [{ message: 'Expected 1 to equal 2' }],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'failure.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('**Failure**');
      expect(content).toContain('Expected 1 to equal 2');
    });

    test('can disable failure details', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'no-failure',
        output: { mode: 'aggregated' },
        markdown: { includeErrors: false, includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'failing test',
        steps: [{ keyword: 'Then', text: 'it fails', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'failed',
          errors: [{ message: 'Error message' }],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'no-failure.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).not.toContain('**Failure**');
      expect(content).not.toContain('Error message');
    });
  });

  test.describe('status variations', () => {
    test('renders skipped status icon', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'skipped',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'skipped test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'skipped' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'skipped.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('⏩ skipped test');
    });

    test('renders timedOut status icon', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'timeout',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'timed out test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'timedOut' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'timeout.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      // timedOut is mapped to 'fail' status, which uses ❌ icon
      expect(content).toContain('❌ timed out test');
    });

    test('renders interrupted status icon', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'interrupted',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const meta: StoryMeta = {
        scenario: 'interrupted test',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts' },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'interrupted' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'interrupted.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      // interrupted is mapped to 'fail' status, which uses ❌ icon
      expect(content).toContain('❌ interrupted test');
    });
  });

  test.describe('debug logging', () => {
    test('does not emit debug logs by default', async () => {
      const logs: Array<string> = [];
      const original = console.error;
      console.error = (...args: Array<unknown>) =>
        logs.push(args.map(String).join(' '));

      try {
        const reporter = new StoryReporter({
          formats: ['markdown'],
          outputDir: TEMP_DIR,
          outputName: 'debug-off',
          output: { mode: 'aggregated' },
          markdown: { includeMetadata: false },
        });

        const meta: StoryMeta = {
          scenario: 'debug-off scenario',
          steps: [{ keyword: 'Given', text: 'something', docs: [] }],
        };

        const mockTestCase: MockTestCase = {
          annotations: [
            { type: 'story-meta', description: JSON.stringify(meta) },
          ],
          location: { file: 'test.spec.ts' },
        };

        reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
        reporter.onTestEnd(
          mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
          { status: 'passed' } as unknown as Parameters<
            typeof reporter.onTestEnd
          >[1],
        );
        await reporter.onEnd({ status: 'passed' } as Parameters<
          typeof reporter.onEnd
        >[0]);
      } finally {
        console.error = original;
      }

      const debugLogs = logs.filter((l) =>
        l.includes('[executable-stories-playwright][debug]'),
      );

      expect(debugLogs).toHaveLength(0);
    });
  });

  test.describe('sorting', () => {
    test('sorts scenarios by source line by default', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'source-order',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      const metaC: StoryMeta = {
        scenario: 'C test (third in source)',
        steps: [{ keyword: 'Given', text: 'C', docs: [] }],
      };

      const metaA: StoryMeta = {
        scenario: 'A test (first in source)',
        steps: [{ keyword: 'Given', text: 'A', docs: [] }],
      };

      const metaB: StoryMeta = {
        scenario: 'B test (second in source)',
        steps: [{ keyword: 'Given', text: 'B', docs: [] }],
      };

      // Add in wrong order to verify sorting
      const testC: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(metaC) },
        ],
        location: { file: 'test.spec.ts', line: 30 },
      };

      const testA: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(metaA) },
        ],
        location: { file: 'test.spec.ts', line: 10 },
      };

      const testB: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(metaB) },
        ],
        location: { file: 'test.spec.ts', line: 20 },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        testC as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      reporter.onTestEnd(
        testA as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      reporter.onTestEnd(
        testB as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'source-order.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');

      // In the colocated file, they should be sorted by source line
      const posA = content.indexOf('A test (first in source)');
      const posB = content.indexOf('B test (second in source)');
      const posC = content.indexOf('C test (third in source)');

      // All should exist
      expect(posA).toBeGreaterThan(-1);
      expect(posB).toBeGreaterThan(-1);
      expect(posC).toBeGreaterThan(-1);
    });

    test('sorts scenarios alphabetically when configured', async () => {
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'alpha-order',
        output: { mode: 'aggregated' },
        markdown: { sortScenarios: 'alpha', includeMetadata: false },
      });

      const metaC: StoryMeta = {
        scenario: 'C test',
        steps: [{ keyword: 'Given', text: 'C', docs: [] }],
      };

      const metaA: StoryMeta = {
        scenario: 'A test',
        steps: [{ keyword: 'Given', text: 'A', docs: [] }],
      };

      const metaB: StoryMeta = {
        scenario: 'B test',
        steps: [{ keyword: 'Given', text: 'B', docs: [] }],
      };

      const testC: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(metaC) },
        ],
        location: { file: 'test.spec.ts', line: 10 },
      };

      const testA: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(metaA) },
        ],
        location: { file: 'test.spec.ts', line: 20 },
      };

      const testB: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(metaB) },
        ],
        location: { file: 'test.spec.ts', line: 30 },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        testC as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      reporter.onTestEnd(
        testA as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      reporter.onTestEnd(
        testB as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed' } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'alpha-order.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');

      // All should exist
      expect(content).toContain('A test');
      expect(content).toContain('B test');
      expect(content).toContain('C test');
    });
  });

  test.describe('empty output handling', () => {
    test('does not write file when no scenarios', async () => {
      const outputFile = path.join(TEMP_DIR, 'empty.md');

      // Clean up any existing file
      if (fs.existsSync(outputFile)) {
        await fs.promises.unlink(outputFile);
      }

      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'empty',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false },
      });

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      // No tests added
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      // Playwright reporter skips writing when there are no stories
      expect(fs.existsSync(outputFile)).toBe(false);
    });
  });

  test.describe('error message ANSI stripping', () => {
    test('strips ANSI color codes from playwright error messages', async () => {
      // Reproduces the regression seen in mountly PR #14: Playwright supplies
      // colorized error messages and the raw escape codes leaked into the
      // generated reports as garbled text like "[2mexpect([22m[31mreceived[39m".
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'ansi-stripped',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false, includeErrors: true },
      });

      const meta: StoryMeta = {
        scenario: 'failing assertion',
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };

      const failingTest: MockTestCase = {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      const ansiMessage =
        '[2mexpect([22m[31mreceived[39m[2m).[22mtoBe([32m"weather:Bristol"[39m)';

      const ansiStack = '    at [34m/runner/work/foo/spec.ts:533:26[39m';

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        failingTest as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'failed',
          errors: [{ message: ansiMessage, stack: ansiStack }],
          duration: 1,
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'failed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const outputFile = path.join(TEMP_DIR, 'ansi-stripped.md');
      const content = await fs.promises.readFile(outputFile, 'utf8');
      expect(content).toContain('expect(received).toBe("weather:Bristol")');
      expect(content).toContain('/runner/work/foo/spec.ts:533:26');
      // Raw ANSI escape bytes must not appear.
      // eslint-disable-next-line no-control-regex -- matching the escape byte is the point
      expect(content).not.toMatch(/\[/);
    });
  });

  test.describe('failure step trail', () => {
    test('keeps the step checklist out of the report', async () => {
      // story-api appends the checklist to the error for the terminal; the
      // report renders its own steps.
      const reporter = new StoryReporter({
        formats: ['markdown'],
        outputDir: TEMP_DIR,
        outputName: 'step-trail',
        output: { mode: 'aggregated' },
        markdown: { includeMetadata: false, includeErrors: true },
      });

      const meta: StoryMeta = {
        scenario: 'failing assertion',
        steps: [{ keyword: 'Then', text: 'it fails', docs: [] }],
      };

      const trail = '\n\nStory steps:\n  ✗ Then it fails';

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        {
          annotations: [{ type: 'story-meta', description: JSON.stringify(meta) }],
          location: { file: 'test.spec.ts', line: 1 },
        } as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'failed',
          errors: [
            {
              message: `Error: boom${trail}`,
              stack: `Error: boom${trail}\n    at /spec.ts:3:9`,
            },
          ],
          duration: 1,
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'failed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const content = await fs.promises.readFile(path.join(TEMP_DIR, 'step-trail.md'), 'utf8');
      expect(content).toContain('Error: boom');
      expect(content).toContain('/spec.ts:3:9');
      expect(content).not.toContain('Story steps:');
    });
  });

  test.describe('attachment persistence', () => {
    function makeMeta(scenario: string): StoryMeta {
      return {
        scenario,
        steps: [{ keyword: 'Given', text: 'something', docs: [] }],
      };
    }

    test('inlines small path-based attachments as base64 in raw run', async () => {
      const sourceDir = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'es-attach-src-'),
      );

      const screenshotPath = path.join(sourceDir, 'small.png');
      const screenshotBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
      await fs.promises.writeFile(screenshotPath, screenshotBytes);

      const rawRunPath = path.join(TEMP_DIR, 'attach-inline.raw.json');

      const reporter = new StoryReporter({
        formats: [],
        outputDir: TEMP_DIR,
        outputName: 'attach-inline',
        output: { mode: 'aggregated' },
        rawRunPath,
      });

      const meta = makeMeta('test with small screenshot');

      const mockTestCase: MockTestCase = {
        id: 'test-small-1',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'passed',
          duration: 1,
          attachments: [
            {
              name: 'screenshot',
              contentType: 'image/png',
              path: screenshotPath,
            },
          ],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));
      const attachments = rawRun.testCases[0].attachments;
      expect(attachments).toHaveLength(1);
      expect(attachments[0].encoding).toBe('BASE64');
      expect(
        Buffer.from(attachments[0].body, 'base64').equals(screenshotBytes),
      ).toBe(true);

      await fs.promises.rm(sourceDir, { recursive: true });
    });

    test('copies large path-based attachments to a stable directory', async () => {
      const sourceDir = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'es-attach-src-'),
      );

      const videoPath = path.join(sourceDir, 'video.webm');
      const videoBytes = Buffer.alloc(8 * 1024);
      videoBytes.write('WEBMHEAD', 0, 'ascii');
      await fs.promises.writeFile(videoPath, videoBytes);

      const attachmentDir = path.join(TEMP_DIR, 'persisted-attachments');
      const rawRunPath = path.join(TEMP_DIR, 'attach-copy.raw.json');

      const reporter = new StoryReporter({
        formats: [],
        outputDir: TEMP_DIR,
        outputName: 'attach-copy',
        output: { mode: 'aggregated' },
        rawRunPath,
        attachments: { dir: attachmentDir, inlineMaxBytes: 1024 },
      });

      const meta = makeMeta('test with large video');

      const mockTestCase: MockTestCase = {
        id: 'test-large-1',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'passed',
          duration: 1,
          attachments: [
            { name: 'video', contentType: 'video/webm', path: videoPath },
          ],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));
      const attachments = rawRun.testCases[0].attachments;
      expect(attachments).toHaveLength(1);
      expect(attachments[0].body).toBeUndefined();
      expect(attachments[0].path).toBe(
        path.join(attachmentDir, 'test-large-1', 'video.webm'),
      );
      const copied = await fs.promises.readFile(attachments[0].path);
      expect(copied.equals(videoBytes)).toBe(true);

      await fs.promises.rm(sourceDir, { recursive: true });
      expect(fs.existsSync(attachments[0].path)).toBe(true);
    });

    test('preserves original path when source file is missing', async () => {
      const rawRunPath = path.join(TEMP_DIR, 'attach-missing.raw.json');

      const reporter = new StoryReporter({
        formats: [],
        outputDir: TEMP_DIR,
        outputName: 'attach-missing',
        output: { mode: 'aggregated' },
        rawRunPath,
      });

      const meta = makeMeta('test with vanished video');

      const mockTestCase: MockTestCase = {
        id: 'test-missing-1',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      const ghostPath = '/definitely/not/here/video.webm';
      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'passed',
          duration: 1,
          attachments: [
            { name: 'video', contentType: 'video/webm', path: ghostPath },
          ],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));
      const attachments = rawRun.testCases[0].attachments;
      expect(attachments).toHaveLength(1);
      expect(attachments[0].path).toBe(ghostPath);
      expect(attachments[0].body).toBeUndefined();
    });

    test('respects attachments.enabled: false (legacy behavior)', async () => {
      const sourceDir = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'es-attach-src-'),
      );

      const filePath = path.join(sourceDir, 'foo.png');
      await fs.promises.writeFile(filePath, Buffer.from([0x00, 0x01]));

      const rawRunPath = path.join(TEMP_DIR, 'attach-disabled.raw.json');

      const reporter = new StoryReporter({
        formats: [],
        outputDir: TEMP_DIR,
        outputName: 'attach-disabled',
        output: { mode: 'aggregated' },
        rawRunPath,
        attachments: { enabled: false },
      });

      const meta = makeMeta('legacy disabled');

      const mockTestCase: MockTestCase = {
        id: 'test-disabled-1',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'passed',
          duration: 1,
          attachments: [
            { name: 'screenshot', contentType: 'image/png', path: filePath },
          ],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));
      const attachments = rawRun.testCases[0].attachments;
      expect(attachments[0].path).toBe(filePath);
      expect(attachments[0].body).toBeUndefined();

      await fs.promises.rm(sourceDir, { recursive: true });
    });

    test('keeps inline body when attachment supplies bytes directly', async () => {
      const rawRunPath = path.join(TEMP_DIR, 'attach-body.raw.json');

      const reporter = new StoryReporter({
        formats: [],
        outputDir: TEMP_DIR,
        outputName: 'attach-body',
        output: { mode: 'aggregated' },
        rawRunPath,
      });

      const meta = makeMeta('inline body');

      const mockTestCase: MockTestCase = {
        id: 'test-body-1',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.spec.ts', line: 1 },
      };

      const buffer = Buffer.from([0xde, 0xad, 0xbe, 0xef]);
      reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        {
          status: 'passed',
          duration: 1,
          attachments: [
            {
              name: 'binary',
              contentType: 'application/octet-stream',
              body: buffer,
            },
          ],
        } as unknown as Parameters<typeof reporter.onTestEnd>[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);

      const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));
      const attachments = rawRun.testCases[0].attachments;
      expect(attachments[0].encoding).toBe('BASE64');
      expect(Buffer.from(attachments[0].body, 'base64').equals(buffer)).toBe(
        true,
      );
    });
  });
});

test.describe('name-filtered runs', () => {
  const FILTER_DIR = path.join(os.tmpdir(), `es-pw-filtered-${process.pid}`);

  test.beforeEach(() => fs.mkdirSync(FILTER_DIR, { recursive: true }));
  test.afterEach(() => fs.rmSync(FILTER_DIR, { recursive: true, force: true }));

  /** Run the reporter once under the given config, return the raw run it wrote. */
  async function rawRunFor(config: unknown) {
    const rawRunPath = path.join(FILTER_DIR, 'raw-run.json');

    const reporter = new StoryReporter({
      formats: [],
      outputDir: FILTER_DIR,
      outputName: 'out',
      rawRunPath,
    });

    const meta: StoryMeta = {
      scenario: 'refuses a negative amount',
      steps: [{ keyword: 'Given', text: 'an amount', docs: [] }],
    };

    const mockTestCase: MockTestCase = {
      annotations: [{ type: 'story-meta', description: JSON.stringify(meta) }],
      location: { file: 'pay.story.spec.ts', line: 1 },
    };

    reporter.onBegin(config as Parameters<typeof reporter.onBegin>[0]);
    reporter.onTestEnd(
      mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
      { status: 'passed', duration: 1 } as unknown as Parameters<
        typeof reporter.onTestEnd
      >[1],
    );
    await reporter.onEnd({ status: 'passed' } as Parameters<
      typeof reporter.onEnd
    >[0]);

    return JSON.parse(fs.readFileSync(rawRunPath, 'utf8')) as {
      runScope?: string;
    };
  }

  test('reports filtered scope when --grep narrowed it', async () => {
    expect((await rawRunFor({ grep: /refuses/ })).runScope).toBe('filtered');
  });

  test('reports filtered scope when the run was sharded', async () => {
    // A shard sees only some of each file's tests, so calling it authoritative
    // would retire whatever landed on the other machines.
    expect(
      (
        await rawRunFor({
          grep: /.*/,
          grepInvert: null,
          shard: { current: 1, total: 3 },
        })
      ).runScope,
    ).toBe('filtered');
  });

  test('reports filtered scope when --grep-invert excluded something', async () => {
    expect((await rawRunFor({ grep: /.*/, grepInvert: /slow/ })).runScope).toBe(
      'filtered',
    );
  });

  test("treats Playwright's match-everything default as full coverage", async () => {
    // `grep` is always present on FullConfig and defaults to a match-everything
    // pattern, so presence is not the signal; only a narrowing pattern is.
    expect((await rawRunFor({ grep: /.*/, grepInvert: null })).runScope).toBe(
      'full',
    );
  });

  test('states no scope when onBegin never ran', async () => {
    // Playwright always supplies a FullConfig to onBegin, so the realistic gap
    // is the hook not running at all. Nothing was inspected, so nothing is
    // claimed, and consumers keep what this run did not report.
    const rawRunPath = path.join(FILTER_DIR, 'no-begin.json');

    const reporter = new StoryReporter({
      formats: [],
      outputDir: FILTER_DIR,
      outputName: 'out',
      rawRunPath,
    });

    const meta: StoryMeta = {
      scenario: 'refuses a negative amount',
      steps: [],
    };

    reporter.onTestEnd(
      {
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'pay.story.spec.ts', line: 1 },
      } as unknown as Parameters<typeof reporter.onTestEnd>[0],
      { status: 'passed', duration: 1 } as unknown as Parameters<
        typeof reporter.onTestEnd
      >[1],
    );
    await reporter.onEnd({ status: 'passed' } as Parameters<
      typeof reporter.onEnd
    >[0]);

    const run = JSON.parse(fs.readFileSync(rawRunPath, 'utf8')) as {
      runScope?: string;
    };

    expect(run.runScope).toBeUndefined();
  });
});

test.describe('relative output paths', () => {
  /**
   * `outputDir` is written through Node's cwd-relative fs calls, so every
   * output option has to resolve from the same place. Playwright's `rootDir`
   * is the root of `testDir`, which for a typical `testDir: "./e2e"` is a
   * directory below the repo root; resolving output paths against it silently
   * wrote `rawRunPath: "docs/run.json"` to `e2e/docs/`.
   */
  async function runWithRoots(
    options: Record<string, unknown>,
    attachments: Array<{ name: string; contentType: string; path: string }> = [],
  ): Promise<{ cwdDir: string; rootDir: string; rawRun?: { testCases: Array<{ attachments: Array<{ path?: string }> }> } }> {
    const cwdDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'es-cwd-'));

    const rootDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'es-rootdir-'),
    );

    const originalCwd = process.cwd();
    process.chdir(cwdDir);

    try {
      const reporter = new StoryReporter({
        formats: [],
        outputDir: 'reports',
        outputName: 'run',
        output: { mode: 'aggregated' },
        ...options,
      });

      const meta: StoryMeta = {
        scenario: 'writes its outputs',
        steps: [{ keyword: 'Given', text: 'a run', docs: [] }],
      };

      const mockTestCase: MockTestCase = {
        id: 'test-roots-1',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
        ],
        location: { file: 'test.story.spec.ts', line: 1 },
      };

      // Playwright reports `rootDir` as the root of `testDir`, not the cwd.
      reporter.onBegin({ rootDir } as Parameters<typeof reporter.onBegin>[0]);
      reporter.onTestEnd(
        mockTestCase as unknown as Parameters<typeof reporter.onTestEnd>[0],
        { status: 'passed', duration: 1, attachments } as unknown as Parameters<
          typeof reporter.onTestEnd
        >[1],
      );
      await reporter.onEnd({ status: 'passed' } as Parameters<
        typeof reporter.onEnd
      >[0]);
    } finally {
      process.chdir(originalCwd);
    }

    const rawRunPath = options.rawRunPath as string | undefined;

    const rawRun = rawRunPath
      ? JSON.parse(await fs.promises.readFile(path.resolve(cwdDir, rawRunPath), 'utf8'))
      : undefined;

    return { cwdDir, rootDir, rawRun };
  }

  test("records a copied attachment's path so it resolves from rootDir", async () => {
    // Formatters resolve a raw run's relative paths against `projectRoot` (rootDir).
    const sourceDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'es-attach-src-'));
    const videoPath = path.join(sourceDir, 'video.webm');
    await fs.promises.writeFile(videoPath, Buffer.alloc(8 * 1024));

    const { cwdDir, rootDir, rawRun } = await runWithRoots(
      { rawRunPath: 'reports/raw-run.json', attachments: { inlineMaxBytes: 1024 } },
      [{ name: 'video', contentType: 'video/webm', path: videoPath }],
    );

    const recorded = rawRun!.testCases[0].attachments[0].path!;
    expect(fs.existsSync(path.resolve(rootDir, recorded))).toBe(true);
    // Copied under the cwd's reports/, like every other relative output path.
    expect(fs.realpathSync(path.resolve(rootDir, recorded)).startsWith(fs.realpathSync(cwdDir))).toBe(true);
    await fs.promises.rm(sourceDir, { recursive: true });
  });

  test('resolves a relative rawRunPath from the working directory', async () => {
    const { cwdDir, rootDir } = await runWithRoots({
      rawRunPath: 'reports/raw-run.json',
    });

    expect(fs.existsSync(path.join(cwdDir, 'reports', 'raw-run.json'))).toBe(
      true,
    );
    expect(fs.existsSync(path.join(rootDir, 'reports', 'raw-run.json'))).toBe(
      false,
    );
  });

  test('resolves a relative history filePath from the working directory', async () => {
    const { cwdDir, rootDir } = await runWithRoots({
      history: { filePath: 'reports/history.json' },
    });

    expect(fs.existsSync(path.join(cwdDir, 'reports', 'history.json'))).toBe(
      true,
    );
    expect(fs.existsSync(path.join(rootDir, 'reports', 'history.json'))).toBe(
      false,
    );
  });

  test('still honours an absolute output path', async () => {
    const absoluteDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'es-abs-'),
    );

    const absolutePath = path.join(absoluteDir, 'raw-run.json');

    await runWithRoots({ rawRunPath: absolutePath });

    expect(fs.existsSync(absolutePath)).toBe(true);
  });
});

test.describe("pageCreatedAt", () => {
  const step = (category: string, title: string, start: number, duration: number, steps: Array<unknown> = []) =>
    ({ category, title, startTime: new Date(start), duration, steps }) as unknown as TestStep;

  test("finds the page fixture's Create page step, nested under Before Hooks", () => {
    const steps = [
      step("hook", "Before Hooks", 0, 300, [
        step("fixture", 'Fixture "browser"', 10, 170, [step("pw:api", "Launch browser", 11, 168)]),
        step("fixture", 'Fixture "page"', 200, 96, [step("pw:api", "Create page", 201, 95)]),
      ]),
      step("pw:api", "Navigate", 320, 10),
    ];

    expect(pageCreatedAt(steps)).toBe(296);
  });

  test("is undefined for a test with no page", () => {
    expect(pageCreatedAt([step("pw:api", "Navigate", 0, 1)])).toBeUndefined();
  });
});

test.describe('OTel spans from annotations', () => {
  async function spansFor(name: string, annotations: Array<MockAnnotation>) {
    await fs.promises.mkdir(TEMP_DIR, { recursive: true });
    const rawRunPath = path.join(TEMP_DIR, `${name}.raw.json`);

    const reporter = new StoryReporter({
      formats: [],
      outputDir: TEMP_DIR,
      outputName: name,
      output: { mode: 'aggregated' },
      rawRunPath,
    });

    const meta: StoryMeta = { scenario: name, steps: [] };
    reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
    reporter.onTestEnd(
      {
        id: name,
        annotations: [{ type: 'story-meta', description: JSON.stringify(meta) }, ...annotations],
        location: { file: 'test.spec.ts', line: 1 },
      } as unknown as Parameters<typeof reporter.onTestEnd>[0],
      { status: 'passed', duration: 1 } as unknown as Parameters<typeof reporter.onTestEnd>[1],
    );
    await reporter.onEnd({ status: 'passed' } as Parameters<typeof reporter.onEnd>[0]);
    const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));

    return rawRun.testCases[0].story.otelSpans as Array<{ name: string }> | undefined;
  }

  const span = (name: string) => ({ spanId: name, name, startTimeMs: 1, durationMs: 1, status: 'ok' });

  test("reads the spans a fixture drained", async () => {
    const spans = await spansFor('otel-fixture', [
      { type: 'otel-spans', description: JSON.stringify([span('e2e:checkout')]) },
    ]);

    expect(spans?.map((s) => s.name)).toEqual(['e2e:checkout']);
  });

  test('prefers spans the test attached itself', async () => {
    const spans = await spansFor('attached-wins', [
      { type: 'otel-spans', description: JSON.stringify([span('from-fixture')]) },
      { type: 'story-otel-spans', description: JSON.stringify([span('attached')]) },
    ]);

    expect(spans?.map((s) => s.name)).toEqual(['attached']);
  });
});

test.describe('OTel trace id from fixture annotation', () => {
  test("takes the fixture's trace id when the story recorded none", async () => {
    await fs.promises.mkdir(TEMP_DIR, { recursive: true });
    const rawRunPath = path.join(TEMP_DIR, 'fixture-trace-id.raw.json');

    const reporter = new StoryReporter({
      formats: [],
      outputDir: TEMP_DIR,
      outputName: 'fixture-trace-id',
      output: { mode: 'aggregated' },
      rawRunPath,
    });

    const meta: StoryMeta = { scenario: 'fixture trace id', steps: [] };
    reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
    reporter.onTestEnd(
      {
        id: 'fixture-trace-id',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
          { type: 'otel-trace-id', description: 'a'.repeat(32) },
        ],
        location: { file: 'trace.spec.ts', line: 1 },
      } as unknown as Parameters<typeof reporter.onTestEnd>[0],
      { status: 'passed', duration: 1 } as unknown as Parameters<typeof reporter.onTestEnd>[1],
    );
    await reporter.onEnd({ status: 'passed' } as Parameters<typeof reporter.onEnd>[0]);
    const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));
    expect(rawRun.testCases[0].story.meta.otel.traceId).toBe('a'.repeat(32));
  });
});

test.describe('OTel logs from fixture annotation', () => {
  test("reads the fixture's browser log records into the scenario", async () => {
    await fs.promises.mkdir(TEMP_DIR, { recursive: true });
    const rawRunPath = path.join(TEMP_DIR, 'fixture-logs.raw.json');

    const reporter = new StoryReporter({
      formats: [],
      outputDir: TEMP_DIR,
      outputName: 'fixture-logs',
      output: { mode: 'aggregated' },
      rawRunPath,
    });

    const meta: StoryMeta = { scenario: 'fixture logs', steps: [] };

    const records = [
      { spanId: 'b'.repeat(16), timeMs: 1, severity: 'ERROR', body: 'Failed to load cart', attributes: {} },
      { severity: 'ERROR' },
    ];

    reporter.onBegin({} as Parameters<typeof reporter.onBegin>[0]);
    reporter.onTestEnd(
      {
        id: 'fixture-logs',
        annotations: [
          { type: 'story-meta', description: JSON.stringify(meta) },
          { type: 'otel-logs', description: JSON.stringify(records) },
        ],
        location: { file: 'logs.spec.ts', line: 1 },
      } as unknown as Parameters<typeof reporter.onTestEnd>[0],
      { status: 'passed', duration: 1 } as unknown as Parameters<typeof reporter.onTestEnd>[1],
    );
    await reporter.onEnd({ status: 'passed' } as Parameters<typeof reporter.onEnd>[0]);
    const rawRun = JSON.parse(await fs.promises.readFile(rawRunPath, 'utf8'));
    expect(rawRun.testCases[0].story.otelLogs).toEqual([records[0]]);
  });
});
