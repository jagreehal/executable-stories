import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { story } from 'executable-stories-vitest';
import { renderTemplate, type TemplateName } from '../src/templates';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL_PATH = join(HERE, '../../../skills/executable-stories-init/SKILL.md');

function extractBlock(md: string, anchor: string): string {
  const idx = md.indexOf(anchor);

  if (idx === -1) {
    throw new Error(`anchor not found in SKILL.md: ${JSON.stringify(anchor)}`);
  }

  const fenceStart = md.indexOf('```', idx);

  if (fenceStart === -1) {
    throw new Error(`no code fence after anchor: ${anchor}`);
  }

  const langEnd = md.indexOf('\n', fenceStart);
  const fenceEnd = md.indexOf('```', langEnd);

  if (fenceEnd === -1) {
    throw new Error(`unterminated code block after anchor: ${anchor}`);
  }

  return md.slice(langEnd + 1, fenceEnd).trim();
}

// Anchors are substrings of headings/prose that immediately precede each
// canonical code block in SKILL.md. Update both the anchor and SKILL.md if
// the file's prose changes.
const PAIRS: Array<{ anchor: string; tmpl: TemplateName }> = [
  { anchor: 'Write `vitest.config.ts`', tmpl: 'vitest-config.ts' },
  { anchor: 'Drop `src/example.story.test.ts`', tmpl: 'vitest-sample.story.test.ts' },
  { anchor: 'Write `playwright.config.ts`', tmpl: 'playwright-config.ts' },
  { anchor: 'Drop `tests/example.story.spec.ts`', tmpl: 'playwright-sample.story.spec.ts' },
];

describe('SKILL.md ↔ template parity', () => {
  for (const { anchor, tmpl } of PAIRS) {
    it(`SKILL.md "${anchor}" matches template ${tmpl}`, async ({ task }) => {
      story.init(task);

      story.given('the SKILL.md and the corresponding template');
      const md = await readFile(SKILL_PATH, 'utf8');

      story.when('we extract the code block following the anchor and render the template');
      const fromSkill = extractBlock(md, anchor);
      const fromTemplate = (await renderTemplate(tmpl)).trim();

      story.then('they are identical (template is canonical)');
      expect(fromSkill).toBe(fromTemplate);
    });
  }
});

/**
 * Every adapter skill states the version it documents in its frontmatter, and an
 * agent reads that field to decide whether the guidance still applies. Nothing
 * updated it when a package was released, so the whole set drifted a minor behind
 * at once — silently, because a stale number looks exactly like a current one.
 */
const SKILLS_DIR = join(HERE, '../../../skills');
const PACKAGES_DIR = join(HERE, '../../../packages');


/**
 * Where each language keeps the number it actually publishes. The JS packages
 * answer from package.json; the rest each have their own manifest, and reading
 * one line out of it beats leaving five skills unchecked.
 *
 * Go is absent on purpose: a Go module's version is a git tag, so there is no
 * file to disagree with.
 */
const VERSION_SOURCES: Array<{ file: string; pattern: RegExp }> = [
  { file: 'package.json', pattern: /"version"\s*:\s*"([^"]+)"/ },
  { file: 'pyproject.toml', pattern: /^version\s*=\s*"([^"]+)"/m },
  { file: 'Cargo.toml', pattern: /^version\s*=\s*"([^"]+)"/m },
  { file: 'executable_stories.gemspec', pattern: /spec\.version\s*=\s*"([^"]+)"/ },
  { file: 'build.gradle.kts', pattern: /^version\s*=\s*"([^"]+)"/m },
  { file: 'story/package.blood', pattern: /^\s*version:\s*"([^"]+)"/m },
  { file: 'MODULE.bazel', pattern: /^\s*version\s*=\s*"([^"]+)"/m },
];

async function publishedVersion(library: string): Promise<string | undefined> {
  // A skill names the published artifact, which for .NET is the NuGet id rather
  // than the directory holding it.
  const dir = library.startsWith('ExecutableStories.')
    ? join(PACKAGES_DIR, `executable-stories-${library.split('.')[1]!.toLowerCase()}`)
    : join(PACKAGES_DIR, library);

  for (const { file, pattern } of VERSION_SOURCES) {
    const manifest = join(dir, file);

    if (!existsSync(manifest)) {
      continue;
    }

    const match = pattern.exec(await readFile(manifest, 'utf8'));

    if (match?.[1]) {
      return match[1];
    }
  }

  const csproj = join(dir, library, `${library}.csproj`);

  if (existsSync(csproj)) {
    return /<Version>([^<]+)<\/Version>/.exec(await readFile(csproj, 'utf8'))?.[1];
  }

  return undefined;
}

type SkillVersion = { skill: string; library: string; declared: string; actual: string };

async function declaredSkillVersions(): Promise<Array<SkillVersion>> {
  const entries = await readdir(SKILLS_DIR, { withFileTypes: true });
  const found: Array<SkillVersion> = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    let md: string;

    try {
      md = await readFile(join(SKILLS_DIR, entry.name, 'SKILL.md'), 'utf8');
    } catch {
      continue;
    }

    const library = /^ {2}library: (.+)$/m.exec(md)?.[1]?.trim();
    const declared = /^ {2}library_version: ['"]?([^'"\n]+)['"]?$/m.exec(md)?.[1]?.trim();

    if (!library || !declared) {
      continue;
    }

    const actual = await publishedVersion(library);

    if (actual === undefined) {
      continue;
    }

    found.push({ skill: entry.name, library, declared, actual });
  }

  return found;
}

