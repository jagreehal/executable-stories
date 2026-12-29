import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { run } from '../src/cli.js';
import type { FilmOptions } from '../src/index.js';

/** A folder with a recording, and a stand-in for bloodshot that logs its arguments and does `body`. */
function workspace(body = '') {
  const dir = mkdtempSync(join(tmpdir(), 'bloodshot-'));
  mkdirSync(join(dir, 'video'));
  const manifest = join(dir, 'video/pay.video.json');
  writeFileSync(
    manifest,
    JSON.stringify({
      name: 'pay',
      video: 'pay.mp4',
      width: 1280,
      height: 720,
      durationMs: 2000,
      clicks: [],
      steps: [],
    }),
  );
  const bin = join(dir, 'bloodshot');
  writeFileSync(bin, `#!/bin/sh\necho "$@" >> ${dir}/calls\n${body}\n`);
  chmodSync(bin, 0o755);
  vi.stubEnv('BLOODSHOT_BIN', bin);
  const out = join(dir, 'out');

  const json = (
    name: string,
    value: FilmOptions | { colour: string } | Array<never>,
  ) => {
    writeFileSync(join(dir, name), JSON.stringify(value));

    return join(dir, name);
  };

  return { dir, manifest, out, json };
}

afterEach(() => vi.unstubAllEnvs());

describe('executable-stories-bloodshot', () => {
  it('writes both projects, with the paths in them relative to where they are saved', () => {
    const { manifest, out, json } = workspace();

    const options = json('look.json', {
      background: { image: 'desk.png' },
      font: 'Brand.ttf',
      title: { text: 'Pay' },
    });

    run([manifest, '--out-dir', out, '--options', options]);

    expect(
      JSON.parse(readFileSync(join(out, 'film.json'), 'utf8')),
    ).toMatchObject({
      media: { background: '../desk.png', title: { font: '../Brand.ttf' } },
    });
    expect(
      JSON.parse(readFileSync(join(out, 'screen.json'), 'utf8')),
    ).toMatchObject({ media: { recording: '../video/pay.mp4' } });
  });

  it('applies the edits before it renders', () => {
    const { dir, manifest, out, json } = workspace();

    run([
      manifest,
      '--out-dir',
      out,
      '--edits',
      json('edits.json', []),
      '--render',
    ]);

    const calls = readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n');
    expect(calls.map((c) => c.split(' ')[1])).toEqual(['apply', 'render']);
    expect(calls[0]).toContain(`--out ${join(out, 'film.json')}`);
  });

  it('names an option it does not know, and lists the ones it does', () => {
    const { manifest, out, json } = workspace();

    expect(() =>
      run([
        manifest,
        '--out-dir',
        out,
        '--options',
        json('look.json', { colour: 'red' }),
      ]),
    ).toThrow(/unknown option: colour\. The options are .*accent/);
  });

  it('says a bloodshot that needs its source folder is too old', () => {
    const { manifest, out } = workspace(
      'echo "cannot run /x/scripts/bloodshot"; exit 1',
    );

    expect(() => run([manifest, '--out-dir', out, '--render'])).toThrow(
      'Use one newer than 0.1.1',
    );
  });

  it('refuses a file that is not a recording', () => {
    const { out, json } = workspace();

    expect(() => run([json('other.json', {}), '--out-dir', out])).toThrow(
      "not a recording's manifest",
    );
  });
});
