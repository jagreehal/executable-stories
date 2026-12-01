export type PackageManager = 'pnpm' | 'npm' | 'yarn';

export type Framework = 'vitest' | 'playwright' | 'jest' | 'cypress';

export type WorkspacePackage = { name: string; path: string };

export type RepoFacts = {
  cwd: string;
  packageManager: PackageManager;
  isMonorepo: boolean;
  workspacePackages: Array<WorkspacePackage>;
  candidates: Array<WorkspacePackage>; // monorepo: [root, ...workspacePackages]; single: [root]
  hasTypeScript: (target: string) => boolean;
  hasDependency: (target: string, dep: string) => boolean;
  hasVitest: (target: string) => boolean;
  hasPlaywright: (target: string) => boolean;
  hasJest: (target: string) => boolean;
  hasCypress: (target: string) => boolean;
  hasExistingVitestConfig: (target: string) => boolean;
  hasExistingPlaywrightConfig: (target: string) => boolean;
  hasExistingJestConfig: (target: string) => boolean;
  hasExistingCypressConfig: (target: string) => boolean;
};

export type ResolvedFlags = {
  targets: Array<string>; // absolute paths
  frameworks: Array<Framework>;
  writeTsconfig: boolean;
  force: boolean;
};

export type Op =
  | { kind: 'install'; target: string; deps: Array<string>; dev: true; packageManager: PackageManager }
  | { kind: 'write'; target: string; path: string; contents: string }
  | { kind: 'patch-package-json'; target: string; scripts: Record<string, string> }
  | { kind: 'note'; level: 'info' | 'warn'; message: string };

export type Plan = {
  ops: Array<Op>;
  summary: { targets: Array<string>; frameworks: Array<Framework>; packageManager: PackageManager };
};

export type Result = {
  ok: boolean;
  written: Array<string>;
  installed: Array<string>;
  patched: Array<string>;
  skipped: Array<{ path: string; reason: string }>;
  notes: Array<string>;
};

export type CliOpts = { json: boolean; interactive: boolean };

export type CliDeps = {
  cwd: string;
  fs: {
    readFile: (path: string) => Promise<string>;
    writeFile: (path: string, contents: string) => Promise<void>;
    exists: (path: string) => Promise<boolean>;
    mkdir: (path: string) => Promise<void>;
  };
  spawn: (cmd: string, args: Array<string>, opts: { cwd: string }) => Promise<{ code: number; stdout: string; stderr: string }>;
  opts: CliOpts;
};
