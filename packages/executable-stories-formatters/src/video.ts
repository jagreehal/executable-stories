/**
 * MP4s from a run's screen recordings (fn(args, deps) pattern): one per passing
 * scenario that Playwright recorded (`story.init(..., { featureVideo: true })`),
 * with the blank page load cut off the start, and a `<name>.video.json` manifest
 * beside it that executable-stories-remotion reads: size, length, each click and
 * focused field, each key typed, and when each step began. Optionally with click and key
 * sounds, narration that holds each step until its line is said, and a contact sheet.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { TestCaseResult } from "executable-stories-core/types/test-result";
import { scenarioSlug } from "executable-stories-core/utils/slug";
import {
  backgroundArgs,
  DEFAULT_FRAME_BACKGROUND,
  findFont,
  frameFilter,
  listBackdrops,
  parseBackground,
  resolveBackground,
  writeUrlFiles,
} from "./video-frame";
import { contactSheetArgs, mixArgs, soundCues, type AudioCue } from "./video-audio";
import type { SpeakLine, SpokenLine } from "./voice";

export interface VideoArgs {
  testCases: Array<TestCaseResult>;
  outputDir: string;
  /** Cut the blank page off the start. Default true. */
  trimLeadIn?: boolean;
  /**
   * Start each video at this step, leaving sign-in and setup off camera: a step number from 1,
   * or a keyword ("When" starts at the first When). A scenario without that step is not cut.
   */
  fromStep?: string;
  /** Also write a still per step, and a close-up of its click, into `<name>/` for an agent to check. */
  frames?: boolean;
  /** The run's `projectRoot`: a recording too large to embed is stored relative to it, not to the cwd. */
  projectRoot?: string;
  /**
   * How much faster to play a stretch where the picture does not change (a wait on the
   * network, a spinner, a long read), past its first `IDLE_HOLD_MS`. Default 1 (real time); 8 is a
   * good factor for long waits.
   */
  idleSpeed?: number;
  /**
   * Also write `<name>.framed.mp4`: click rings (fingertips for taps), a browser title bar with
   * the page's address, and a padded background. For videos that never go through Remotion.
   */
  frame?: boolean;
  /**
   * `--frame` background: "#rrggbb", "#rrggbb,#rrggbb" for a gradient, a backdrop from
   * executable-stories-backdrops by name ("dusk-corners"), or a .jpg, .png or .webp file.
   */
  frameBackground?: string;
  /** A click on every click and a key on every key typed, mixed into the MP4. */
  sound?: boolean;
  /** With `sound`: click volume, 1 as recorded (the default), 0 for no clicks. */
  clickVolume?: number;
  /** With `sound`: key volume, 1 as recorded (the default), 0 for no keys. */
  keyVolume?: number;
  /** Speak each step's line with `deps.speak`, and hold the step on screen until it is said. */
  narrate?: boolean;
  /** Also write `<name>.sheet.jpg`: 24 frames of the video on one image, for an agent to check. */
  contactSheet?: boolean;
  /** The folder with the `--sound` WAVs (click-1.wav, key-1.wav...). */
  soundsDir?: string;
  /** The named backdrops' folder, `images/` in executable-stories-backdrops; unset when it isn't installed. */
  backdropsDir?: string;
  /** A font for the title bar's address; found on the machine when not given. */
  fontFile?: string;
}

export interface VideoDeps {
  /** Runs ffmpeg; resolves with its output, rejects when it fails or is missing. */
  ffmpeg(args: Array<string>): Promise<{ stdout: string; stderr: string }>;
  /** Speaks a line for `narrate`: `elevenLabs()` from ./voice, or anything that writes an audio file. */
  speak?: SpeakLine;
}

