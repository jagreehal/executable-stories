import { captionGroups } from 'executable-stories-core/recording/captions';
import type { ManifestStep } from 'executable-stories-core/recording/zoom';

/** About how wide a letter is, as a share of the text size. Wide on purpose, so a line never clips. */
const LETTER = 0.56;

/** Text broken into lines that fit `width` pixels at `size`. bloodshot only breaks where it is told to. */
export function wrap(text: string, width: number, size: number): Array<string> {
  const max = Math.max(1, Math.floor(width / (size * LETTER)));
  const lines: Array<string> = [];

  for (const word of text.split(/\s+/).filter((w) => w !== '')) {
    const line = lines.at(-1);

    if (line !== undefined && line.length + 1 + word.length <= max) {
      lines[lines.length - 1] = `${line} ${word}`;
    } else {
      lines.push(word);
    }
  }

  return lines;
}

/** One line of a caption. Only a step's first line has its keyword. */
export type CaptionLine = {
  id: string;
  keyword?: string;
  text: string;
  row: number;
  from: number;
  to: number;
};

type Timing = { durationMs: number; width: number; size: number };

/** Every caption line, with its row under the picture and when it shows, in ms into the recording. */
export function captionLines(
  steps: Array<ManifestStep>,
  { durationMs, width, size }: Timing,
): Array<CaptionLine> {
  const numbered = steps.map((step, i) => ({ ...step, number: i + 1 }));

  const groups = captionGroups(steps, durationMs).map((group) =>
    numbered.filter((_, i) => group.includes(i)),
  );

  return groups.flatMap((group, g) => {
    // The first caption is up from the start, whenever its step began.
    const from = g === 0 ? 0 : (group[0]?.t ?? 0);
    const to = Math.min(durationMs, groups[g + 1]?.[0]?.t ?? durationMs);

    return group
      .flatMap((step) =>
        wrap(step.text, width, size).map((text, line) => ({
          id:
            line === 0
              ? `step${step.number}`
              : `step${step.number}-${line + 1}`,
          ...(line === 0 && { keyword: step.keyword }),
          text,
        })),
      )
      .map((line, row) => ({ ...line, row, from, to }));
  });
}
