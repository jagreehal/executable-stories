---
name: demo-video
description: Build a narrated demo video from a run's storyboard frames and step text.
disable-model-invocation: true
---

# Demo Video

A video is the least checkable artifact you can ship. Nobody diffs it, nothing fails when
it goes wrong, and it keeps playing confidently for months after the behaviour moved.

That is survivable on exactly one condition: **the video is generated from a run, never
filmed by hand.** The scenes are screenshots a passing scenario produced. The narration is
the step text. Regenerating is one command, so a stale video is a bug you fix rather than a
recording you re-shoot.

If you find yourself driving a browser to capture scenes, stop. You are filming a second
run that nothing verified, next to a real one that already has the frames.

## What you do not build

| Piece | Already there |
| --- | --- |
| Scene list, in order | `deriveStoryboard()` in `executable-stories-core`, or the steps in the StoryReport JSON |
| Narration script | the step's `text` |
| Screen recording | Playwright `story.init({ page }, testInfo, { featureVideo: true })` promotes the `.webm` with no per-test call (needs `video: "on"` in the Playwright config) |
| MP4, trimmed, with step times | `executable-stories video reports/raw-run.json` → `reports/video/<scenario>.mp4` + `.video.json` (clicks, focused fields, `steps[].t`). `--from-step when` leaves sign-in and setup off camera. Plays in real time; `--idle-speed 8` plays still stretches past 1.5s 8x faster; `pages[]` gives Remotion a title bar with the address, and taps on a touch device get a fingertip instead of an arrow. `--frame` writes a framed copy (click rings, title bar, background) for videos that skip Remotion |
| Click and key sounds | `video --sound` mixes a click on every click and a key on every key typed into the MP4 (a fill plays as a short burst). `--click-volume <n>` and `--key-volume <n>` (0 to 2, default 1) set each; `--key-volume 0` gives clicks only. Remotion plays that track; it no longer mutes the clip once the manifest says `audio: true` |
| Narration in time with the picture | `video --narrate` speaks each step with ElevenLabs (`ELEVENLABS_API_KEY`, `--voice <id>`) and holds the step's last frame until its line is said, so the voice never talks over the next step. Lines are cached in `video/.voice-cache`; a re-run pays only for changed steps |
| The whole video on one image | `video --contact-sheet` → `<scenario>.sheet.jpg`, 24 frames in a 4×6 grid |
| A check that the video shows what each step claims | `video --frames` → `reports/video/<scenario>/step-NN.jpg` (each step as it ends) and `step-NN-click.jpg` (its click, ringed) |
| Steps too short to narrate | `video` warns per step ("narration overrun") before you pay for any TTS. With `--narrate` there is nothing to warn about: the step is held instead |
| Step captions over the recording | `StoryRecordingVideo` in `executable-stories-remotion`, from that manifest |
| Attaching the file | `story.video({ path, caption, poster })` |
| Shipping the file | `--asset-mode copy` bundles referenced local media into `assets/` beside the report and rewrites the paths (`html`, `markdown`, `astro-markdown`) |
| Hosting | the user's, already: it is a folder. Or `executable-stories share` |

So this skill is TTS plus ffmpeg, or TTS plus Remotion when the user wants motion. No
uploader, no bucket, no CDN code.

If the ask is just "show the app running", there may be nothing to build at all: turn on
`featureVideo` and you have a playable walkthrough in the report today. Narration is the
only reason to go further.

