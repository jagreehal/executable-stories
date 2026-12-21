import type { MermaidPlayer, StatechartPlayer, StatechartStep } from '../types/story.js';

interface StatechartContent {
  machine: unknown;
  title?: string;
  walkthrough?: Array<StatechartStep>;
}

/** Each walkthrough step as one line: its event, then its note. */
export function statechartSteps(
  walkthrough: Array<StatechartStep> | undefined,
): Array<string> {
  return (walkthrough ?? []).map(({ event, note }) =>
    note !== undefined && note !== '' ? `${event}: ${note}` : event,
  );
}

/** A diagram's `player` setting as a suffix, so a comparison can show that only it changed. */
export function playerNote(player: boolean | MermaidPlayer | StatechartPlayer | undefined): string {
  return player === undefined ? "" : ` (player: ${JSON.stringify(player)})`;
}

/**
 * A statechart as Markdown: the machine as JSON, then its steps as a list. A
 * plain `json` fence, so no Markdown site hands it to code that runs it.
 */
export function statechartMarkdown({ machine, title, walkthrough }: StatechartContent): Array<string> {
  const steps = statechartSteps(walkthrough).map((step, i) => `${i + 1}. ${step}`);

  return [
    ...(title === undefined ? [] : [`**${title}**`, ""]),
    "```json",
    ...JSON.stringify(machine ?? null, null, 2).split("\n"),
    "```",
    ...(steps.length > 0 ? ["", ...steps] : []),
  ];
}
