#!/usr/bin/env node
/**
 * Runs `bazel test` with the arguments it is given, writes the stories as a RawRun, and exits as
 * Bazel did. With `--log FILE...` it reads the output of Rattle's `run_tests.sh` instead.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const MARKER = '::executable-stories:: ';

// What run_tests.sh prints after each test. A test may have left a line unfinished before it.
const VERDICT = /(ok {6}|FAILED {2}|ignored )([\w#]+(?:::[\w#]+)+)(?:: (.*))?$/;

// How a panic starts, and an error that a test returned.
const FAILURE = /^(?:panicked(?: at |: )|Error: )/;

// Fields that a story gives as JSON text.
const JSON_FIELDS = { state: 'value', statechart: 'machine', custom: 'data' };

// Bazel's exit codes for a run in which each test was built.
const ALL_BUILT = new Set([0, 3]);

const STATUS = {
  ok: 'pass',
  FAILED: 'fail',
  ignored: 'skip',
  interrupted: 'interrupted',
};

function parseJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

/** The tests in one log: each one's name, verdict, events and other output. */
export function readLog(log) {
  const tests = [];
  let events = [];
  let output = [];

  const finish = (test) => {
    tests.push({ ...test, events, output });
    events = [];
    output = [];
  };

  for (const line of log.split('\n')) {
    const verdict = VERDICT.exec(line);

    if (line.startsWith(MARKER)) {
      // A test stopped in the middle of a write leaves part of a line.
      const event = parseJson(line.slice(MARKER.length), undefined);

      if (event) {
        events.push(event);
      }
    } else if (verdict) {
      finish({
        verdict: verdict[1].trim(),
        name: verdict[2],
        reason: verdict[3] ?? '',
      });
    } else {
      output.push(line);
    }
  }

  // Bazel stopped the runner before this test had a verdict.
  if (events.length > 0) {
    finish({
      verdict: 'interrupted',
      name: '',
      reason: 'stopped before the test ended',
    });
  }

  return tests;
}

function addStep(story, { keyword, text, assertions }) {
  const repeats =
    ['Given', 'When', 'Then'].includes(keyword) &&
    story.steps.some((step) => step.keyword === keyword);

  const counted = assertions === undefined ? {} : { assertions, wrapped: true };
  story.steps.push({
    keyword: repeats ? 'And' : keyword,
    text,
    docs: [],
    ...counted,
  });
}

function docEntry(entry) {
  const field = JSON_FIELDS[entry.kind];

  const parsed = field
    ? { [field]: parseJson(entry[field], entry[field]) }
    : {};

  return { ...entry, ...parsed, phase: 'runtime' };
}

function attachment({ name, mediaType, body }, { steps }) {
  const place = steps.length > 0 ? { stepIndex: steps.length - 1 } : {};

  return { name, mediaType, body, encoding: 'IDENTITY', ...place };
}

const HEAR = {
  planned: ({ heard }) => (heard.planned = true),
  feature: ({ heard, event }) =>
    heard.features.push({ title: event.title, narrative: event.narrative }),
  step: ({ heard, event }) => addStep(heard.story, event),
  doc: ({ heard, event }) =>
    (heard.story.steps.at(-1) ?? heard.story).docs.push(docEntry(event.entry)),
  attach: ({ heard, event }) =>
    heard.attachments.push(attachment(event, heard.story)),
  tags: ({ heard, event }) => heard.story.tags.push(...event.names),
  ticket: ({ heard, event }) => heard.story.tickets.push(event.id),
  covers: ({ heard, event }) => heard.story.covers.push(...event.paths),
};

function listen(events, scenario) {
  const heard = {
    planned: false,
    features: [],
    attachments: [],
    story: { scenario, tags: [], tickets: [], covers: [], docs: [], steps: [] },
  };

  for (const event of events) {
    HEAR[event.event]?.({ heard, event });
  }

  return heard;
}

function statusOf({ verdict, reason }, planned) {
  if (planned && verdict === 'ok') {
    return 'todo';
  }

  return reason === 'timed out' ? 'timeout' : STATUS[verdict];
}

/** The panic or returned error that the test printed, or else the runner's reason. */
function failureOf({ verdict, output, reason }) {
  if (verdict === 'ok' || verdict === 'ignored') {
    return undefined;
  }

  const start = output.findLastIndex((line) => FAILURE.test(line));
  const message = start < 0 ? '' : output.slice(start).join('\n').trim();

  return message || reason;
}

// Steps run in order, so the last to start is the one that failed.
function stepEvents({ steps }, status, message) {
  if (message === undefined) {
    return [];
  }

  return steps.map((_, index) =>
    index === steps.length - 1
      ? { index, status, errorMessage: message }
      : { index, status: 'pass' },
  );
}

function testCase({ test, start, label, root }) {
  const heard = listen(test.events, start.scenario);
  const status = statusOf(test, heard.planned);
  const message = failureOf(test);

  // The crate and its modules, without the one that only holds the tests.
  const suitePath = test.name
    .split('::')
    .slice(0, -1)
    .filter((name) => name !== 'tests');

  return {
    features: heard.features,
    raw: {
      externalId: [label, test.name].filter(Boolean).join(' '),
      title: start.scenario,
      titlePath: [...suitePath, start.scenario],
      ...(start.file && {
        sourceFile: relative(root, resolve(root, start.file)),
      }),
      ...(start.line > 0 && { sourceLine: start.line }),
      status,
      ...(message !== undefined && { error: { message } }),
      stepEvents: stepEvents(heard.story, status, message),
      attachments: heard.attachments,
      story: { ...heard.story, suitePath },
    },
  };
}

