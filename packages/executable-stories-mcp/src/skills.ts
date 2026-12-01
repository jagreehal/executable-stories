import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';

/** Where the published package keeps the skills prepack copied in. */
const PACKAGED = fileURLToPath(new URL('../skills/', import.meta.url));

/** The repository's skill folders, for a workspace checkout (src/ and dist/ sit at the same depth). */
const REPOSITORY = [
  fileURLToPath(new URL('../../../skills/', import.meta.url)),
  fileURLToPath(
    new URL('../../executable-stories-showcase-cli/skills/', import.meta.url),
  ),
];

/** The folders of skill folders this server publishes. */
export function skillRoots(): Array<string> {
  return existsSync(PACKAGED)
    ? [PACKAGED]
    : REPOSITORY.filter((root) => existsSync(root));
}

/**
 * The Skills extension takes `metadata` as strings only, and several skills keep a list
 * there (`sources:`). Lists are joined with ", " and objects written as JSON, in the
 * served copy only; the SKILL.md on disk keeps its YAML.
 */
export function withStringMetadata(skillMd: string): string {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(skillMd);

  if (!match) {
    return skillMd;
  }

  const doc = parseDocument(match[1]!);
  const metadata = doc.toJS()?.metadata as Record<string, unknown> | undefined;

  if (
    !metadata ||
    Object.values(metadata).every((value) => typeof value === 'string')
  ) {
    return skillMd;
  }

  for (const [key, value] of Object.entries(metadata)) {
    if (typeof value === 'string') {
      continue;
    }

    doc.setIn(
      ['metadata', key],
      Array.isArray(value)
        ? value.map(String).join(', ')
        : JSON.stringify(value),
    );
  }

  return `---\n${doc.toString().trimEnd()}\n---${skillMd.slice(match[0].length)}`;
}

function filesOf(dir: string): Array<string> {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? filesOf(join(dir, entry.name))
        : [join(dir, entry.name)],
    )
    .sort();
}

/**
 * Every skill under the roots as `<skill>/<path>` → text, the shape `memorySkillFiles` reads.
 * A folder without a SKILL.md (shared references, build notes) is not a skill and is left out.
 */
export function readSkillFiles(
  roots: Array<string> = skillRoots(),
): Record<string, string> {
  const files: Record<string, string> = {};

  for (const root of roots) {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      const dir = join(root, entry.name);

      if (!entry.isDirectory() || !existsSync(join(dir, 'SKILL.md'))) {
        continue;
      }

      for (const file of filesOf(dir)) {
        const text = readFileSync(file, 'utf8');
        files[relative(root, file).split('\\').join('/')] = file.endsWith(
          'SKILL.md',
        )
          ? withStringMetadata(text)
          : text;
      }
    }
  }

  return files;
}
