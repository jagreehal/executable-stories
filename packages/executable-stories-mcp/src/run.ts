/**
 * Runs the project's own test runner, narrowed to the files and titles an agent asks for,
 * so the per-file reports the tools read are fresh. No shell: the runner's bin runs under node.
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

export type Runner = 'vitest' | 'jest' | 'playwright';

/** The package that ships each runner's CLI, and how each narrows a run to matching titles. */
const RUNNERS: Record<
  Runner,
  { pkg: string; bin: string; args: Array<string>; title: string }
> = {
  vitest: { pkg: 'vitest', bin: 'vitest', args: ['run'], title: '-t' },
  jest: { pkg: 'jest', bin: 'jest', args: [], title: '-t' },
  playwright: {
    pkg: '@playwright/test',
    bin: 'playwright',
    args: ['test'],
    title: '-g',
  },
};

export interface RunRequest {
  /** Test files, or substrings of their paths, as the runner takes them. */
  files?: Array<string>;
  /** Scenario titles; the runner runs every test whose name contains one. */
  titles?: Array<string>;
}

export interface ExecResult {
  exitCode: number | null;
  /** stdout and stderr, the last 64 KB. */
  output: string;
  timedOut: boolean;
}

/** Runs argv[0] with the rest as arguments. Injected so tests need no real runner. */
export type Exec = (
  argv: Array<string>,
  options: {
    cwd: string;
    env: Record<string, string>;
    timeoutMs: number;
    /** Aborting stops the run, as a timeout does. */
    signal?: AbortSignal;
  },
) => Promise<ExecResult>;

/** The runner the project depends on, adapter packages first. */
export function detectRunner(projectDir: string): Runner | undefined {
  const file = join(projectDir, 'package.json');

  if (!existsSync(file)) {
    return undefined;
  }

  const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<
    string,
    Record<string, string> | undefined
  >;

  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const runners = Object.keys(RUNNERS) as Array<Runner>;

  return (
    runners.find((r) => `executable-stories-${r}` in deps) ??
    runners.find((r) => RUNNERS[r].pkg in deps)
  );
}

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** node, the runner's bin, and the arguments that narrow it. */
export function testCommand(
  runner: Runner,
  projectDir: string,
  request: RunRequest,
): Array<string> {
  const { pkg, bin, args, title } = RUNNERS[runner];
  const require = createRequire(join(projectDir, 'package.json'));
  const manifestPath = require.resolve(`${pkg}/package.json`);

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    bin?: string | Record<string, string>;
  };

  const binPath =
    typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.[bin];

  if (!binPath) {
    throw new Error(`${pkg} has no "${bin}" bin.`);
  }

  return [
    process.execPath,
    join(dirname(manifestPath), binPath),
    ...args,
    ...(request.files ?? []),
    ...(request.titles?.length
      ? [title, request.titles.map(escapeRegExp).join('|')]
      : []),
  ];
}

const OUTPUT_LIMIT = 64 * 1024;

export const execTests: Exec = (argv, { cwd, env, timeoutMs, signal }) =>
  new Promise((resolve) => {
    let output = '';
    let timedOut = false;

    // Its own process group, so a timeout stops the runner's workers too.
    const child = spawn(argv[0]!, argv.slice(1), {
      cwd,
      env: { ...process.env, ...env },
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const collect = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-OUTPUT_LIMIT);
    };

    child.stdout.on('data', collect);
    child.stderr.on('data', collect);

    const stop = () => {
      try {
        if (child.pid && process.platform !== 'win32') {
          process.kill(-child.pid, 'SIGKILL');
        }
        else {
          child.kill('SIGKILL');
        }
      } catch {
        // Already gone.
      }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);

    signal?.addEventListener('abort', stop, { once: true });
    child.on('error', (error) => collect(Buffer.from(String(error))));
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      resolve({ exitCode, output, timedOut });
    });
  });

/** The newest modification time among the reports, to tell whether a run wrote any. */
export function newestReport(dir: string): number {
  try {
    return Math.max(
      0,
      ...readdirSync(dir).map((name) => statSync(join(dir, name)).mtimeMs),
    );
  } catch {
    return 0;
  }
}