If the ask is a silent loop for a README or a docs page, `executable-stories video
reports/raw-run.json` writes an MP4 per recorded scenario. Convert it with
[gifski](https://gif.ski) if the page only takes a GIF.

## Decide the path first

The doc entry is declared while the test runs; the MP4 is produced after it. So the path is
a convention agreed up front, not a discovery:

```ts
story.video({
  path: `reports/video/${scenarioId}.mp4`,
  caption: "Narrated walkthrough",
});
```

The first run references a file that does not exist yet, so it needs
`--allow-missing-assets` (it warns instead of failing). Every run after that bundles clean.

## 1. Pull the frames

```bash
executable-stories format reports/raw-run.json --format story-report-json \
  --output-dir reports --output-name index

jq -r --arg id "$SCENARIO_ID" '
  .features[].scenarios[] | select(.id == $id) | .steps[]
  | [ .keyword, .text, ((.docEntries[]? | select(.kind == "screenshot") | .path) // "") ]
  | @tsv' reports/index.story-report.json
```

That is the storyboard: one line per step, with the screenshot when the step captured one.

- A step with no screenshot has no frame. Skip it, and fold its text into the next frame's
  narration so the sentence still lands.
- A scenario with no screenshots at all has nothing to show. Say so and stop. The fix is
  `story.screenshot()` in the test, not a picture you draw.
- Only use scenarios that **passed**. A frame from a failing step is a screenshot of the
  bug, which is a fine thing to show a developer and the wrong thing to put in a demo.

## 2. Write the narration from the steps

The step text is already a sentence in the domain's language, written by whoever specified
the behaviour. Light polish is fine: expand an abbreviation, join a `Given` and its `And`,
drop the keyword when it reads awkwardly aloud.

What you must not do is add a claim. A sentence like "and this scales to thousands of
concurrent users" has no scenario behind it, and once it is spoken over a screenshot nobody
can tell it apart from the sentences that do. If the demo needs a claim the suite does not
make, either write the scenario or leave the claim out.

## 3. Generate the audio

For a Playwright recording, `executable-stories video --narrate` does this step and the next:
it speaks each step's line, holds the step on screen until the line ends, and mixes the
voice into the MP4. Polish the step text in the test, not in a script beside it, so the next
run says the same thing. The rest of this section is for storyboards made of screenshots.

Zero-key defaults, one file per frame:

```bash
# macOS
say -o reports/video/frame-01.aiff "Given a customer with an expired card."

# Linux
espeak-ng -w reports/video/frame-01.wav "Given a customer with an expired card."
```

A hosted voice sounds better and swaps in at the same seam. Whatever you use:

- **Generate sequentially, never in parallel.** Hosted TTS APIs commonly reject concurrent
  requests from one key, sometimes with an error about the token rather than the rate.
  Chain the calls with `&&`.
- **Check the file size after every call.** A real clip is tens of kilobytes. A file of a
  few bytes is an error response that the pipeline will happily encode into silence. Fail
  loudly instead.
- **Watch the per-request character limit** (typically ~2,000). Split long narration and
  concatenate the clips.

Example of a hosted call, as one shape among many rather than the contract:

```bash
curl -s -X POST "https://api.inworld.ai/tts/v1/voice" \
  -H "Authorization: Basic ${INWORLD_API_KEY}" -H "Content-Type: application/json" \
  -d '{"text":"...","voiceId":"...","modelId":"inworld-tts-1.5-max",
       "audioConfig":{"audioEncoding":"MP3","sampleRateHertz":22050}}' \
  | jq -r '.audioContent' | base64 --decode > reports/video/frame-01.mp3
```

## 4. Stitch

One still per frame, held for the length of its audio:

```bash
ffmpeg -loop 1 -i frame-01.png -i frame-01.aiff \
  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" \
  -c:v libx264 -tune stillimage -c:a aac -ar 22050 -b:a 128k \
  -pix_fmt yuv420p -shortest -y frame-01.mp4
```

The `scale` filter is not decoration: `yuv420p` needs even dimensions, and a screenshot at
an odd pixel width makes `libx264` fail with an error that reads like a codec problem.

Then concatenate:

```bash
printf "file 'frame-01.mp4'\nfile 'frame-02.mp4'\n" > concat.txt
ffmpeg -f concat -safe 0 -i concat.txt -c copy -y "reports/video/${SCENARIO_ID}.mp4"
```

Frames must share dimensions for `-c copy` to work. Playwright screenshots from one project
already do; a mixed set needs a common `scale` in the per-frame command.

**Delegate this step to a background subagent.** TTS and ffmpeg emit hundreds of lines that
teach nobody anything, and there is no reason for them to occupy the conversation. Hand the
subagent the frame list, the narration lines, and the output path.

## 4b. Or render with Remotion

Pick Remotion when the user wants motion on top of stills: animated `story.state()` cards,
captions that appear line by line, a title card, zoom toward clicks. It also handles
scenarios with no screenshots at all, because a state snapshot is a frame too. The project
already has a Remotion app, or the user agrees to add one (`npx create-video@latest`); check
whether Remotion's license applies to them before you add it.

`executable-stories-remotion` holds the composition, so you write props, not scenes:

```bash
npm i executable-stories-remotion
executable-stories format reports/raw-run.json --format story-report-json \
  --output-dir public --output-name index
```

```tsx
const fromRun = (scenario: string): CalculateMetadataFunction<StoryVideoProps> => async () => {
  const report = (await (await fetch(staticFile('index.story-report.json'))).json()) as StoryReport;
  const props = storyVideoProps({ report, scenario, resolveAsset: staticFile });
  // Voiceover: each scene plays its clip from step 3 for the clip's length (ffprobe it).
  props.scenes.forEach((scene, i) => {
    scene.audio = staticFile(`video/frame-${i + 1}.mp3`);
    scene.seconds = clipSeconds[i];
  });

  return { props, durationInFrames: storyVideoFrames(props, 30) };
};
```

`<StoryVideo>` is the component; `npx remotion render <id> reports/video/${SCENARIO_ID}.mp4`
writes the file the `story.video()` path expects. `storyVideoProps` already applies the rules
from step 1: passed scenarios only, frameless steps fold into the next scene, and it throws on
a scenario with no frames.

For showcase recordings, `executable-stories-showcase record` writes a `<name>.video.json`
next to each video, and `<RecordingVideo>` cuts several into one video, captioned, with the
camera zooming to each click. `apps/remotion-example` in this repo
renders both from its own run (`pnpm --filter remotion-example video`). Install Remotion's own
skills (`npx skills add remotion-dev/skills`) for anything past these two compositions.

For a Playwright recording, `executable-stories video --frames` writes the manifest
`<StoryRecordingVideo>` reads, plus a still per step. **Read every still before you
render.** `step-NN.jpg` is the step's last frame: a Then must show its outcome there, or the
video proves nothing. `step-NN-click.jpg` rings the click: the ring must sit on the control
the step names. Pass `cursor: true` for a pointer, since Playwright draws none (leave it off
for showcase recordings, which draw their own).

## Directing

The run decides what happens on screen. These choices decide how it reads.

- **Line length.** A voice says about 2.6 words a second. A step that reads
  "When Lena submits the form" takes two seconds; a step on screen for half a second gets
  held for the rest under `--narrate`, which reads as a pause. Short, plain step text keeps
  the video moving.
- **Zoom or magnify.** `highlight="magnify"` on `StoryRecordingVideo` or `RecordingVideo`
  lifts the clicked control out under a lens over the dimmed page, so the viewer keeps the
  whole page in view. Prefer it for short clips where each click matters. A flow with a click
  every second magnifies everything and points at nothing: keep the zoom, or start later
  with `--from-step`.
- **Sound.** Turn on `--sound` for a demo someone will watch with audio. Leave it off for a
  loop that plays muted on a docs page or turns into a GIF, where it only adds bytes.
- **Backdrop.** `--frame-background` and the Remotion `backdrop` prop take one of the 22 images
  in `executable-stories-backdrops` (`npm i -D executable-stories-backdrops`; `dusk-corners`,
  `sky`, `glacier-wave`...) or your own file. Pick one whose colour the
  app does not use, so the window stands out from it; a dark app sits better on a light
  backdrop and the other way round.
- **Check before you send.** Read the contact sheet first: one image shows a frozen screen, a
  wrong page or a video that ends early. Then read the per-step stills for the claims.

## 5. Bundle and open

```bash
executable-stories format reports/raw-run.json --format html \
  --asset-mode copy --allow-missing-assets --output-dir reports --open
```

The video now travels with the report: copied into `assets/`, path rewritten in both the
static markup and the embedded JSON the interactive island re-renders from. Where the
report goes after that is the user's decision, the same as every other report they publish.

## Keep it from rotting

- Regenerate in the same command as the test run, or do not ship it. A video generated by
  hand once is the artifact this skill exists to prevent.
- Put the commit and date in the `caption`, so a viewer can see what they are watching.
- Never hand-edit the MP4. If the demo is wrong, the scenario or the screenshot is wrong.

## Neighbouring skills

- `show-me` answers a question now, in the conversation. This one produces something to
  send to someone who is not in the room.
- `release-notes` covers the same "what shipped" question in text, which is diffable. Reach
  for the video only when someone genuinely needs to watch it.
