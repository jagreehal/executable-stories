import type { ManifestStep } from './zoom.js';

/** A step on screen for less than this cannot be read before it goes. */
const MIN_CAPTION_MS = 1000;

/** However quick the steps, a caption holds no more lines than this. */
const MAX_CAPTION_LINES = 3;

/**
 * Steps grouped into captions: a step on screen under a second joins the step after it, so a
 * burst of quick steps reads as one caption of up to three lines instead of flashing past. The
 * later lines show a little early rather than too briefly to read.
 */
export function captionGroups(
  steps: Array<ManifestStep>,
  durationMs: number,
): Array<Array<number>> {
  const groups: Array<Array<number>> = [];
  let group: Array<number> = [];
  steps.forEach((s, i) => {
    group.push(i);
    const window = (steps[i + 1]?.t ?? durationMs) - s.t;

    if (
      window >= MIN_CAPTION_MS ||
      group.length === MAX_CAPTION_LINES ||
      i === steps.length - 1
    ) {
      groups.push(group);
      group = [];
    }
  });

  return groups;
}
