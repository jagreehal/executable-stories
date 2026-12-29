import type { VideoManifest } from 'executable-stories-core/recording/zoom';
import type { CaptionLine } from './captions.js';
import { captionLines } from './captions.js';
import type { Clip, Layer, Media, Project } from './project.js';
import { even } from './project.js';
import { screenProject } from './screen.js';
import { fadeIn, LINE, text, TEXT_SIZE } from './text.js';
import { titleCard } from './title.js';

/** One colour, a gradient (`angle` in degrees: 0 runs right, 90 down), or an image that fills the frame. */
export type Background =
  | { color: string }
  | { from: string; to: string; angle?: number }
  | { image: string };

/** How the film looks. Every field has a default. */
export type FilmOptions = {
  /** Width and height. Default 1920 by 1080; a tall one stacks the captions under the recording. */
  size?: [number, number];
  /** Frames a second. Default 60. */
  fps?: number;
  /** A card before the recording, for `seconds` (default 2.5). */
  title?: { text: string; subtitle?: string; seconds?: number };
  background?: Background;
  /** The keywords and click bursts, as #RRGGBB. */
  accent?: string;
  /** All other text, as #RRGGBB. */
  ink?: string;
  /** A .ttf or .otf file, or an installed font's PostScript name. Default: the system font. */
  font?: string;
  /** How far the camera moves in on a click. Default 1.6; 1 keeps the whole page in view. */
  zoom?: number;
  /** Draw a pointer, or a fingertip for a phone recording, if the recording has none. Default false. */
  cursor?: boolean;
  /** What a click sets off. Default 'burst'. */
  clicks?: 'burst' | 'none';
  /** Show each step under the recording as it runs. Default true. */
  captions?: boolean;
};

/**
 * `film` is the whole film and plays `screen`, which is the recording with its camera and pointer.
 * They are two projects because a nested one crops at its own edges, which keeps the zoom inside the card.
 */
export type RecordingFilm = { film: Project; screen: Project };

const DEFAULTS: Required<Omit<FilmOptions, 'title' | 'font'>> = {
  size: [1920, 1080],
  fps: 60,
  background: { from: '#09090b', to: '#0f3d30', angle: 35 },
  accent: '#34d399',
  ink: '#ffffff',
  zoom: 1.6,
  cursor: false,
  clicks: 'burst',
  captions: true,
};

const KEYWORD = 150;
const GAP = 40;
const EDGE = 60;

/** Pixels a caption rises as it appears. */
const RISE = 16;

function backdrop(background: Background): Media {
  if ('image' in background) {
    return background.image;
  }

  return 'color' in background
    ? { type: 'solid', color: background.color }
    : {
        type: 'gradient',
        from: background.from,
        to: background.to,
        angle: background.angle ?? 0,
      };
}

/** Where the recording's card and the captions under it go. */
function layout(
  manifest: VideoManifest,
  [width, height]: [number, number],
  lines: Array<CaptionLine>,
) {
  const widest = room(width);
  const rows = Math.max(0, ...lines.map((l) => l.row + 1));
  const under = rows === 0 ? 0 : GAP + rows * LINE;

  const fit = Math.min(
    widest / manifest.width,
    (height - 2 * EDGE - under) / manifest.height,
  );

  const card: [number, number] = [
    even(manifest.width * fit),
    even(manifest.height * fit),
  ];

  const y = even((height - card[1] - under) / 2);

  return {
    card,
    x: even((width - card[0]) / 2),
    y,
    captionsY: y + card[1] + GAP,
  };
}

/** The width captions and the card can use. */
const room = (width: number) => even(width * 0.875);

type CaptionLook = {
  fps: number;
  x: number;
  y: number;
  width: number;
  start: number;
  end: number;
  ink: string;
  accent: string;
  font: string | undefined;
};

