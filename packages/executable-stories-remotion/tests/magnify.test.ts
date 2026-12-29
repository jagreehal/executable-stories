import { describe, expect, it } from 'vitest';
import { magnifyAt } from '../src/magnify.js';
import { zoomAt } from 'executable-stories-core/recording/zoom';

const size = { width: 1000, height: 600 };

describe('magnifyAt', () => {
  it('shows no lens far from any click', () => {
    expect(magnifyAt([{ t: 5000, x: 500, y: 300, kind: 'click' }], 0, size).strength).toBe(0);
  });

  it('lifts a lens centred on the click as it lands, magnified as far as the camera would zoom', () => {
    const clicks = [{ t: 1000, x: 500, y: 300, kind: 'click' as const }];
    const lens = magnifyAt(clicks, 1000, size, 2);

    expect(lens).toMatchObject({ strength: 1, scale: 2, x: 330, width: 340, focus: { x: 500, y: 300 } });
    expect(lens.y).toBeCloseTo(198);
    expect(lens.height).toBeCloseTo(204);
    expect(lens.scale).toBe(zoomAt(clicks, 1000, 2).scale);
  });

  it('keeps the lens inside the picture for a click near a corner, still magnifying the click', () => {
    const lens = magnifyAt([{ t: 1000, x: 980, y: 10, kind: 'click' }], 1000, size);

    expect({ x: lens.x, y: lens.y }).toEqual({ x: 660, y: 0 });
    expect(lens.focus).toEqual({ x: 980, y: 10 });
  });

  it('skips a click on an element that fills most of the page, as the zoom does', () => {
    expect(magnifyAt([{ t: 1000, x: 500, y: 300, kind: 'click', cover: 0.9 }], 1000, size).strength).toBe(0);
  });
});
