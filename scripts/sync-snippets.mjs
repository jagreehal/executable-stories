#!/usr/bin/env node
/**
 * Fills each `<!-- snippet: name -->` ... `<!-- endSnippet -->` block in a tracked
 * Markdown file with the code between `// begin-snippet: name` and `// end-snippet`
 * in a tracked source file, so docs and skills show code that a test runs. Prettier
 * leaves the filled code alone, so it stays as the source file has it.
 *
 *   node scripts/sync-snippets.mjs          rewrite the Markdown
 *   node scripts/sync-snippets.mjs --check  exit 1 when a block is out of date
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import process from 'node:process';

const check = process.argv.includes('--check');

const tracked = (pattern, ...paths) =>
  execFileSync('git', ['grep', '-l', '-F', pattern, '--', ...paths], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean);

const tryTracked = (...args) => {
  try {
    return tracked(...args);
  } catch {
    return []; // git grep exits 1 when nothing matches.
  }
};

const LANG = { '.ts': 'ts', '.tsx': 'tsx', '.js': 'js', '.mjs': 'js' };

/** Removes the indentation every non-empty line shares. */
function dedent(lines) {
  const indent = Math.min(
    ...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length),
  );

  return lines.map((l) => l.slice(indent)).join('\n');
}

const snippets = new Map();

for (const file of tryTracked(
  'begin-snippet:',
  '*.ts',
  '*.tsx',
  '*.js',
  '*.mjs',
)) {
  if (file === 'scripts/sync-snippets.mjs') {
    continue;
  }

  const lines = readFileSync(file, 'utf8').split('\n');

  for (let i = 0; i < lines.length; i++) {
    const begin = /\/\/ begin-snippet: (\S+)/.exec(lines[i]);

    if (!begin) {
      continue;
    }

    const end = lines.findIndex((l, j) => j > i && /\/\/ end-snippet/.test(l));

    if (end === -1) {
      throw new Error(
        `${file}:${i + 1}: snippet ${begin[1]} has no end-snippet`,
      );
    }

    if (snippets.has(begin[1])) {
      throw new Error(`Two snippets named ${begin[1]}`);
    }

    snippets.set(begin[1], {
      lang: LANG[extname(file)],
      code: dedent(lines.slice(i + 1, end)),
    });
  }
}

const BLOCK = /(<!-- snippet: (\S+) -->\n)[\s\S]*?(<!-- endSnippet -->)/g;
const stale = [];

for (const file of tryTracked('<!-- snippet:', '*.md')) {
  const before = readFileSync(file, 'utf8');

  const after = before.replace(BLOCK, (_, open, name, close) => {
    const snippet = snippets.get(name);

    if (!snippet) {
      throw new Error(`${file}: no snippet named ${name}`);
    }

    return `${open}<!-- prettier-ignore-start -->\n\`\`\`${snippet.lang}\n${snippet.code}\n\`\`\`\n<!-- prettier-ignore-end -->\n${close}`;
  });

  if (after === before) {
    continue;
  }

  stale.push(file);

  if (!check) {
    writeFileSync(file, after);
  }
}

if (check && stale.length) {
  process.stderr.write(
    `Snippets out of date in: ${stale.join(', ')}. Run node scripts/sync-snippets.mjs.\n`,
  );
  process.exit(1);
}

process.stdout.write(
  `sync-snippets: ${snippets.size} snippets, ${stale.length} file(s) ${check ? 'out of date' : 'updated'}\n`,
);