/** `<name>.video.json`: the shape executable-stories-remotion's `VideoManifest` reads. */
export interface VideoManifest {
  name: string;
  description?: string;
  video: string;
  width: number;
  height: number;
  durationMs: number;
  /** Clicks and focused fields: ms into the video, pixels in it, and the share of the page the element covers. */
  clicks: Array<{ t: number; x: number; y: number; kind: "click" | "focus"; cover?: number; touch?: boolean }>;
  /** Each step, from when it began: ms into the video. Steps before the trim start at 0. */
  steps: Array<{ t: number; keyword: string; text: string }>;
  /** Each address the page showed, from when it showed it: ms into the video. The first is at 0. */
  pages?: Array<{ t: number; url: string }>;
  /** Each key typed: ms into the video. `count` is how many characters a fill put in at once. */
  keys?: Array<{ t: number; key: "key" | "space" | "enter"; count?: number }>;
  /** The MP4 has a sound track (`--sound`, `--narrate`); a player should not mute it. */
  audio?: boolean;
}

/** A step whose line, said aloud, runs past the next step (or the end of the video). */
export interface StepOverrun {
  step: string;
  /** How long the line takes to say. */
  needMs: number;
  /** How long the step is on screen. */
  haveMs: number;
}

/** A step's still: the frame as it ends, and a close-up of its last click, ringed, when it has one. */
export interface StepFrame {
  step: string;
  frame: string;
  closeUp?: string;
}

export interface VideoResult {
  written: Array<{
    scenario: string;
    video: string;
    manifest: string;
    trimmedMs: number;
    /** Real-time ms the idle fast-forward took out; 0 when nothing was still for long. */
    idleSavedMs: number;
    /** `<name>.framed.mp4`, with `--frame`. */
    framed?: string;
    overruns: Array<StepOverrun>;
    frames?: Array<StepFrame>;
    /** With `narrate`: how many lines were spoken, and how long steps were held for them. */
    narration?: { lines: number; heldMs: number };
    /** `<name>.sheet.jpg`, with `contactSheet`. */
    contactSheet?: string;
  }>;
  /** Scenarios left out, with why: not passing, or not recorded. */
  skipped: Array<{ scenario: string; reason: string }>;
  /** What `--frame` could not do on this machine (no font, an ffmpeg without drawtext). */
  warnings?: Array<string>;
}

/** One frame: its time, and the share of it (0 to 100) that is near-white. */
interface FrameCoverage {
  t: number;
  white: number;
}

/**
 * Parses ffmpeg's `negate,blackframe=amount=0` log: after negating, the near-white
 * pixels are the "black" ones, so `pblack` is how much of the frame is blank page.
 */
export function parseFrames(log: string): Array<FrameCoverage> {
  return [...log.matchAll(/pblack:(\d+).*? t:([\d.]+)/g)].map((m) => ({ t: Number(m[2]), white: Number(m[1]) }));
}

/** The input's size, from the stream line of ffmpeg's log: `Video: vp8, yuv420p, 1440x900, ...`. */
export function parseVideoSize(log: string): { width: number; height: number } | undefined {
  const m = /Stream #.*Video:.*?, (\d+)x(\d+)/.exec(log);

  return m ? { width: Number(m[1]), height: Number(m[2]) } : undefined;
}

/**
 * Seconds until the first frame that shows the app: Playwright's blank page is
 * white, so it ends at the first frame with 2% or more of it not white. A drawn
 * cursor (showcase's `showCursor`) covers well under 1%, so it doesn't count.
 * For an app whose first screen is near-empty white, pass `--no-trim`.
 */
export function leadInSeconds(frames: Array<FrameCoverage>): number {
  return frames.find((f) => f.white < 99)?.t ?? 0;
}

/** A still stretch is played in real time for this long, so an outcome lands before it speeds up. */
export const IDLE_HOLD_MS = 1500;

/** Shorter fast-forwards than this are not worth the jump. */
const IDLE_MIN_MS = 500;

/**
 * Still stretches from ffmpeg's `freezedetect` log, in seconds of the input. A stretch still
 * running when the input ends has no `freeze_end`, so it ends at `endS`.
 */
