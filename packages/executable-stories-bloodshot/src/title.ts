import { wrap } from './captions.js';
import type { Clip, Layer } from './project.js';
import { even } from './project.js';
import { fadeInAndOut, LINE, text, TEXT_SIZE } from './text.js';

type TitleCard = {
  title: string;
  subtitle: string;
  duration: number;
  fps: number;
  size: [number, number];
  ink: string;
  accent: string;
  font: string | undefined;
};

const SIZE = 96;
const TITLE_LINE = 112;
const GAP = 40;

/** The title, and its second line if it has one, in the middle of the frame. */
export function titleCard({
  size,
  duration,
  fps,
  ink,
  accent,
  font,
  ...words
}: TitleCard): Layer {
  const [width, height] = size;
  const room = even(width * 0.86);
  const x = even((width - room) / 2);
  const title = wrap(words.title, room, SIZE);
  const subtitle = wrap(words.subtitle, room, TEXT_SIZE);
  const titleHeight = title.length * TITLE_LINE;
  const subtitleHeight = subtitle.length * LINE;

  const y = even(
    (height - titleHeight - (subtitleHeight > 0 ? GAP + subtitleHeight : 0)) /
      2,
  );

  const shown = {
    at: 0,
    in: 0,
    duration,
    transform: { opacity: fadeInAndOut(duration, fps) },
  };

  const first: Clip = {
    ...shown,
    id: 'title',
    src: 'title',
    track: 1,
    rect: [x, y, room, titleHeight],
  };

  const big = text(
    {
      font,
      align: 'center',
      size: SIZE,
      line: TITLE_LINE,
      weight: 'bold',
      color: ink,
    },
    title.join('\n'),
  );

  if (subtitleHeight === 0) {
    return { media: { title: big }, clips: [first] };
  }

  const second: Clip = {
    ...shown,
    id: 'subtitle',
    src: 'subtitle',
    track: 2,
    rect: [x, y + titleHeight + GAP, room, subtitleHeight],
  };

  const small = text(
    { font, align: 'center', weight: 'regular', color: accent },
    subtitle.join('\n'),
  );

  return { media: { title: big, subtitle: small }, clips: [first, second] };
}
