import { execFile, execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { ffmpegPath } from "executable-stories-core/utils/ffmpeg-path";
import {
  heldStepTimes,
  narrationHolds,
  remapTime,
  speedFilter,
  videoManifest,
  writeVideos,
  type VideoDeps,
} from "../src/video";
import { contactSheetArgs, mixArgs, soundCues } from "../src/video-audio";
import { backgroundArgs, listBackdrops, resolveBackground } from "../src/video-frame";
import { sounds } from "../src/generated/sounds";
import { elevenLabs, refusal } from "../src/voice";
import { stubs } from "./stubs";

const ffmpeg = ffmpegPath(import.meta.url);
const assetsDir = fileURLToPath(new URL("../assets", import.meta.url));
const backdropsDir = path.join(path.dirname(fileURLToPath(import.meta.resolve("executable-stories-backdrops/package.json"))), "images");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "es-video-audio-"));

const deps: VideoDeps = {
  ffmpeg: (args) =>
    new Promise((resolve, reject) =>
      execFile(ffmpeg, args, { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) =>
        err ? reject(new Error(stderr || err.message)) : resolve({ stdout, stderr })),
    ),
};

const lengthMs = (file: string) => {
  const [, h, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(spawnSync(ffmpeg, ["-i", file]).stderr.toString())!;

  return (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000;
};

const hasAudio = (file: string) => /Stream #.*Audio:/.test(spawnSync(ffmpeg, ["-i", file]).stderr.toString());

describe("narration holds", () => {
  const realTime = [{ from: 0, to: 10_000, speed: 1 }];

  it("holds a step at its end for as long as its line runs past it, plus a gap", () => {
    // Step 1 is on screen 1s and its line takes 2s; step 2 has 9s for a 1s line.
    const holds = narrationHolds([0, 1000], [2000, 1000], realTime, 10_000);
    expect(holds).toEqual([{ at: 1000, ms: 1300, step: 0 }]);
    // Footage after the hold moves on later; the hold's own frame is where the next step begins.
    expect(remapTime(realTime, 1000, holds)).toBe(2300);
    expect(remapTime(realTime, 999, holds)).toBe(999);
    expect(remapTime(realTime, 10_000, holds)).toBe(11_300);
  });

  it("counts a step's time on screen on the sped-up timeline", () => {
    // 0 to 8s plays at 8x: the step's 8s of footage is on screen for 1s.
    const fast = [{ from: 0, to: 8000, speed: 8 }, { from: 8000, to: 10_000, speed: 1 }];
    expect(narrationHolds([0, 8000], [1500, 0], fast, 10_000)).toEqual([{ at: 8000, ms: 800, step: 0 }]);
  });

  it("starts steps that share a time one after another, each after the holds before it", () => {
    // Two steps ran before the cut, both at 0, then a third at 2s.
    const steps = [0, 0, 2000];
    const holds = narrationHolds(steps, [1000, 1000, 500], realTime, 10_000);
    // The first step's line runs over the second's zero time on screen; the second has 2s for its line.
    expect(holds).toEqual([{ at: 0, ms: 1300, step: 0 }]);
    expect(heldStepTimes(steps, realTime, holds)).toEqual([0, 1300, 3300]);
  });

  it("holds the first frame for steps before the cut, and the frame where a piece ends", () => {
    expect(
      speedFilter([{ from: 0, to: 4000, speed: 1 }], 500, [
        { at: 0, ms: 1300 },
        { at: 2000, ms: 700 },
        { at: 4000, ms: 250 },
      ]),
    ).toBe(
      "[0:v]trim=start=0.500,trim=end_frame=1,loop=loop=38:size=1:start=0,setpts=N/30/TB[h0];" +
        "[0:v]trim=start=0.500:end=2.500,setpts=(PTS-STARTPTS)/1[s0];" +
        // A later hold shows the last frame before its point; the frame at it is the next step's.
        "[0:v]trim=start=1.500:end=3.500,select='lt(t,2.500)+eq(n,0)',reverse,trim=end_frame=1,loop=loop=20:size=1:start=0,setpts=N/30/TB[h1];" +
        "[0:v]trim=start=2.500:end=4.500,setpts=(PTS-STARTPTS)/1[s1];" +
        "[0:v]trim=start=3.500:end=5.500,select='lt(t,4.500)+eq(n,0)',reverse,trim=end_frame=1,loop=loop=7:size=1:start=0,setpts=N/30/TB[h2];" +
        "[h0][s0][h1][s1][h2]concat=n=5:v=1:a=0,scale=trunc(iw/2)*2:trunc(ih/2)*2[out]",
    );
  });

  // Filters change between ffmpeg releases, so run the bundled one and any on PATH.
  const onPath = (() => {
    try {
      return execFileSync("ffmpeg", ["-version"]) && "ffmpeg";
    } catch {
      return undefined;
    }
  })();

  it.each([...new Set([ffmpeg, onPath].filter((f): f is string => !!f))])(
    "keeps every hold when two fall between the same two frames (%s)",
    (bin) => {
      const dir = tmp();
      const src = path.join(dir, "in.mp4");
      execFileSync(bin, ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x240:d=1:r=25", "-pix_fmt", "yuv420p", src]);
      const out = path.join(dir, "out.mp4");
      const graph = speedFilter([{ from: 0, to: 1000, speed: 1 }], 0, [{ at: 500, ms: 1000 }, { at: 510, ms: 1000 }]);
      execFileSync(bin, ["-v", "error", "-i", src, "-filter_complex", graph, "-map", "[out]", "-pix_fmt", "yuv420p", out], { timeout: 30_000 });
      expect(Math.abs(lengthMs(out) - 3000)).toBeLessThan(120);
    },
  );

  it.each([...new Set([ffmpeg, onPath].filter((f): f is string => !!f))])(
    "keeps holds that fall after a cut but before its first frame (%s)",
    (bin) => {
      const dir = tmp();
      const src = path.join(dir, "in.mp4");
      execFileSync(bin, ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x240:d=1:r=25", "-pix_fmt", "yuv420p", src]);
      const out = path.join(dir, "out.mp4");
      // At 25fps the cut at 125ms leaves no frame before 160ms.
      const graph = speedFilter([{ from: 125, to: 1000, speed: 1 }], 0, [{ at: 130, ms: 1000 }, { at: 135, ms: 1000 }]);
      execFileSync(bin, ["-v", "error", "-i", src, "-filter_complex", graph, "-map", "[out]", "-pix_fmt", "yuv420p", out], { timeout: 30_000 });
      expect(Math.abs(lengthMs(out) - 2875)).toBeLessThan(120);
    },
  );

  it.each([...new Set([ffmpeg, onPath].filter((f): f is string => !!f))])(
    "holds the screen before a step's point, not the next step's screen (%s)",
    (bin) => {
      const dir = tmp();
      const src = path.join(dir, "in.mp4");
      // The screen turns blue at 520ms, where the next step begins.
      execFileSync(bin, ["-v", "error", "-f", "lavfi", "-i", "color=red:s=64x64:r=25:d=0.52", "-f", "lavfi", "-i", "color=blue:s=64x64:r=25:d=0.48",
        "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0", "-pix_fmt", "yuv420p", src]);
      const out = path.join(dir, "out.mp4");
      const graph = speedFilter([{ from: 0, to: 1000, speed: 1 }], 0, [{ at: 520, ms: 1000 }]);
      execFileSync(bin, ["-v", "error", "-i", src, "-filter_complex", graph, "-map", "[out]", "-pix_fmt", "yuv420p", out], { timeout: 30_000 });
      const [r, , b] = execFileSync(bin, ["-v", "error", "-ss", "1.0", "-i", out, "-frames:v", "1", "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
      expect(r).toBeGreaterThan(b!);
      expect(Math.abs(lengthMs(out) - 2000)).toBeLessThan(120);
    },
  );

  it.each([...new Set([ffmpeg, onPath].filter((f): f is string => !!f))])(
    "holds the final frame at the end, even one that changes in the last 40ms (%s)",
    (bin) => {
      const dir = tmp();
      const src = path.join(dir, "in.mp4");
      // 24 red frames then one blue frame at 25fps.
      execFileSync(bin, ["-v", "error", "-f", "lavfi", "-i", "color=red:s=64x64:r=25:d=0.96", "-f", "lavfi", "-i", "color=blue:s=64x64:r=25:d=0.04",
        "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0", "-pix_fmt", "yuv420p", src]);
      const out = path.join(dir, "out.mp4");
      const graph = speedFilter([{ from: 0, to: 1000, speed: 1 }], 0, [{ at: 1000, ms: 1000 }]);
      execFileSync(bin, ["-v", "error", "-i", src, "-filter_complex", graph, "-map", "[out]", "-pix_fmt", "yuv420p", out], { timeout: 30_000 });
      const [r, , b] = execFileSync(bin, ["-v", "error", "-ss", "1.5", "-i", out, "-frames:v", "1", "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
      expect(b).toBeGreaterThan(r!);
    },
  );
});

describe("sounds", () => {
  it("plays a click per click, not per focus, alternating two recordings", () => {
    const cues = soundCues(
      {
        clicks: [
          { t: 100, x: 0, y: 0, kind: "click" },
          { t: 200, x: 0, y: 0, kind: "focus" },
          { t: 300, x: 0, y: 0, kind: "click" },
        ],
      },
      "s",
    );

    expect(cues).toEqual([
      { file: path.join("s", "click-1.wav"), t: 100, volume: 1 },
      { file: path.join("s", "click-2.wav"), t: 300, volume: 1 },
    ]);
  });

  it("gives space and Enter their own sounds and rotates the rest through eight keys", () => {
    const cues = soundCues(
      { clicks: [], keys: [{ t: 0, key: "key" }, { t: 80, key: "space" }, { t: 160, key: "key" }, { t: 240, key: "enter" }] },
      "s",
    );

    expect(cues.map((c) => path.basename(c.file))).toEqual(["key-1.wav", "space.wav", "key-2.wav", "enter.wav"]);
  });

  it("plays a fill as a burst of keys that ends as its text appears, capped at twelve", () => {
    const cues = soundCues({ clicks: [], keys: [{ t: 2000, key: "key", count: 40 }] }, "s");
    expect(cues).toHaveLength(12);
    expect(cues.at(-1)!.t).toBe(2000);
    expect(cues[0]!.t).toBe(2000 - 11 * 70);
    // A fill at the very start never plays before the video.
    expect(soundCues({ clicks: [], keys: [{ t: 100, key: "key", count: 4 }] }, "s")[0]!.t).toBe(0);
  });

  it("scales clicks and keys on their own, and leaves a kind out at 0", () => {
    const manifest = {
      clicks: [{ t: 100, x: 0, y: 0, kind: "click" as const }],
      keys: [{ t: 200, key: "key" as const }, { t: 300, key: "enter" as const }],
    };

    expect(soundCues(manifest, "s", { clicks: 0.5, keys: 2 }).map((c) => c.volume)).toEqual([0.5, 1.4, 1.6]);
    expect(soundCues(manifest, "s", { keys: 0 }).map((c) => path.basename(c.file))).toEqual(["click-1.wav"]);
    expect(soundCues(manifest, "s", { clicks: 0 }).map((c) => path.basename(c.file))).toEqual(["key-1.wav", "enter.wav"]);
    expect(soundCues(manifest, "s", { gain: 0.6, clicks: 0.5 })[0]?.volume).toBeCloseTo(0.3);
  });

  it("reads each file once and splits it for its cues, cut to the video's length", () => {
    const args = mixArgs({
      video: "v.mp4",
      out: "o.mp4",
      durationMs: 4000,
      cues: [
        { file: "a.wav", t: 100, volume: 1 },
        { file: "b.wav", t: 200, volume: 0.7 },
        { file: "a.wav", t: 300.4, volume: 1 },
      ],
    });

    expect(args.filter((_, i) => args[i - 1] === "-i")).toEqual(["v.mp4", "a.wav", "b.wav"]);
    const graph = args[args.indexOf("-filter_complex") + 1];
    expect(graph).toBe(
      "[1:a]asplit=2[f0s0][f0s1];" +
        "[f0s0]adelay=100|100,volume=1.00,apad[c0];" +
        "[f0s1]adelay=300|300,volume=1.00,apad[c1];" +
        "[2:a]asplit=1[f1s0];[f1s0]adelay=200|200,volume=0.70,apad[c2];" +
        "[c0][c1][c2]amix=inputs=3,volume=3,alimiter=limit=0.95[aout]",
    );
    expect(args.slice(args.indexOf("-t"), args.indexOf("-t") + 2)).toEqual(["-t", "4.000"]);
  });

  it("ships every sound it names, embedded for the standalone binary", () => {
    const cues = soundCues(
      {
        clicks: [{ t: 0, x: 0, y: 0, kind: "click" }, { t: 1, x: 0, y: 0, kind: "click" }],
        keys: [{ t: 0, key: "key", count: 8 }, { t: 0, key: "space" }, { t: 0, key: "enter" }],
      },
      path.join(assetsDir, "sounds"),
    );

    for (const c of cues) {
      expect(fs.existsSync(c.file), c.file).toBe(true);
    }

    const wavs = fs.readdirSync(path.join(assetsDir, "sounds")).filter((f) => f.endsWith(".wav")).sort();
    expect(Object.keys(sounds).sort()).toEqual(wavs);
  });
});

describe("contact sheet", () => {
  it("spreads 24 frames over the video", () => {
    expect(contactSheetArgs("v.mp4", 12_000, "s.jpg")).toContain("fps=1/0.500,scale=480:-2,tile=4x6");
    // A very short video still samples no faster than ten frames a second.
    expect(contactSheetArgs("v.mp4", 600, "s.jpg")).toContain("fps=1/0.100,scale=480:-2,tile=4x6");
  });
});

describe("backdrops", () => {
  const backdrops = backdropsDir;

  it("takes a colour, a gradient, a named backdrop, or an image file", () => {
    expect(resolveBackground("#112233", backdrops)).toEqual({ colour: { from: "0x112233" } });
    expect(resolveBackground("dusk-corners", backdrops)).toEqual({ image: path.join(backdrops, "dusk-corners.jpg") });
    expect(resolveBackground(path.join(backdrops, "sky.jpg"), undefined)).toEqual({ image: path.join(backdrops, "sky.jpg") });
    expect(resolveBackground("no-such-backdrop", backdrops)).toBeUndefined();
    expect(resolveBackground("notes.txt", backdrops)).toBeUndefined();
    expect(listBackdrops(backdrops)).toContain("sky");
    expect(listBackdrops(backdrops)).toHaveLength(22);
  });

  it("scales an image to cover the framed size and crops it to fit", () => {
    const args = backgroundArgs({ width: 1000, height: 500 }, "sky", "bg.png", backdrops);
    expect(args).toContain(path.join(backdrops, "sky.jpg"));
    expect(args).toContain("scale=1120:654:force_original_aspect_ratio=increase,crop=1120:654");
  });
});

describe("elevenLabs", () => {
  const answer = (endS: number) =>
    new Response(JSON.stringify({ audio_base64: Buffer.from("mp3").toString("base64"), alignment: { character_end_times_seconds: [0.2, endS] } }));

  it("speaks a line once, measures it from its last character, and serves it from the cache after", async () => {
    const cacheDir = tmp();
    const fetch = vi.fn(async () => answer(1.5));
    const speak = elevenLabs({ apiKey: "k", cacheDir, voice: "v1", fetch });
    const first = await speak("Given a basket");
    expect(first.durationMs).toBe(1750);
    expect(fs.readFileSync(first.file, "utf8")).toBe("mp3");
    expect(await speak("Given a basket")).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/v1/text-to-speech/v1/with-timestamps");
    expect((init.headers as Record<string, string>)["xi-api-key"]).toBe("k");
    // Another voice is another recording.
    await elevenLabs({ apiKey: "k", cacheDir, voice: "v2", fetch })("Given a basket");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retries a rate limit, and reports a refusal in ElevenLabs' words", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(answer(1));

    expect((await elevenLabs({ apiKey: "k", cacheDir: tmp(), fetch, retryWaitsMs: [0] })("x")).durationMs).toBe(1250);

    const refused = vi.fn(async () => new Response(JSON.stringify({ detail: { message: "Invalid API key." } }), { status: 401 }));
    await expect(elevenLabs({ apiKey: "k", cacheDir: tmp(), fetch: refused })("x")).rejects.toThrow(
      "ElevenLabs said 401: Invalid API key. Check ELEVENLABS_API_KEY.",
    );
    expect(refusal(500, "plain text")).toBe("ElevenLabs said 500: plain text");
  });
});

describe("video with sound and narration", () => {
  const signUp = [
    { keyword: "Given" as const, text: "the sign up page", startedAtMs: 10_100 },
    { keyword: "When" as const, text: "Lena types her name", startedAtMs: 11_000 },
    { keyword: "Then" as const, text: "she is welcomed", startedAtMs: 11_500 },
  ];

  const recorded = (file: string, steps = signUp) =>
    stubs.testCaseResult({
      status: "passed",
      attachments: [{ name: "video", mediaType: "video/webm", body: file, contentEncoding: "IDENTITY", external: true }],
      story: stubs.storyMeta({
        scenario: "Lena signs up",
        startedAtMs: 10_000,
        steps,
        recording: {
          startedAtMs: 10_000,
          viewport: { width: 320, height: 240 },
          attention: [{ at: 10_500, x: 100, y: 100, kind: "click" }],
          keys: [{ at: 11_200, key: "key", count: 4 }, { at: 11_400, key: "enter" }],
        },
      }),
    });

  it("notes each key typed in the manifest, on the video's timeline", () => {
    const manifest = videoManifest(recorded("x"), { name: "n", size: { width: 320, height: 240 }, durationMs: 3000, trimmedMs: 0 });
    expect(manifest.keys).toEqual([
      { t: 1200, key: "key", count: 4 },
      { t: 1400, key: "enter" },
    ]);
  });

  it("holds each step until its line is said, and mixes the lines and sounds into the MP4", async () => {
    const dir = tmp();
    const webm = path.join(dir, "in.webm");
    execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x240:d=3:r=25", "-c:v", "libvpx", webm]);

    // Every line is a 1.2s tone.
    const speak = vi.fn(async (text: string) => {
      const file = path.join(dir, `${text.length}.wav`);
      execFileSync(ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=1.2", file]);

      return { file, durationMs: 1200 };
    });

    const out = path.join(dir, "out");

    const { written } = await writeVideos(
      {
        testCases: [recorded(webm)],
        outputDir: out,
        trimLeadIn: false,
        idleSpeed: 1,
        sound: true,
        narrate: true,
        contactSheet: true,
        frame: true,
        frameBackground: "dusk-corners",
        soundsDir: path.join(assetsDir, "sounds"),
        backdropsDir,
      },
      { ...deps, speak },
    );

    expect(speak.mock.calls.map(([line]) => line)).toEqual([
      "Given the sign up page",
      "When Lena types her name",
      "Then she is welcomed",
    ]);
    const manifest = JSON.parse(fs.readFileSync(written[0]!.manifest, "utf8"));
    expect(manifest.audio).toBe(true);
    // Each step now lasts at least its 1.2s line plus the 0.3s gap.
    const starts = manifest.steps.map((s: { t: number }) => s.t);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1500);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(1500);
    expect(manifest.durationMs - starts[2]).toBeGreaterThanOrEqual(1500);
    expect(written[0]!.overruns).toEqual([]);
    expect(written[0]!.narration!.lines).toBe(3);
    expect(written[0]!.narration!.heldMs).toBeGreaterThan(1500);
    // Holds lengthen the video; they are not idle time sped up.
    expect(written[0]!.idleSavedMs).toBe(0);
    // The held video is as long as its manifest says, and carries the sound.
    expect(Math.abs(lengthMs(written[0]!.video) - manifest.durationMs)).toBeLessThan(120);
    expect(hasAudio(written[0]!.video)).toBe(true);
    expect(hasAudio(written[0]!.framed!)).toBe(true);
    expect(fs.statSync(written[0]!.contactSheet!).size).toBeGreaterThan(1000);
  }, 60_000);

  it("holds nothing without narration, however close the steps", async () => {
    const dir = tmp();
    const webm = path.join(dir, "in.webm");
    execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x240:d=3:r=25", "-c:v", "libvpx", webm]);
    const quick = [100, 200, 300, 400].map((t, k) => ({ keyword: "When" as const, text: `step ${k}`, startedAtMs: 10_000 + t }));
    const { written } = await writeVideos({ testCases: [recorded(webm, quick)], outputDir: dir, trimLeadIn: false, idleSpeed: 1 }, deps);
    const manifest = JSON.parse(fs.readFileSync(written[0]!.manifest, "utf8"));
    expect(manifest.steps.map((s: { t: number }) => s.t)).toEqual([100, 200, 300, 400]);
    expect(Math.abs(lengthMs(written[0]!.video) - 3000)).toBeLessThan(120);
  }, 60_000);

  it("needs a voice to narrate and the assets to play sounds", async () => {
    await expect(writeVideos({ testCases: [], outputDir: tmp(), narrate: true }, deps)).rejects.toThrow("narrate needs a voice");
    await expect(writeVideos({ testCases: [], outputDir: tmp(), sound: true }, deps)).rejects.toThrow("sound needs soundsDir");
    await expect(writeVideos({ testCases: [], outputDir: tmp(), frame: true, frameBackground: "sky" }, deps)).rejects.toThrow(
      "npm i -D executable-stories-backdrops",
    );
    // A colour written without its # is still a colour.
    await expect(writeVideos({ testCases: [], outputDir: tmp(), frame: true, frameBackground: "facade" }, deps)).resolves.toBeDefined();
  });
});