describe('SKILL.md ↔ package version parity', () => {
  it('states the version of the package it actually documents', async ({ task }) => {
    story.init(task, { tags: ['skills'], covers: ['skills/'] });

    story.given('every skill that names a package this repo publishes');
    const versions = await declaredSkillVersions();
    story.table({
      label: 'Declared vs published',
      columns: ['Skill', 'Library', 'Declared', 'Actual'],
      rows: versions.map((v) => [v.skill, v.library, v.declared, v.actual]),
    });
    // A broken extractor would drop a package back to unchecked while the test
    // still passed, which is the same silent failure this exists to catch. Name
    // the languages that must be in the table.
    const checked = new Set(versions.map((v) => v.skill));
    expect(
      [
        'vitest-story-api',
        'jest-story-api',
        'playwright-story-api',
        'cypress-story-api',
        'e2e-story-api',
        'bun-story-api',
        'pytest-story-api',
        'ruby-story-api',
        'rust-story-api',
        'junit5-story-api',
        'xunit-story-api',
        'blood-story-api',
        'rattle-story-api',
      ].filter((skill) => !checked.has(skill)),
    ).toEqual([]);

    story.when('each declared version is compared with that package.json');
    const stale = versions.filter((v) => v.declared !== v.actual);

    story.then('none of them is behind, so the frontmatter can be trusted');
    story.note(
      'This fails on the release that bumps a package without its skill. Fixing it is ' +
        'editing one line, which is the point: the alternative is guidance that quietly ' +
        'describes a version nobody is running.',
    );
    expect(stale.map((v) => `${v.skill}: says ${v.declared}, package is ${v.actual}`)).toEqual([]);
  });
});

/**
 * `npx skills add` copies one skill directory, so each SKILL.md needs parseable
 * frontmatter and links that stay inside its own directory.
 */
async function skillFiles(): Promise<Array<{ skill: string; md: string }>> {
  const entries = await readdir(SKILLS_DIR, { withFileTypes: true });
  const out: Array<{ skill: string; md: string }> = [];

  for (const entry of entries) {
    const path = join(SKILLS_DIR, entry.name, 'SKILL.md');

    if (entry.isDirectory() && existsSync(path)) {
      out.push({ skill: entry.name, md: await readFile(path, 'utf8') });
    }
  }

  return out;
}

describe('SKILL.md installs standalone', () => {
  it('has frontmatter an installer can parse', async ({ task }) => {
    story.init(task, { tags: ['skills'], covers: ['skills/'] });

    story.given('every SKILL.md');
    const skills = await skillFiles();

    story.when('its frontmatter is parsed as YAML');

    const broken = skills.flatMap(({ skill, md }) => {
      const block = /^---\n([\s\S]*?)\n---/.exec(md)?.[1];

      if (block === undefined) {
        return [`${skill}: no frontmatter`];
      }

      try {
        const fm = parseYaml(block) as { name?: unknown; description?: unknown };

        if (fm?.name !== skill) {
          return [`${skill}: name is ${JSON.stringify(fm?.name)}`];
        }

        if (typeof fm.description !== 'string') {
          return [`${skill}: no description`];
        }

        return [];
      } catch (error) {
        return [`${skill}: ${(error as Error).message.split('\n')[0]}`];
      }
    });

    story.then('each has a matching name and a description');
    expect(broken).toEqual([]);
  });

  it('only links to files inside its own directory', async ({ task }) => {
    story.init(task, { tags: ['skills'], covers: ['skills/'] });

    story.given('every relative link in every SKILL.md');
    const skills = await skillFiles();

    story.when('each link is resolved against the skill directory');

    const dangling = skills.flatMap(({ skill, md }) => {
      const dir = join(SKILLS_DIR, skill);

      return [...md.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)]
        .map((m) => m[1]!)
        .filter((href) => !/^[a-z]+:/i.test(href))
        .filter((href) => {
          const target = resolve(dir, href);

          return relative(dir, target).startsWith('..') || !existsSync(target);
        })
        .map((href) => `${skill}: ${href}`);
    });

    story.then('the file exists and ships with the skill');
    story.note('Shared references are copied from skills/spec-shared/ into each skill that links them.');
    expect(dangling).toEqual([]);
  });

  it('keeps shared-reference copies identical to skills/spec-shared', async ({ task }) => {
    story.init(task, { tags: ['skills'], covers: ['skills/spec-shared/'] });

    story.given('each file in skills/spec-shared and every skill-local copy of it');
    const shared = await readdir(join(SKILLS_DIR, 'spec-shared'));
    const skills = await skillFiles();

    story.when('each copy is compared with its source');
    const drift: Array<string> = [];

    for (const file of shared) {
      const source = await readFile(join(SKILLS_DIR, 'spec-shared', file), 'utf8');

      for (const { skill } of skills) {
        const copy = join(SKILLS_DIR, skill, file);

        if (existsSync(copy) && (await readFile(copy, 'utf8')) !== source) {
          drift.push(`cp skills/spec-shared/${file} skills/${skill}/${file}`);
        }
      }
    }

    story.then('none has drifted');
    expect(drift).toEqual([]);
  });
});