export function parseFreezes(log: string, endS: number): Array<{ start: number; end: number }> {
  const starts = [...log.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...log.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => Number(m[1]));

  return starts.map((start, i) => ({ start, end: ends[i] ?? endS }));
}

/** A stretch of the cut video's timeline (ms) and how fast it plays. */
export interface Segment {
  from: number;
  to: number;
  speed: number;
}

/**
 * The cut video's timeline as segments: real time, except each still stretch past its first
 * `holdMs`, which plays `speed` times faster. Covers `[0, durationMs]` without gaps.
 */
export function idleSegments(
  still: Array<{ from: number; to: number }>,
  durationMs: number,
  { speed, holdMs = IDLE_HOLD_MS }: { speed: number; holdMs?: number },
): Array<Segment> {
  const segments: Array<Segment> = [];
  let at = 0;

  if (speed > 1) {
    for (const { from, to } of [...still].sort((a, b) => a.from - b.from)) {
      const fast = Math.max(at, from + holdMs);
      const end = Math.min(to, durationMs);

      if (end - fast < IDLE_MIN_MS) {
        continue;
      }

      if (fast > at) {
        segments.push({ from: at, to: fast, speed: 1 });
      }

      segments.push({ from: fast, to: end, speed });
      at = end;
    }
  }

  if (at < durationMs || segments.length === 0) {
    segments.push({ from: at, to: durationMs, speed: 1 });
  }

  return segments;
}

/** The frame at `at` (ms of the cut video) held still for `ms`, so a step stays until its line is said. */
export interface Hold {
  at: number;
  ms: number;
}

/**
 * Where `ms` of the cut video lands once its segments play at their speeds and its holds are
 * added. A point at a hold's own time lands after it: the footage moves on once the hold ends.
 */
export function remapTime(segments: Array<Segment>, ms: number, holds: Array<Hold> = []): number {
  let out = 0;

  for (const s of segments) {
    if (ms <= s.from) {
      break;
    }

    out += (Math.min(ms, s.to) - s.from) / s.speed;
  }

  for (const h of holds) {
    if (h.at <= ms) {
      out += h.ms;
    }
  }

  return Math.round(out);
}

/**
 * Holds that keep each step on screen until its line is said, plus a short gap. A step's hold
 * goes at its end, where the next step begins (the video's end for the last), so its own action
 * plays first. `steps` are ms of the cut video, in order; `lineMs` is each line's length.
 */
export function narrationHolds(
  steps: Array<number>,
  lineMs: Array<number>,
  segments: Array<Segment>,
  durationMs: number,
  gapMs = 300,
): Array<Hold & { step: number }> {
  return steps.flatMap((t, step) => {
    const end = Math.max(t, steps[step + 1] ?? durationMs);
    const have = remapTime(segments, end) - remapTime(segments, t);
    const ms = (lineMs[step] ?? 0) + gapMs - have;

    return ms > 0 ? [{ at: end, ms, step }] : [];
  });
}

/**
 * When each step begins once the holds are in. Steps that share a time (the ones before the cut
 * all start at 0) begin one after another, each after the holds of the steps before it.
 */
export function heldStepTimes(steps: Array<number>, segments: Array<Segment>, holds: Array<Hold & { step: number }>): Array<number> {
  return steps.map((t, k) => remapTime(segments, t, holds.filter((h) => h.step < k)));
}

/** The recording a scenario carries, as a file path; inline (small) recordings are written to `tmp`. */
function recordingFile(tc: TestCaseResult, tmp: string, projectRoot = ""): string | undefined {
  const att = tc.attachments.find((a) => a.mediaType.startsWith("video/"));

  if (!att) {
    return undefined;
  }

  if (att.external || att.contentEncoding === "IDENTITY") {
    const file = path.resolve(projectRoot, att.body);

    return fs.existsSync(file) ? file : undefined;
  }

  const file = path.join(tmp, "recording.webm");
  fs.writeFileSync(file, Buffer.from(att.body, "base64"));

  return file;
}