/** Where a test's story starts, from the source. */
function findStory(name, sources, scenario) {
  const test = name.split('::').at(-1);

  const found = sources.flatMap(([file, source]) => {
    const start = source.search(new RegExp(String.raw`\bfn ${test}\b`));
    const body = start < 0 ? '' : source.slice(start).split('#[test]')[0];

    const call = /\bstory::(?:init|planned)\(\s*("(?:[^"\\]|\\.)*")?/.exec(
      body,
    );

    if (!call) {
      return [];
    }

    const line = source.slice(0, start + call.index).split('\n').length;

    return [{ scenario: parseJson(call[1], test), file, line }];
  });

  return found.find((story) => story.scenario === scenario) ?? found[0];
}

/** The Rattle files of the label's package, as pairs of a path in the workspace and its text. */
function readSources(root, label) {
  const folder = /^(?:@@?)?\/\/([^:]*)/.exec(label)?.[1] ?? '';

  return readdirSync(join(root, folder), { recursive: true })
    .filter(
      (file) =>
        /\.(?:rt|rs)$/.test(file) &&
        !/(?:^|\/)(?:\.|bazel-|node_modules\/)/.test(file),
    )
    .map((file) => [
      join(folder, file),
      readFileSync(join(root, folder, file), 'utf8'),
    ]);
}

/**
 * The title and place of a test's story, or nothing for a plain test. The source has them for an
 * `#[ignore]`d story, and has the place for a crate whose root is in plain Rattle.
 */
function startOf({ events, name, verdict }, sources) {
  const init = events.find(({ event }) => event === 'init');

  if (init) {
    return init.file
      ? init
      : {
          ...findStory(name, sources(), init.scenario),
          scenario: init.scenario,
        };
  }

  return verdict === 'ignored' ? findStory(name, sources()) : undefined;
}

/** Every story in `logs`, which are `{ label, text }`. A later log of the same test replaces an earlier one. */
export function convert(logs, { root, ...run }) {
  const cases = new Map();
  const features = new Map();

  for (const { label, text } of logs) {
    let read;
    const sources = () => (read ??= readSources(root, label));

    for (const test of readLog(text)) {
      const start = startOf(test, sources);

      if (!start) {
        continue;
      }

      const { raw, features: declared } = testCase({
        test,
        start,
        label,
        root,
      });

      cases.set(raw.externalId, raw);

      for (const feature of declared) {
        features.set(raw.sourceFile, {
          sourceFile: raw.sourceFile,
          ...feature,
        });
      }
    }
  }

  return {
    $schema: 'https://executable-stories.dev/schemas/raw-run.schema.json',
    schemaVersion: 1,
    projectRoot: root,
    ...run,
    features: [...features.values()],
    testCases: [...cases.values()],
  };
}

/** The logs that Bazel's build events name, and the workspace's folder. */
export function readEvents(text) {
  const events = text
    .split('\n')
    .map((line) => parseJson(line, undefined))
    .filter(Boolean);

  const logs = events.flatMap(({ id, testResult }) =>
    (testResult?.testActionOutput ?? [])
      .filter(
        ({ name, uri }) => name === 'test.log' && uri?.startsWith('file:'),
      )
      .map(({ uri }) => ({
        label: id.testResult.label,
        path: fileURLToPath(uri),
      })),
  );

  return {
    root: events.find(({ started }) => started)?.started.workspaceDirectory,
    logs,
  };
}

/** Whether the arguments run each test in the workspace. */
export function runsEverything(args) {
  const targets = args.filter((arg) => !arg.startsWith('-'));

  const filtered = args.some(
    (arg) =>
      arg === '--' || /^--(?:test_\w*filter|(?:no)?test_keep_going)/.test(arg),
  );

  return targets.length === 1 && targets[0] === '//...' && !filtered;
}

function runBazel(args) {
  const folder = mkdtempSync(join(tmpdir(), 'executable-stories-rattle-'));
  const events = join(folder, 'events.json');

  try {
    const { status, error } = spawnSync(
      'bazel',
      ['test', `--build_event_json_file=${events}`, ...args],
      {
        stdio: 'inherit',
      },
    );

    if (error) {
      throw error;
    }

    // Bazel writes no events when it refuses its arguments.
    const { root, logs } = readEvents(
      existsSync(events) ? readFileSync(events, 'utf8') : '',
    );

    return {
      root,
      logs,
      code: status ?? 1,
      full: runsEverything(args) && ALL_BUILT.has(status),
    };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

function gitSha(root) {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'ignore'],
    });

    return { gitSha: sha.toString().trim() };
  } catch {
    return {}; // Not a git repository.
  }
}

function main(args) {
  const startedAtMs = Date.now();

  const { code, full, logs, root } =
    args[0] === '--log'
      ? {
          code: 0,
          full: false,
          root: process.cwd(),
          logs: args.slice(1).map((path) => ({ label: '', path })),
        }
      : runBazel(args);

  const texts = logs.map(({ label, path }) => ({
    label,
    text: readFileSync(path, 'utf8'),
  }));

  const run = convert(texts, {
    root: root ?? process.cwd(),
    startedAtMs,
    finishedAtMs: Date.now(),
    runScope: full ? 'full' : 'filtered',
    ...gitSha(root),
  });

  if (run.testCases.length === 0) {
    process.stderr.write(
      'executable-stories-rattle: no stories ran, so the last raw run stays as it was\n',
    );

    return code;
  }

  const path = resolve(
    run.projectRoot,
    process.env.EXECUTABLE_STORIES_OUTPUT || '.executable-stories/raw-run.json',
  );

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(run, undefined, 2)}\n`);

  if (!process.env.EXECUTABLE_STORIES_QUIET) {
    process.stderr.write(
      `  next: executable-stories format ${path} --format html\n`,
    );
  }

  return code;
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  process.exitCode = main(process.argv.slice(2));
}
