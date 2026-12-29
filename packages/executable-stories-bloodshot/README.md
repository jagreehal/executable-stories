# executable-stories-bloodshot

Turn a recorded test into a [bloodshot](https://github.com/anomalyco/bloodshot) film: the camera moves in on each click, the steps run as captions, and a title card opens it. Every part can be changed.

Experimental: bloodshot is new, and says its formats will change before 1.0.

```bash
npm i -D executable-stories-bloodshot
```

You also need bloodshot itself, on an Apple Silicon Mac or Linux. Version 0.1.1 can only render from its own source folder, so use a newer one: `BLOODSHOT_INSTALL_CHANNEL=dev` with their [install script](https://github.com/anomalyco/bloodshot#install) until the next release. Set `BLOODSHOT_BIN` if it is not on your PATH.

## Make a film

`executable-stories video` writes an MP4 of each recorded test and a `<name>.video.json` beside it. Pass that file:

```bash
npx executable-stories-bloodshot videos/checkout.video.json --render
```

This writes `bloodshot/checkout/`: `film.mp4`, the `film.json` it was made from, and `screen.json`, the recording that the film plays. A recording from `executable-stories-showcase record` works too, without captions.

## Change how it looks

Put any of these in a JSON file and pass it with `--options look.json`:

| Option          | Default              |                                                                                                   |
| --------------- | -------------------- | ------------------------------------------------------------------------------------------------- |
| `title`         | none                 | `{ "text", "subtitle", "seconds" }`: a card before the recording, 2.5 seconds long unless you say |
| `background`    | dark green           | `{ "color" }`, `{ "from", "to", "angle" }` or `{ "image" }`                                       |
| `accent`, `ink` | `#34d399`, `#ffffff` | Keywords and click bursts; all other text                                                         |
| `font`          | system               | A `.ttf` or `.otf` file, or an installed font's PostScript name                                   |
| `size`, `fps`   | `[1920, 1080]`, `60` | `[1080, 1920]` makes a vertical film                                                              |
| `zoom`          | `1.6`                | How far the camera moves in on a click; `1` keeps it still                                        |
| `cursor`        | `false`              | Draw a pointer, for recordings with none. Phone recordings get a fingertip                        |
| `clicks`        | `"burst"`            | `"none"` turns the bursts off                                                                     |
| `captions`      | `true`               | Show each step as it runs                                                                         |

Paths in the file are relative to it.

## Change one thing

Every clip has a name: `title`, `subtitle`, `background`, `screen`, `sound`, and `step1`, `step1-keyword`, `step2` and so on. Pass bloodshot's own [edit operations](https://github.com/anomalyco/bloodshot/blob/main/docs/editing.md) with `--edits edits.json`:

```json
[
  {
    "op": "patch",
    "media": "step1",
    "props": { "text": "Every country starts on one page" }
  },
  { "op": "patch", "id": "screen", "props": { "effects[0].radius": 32 } }
]
```

They are applied each time you run the command, so they outlive a new recording. An edit that names a clip that has gone stops the command and says which. `film.json` is rewritten on every run: to edit it by hand, copy it to another name in the same folder first.

`bloodshot project schema` lists every operation and field.

## Build your own

`recordingFilm` returns both projects as plain objects, to change with code:

```ts
import { readFileSync, writeFileSync } from 'node:fs';
import { recordingFilm } from 'executable-stories-bloodshot';

const manifest = JSON.parse(readFileSync('videos/checkout.video.json', 'utf8'));
const { film, screen } = recordingFilm(manifest, 'videos/checkout.mp4', {
  accent: '#fbbf24',
});

film.media.logo = 'logo.png';
film.clips.push({
  id: 'logo',
  track: 20,
  src: 'logo',
  rect: [1720, 60, 140, 140],
  at: 0,
  in: 0,
  duration: 120,
});

writeFileSync('screen.json', JSON.stringify(screen));
writeFileSync('film.json', JSON.stringify(film));
```

To put the recording in a film you already have, add `screen.json` to it as a `comp`. Use `screen.json` and not `film.json`, because bloodshot nests projects one level deep.