/**
 * The manifest for a recording `size` pixels wide with `trimmedMs` cut off. Times
 * count from when recording began, which the adapter notes in `story.recording`;
 * without it the manifest has no clicks or steps.
 */
export function videoManifest(
  tc: TestCaseResult,
  {
    name,
    size,
    durationMs,
    trimmedMs,
    remap = (ms) => ms,
  }: {
    name: string;
    size: { width: number; height: number };
    /** Of the output video, after any remap. */
    durationMs: number;
    trimmedMs: number;
    /** Maps a time in the cut video to the output, when idle stretches were sped up. */
    remap?: (ms: number) => number;
  },
): VideoManifest {
  const recording = tc.story.recording;
  const origin = recording?.startedAtMs;
  const cut = (ms: number) => ms - (origin ?? 0) - trimmedMs;
  // Before the cut there is no footage, so those points pin to 0 rather than through the remap.
  const at = (ms: number) => Math.round(cut(ms) < 0 ? cut(ms) : remap(cut(ms)));

  // Playwright fits the viewport inside the video, top-left, so the tighter side sets the scale:
  // a portrait viewport in a landscape video is scaled by height. It only scales down: a phone
  // viewport in a larger video stays 1:1 in the corner, with the rest padded. After a resize it
  // fits the new size the same way, so each point uses the viewport it happened in.
  const ratio = (viewport = recording?.viewport) =>
    viewport ? Math.min(1, size.width / viewport.width, size.height / viewport.height) : 1;

  return {
    name,
    description: tc.story.scenario,
    video: `${name}.mp4`,
    width: size.width,
    height: size.height,
    durationMs: Math.round(durationMs),
    clicks:
      origin === undefined
        ? []
        : (recording?.attention ?? [])
            .map((p) => {
              const r = ratio(p.viewport);
              // `cover` is a share of the page; a page padded inside a larger video covers less of it.
              const page = p.viewport ?? recording?.viewport;

              const cover =
                p.cover === undefined
                  ? undefined
                  : page
                    ? Math.min(1, (p.cover * page.width * page.height * r * r) / (size.width * size.height))
                    : p.cover;

              return {
                t: at(p.at),
                x: Math.round(p.x * r),
                y: Math.round(p.y * r),
                kind: p.kind,
                ...(cover !== undefined ? { cover: Math.round(cover * 1000) / 1000 } : {}),
                ...(p.touch ? { touch: true } : {}),
              };
            })
            .filter((c) => c.t >= 0 && c.t <= durationMs && c.x >= 0 && c.y >= 0 && c.x < size.width && c.y < size.height),
    steps:
      origin === undefined
        ? []
        : tc.story.steps
            .filter((s) => s.startedAtMs !== undefined)
            .map((s) => ({ t: Math.max(0, at(s.startedAtMs!)), keyword: s.keyword, text: s.text })),
    ...(origin !== undefined && recording?.pages?.length ? { pages: pagesAt(recording.pages, at, durationMs) } : {}),
    ...(origin !== undefined && recording?.keys?.length
      ? {
          keys: recording.keys
            .map((k) => ({ t: at(k.at), key: k.key, ...(k.count ? { count: k.count } : {}) }))
            .filter((k) => k.t >= 0 && k.t <= durationMs),
        }
      : {}),
  };
}

/** The address showing at each moment: the last one before the cut shows from 0. */
function pagesAt(
  pages: Array<{ at: number; url: string }>,
  at: (ms: number) => number,
  durationMs: number,
): Array<{ t: number; url: string }> {
  const out: Array<{ t: number; url: string }> = [];

  for (const p of pages) {
    const t = Math.max(0, at(p.at));

    if (t > durationMs) {
      break;
    }

    if (out.at(-1)?.t === t) {
      out.pop();
    }

    out.push({ t, url: p.url });
  }

  return out;
}

