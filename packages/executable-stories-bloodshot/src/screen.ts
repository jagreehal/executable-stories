import { cursorAt, touchAt } from 'executable-stories-core/recording/cursor';
import type {
  Click,
  VideoManifest,
} from 'executable-stories-core/recording/zoom';
import { zoomAt } from 'executable-stories-core/recording/zoom';
import type { Clip, Key, Layer, Media, Project } from './project.js';

type ScreenLook = {
  video: string;
  size: [number, number];
  /** Frames in the recording. */
  duration: number;
  fps: number;
  zoom: number;
  cursor: boolean;
  clicks: 'burst' | 'none';
  accent: string;
};

const ARROW: Media = {
  type: 'path',
  viewbox: [24, 24],
  commands: [
    ['M', 1, 1],
    ['L', 1, 19],
    ['L', 6, 14.5],
    ['L', 9, 21.5],
    ['L', 12, 20],
    ['L', 9, 13.5],
    ['L', 15.5, 13.5],
    ['Z'],
  ],
  fill: '#111111',
  stroke: '#FFFFFF',
  stroke_width: 1.5,
};

function bursts(
  points: Array<Click>,
  manifest: VideoManifest,
  look: ScreenLook,
): Layer {
  const shown = points.flatMap((c, i) => {
    const at = Math.round((c.t / 1000) * look.fps);

    return at < look.duration ? [{ ...c, id: `click${i + 1}`, at, i }] : [];
  });

  return {
    media: Object.fromEntries(
      shown.map((c) => [
        c.id,
        {
          type: 'particles',
          seed: c.i + 1,
          rate: 0,
          burst: 70,
          life_ms: 700,
          life_random: 0.4,
          origin: [c.x / manifest.width, c.y / manifest.height],
          spread: 180,
          speed: 260,
          speed_random: 0.7,
          drag: 3,
          size: [7, 5, 0],
          color: look.accent,
        },
      ]),
    ),
    clips: shown.map((c) => ({
      id: c.id,
      track: 1 + c.i,
      src: c.id,
      parent: 'camera',
      at: c.at,
      in: 0,
      duration: Math.min(look.fps, look.duration - c.at),
    })),
  };
}

/** The recording at `size`, with the camera moving to each click. */
export function screenProject(
  manifest: VideoManifest,
  look: ScreenLook,
): Project {
  const { duration, fps, size } = look;
  const scale = size[0] / manifest.width;
  const whole = { at: 0, in: 0, duration };

  // Sampled on every frame, so the camera and pointer move exactly as they do in the Remotion videos.
  const keys = (value: (ms: number) => number): Array<Key> =>
    Array.from({ length: duration }, (_, at) => ({
      at,
      value: value((at / fps) * 1000),
    }));

  const camera = (ms: number) => zoomAt(manifest.clicks, ms, look.zoom);
  const zoom = keys((ms) => camera(ms).scale);
  const points = manifest.clicks.filter((c) => c.kind !== 'focus');

  const burst =
    look.clicks === 'burst'
      ? bursts(points, manifest, look)
      : { media: {}, clips: [] };

  const above = { track: 1 + points.length, parent: 'camera', ...whole };
  const arrow = (ms: number) => cursorAt(manifest.clicks, ms, manifest);
  const finger = (ms: number) => touchAt(manifest.clicks, ms);
  const touch = manifest.clicks.some((c) => c.touch === true);

  const pointer: Clip = touch
    ? {
        ...above,
        id: 'pointer',
        src: 'pointer',
        rect: [0, 0, 56, 56],
        transform: {
          tx: keys((ms) => (finger(ms)?.x ?? 0) * scale - 28),
          ty: keys((ms) => (finger(ms)?.y ?? 0) * scale - 28),
          opacity: keys((ms) => finger(ms)?.opacity ?? 0),
        },
      }
    : {
        ...above,
        id: 'pointer',
        src: 'pointer',
        rect: [0, 0, 40, 40],
        transform: {
          anchor_x: 0,
          anchor_y: 0,
          tx: keys((ms) => arrow(ms).x * scale),
          ty: keys((ms) => arrow(ms).y * scale),
          scale_x: keys((ms) => 1 - 0.2 * arrow(ms).press),
          scale_y: keys((ms) => 1 - 0.2 * arrow(ms).press),
          opacity: keys((ms) => arrow(ms).opacity),
        },
      };

  return {
    version: 1,
    rate: String(fps),
    shutter_deg: 180,
    shutter_samples: 8,
    size,
    media: {
      recording: look.video,
      ...burst.media,
      ...(look.cursor && {
        pointer: touch
          ? { type: 'solid', color: '#FFFFFFB0', radius: 28 }
          : ARROW,
      }),
    },
    groups: {
      camera: {
        transform: {
          anchor_x: 0,
          anchor_y: 0,
          scale_x: zoom,
          scale_y: zoom,
          tx: keys((ms) => camera(ms).x * scale * (1 - camera(ms).scale)),
          ty: keys((ms) => camera(ms).y * scale * (1 - camera(ms).scale)),
        },
      },
    },
    clips: [
      {
        id: 'recording',
        track: 0,
        src: 'recording',
        parent: 'camera',
        audio: false,
        ...whole,
      },
      ...burst.clips,
      ...(look.cursor ? [pointer] : []),
    ],
  };
}
