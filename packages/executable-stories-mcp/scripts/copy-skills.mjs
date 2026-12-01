// Copies every skill folder (one with a SKILL.md) from the repository's skills/
// and the showcase CLI's skills/ into ./skills, which the package ships and the
// server reads at runtime. Runs on prepack.
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const out = fileURLToPath(new URL('../skills/', import.meta.url));

const roots = [
  '../../../skills/',
  '../../executable-stories-showcase-cli/skills/',
].map((p) => fileURLToPath(new URL(p, import.meta.url)));

rmSync(out, { recursive: true, force: true });

let count = 0;

for (const root of roots) {
  for (const name of readdirSync(root)) {
    if (!existsSync(join(root, name, 'SKILL.md'))) {
      continue;
    }

    if (existsSync(join(out, name))) {
      throw new Error(`Two skills named ${name}`);
    }

    cpSync(join(root, name), join(out, name), { recursive: true });
    count++;
  }
}

process.stdout.write(`copy-skills: ${count} skills -> skills/\n`);
