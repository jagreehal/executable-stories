---
title: Videos with bloodshot
description: Turn a recorded test into a demo film with bloodshot, and change its title, colours, captions and layout.
---

`executable-stories-bloodshot` turns a recorded test into a
[bloodshot](https://github.com/anomalyco/bloodshot) film: a title card, the
recording with the camera moving in on each click, and the steps as captions.
You need no React and no video project of your own.

:::caution[Experimental]
Bloodshot is new, and says its formats will change before 1.0. It runs on Apple
Silicon Macs and Linux. Version 0.1.1 can only render from its own source
folder, so you need a newer build.
:::

## Bloodshot or Remotion?

Both start from the same recording, so you can switch without recording again.

|                          | [Remotion](/guides/videos-with-remotion/)    | Bloodshot                              |
| ------------------------ | -------------------------------------------- | -------------------------------------- |
| You change the film with | React components                             | JSON options and edits, or JavaScript  |
| You need                 | A Remotion project                           | The `bloodshot` command                |
| Runs on                  | macOS, Linux, Windows                        | Apple Silicon Macs, Linux              |
| Licence                  | Paid for companies above a small size        | MIT                                    |
| Good for                 | Branded templates, a story with no recording | A quick demo or intro from a recording |

## Make a film

Record a Playwright test with
`story.init({ page }, testInfo, { featureVideo: true })`, then:

```bash
npx executable-stories video reports/raw-run.json --output-dir videos
npx executable-stories-bloodshot videos/checkout.video.json --render
```

The film is `bloodshot/checkout/film.mp4`.

## Change how it looks

Pass `--options look.json`:

```json
{
  "title": { "text": "Find a country", "subtitle": "Search as you type" },
  "background": { "from": "#1e1b4b", "to": "#7c3aed", "angle": 35 },
  "accent": "#fbbf24",
  "size": [1080, 1920]
}
```

You can also set the font, frame rate, zoom, pointer, click bursts and captions,
or use an image as the background. The
[package README](https://github.com/jagreehal/executable-stories/tree/main/packages/executable-stories-bloodshot#change-how-it-looks)
lists every option.

## Reword a caption, or change one clip

Every clip has a name, such as `title`, `screen` or `step1`. Pass bloodshot's
edit operations with `--edits edits.json`:

```json
[
  {
    "op": "patch",
    "media": "step1",
    "props": { "text": "Every country starts on one page" }
  }
]
```

The edits are applied each time you run the command, so you can record the test
again and keep them.

## Build your own film

`recordingFilm()` returns the film as a plain object, so code can add a logo, a
second recording or music before you save it. To use the recording in a film you
already have, add the `screen.json` the command writes as a nested project.
The [package README](https://github.com/jagreehal/executable-stories/tree/main/packages/executable-stories-bloodshot#build-your-own)
has an example of each.