/** Speaking pace for narration: a typical TTS voice, and about how fast a viewer reads a caption. */
const WORDS_PER_MINUTE = 170;

/**
 * Steps whose line ("Given ...") takes longer to say than the step is on screen, so a
 * voiceover would talk over the next step. Words at 170 per minute: an estimate, made
 * before any audio exists. Seeing it here beats hearing it in the render.
 */
export function stepOverruns(
  { steps, durationMs }: Pick<VideoManifest, "steps" | "durationMs">,
  wordsPerMinute = WORDS_PER_MINUTE,
): Array<StepOverrun> {
  return steps.flatMap((s, i) => {
    const line = `${s.keyword} ${s.text}`;
    const needMs = Math.round((line.trim().split(/\s+/).length / wordsPerMinute) * 60_000);
    const haveMs = (steps[i + 1]?.t ?? durationMs) - s.t;

    return needMs > haveMs ? [{ step: line, needMs, haveMs }] : [];
  });
}

/** Where `--from-step` starts: the step's index, from a number from 1 or a keyword. */
export function fromStepIndex(steps: Array<{ keyword: string }>, from: string): number | undefined {
  const i = /^\d+$/.test(from)
    ? Number(from) - 1
    : steps.findIndex((s) => s.keyword.toLowerCase() === from.toLowerCase());

  return i >= 0 && i < steps.length ? i : undefined;
}

/**
 * Stills to check the video against its steps, with ffmpeg: each step's last frame, so a Then
 * shows its outcome, and a third-of-the-frame close-up of the step's last click with a magenta
 * ring on it, at the click. An agent reads these to confirm the video shows what a step claims.
 */
export function frameCommands(
  manifest: VideoManifest,
  video: string,
  dir: string,
): { frames: Array<StepFrame>; commands: Array<Array<string>> } {
  const frames: Array<StepFrame> = [];
  const commands: Array<Array<string>> = [];
  const name = (i: number, suffix = "") => path.join(dir, `step-${String(i + 1).padStart(2, "0")}${suffix}.jpg`);
  // Never past the last frame: a quick final step can begin after the footage ends.
  const lastMs = Math.max(0, manifest.durationMs - 50);

  const grab = (ms: number, out: string, filter?: string) => [
    "-y", "-loglevel", "error", "-ss", (Math.max(0, Math.min(ms, lastMs)) / 1000).toFixed(3), "-i", video,
    ...(filter ? ["-vf", filter] : []), "-frames:v", "1", "-q:v", "3", out,
  ];

  const { width, height, steps, clicks } = manifest;
  const w = Math.round(width / 3);
  const h = Math.round(height / 3);
  const ring = Math.max(12, Math.round(width * 0.015));

  steps.forEach((s, i) => {
    const end = steps[i + 1]?.t ?? manifest.durationMs;
    // A frame short of the end, so the next step has not begun; never before this step began.
    const frame: StepFrame = { step: `${s.keyword} ${s.text}`, frame: name(i) };
    commands.push(grab(Math.max(s.t, end - 50), frame.frame));
    const click = clicks.filter((c) => c.t >= s.t && c.t < end).at(-1);

    if (click) {
      frame.closeUp = name(i, "-click");
      const x = Math.min(Math.max(0, click.x - w / 2), width - w);
      const y = Math.min(Math.max(0, click.y - h / 2), height - h);
      commands.push(
        grab(
          click.t,
          frame.closeUp,
          `drawbox=x=${click.x - ring}:y=${click.y - ring}:w=${ring * 2}:h=${ring * 2}:color=magenta:t=3,` +
            `crop=${w}:${h}:${Math.round(x)}:${Math.round(y)}`,
        ),
      );
    }

    frames.push(frame);
  });

  return { frames, commands };
}

