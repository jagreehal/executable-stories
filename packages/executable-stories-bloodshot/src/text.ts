import type { Key, Media } from './project.js';

export const LINE = 52;
export const TEXT_SIZE = 40;

/** Seconds something takes to fade in or out. */
const FADE = 0.4;

/** A text source. A font file carries its own weight, so `weight` only applies to the system font. */
export function text(
  look: {
    font: string | undefined;
    color: string;
    weight: string;
    size?: number;
    line?: number;
    align?: 'left' | 'center';
  },
  words: string,
): Media {
  const {
    font,
    weight,
    size = TEXT_SIZE,
    line = LINE,
    align = 'left',
    color,
  } = look;

  return {
    type: 'text',
    text: words,
    size,
    line_height: line,
    align,
    color,
    ...(font === undefined ? { weight } : { font }),
  };
}

const frames = (duration: number, fps: number) =>
  Math.min(Math.round(FADE * fps), Math.floor(duration / 3));

export const fadeIn = (duration: number, fps: number): Array<Key> => [
  { at: 0, value: 0 },
  { at: frames(duration, fps), value: 1 },
];

export const fadeInAndOut = (duration: number, fps: number): Array<Key> => [
  ...fadeIn(duration, fps),
  { at: duration - frames(duration, fps), value: 1 },
  { at: duration, value: 0 },
];
