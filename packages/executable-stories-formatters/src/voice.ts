/**
 * Narration for `executable-stories video --narrate`: each step's line spoken by a text-to-speech
 * voice, with its real length, so the video can hold a step on screen until its line is said.
 * ElevenLabs speaks the lines, and the cache in `cacheDir` keys them by voice, model and text, so
 * a re-run pays only for new or changed lines.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

/** A spoken line: the audio file and how long it plays. */
export interface SpokenLine {
  file: string;
  durationMs: number;
}

export type SpeakLine = (text: string) => Promise<SpokenLine>;

/** Jessica, a clear and neutral ElevenLabs voice. */
export const DEFAULT_VOICE = "cgSgspJ2msm6clMCkdW9";
export const DEFAULT_MODEL = "eleven_v4";

/** Steady delivery: lower stability over-acts. */
const SETTINGS = { stability: 0.85, similarity_boost: 0.8, style: 0 };

/** Silence after a line before the next one starts. */
const TAIL_MS = 250;

interface Answer {
  audio_base64: string;
  alignment?: { character_end_times_seconds?: Array<number> };
}

/**
 * Speaks lines with ElevenLabs' `with-timestamps` endpoint into `cacheDir`. The line's length is
 * its last character's end time. Rate limits and server errors are retried with backoff.
 */
export function elevenLabs({
  apiKey,
  cacheDir,
  voice = DEFAULT_VOICE,
  model = DEFAULT_MODEL,
  baseUrl = "https://api.elevenlabs.io",
  fetch = globalThis.fetch,
  retryWaitsMs = [2000, 6000, 15000],
}: {
  apiKey: string;
  cacheDir: string;
  voice?: string;
  model?: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  retryWaitsMs?: Array<number>;
}): SpeakLine {
  return async (text) => {
    const key = createHash("sha256").update(JSON.stringify(["elevenlabs", voice, model, text])).digest("hex").slice(0, 20);
    const file = path.join(cacheDir, `${key}.mp3`);
    const meta = path.join(cacheDir, `${key}.json`);

    if (fs.existsSync(file) && fs.existsSync(meta)) {
      return { file, durationMs: (JSON.parse(fs.readFileSync(meta, "utf8")) as { durationMs: number }).durationMs };
    }

    const url = `${baseUrl}/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=mp3_44100_128`;
    const body = JSON.stringify({ text, model_id: model, voice_settings: SETTINGS });

    for (const wait of [...retryWaitsMs, undefined]) {
      const response = await fetch(url, {
        method: "POST",
        headers: { "xi-api-key": apiKey, "content-type": "application/json" },
        body,
      });

      if (response.ok) {
        const answer = (await response.json()) as Answer;
        const ends = answer.alignment?.character_end_times_seconds ?? [];
        const durationMs = Math.round((ends.at(-1) ?? 0) * 1000) + TAIL_MS;
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.writeFileSync(file, Buffer.from(answer.audio_base64, "base64"));
        fs.writeFileSync(meta, JSON.stringify({ text, durationMs }));

        return { file, durationMs };
      }

      const retry = response.status === 429 || response.status >= 500;

      if (!retry || wait === undefined) {
        const hint =
          response.status === 401
            ? " Check ELEVENLABS_API_KEY."
            : response.status === 404
              ? ` The voice ${voice} is not in this account: add it from the Voice Library, or pass --voice.`
              : "";

        throw new Error(`${refusal(response.status, await response.text())}.${hint}`);
      }

      await new Promise((done) => setTimeout(done, wait));
    }

    throw new Error("ElevenLabs did not answer");
  };
}

/** ElevenLabs' error, as one sentence: its `detail.message` when the body has one. */
export function refusal(status: number, body: string): string {
  let message: unknown;

  try {
    const { detail } = JSON.parse(body) as { detail?: unknown };
    message = typeof detail === "object" && detail !== null && "message" in detail ? detail.message : detail;
  } catch {
    // Not JSON: the body itself says what went wrong.
  }

  const said = typeof message === "string" && message ? message : body.slice(0, 300);

  return `ElevenLabs said ${status}: ${said.trim().replace(/\.$/, "")}`;
}
