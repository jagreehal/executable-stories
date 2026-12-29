import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from 'node:path';
import { parseArgs } from 'node:util';
import type { VideoManifest } from 'executable-stories-core/recording/zoom';
import type { FilmOptions } from './film.js';
import { recordingFilm } from './film.js';
import type { Project } from './project.js';

const HELP = `Usage: executable-stories-bloodshot <name.video.json> [options]

Writes a bloodshot film of a recorded test: film.json, and the screen.json it plays.

  --options <file>   How it looks, as JSON: title, background, accent, ink, font, size, fps, zoom,
                     cursor, clicks, captions
  --edits <file>     bloodshot edit operations, as JSON, applied to film.json every time
  --out-dir <dir>    Where to write (default: bloodshot/<name>)
  --render           Render film.mp4 too
  --help             Show this

--edits and --render need bloodshot (https://github.com/anomalyco/bloodshot) on the PATH, or its path
in BLOODSHOT_BIN.`;

const OPTIONS: Record<keyof FilmOptions, true> = {
  size: true,
  fps: true,
  title: true,
  background: true,
  accent: true,
  ink: true,
  font: true,
  zoom: true,
  cursor: true,
  clicks: true,
  captions: true,
};

/** A file's JSON, once `is` has checked it. `problem` says what to do when it does not fit. */
function readJson<T>(
  file: string,
  is: (value: unknown) => value is T,
  problem: string,
): T {
  let value: unknown;

  try {
    value = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(
      `Could not read ${file}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }

  if (!is(value)) {
    throw new Error(`${file} ${problem}`);
  }

  return value;
}

const isObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasSize = (
  value: unknown,
): value is Pick<VideoManifest, 'width' | 'height'> =>
  isObject(value) &&
  'width' in value &&
  typeof value.width === 'number' &&
  'height' in value &&
  typeof value.height === 'number';

const isManifest = (value: unknown): value is VideoManifest =>
  hasSize(value) &&
  'video' in value &&
  typeof value.video === 'string' &&
  'durationMs' in value &&
  typeof value.durationMs === 'number' &&
  'clicks' in value &&
  Array.isArray(value.clicks);

/** Only that it is an object: `readOptions` checks the names, and bloodshot the values. */
const isOptions = (value: unknown): value is FilmOptions => isObject(value);

function readOptions(file: string, outDir: string): FilmOptions {
  const options = readJson(file, isOptions, 'should hold a JSON object');
  const unknown = Object.keys(options).filter((key) => !(key in OPTIONS));

  if (unknown.length > 0) {
    throw new Error(
      `${file} has an unknown option: ${unknown.join(', ')}. The options are ${Object.keys(OPTIONS).join(', ')}`,
    );
  }

  // Paths in the file are relative to it; paths in a project are relative to the project.
  const move = (path: string) =>
    isAbsolute(path) ? path : relative(outDir, resolve(dirname(file), path));

  const { background, font } = options;

  return {
    ...options,
    ...(background &&
      'image' in background && {
        background: { image: move(background.image) },
      }),
    ...(font !== undefined &&
      /\.(ttf|otf)$/i.test(font) && { font: move(font) }),
  };
}

function bloodshot(args: Array<string>): void {
  const command = process.env.BLOODSHOT_BIN ?? 'bloodshot';

  const { error, status, stdout, stderr } = spawnSync(
    command,
    ['project', ...args],
    { encoding: 'utf8' },
  );

  if (error) {
    throw new Error(
      `Could not run ${command}. Install bloodshot, or set BLOODSHOT_BIN to its path`,
      { cause: error },
    );
  }

  if (status !== 0) {
    const said = `${stdout}${stderr}`.trim();

    // 0.1.1 looks for its own source folder when it renders.
    const old = said.includes('scripts/bloodshot')
      ? '\nThis version of bloodshot only renders from its source folder. Use one newer than 0.1.1.'
      : '';

    throw new Error(`bloodshot project ${args[0] ?? ''} failed: ${said}${old}`);
  }
}

/** Edits go through bloodshot, which checks them and writes nothing if one does not fit. */
function save(film: Project, file: string, edits: string | undefined): void {
  const json = JSON.stringify(film, null, 2);

  if (edits === undefined) {
    writeFileSync(file, json);

    return;
  }

  const unedited = join(dirname(file), 'film.unedited.json');
  writeFileSync(unedited, json);

  try {
    bloodshot([
      'apply',
      unedited,
      '--ops',
      resolve(edits),
      '--out',
      file,
      '--replace',
    ]);
  } finally {
    rmSync(unedited);
  }
}

/** Runs the command and returns what to print. */
export function run(argv: Array<string>): string {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      options: { type: 'string' },
      edits: { type: 'string' },
      'out-dir': { type: 'string' },
      render: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });

  if (values.help === true) {
    return HELP;
  }

  const file = positionals[0] ?? '';

  if (positionals.length !== 1) {
    throw new Error(`Pass one <name>.video.json\n\n${HELP}`);
  }

  const manifest = readJson(
    file,
    isManifest,
    "is not a recording's manifest. `executable-stories video` writes one beside each video",
  );

  const outDir = resolve(
    values['out-dir'] ??
      join('bloodshot', basename(file).replace(/(\.video)?\.json$/, '')),
  );

  const options =
    values.options === undefined ? {} : readOptions(values.options, outDir);

  const video = relative(outDir, resolve(dirname(file), manifest.video));
  const { film, screen } = recordingFilm(manifest, video, options);

  mkdirSync(outDir, { recursive: true });
  const filmFile = join(outDir, 'film.json');
  writeFileSync(join(outDir, 'screen.json'), JSON.stringify(screen));
  save(film, filmFile, values.edits);

  if (values.render !== true) {
    return `Wrote ${filmFile}\nRender it with: bloodshot project render ${filmFile} -o film.mp4`;
  }

  const out = join(outDir, 'film.mp4');
  bloodshot(['render', filmFile, '-o', out, '--replace']);

  return `Wrote ${out}`;
}
