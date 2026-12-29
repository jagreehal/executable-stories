import { describe, expect, it } from 'vitest';
import { wrap } from '../src/captions.js';
import type { FilmOptions, Key, VideoManifest } from '../src/index.js';
import { recordingFilm } from '../src/index.js';

const manifest: VideoManifest = {
  name: 'pay',
  video: 'pay.mp4',
  width: 1280,
  height: 720,
  durationMs: 4000,
  clicks: [{ t: 2000, x: 1000, y: 100 }],
  steps: [
    { t: 0, keyword: 'Given', text: 'a full basket' },
    { t: 1500, keyword: 'When', text: 'Lena pays' },
  ],
};

const build = (options?: FilmOptions, changes: Partial<VideoManifest> = {}) => {
  const { film, screen } = recordingFilm(
    { ...manifest, ...changes },
    'pay.mp4',
    options,
  );

  return {
    film,
    screen,
    clip: (id: string) =>
      [...film.clips, ...screen.clips].find((c) => c.id === id),
  };
};

const landed = (keys: number | Array<Key> | undefined) =>
  Array.isArray(keys) ? (keys[120]?.value ?? 0) : 0;

describe('recordingFilm', () => {
  it('sets off a burst as each click lands, and keeps the clicked point still under the camera', () => {
    const { clip, screen } = build();

    expect(clip('click1')).toMatchObject({ at: 120 });
    const camera = screen.groups?.camera.transform;
    const x = (1000 * screen.size[0]) / 1280;

    expect(landed(camera?.scale_x)).toBe(1.6);
    expect(x * landed(camera?.scale_x) + landed(camera?.tx)).toBeCloseTo(x);
  });

  it('shows each caption until the next takes over, to the end of the film', () => {
    const { clip } = build();

    expect(clip('step1')).toMatchObject({ at: 0, duration: 90 });
    expect(clip('step2')).toMatchObject({ at: 90, duration: 150 });
  });

  it('starts everything after the title card', () => {
    const { film, clip } = build(
      { title: { text: 'Pay', subtitle: 'In two taps', seconds: 2 } },
      { audio: true },
    );

    expect(clip('title')).toMatchObject({ at: 0, duration: 120 });
    expect(clip('subtitle')).toBeDefined();

    for (const id of ['screen', 'step1', 'sound']) {
      expect(clip(id)?.at).toBe(120);
    }

    expect(clip('background')).toMatchObject({ at: 0, duration: 360 });
    expect(film.media.title).toMatchObject({ text: 'Pay' });
  });

  it('breaks a long step over lines instead of cutting it off', () => {
    const text =
      'the customer who has already paid once this month sees the receipt for that payment instead of the checkout page';

    const { film, clip } = build(
      { size: [1080, 1920] },
      { steps: [{ t: 0, keyword: 'Then', text }] },
    );

    const lines = film.clips.filter((c) => /^step1(-\d+)?$/.test(c.id));

    expect(lines.length).toBeGreaterThan(1);
    expect(clip('step1-keyword')).toBeDefined();
    expect(clip('step1-2-keyword')).toBeUndefined();
    expect(
      Math.max(...lines.map((c) => (c.rect?.[1] ?? 0) + (c.rect?.[3] ?? 0))),
    ).toBeLessThan(1920);
  });

  it.each<[string, [number, number]]>([
    ['wide', [1920, 1080]],
    ['tall', [1080, 1920]],
    ['square', [1080, 1080]],
  ])(
    'keeps everything inside a %s frame, on the even pixels bloodshot needs',
    (_, size) => {
      const { film } = build({
        size,
        title: { text: 'Pay for a full basket', subtitle: 'In two taps' },
      });

      for (const { id, rect } of film.clips.filter(
        (c) => c.rect !== undefined,
      )) {
        const [x, y, w, h] = rect ?? [0, 0, 0, 0];
        expect(
          [x, y, w, h].every((n) => n % 2 === 0),
          id,
        ).toBe(true);
        expect(
          x >= 0 && y >= 0 && x + w <= size[0] && y + h <= size[1],
          id,
        ).toBe(true);
      }
    },
  );

  it('takes its look from the options', () => {
    const { film, screen, clip } = build({
      background: { image: 'desk.png' },
      font: 'Brand.ttf',
      accent: '#ff0000',
      cursor: true,
      clicks: 'none',
      zoom: 1,
    });

    expect(film.media.background).toBe('desk.png');
    expect(film.media.step1).toMatchObject({ font: 'Brand.ttf' });
    expect(film.media['step1-keyword']).toMatchObject({ color: '#ff0000' });
    expect(clip('click1')).toBeUndefined();
    expect(clip('pointer')).toBeDefined();
    expect(JSON.stringify(screen.groups)).not.toContain('1.6');
  });

  it('draws a fingertip, not an arrow, for a phone recording', () => {
    const { screen } = build(
      { cursor: true },
      { clicks: [{ t: 2000, x: 100, y: 100, touch: true }] },
    );

    expect(screen.media.pointer).toMatchObject({ type: 'solid' });
  });

  it('gives every clip its own name, so an edit always finds one', () => {
    const { film } = build({ title: { text: 'Pay' } }, { audio: true });
    const ids = film.clips.map((c) => c.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('wrap', () => {
  it('keeps every word, and gives one too long for a line a line of its own', () => {
    expect(wrap('see the internationalisation page now', 300, 40)).toEqual([
      'see the',
      'internationalisation',
      'page now',
    ]);
  });
});
