/**
 * Sound for `executable-stories video`: a click on every click and a key on every key typed
 * (`--sound`), narration placed on each step (`--narrate`), mixed into the MP4 with ffmpeg.
 * Also the contact sheet (`--contact-sheet`): the whole video as one image an agent reads in
 * one look. Times come from the manifest, so the sounds land on the frames they belong to.
 */

import * as path from "node:path";
import type { VideoManifest } from "./video";

/** One sound to play: a file, ms into the video, and its gain. */
export interface AudioCue {
  file: string;
  t: number;
  volume: number;
}

const CLICKS = ["click-1.wav", "click-2.wav"];
const KEYS = Array.from({ length: 8 }, (_, i) => `key-${i + 1}.wav`);

/** A person types a key about every 70ms. */
const TYPING_GAP_MS = 70;

/** A fill of any length sounds like a short burst, not a whole paragraph typed. */
const FILL_KEYS_MAX = 12;

/**
 * The clicks and keystrokes as cues, from the files in `soundsDir`. Clicks alternate between two
 * recordings and keys rotate through eight, so a run of them does not sound like a loop. A fill
 * puts its text in at once, so its keys play as a burst that ends as the text appears.
 * `clicks` and `keys` scale each kind (1 as recorded); 0 leaves that kind out.
 */
export function soundCues(
  manifest: Pick<VideoManifest, "clicks" | "keys">,
  soundsDir: string,
  { gain = 1, clicks = 1, keys = 1 }: { gain?: number; clicks?: number; keys?: number } = {},
): Array<AudioCue> {
  const at = (name: string) => path.join(soundsDir, name);

  return [
    ...(clicks === 0 ? [] : clickCues(manifest.clicks, at, clicks * gain)),
    ...(keys === 0 ? [] : keyCues(manifest.keys ?? [], at, keys * gain)),
  ].sort((a, b) => a.t - b.t);
}

function clickCues(clicks: VideoManifest["clicks"], at: (name: string) => string, volume: number): Array<AudioCue> {
  return clicks
    .filter((c) => c.kind === "click")
    .map((c, i) => ({ file: at(CLICKS[i % CLICKS.length]!), t: c.t, volume }));
}

function keyCues(keys: NonNullable<VideoManifest["keys"]>, at: (name: string) => string, volume: number): Array<AudioCue> {
  const cues: Array<AudioCue> = [];
  let n = 0;

  for (const k of keys) {
    if (k.key !== "key") {
      cues.push({ file: at(`${k.key}.wav`), t: k.t, volume: 0.8 * volume });
      continue;
    }

    const count = Math.min(k.count ?? 1, FILL_KEYS_MAX);

    for (let j = 0; j < count; j++) {
      const t = Math.max(0, k.t - (count - 1 - j) * TYPING_GAP_MS);
      cues.push({ file: at(KEYS[n++ % KEYS.length]!), t, volume: 0.7 * volume });
    }
  }

  return cues;
}

const sec = (ms: number) => (Math.max(0, ms) / 1000).toFixed(3);

/**
 * ffmpeg arguments that lay `cues` over `video` and write `out`: the picture copied as it is,
 * the sound encoded as AAC and cut to the video's length. Each file is read once and split for
 * its cues; the mix keeps each cue at its own level and a limiter stops overlapping cues clipping.
 * The filters stick to options that ffmpeg builds from 2018 on have, as `@ffmpeg-installer/ffmpeg` ships one.
 */
export function mixArgs({
  video,
  cues,
  out,
  durationMs,
}: {
  video: string;
  cues: Array<AudioCue>;
  out: string;
  durationMs: number;
}): Array<string> {
  if (cues.length === 0) {
    throw new Error("mixArgs needs at least one cue");
  }

  const files = [...new Set(cues.map((c) => c.file))];
  const parts: Array<string> = [];
  const labels: Array<string> = [];
  files.forEach((file, k) => {
    const mine = cues.filter((c) => c.file === file);
    parts.push(`[${k + 1}:a]asplit=${mine.length}${mine.map((_, j) => `[f${k}s${j}]`).join("")}`);
    mine.forEach((c, j) => {
      const label = `c${labels.length}`;
      const delay = Math.max(0, Math.round(c.t));
      parts.push(`[f${k}s${j}]adelay=${delay}|${delay},volume=${c.volume.toFixed(2)},apad[${label}]`);
      labels.push(label);
    });
  });
  parts.push(
    // Padded inputs never drop out, so amix divides each by the input count; volume undoes that.
    `${labels.map((l) => `[${l}]`).join("")}amix=inputs=${labels.length},volume=${labels.length},` +
      `alimiter=limit=0.95[aout]`,
  );

  return [
    "-y", "-loglevel", "error", "-i", video,
    ...files.flatMap((f) => ["-i", f]),
    "-filter_complex", parts.join(";"),
    "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
    "-t", sec(durationMs), "-movflags", "+faststart", out,
  ];
}

/** Contact sheet grid: 4 across, 6 down. */
const ACROSS = 4;
const DOWN = 6;

/**
 * ffmpeg arguments for a contact sheet: 24 frames spread evenly over the video, each 480 pixels
 * wide, tiled into one JPG. One image shows whether the whole video went where it should.
 */
export function contactSheetArgs(video: string, durationMs: number, out: string): Array<string> {
  const every = Math.max(durationMs / 1000 / (ACROSS * DOWN), 0.1);

  return [
    "-y", "-loglevel", "error", "-i", video,
    "-vf", `fps=1/${every.toFixed(3)},scale=480:-2,tile=${ACROSS}x${DOWN}`,
    "-frames:v", "1", "-q:v", "3", out,
  ];
}