function captionLayer(lines: Array<CaptionLine>, look: CaptionLook): Layer {
  const { fps, x, font } = look;
  const frame = (ms: number) => look.start + Math.round((ms / 1000) * fps);

  const pieces = lines.flatMap((line) => {
    const at = frame(line.from);
    const duration = Math.min(look.end, frame(line.to)) - at;

    if (duration <= 0) {
      return [];
    }

    const y = look.y + line.row * LINE;
    const [from, to] = fadeIn(duration, fps);

    const transform = {
      opacity: [from, to],
      ty: [
        { ...from, value: RISE },
        { ...to, value: 0 },
      ],
    };

    const shown = { at, in: 0, duration, transform };

    const words: Clip = {
      ...shown,
      id: line.id,
      src: line.id,
      track: 3 + line.row * 2,
      rect: [x + KEYWORD, y, look.width - KEYWORD, LINE],
    };

    const step = {
      clip: words,
      media: text({ font, color: look.ink, weight: 'semibold' }, line.text),
    };

    if (line.keyword === undefined) {
      return [step];
    }

    const id = `${line.id}-keyword`;

    const keyword: Clip = {
      ...shown,
      id,
      src: id,
      track: 2 + line.row * 2,
      rect: [x, y, KEYWORD, LINE],
    };

    return [
      step,
      {
        clip: keyword,
        media: text(
          { font, color: look.accent, weight: 'semibold' },
          line.keyword,
        ),
      },
    ];
  });

  return {
    media: Object.fromEntries(pieces.map((p) => [p.clip.id, p.media])),
    clips: pieces.map((p) => p.clip),
  };
}

/** bloodshot leaves out a nested project's sound, so the film plays the recording's own. */
const soundLayer = (video: string, at: number, duration: number): Layer => ({
  media: { sound: video },
  clips: [
    { id: 'sound', track: 0, src: 'sound', video: false, at, in: 0, duration },
  ],
});

/**
 * A recording's manifest as a bloodshot film. `video` is its path as the project files should name it:
 * absolute, or relative to the folder they are saved in. Save `screen` as `screen.json` beside the film.
 */
export function recordingFilm(
  manifest: VideoManifest,
  video: string,
  options: FilmOptions = {},
): RecordingFilm {
  const { size, fps, background, accent, ink, zoom, cursor, clicks, captions } =
    { ...DEFAULTS, ...options };

  const { title, font } = options;

  const start =
    title === undefined ? 0 : Math.round((title.seconds ?? 2.5) * fps);

  const duration = Math.floor((manifest.durationMs / 1000) * fps);
  const width = room(size[0]);
  const { durationMs, steps = [] } = manifest;

  const lines = captions
    ? captionLines(steps, {
        durationMs,
        width: width - KEYWORD,
        size: TEXT_SIZE,
      })
    : [];

  const { card, x, y, captionsY } = layout(manifest, size, lines);

  const screenClip: Clip = {
    id: 'screen',
    track: 1,
    src: 'screen',
    audio: false,
    rect: [x, y, ...card],
    at: start,
    in: 0,
    duration,
    effects: [
      {
        type: 'frame',
        radius: 18,
        border_width: 2,
        border: [1, 1, 1, 0.2],
        shadow_alpha: 0.5,
        shadow_dy: 16,
        shadow_softness: 40,
      },
    ],
    ...(title !== undefined && {
      transform: { opacity: fadeIn(duration, fps) },
    }),
  };

  const captionLook = {
    fps,
    ink,
    accent,
    font,
    start,
    end: start + duration,
    y: captionsY,
    x: Math.min(x, even(size[0] * 0.15)),
  };

  const layers = [
    ...(title === undefined
      ? []
      : [
          titleCard({
            title: title.text,
            subtitle: title.subtitle ?? '',
            duration: start,
            fps,
            size,
            ink,
            accent,
            font,
          }),
        ]),
    captionLayer(lines, {
      ...captionLook,
      width: even(size[0] - captionLook.x - EDGE),
    }),
    ...(manifest.audio === true ? [soundLayer(video, start, duration)] : []),
  ];

  const film: Project = {
    version: 1,
    rate: String(fps),
    shutter_deg: 180,
    shutter_samples: 8,
    size,
    media: {
      background: backdrop(background),
      screen: { type: 'comp', path: 'screen.json' },
      ...Object.fromEntries(layers.flatMap((l) => Object.entries(l.media))),
    },
    clips: [
      {
        id: 'background',
        track: 0,
        src: 'background',
        fit: 'cover',
        at: 0,
        in: 0,
        duration: start + duration,
      },
      screenClip,
      ...layers.flatMap((l) => l.clips),
    ],
  };

  return {
    film,
    screen: screenProject(manifest, {
      video,
      size: card,
      duration,
      fps,
      zoom,
      cursor,
      clicks,
      accent,
    }),
  };
}