export async function writeVideos(args: VideoArgs, deps: VideoDeps): Promise<VideoResult> {
  const {
    testCases,
    outputDir,
    trimLeadIn = true,
    fromStep,
    frames: withFrames = false,
    projectRoot,
    idleSpeed = 1,
    frame = false,
    frameBackground,
    sound = false,
    clickVolume = 1,
    keyVolume = 1,
    narrate = false,
    contactSheet = false,
    soundsDir,
    backdropsDir,
  } = args;

  if (narrate && !deps.speak) {
    throw new Error("narrate needs a voice: deps.speak");
  }

  if (sound && !soundsDir) {
    throw new Error("sound needs soundsDir, the folder with the sounds");
  }

  const result: VideoResult = { written: [], skipped: [] };
  // The address needs drawtext (libfreetype) and a font; without either, the bar still frames.
  let fontFile: string | undefined;

  if (frame) {
    if (frameBackground !== undefined && /^[a-z-]+$/.test(frameBackground) && !parseBackground(frameBackground) && !backdropsDir) {
      throw new Error(`--frame-background "${frameBackground}" is a named backdrop: npm i -D executable-stories-backdrops`);
    }

    if (frameBackground !== undefined && !resolveBackground(frameBackground, backdropsDir)) {
      throw new Error(
        `--frame-background must be "#rrggbb", "#rrggbb,#rrggbb", a backdrop (${listBackdrops(backdropsDir).join(", ")}) or an image file, got "${frameBackground}"`,
      );
    }

    const filters = await deps.ffmpeg(["-hide_banner", "-filters"]).catch(() => ({ stdout: "", stderr: "" }));
    const hasDrawtext = /\bdrawtext\b/.test(filters.stdout + filters.stderr);
    fontFile = args.fontFile ?? findFont();

    if (!hasDrawtext) {
      result.warnings = ["--frame: this ffmpeg has no drawtext filter (built without libfreetype), so the title bar shows no address"];
      fontFile = undefined;
    } else if (!fontFile) {
      result.warnings = ["--frame: no font found for the title bar's address; it is left out"];
    }
  }

  const used = new Set<string>();

  for (const tc of testCases) {
    const scenario = tc.story.scenario;

    if (tc.status !== "passed") {
      result.skipped.push({ scenario, reason: tc.status });
      continue;
    }

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "es-video-"));

    try {
      const input = recordingFile(tc, tmp, projectRoot);

      if (!input) {
        result.skipped.push({ scenario, reason: "no recording (featureVideo)" });
        continue;
      }

      // Playwright's WebM has no duration in its header, so the frames give it.
      const stats = await deps.ffmpeg([
        // freezedetect finds the still stretches the idle fast-forward plays faster; its noise floor
        // lets a small spinner count as still, which is the wait it is there to shorten.
        "-v", "info", "-i", input, "-vf",
        `negate,blackframe=amount=0:threshold=32,freezedetect=n=0.003:d=${(IDLE_HOLD_MS + IDLE_MIN_MS) / 1000}`,
        "-f", "null", "-",
      ]);

      const stream = parseVideoSize(stats.stderr);

      if (!stream) {
        throw new Error(`${input} has no video stream`);
      }

      const coverage = parseFrames(stats.stderr);
      const lead = trimLeadIn ? leadInSeconds(coverage) : 0;
      const fullMs = ((coverage.at(-1)?.t ?? 0) - lead) * 1000;
      const size = { width: stream.width - (stream.width % 2), height: stream.height - (stream.height % 2) };

      // Starting at a later step cuts everything before it, and drops the steps that came before.
      const leadMs = Math.round(lead * 1000);
      const uncut = videoManifest(tc, { name: "", size, durationMs: fullMs, trimmedMs: leadMs });
      const from = fromStep === undefined ? undefined : fromStepIndex(uncut.steps, fromStep);
      const cutMs = from === undefined ? 0 : uncut.steps[from]!.t;

      if (cutMs >= fullMs) {
        result.skipped.push({ scenario, reason: `--from-step ${fromStep} begins after the recording ends` });
        continue;
      }

      const trimmedMs = leadMs + cutMs;
      const cutDurationMs = fullMs - cutMs;

      const still = parseFreezes(stats.stderr, coverage.at(-1)?.t ?? 0).map((f) => ({
        from: f.start * 1000 - trimmedMs,
        to: f.end * 1000 - trimmedMs,
      }));

      const segments = idleSegments(still, cutDurationMs, { speed: idleSpeed });
      // The steps this video shows, in ms of the cut video.
      const shownSteps = uncut.steps.slice(from ?? 0);
      const stepsAt = shownSteps.map((s) => Math.max(0, s.t - cutMs));
      const lines: Array<SpokenLine> = [];

      if (narrate) {
        for (const s of shownSteps) {
          lines.push(await deps.speak!(`${s.keyword} ${s.text}`));
        }
      }

      const holds = narrate ? narrationHolds(stepsAt, lines.map((l) => l.durationMs), segments, cutDurationMs) : [];
      const durationMs = remapTime(segments, cutDurationMs, holds);

      let name = scenarioSlug(scenario);

      for (let n = 2; used.has(name); n++) {
        name = `${scenarioSlug(scenario)}-${n}`;
      }

      used.add(name);
      fs.mkdirSync(outputDir, { recursive: true });
      const video = path.join(outputDir, `${name}.mp4`);
      // H.264 in yuv420p plays everywhere, Safari and phones included; it needs even sizes.
      const encode = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", "-movflags", "+faststart", video];
      await deps.ffmpeg(
        // Only a single real-time segment can skip the graph: a recording that is all one still
        // stretch is a single segment too, and it must still play at its speed.
        segments.length === 1 && segments[0]!.speed === 1 && holds.length === 0
          ? [
              "-y", "-loglevel", "error", "-i", input, "-ss", (trimmedMs / 1000).toFixed(3), "-an",
              "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", ...encode,
            ]
          : ["-y", "-loglevel", "error", "-i", input, "-an", "-filter_complex", speedFilter(segments, trimmedMs, holds), "-map", "[out]", ...encode],
      );
      const manifest = path.join(outputDir, `${name}.video.json`);

      const written = videoManifest(tc, {
        name,
        size,
        durationMs,
        trimmedMs,
        remap: (ms) => remapTime(segments, ms, holds),
      });

      if (from !== undefined) {
        written.steps = written.steps.slice(from);
      }

      if (narrate) {
        const times = heldStepTimes(stepsAt, segments, holds);
        written.steps = written.steps.map((s, k) => ({ ...s, t: times[k] ?? s.t }));
      }

      const cues: Array<AudioCue> = sound
        ? soundCues(written, soundsDir!, { gain: narrate ? 0.6 : 1, clicks: clickVolume, keys: keyVolume })
        : [];

      lines.forEach((line, k) => cues.push({ file: line.file, t: written.steps[k]?.t ?? 0, volume: 1 }));

      if (cues.length > 0) {
        const mixed = path.join(tmp, "mixed.mp4");
        await deps.ffmpeg(mixArgs({ video, cues, out: mixed, durationMs }));
        fs.copyFileSync(mixed, video);
        written.audio = true;
      }

      fs.writeFileSync(manifest, `${JSON.stringify(written, null, 2)}\n`);
      const heldMs = holds.reduce((n, h) => n + h.ms, 0);

      const entry: VideoResult["written"][number] = {
        scenario,
        video,
        manifest,
        trimmedMs,
        idleSavedMs: Math.round(cutDurationMs - (durationMs - heldMs)),
        // Narration holds each step until its line is said, so only an unspoken video can overrun.
        overruns: narrate ? [] : stepOverruns(written),
        ...(narrate ? { narration: { lines: lines.length, heldMs } } : {}),
      };

      if (frame) {
        entry.framed = path.join(outputDir, `${name}.framed.mp4`);
        const backdrop = path.join(tmp, "background.png");
        await deps.ffmpeg(backgroundArgs(written, frameBackground ?? DEFAULT_FRAME_BACKGROUND, backdrop, backdropsDir));
        await deps.ffmpeg([
          "-y", "-loglevel", "error", "-i", video, "-loop", "1", "-i", backdrop, "-filter_complex",
          frameFilter(written, fontFile ? { fontFile, urlFiles: writeUrlFiles(written, tmp) } : {}),
          "-map", "[out]", ...(written.audio ? ["-map", "0:a", "-c:a", "copy"] : []),
          "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", entry.framed,
        ]);
      }

      if (contactSheet) {
        entry.contactSheet = path.join(outputDir, `${name}.sheet.jpg`);
        await deps.ffmpeg(contactSheetArgs(video, durationMs, entry.contactSheet));
      }

      if (withFrames) {
        const dir = path.join(outputDir, name);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        const { frames, commands } = frameCommands(written, video, dir);

        for (const command of commands) {
          await deps.ffmpeg(command);
        }

        entry.frames = frames;
      }

      result.written.push(entry);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  return result;
}

