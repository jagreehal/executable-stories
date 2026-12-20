import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { story } from 'executable-stories-playwright';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// The package's bin, beside its entry point.
const cli = join(
  dirname(require.resolve('executable-stories-formatters')),
  'cli.js',
);

/**
 * The diagram scenarios from apps/vitest-example/src/step-through-diagrams.story.test.ts,
 * formatted by the real CLI. Refresh the fixture from that app's raw run when they change.
 */
function reportHtml(): string {
  const out = mkdtempSync(join(tmpdir(), 'es-diagrams-'));

  execFileSync(
    process.execPath,
    [
      cli,
      'format',
      join(here, 'fixtures/diagrams.raw-run.json'),
      '--format',
      'html',
      '--output-dir',
      out,
      '--output-name',
      'report',
    ],
    { stdio: 'pipe' },
  );

  return readFileSync(join(out, 'report.html'), 'utf8');
}

const CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
};

/**
 * Serves the players the report asks jsDelivr for from this app's node_modules,
 * at the versions it pins, so the test runs offline and sees what ships.
 */
async function servePlayersLocally(page: Page): Promise<void> {
  await page.route('https://cdn.jsdelivr.net/npm/**', async (route) => {
    const match = /\/npm\/((?:@[^/]+\/)?[^@/]+)@([^/]+)\/(.+)$/.exec(
      new URL(route.request().url()).pathname,
    );

    if (match === null) {
      return route.abort();
    }

    const [, name = '', version = '', path = ''] = match;
    // pnpm links each devDependency here; their exports maps do not expose every file.
    const root = join(here, '../node_modules', name);
    const { version: installed } = JSON.parse(
      readFileSync(join(root, 'package.json'), 'utf8'),
    ) as { version: string };

    // A report that pins a version this app does not have would test the wrong player.
    if (version !== installed) {
      throw new Error(
        `The report asks for ${name}@${version}; formatters-e2e has ${installed}. Bump its devDependency.`,
      );
    }

    const file = join(root, path);
    const type =
      CONTENT_TYPES[file.slice(file.lastIndexOf('.'))] ??
      'application/octet-stream';

    return route.fulfill({
      body: readFileSync(file),
      contentType: type,
      headers: { 'access-control-allow-origin': '*' },
    });
  });
}

async function openReport(page: Page): Promise<void> {
  const html = reportHtml();

  await page.route('https://report.test/', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.goto('https://report.test/');
}

test.describe('Diagram players in the HTML report', () => {
  test('A statechart shows alone, and with a player it steps through its walkthrough', async ({
    page,
  }, testInfo) => {
    story.init(testInfo);
    await servePlayersLocally(page);

    story.given('a report with a plain statechart and one with player: true');
    await openReport(page);

    story.then('the plain one is a picture with its definition one click away');
    await expect(
      page.getByRole('img', { name: 'Order lifecycle' }).first(),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Definition', { exact: true }).first()).toBeVisible();

    story.and("a live XState machine's config, written in shorthand, draws too");
    // It loads once a reader scrolls to it.
    await page.getByRole('figure', { name: 'Door' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('img', { name: 'Door' }).first()).toBeVisible({ timeout: 30_000 });

    story.when('the reader scrolls to the live one and steps through it');
    await page.getByRole('figure', { name: 'A declined card, step by step' }).first().scrollIntoViewIfNeeded();
    const walkthrough = page.getByRole('group', { name: 'Walkthrough' });
    const next = walkthrough.getByRole('button', { name: 'Next step' });
    await next.click();
    await next.click();

    story.then(
      'each step shows its event and note, and the canvas buttons stay hidden',
    );
    await expect(walkthrough).toContainText('2/4');
    await expect(walkthrough).toContainText(
      'The bank refuses, so the cart comes back.',
    );
    await expect(
      page.getByRole('button', { name: 'Fit to screen' }),
    ).toBeHidden();
  });

  test('A Mermaid diagram with a player narrates each step and follows the theme', async ({
    page,
  }, testInfo) => {
    story.init(testInfo);
    await servePlayersLocally(page);

    story.given('a report with a narrated Mermaid flowchart');
    await openReport(page);

    story.when('the reader presses Next');
    const player = page.locator('ondine-player');
    await player.locator('[data-action=next]').click({ timeout: 30_000 });

    story.then('the first narration line shows');
    await expect(player).toContainText("First we check the caller's token.");

    story.when('the reader switches the report to dark');
    await page
      .getByRole('radio', { name: /dark/i })
      .or(page.getByRole('button', { name: /dark/i }))
      .first()
      .click();

    story.then('the player turns dark too');
    await expect(player).toHaveAttribute('theme', 'dark');
  });

  test('Offline, every diagram keeps its source', async ({
    page,
  }, testInfo) => {
    story.init(testInfo);
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());

    story.given('a report whose diagram libraries cannot load');
    await openReport(page);

    story.then(
      'the machine shows as JSON and the flowchart as its Mermaid source',
    );
    await expect(page.getByText('"initial": "cart"').first()).toBeVisible();
    await expect(page.locator('pre[data-mermaid]')).toContainText(
      '%% narrate Validate',
    );
    await expect(page.getByRole('list', { name: 'Walkthrough' })).toContainText(
      'PAID: The order is confirmed.',
    );
  });
});
