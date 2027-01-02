import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { convert, readEvents, runsEverything } from './report.mjs';

const event = (value) => `\n::executable-stories:: ${JSON.stringify(value)}\n`;

const init = (scenario) =>
  event({ event: 'init', scenario, file: 'calc/src/lib.rt', line: 4 });

const step = (keyword, text, assertions) =>
  event({ event: 'step', keyword, text, assertions });

const state = (value) =>
  event({ event: 'doc', entry: { kind: 'state', label: 'cart', value } });

const convertText = (text, root = '/work') =>
  convert([{ label: '//calc:calc_test', text }], { root });

await test('a failed assertion lands on the last step, with its values and place', () => {
  const panic =
    'panicked at calc/src/lib.rt:7:40:\nassertion `left == right` failed\n  left: 4\n right: 5';

  const log = `${init('wrong sum')}${step('Given', 'two and two')}half a line${step('Then', 'five', 1)}${panic}\nFAILED  calc::tests::wrong_sum: panicked\n`;
  const [story] = convertText(log).testCases;

  assert.equal(story.status, 'fail');
  assert.equal(story.error.message, panic);
  assert.deepEqual(story.stepEvents, [
    { index: 0, status: 'pass' },
    { index: 1, status: 'fail', errorMessage: panic },
  ]);
  assert.deepEqual(story.story.suitePath, ['calc']);
  assert.equal('assertions' in story.story.steps[0], false);
  assert.equal(story.story.steps[1].assertions, 1);
});

await test('each way for a test to end has its status', () => {
  const log = [
    `${init('a')}ok      calc::a`,
    `${init('b')}FAILED  calc::b: timed out`,
    `${init('c')}Error: 3\nFAILED  calc::c: returned an error`,
    `${init('d')}${event({ event: 'planned' })}ok      calc::d`,
    `${init('e')}unfinished outputok      calc::e`,
    `ok      calc::not_a_story`,
    `${init('f')}::executable-stories:: {"event":"st`,
  ].join('\n');

  const { testCases } = convertText(log);

  assert.deepEqual(
    testCases.map(({ title, status }) => [title, status]),
    [
      ['a', 'pass'],
      ['b', 'timeout'],
      ['c', 'fail'],
      ['d', 'todo'],
      ['e', 'pass'],
      ['f', 'interrupted'],
    ],
  );
  assert.equal(testCases[2].error.message, 'Error: 3');
});

await test('a repeated keyword reads as And, and JSON text becomes a value', () => {
  const log = `${init('a')}${step('Given', 'x')}${state('{"n": 1}')}${step('Given', 'y')}${state('not json')}ok      calc::a`;
  const { steps } = convertText(log).testCases[0].story;

  assert.deepEqual(
    steps.map(({ keyword }) => keyword),
    ['Given', 'And'],
  );
  assert.deepEqual(
    steps.map(({ docs }) => docs[0].value),
    [{ n: 1 }, 'not json'],
  );
});

await test('an ignored story is skipped under its own title, and an ignored plain test is left out', () => {
  const root = mkdtempSync(join(tmpdir(), 'rattle-report-'));

  try {
    mkdirSync(join(root, 'calc'));
    writeFileSync(
      join(root, 'calc/lib.rt'),
      '#[test]\n#[ignore]\nfn plain() {}\n#[test]\n#[ignore]\nfn later() {\n    story::init("pays \\"later\\"");\n}\n',
    );

    const ran = event({
      event: 'init',
      scenario: 'a',
      file: 'calc/lib.rt',
      line: 1,
    });

    const { testCases } = convertText(
      `${ran}ok      calc::a\nignored calc::plain\nignored calc::later`,
      root,
    );

    assert.deepEqual(
      testCases.map(({ title, status, sourceLine }) => [
        title,
        status,
        sourceLine,
      ]),
      [
        ['a', 'pass', 1],
        ['pays "later"', 'skip', 7],
      ],
    );
  } finally {
    rmSync(root, { recursive: true });
  }
});

await test("Bazel's events give the workspace and each test's log", () => {
  const text = [
    { id: { started: {} }, started: { workspaceDirectory: '/work' } },
    {
      id: { testResult: { label: '//calc:calc_test' } },
      testResult: {
        testActionOutput: [
          { name: 'test.log', uri: 'file:///out/a%20b/test.log' },
          { name: 'test.xml', uri: 'file:///out/test.xml' },
        ],
      },
    },
  ].map((value) => JSON.stringify(value));

  assert.deepEqual(readEvents(text.join('\n')), {
    root: '/work',
    logs: [{ label: '//calc:calc_test', path: '/out/a b/test.log' }],
  });
});

await test('only a run of the whole workspace counts as full', () => {
  assert.equal(runsEverything(['//...', '--jobs=8']), true);

  for (const args of [
    [],
    ['//calc:all'],
    ['//...', '--test_tag_filters=fast'],
    ['//...', '--notest_keep_going'],
    ['--', '//...', '-//calc/...'],
  ]) {
    assert.equal(runsEverything(args), false);
  }
});

await test('a story that Rattle gives no place is found in its package', () => {
  const root = mkdtempSync(join(tmpdir(), 'rattle-report-'));

  try {
    mkdirSync(join(root, 'calc/src'), { recursive: true });
    writeFileSync(
      join(root, 'calc/src/other.rt'),
      'fn sums() { story::init("another"); }\n',
    );
    writeFileSync(
      join(root, 'calc/src/tests.rt'),
      '#[test]\nfn sums() {\n    story::init("sums");\n}\n',
    );
    const ran = event({ event: 'init', scenario: 'sums', file: '', line: 0 });

    const [story] = convertText(
      `${ran}ok      calc::tests::sums`,
      root,
    ).testCases;

    assert.deepEqual(
      [story.title, story.sourceFile, story.sourceLine],
      ['sums', 'calc/src/tests.rt', 3],
    );
  } finally {
    rmSync(root, { recursive: true });
  }
});

await test("the reporter exits with Bazel's code when Bazel refuses its arguments", () => {
  const root = mkdtempSync(join(tmpdir(), 'rattle-report-'));

  try {
    writeFileSync(join(root, 'bazel'), '#!/bin/sh\nexit 2\n', { mode: 0o755 });

    const { status, stderr } = spawnSync(
      process.execPath,
      [fileURLToPath(new URL('report.mjs', import.meta.url)), '--bogus'],
      {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, PATH: `${root}${delimiter}${process.env.PATH}` },
      },
    );

    assert.equal(status, 2);
    assert.match(stderr, /no stories ran/);
  } finally {
    rmSync(root, { recursive: true });
  }
});