/**
 * One ffmpeg graph that plays each segment of the input, from `offsetMs`, at its speed and
 * joins them, holding the frame at each hold. Trim is frame-exact, so the joins land where the
 * manifest says they do.
 */
export function speedFilter(segments: Array<Segment>, offsetMs: number, holds: Array<Hold> = []): string {
  const sec = (ms: number) => ((ms + offsetMs) / 1000).toFixed(3);

  // Split segments at holds inside them, so each hold falls where a piece ends.
  const pieces = segments.flatMap((s) => {
    const cuts = [...new Set(holds.map((h) => h.at).filter((at) => at > s.from && at < s.to))].sort((a, b) => a - b);
    const edges = [s.from, ...cuts, s.to];

    return edges.slice(1).map((to, i) => ({ from: edges[i]!, to, speed: s.speed }));
  });

  const first = pieces[0]?.from ?? 0;
  // A hold before the first piece (steps that ran before the cut) holds its first frame.
  const held = (at: number) => holds.filter((h) => (at === first ? h.at <= first : h.at === at)).reduce((n, h) => n + h.ms, 0);

  // Each hold is its own stream: one frame, looped for its length at 30fps with timestamps set outright.
  // It shows the screen as its piece left it, the last frame before its point, since the frame at the
  // point belongs to the next step. Right after a cut no such frame may exist, so the first frame of the
  // range (eq(n,0)) stays in as a fallback. The leading hold has nothing before it and takes the first frame.
  const frame = (at: number) =>
    at > first
      ? `trim=start=${sec(Math.max(first, at - 1000))}:end=${sec(at + 1000)},select='lt(t,${sec(at)})+eq(n,0)',reverse,trim=end_frame=1`
      : `trim=start=${sec(first)},trim=end_frame=1`;

  const hold = (label: string, at: number, ms: number) =>
    `[0:v]${frame(at)},` +
    `loop=loop=${Math.max(1, Math.round((ms * 30) / 1000)) - 1}:size=1:start=0,setpts=N/30/TB[${label}]`;

  const parts: Array<string> = [];
  const labels: Array<string> = [];
  const add = (label: string, part: string) => (parts.push(part), labels.push(`[${label}]`));

  if (held(first) > 0) {
    add("h0", hold("h0", first, held(first)));
  }

  pieces.forEach((s, i) => {
    add(`s${i}`, `[0:v]trim=start=${sec(s.from)}:end=${sec(s.to)},setpts=(PTS-STARTPTS)/${s.speed}[s${i}]`);

    if (held(s.to) > 0) {
      add(`h${i + 1}`, hold(`h${i + 1}`, s.to, held(s.to)));
    }
  });

  return `${parts.join(";")};${labels.join("")}concat=n=${labels.length}:v=1:a=0,scale=trunc(iw/2)*2:trunc(ih/2)*2[out]`;
}
