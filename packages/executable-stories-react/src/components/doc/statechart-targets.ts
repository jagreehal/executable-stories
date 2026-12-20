import type { StatechartMachine, StatechartTransition, StatechartTransitionObject } from "executable-stories-core";

const expand = (transition: string | StatechartTransitionObject | undefined): StatechartTransitionObject | undefined =>
  transition === undefined || transition instanceof Object ? transition : { target: transition };

type Candidates = Extract<StatechartTransition, ReadonlyArray<unknown>>;

// `Array.isArray` does not narrow a readonly array out of a union.
const isCandidates = (transition: StatechartTransition): transition is Candidates => Array.isArray(transition);

const expandAll = (transition: StatechartTransition): StatechartTransition =>
  isCandidates(transition) ? transition.map((one) => expand(one)) : (expand(transition) ?? transition);

const expandEach = (
  transitions: Record<string, StatechartTransition | undefined> | undefined,
): Record<string, StatechartTransition | undefined> | undefined =>
  transitions &&
  Object.fromEntries(
    Object.entries(transitions).map(([event, to]) => [event, to === undefined ? undefined : expandAll(to)]),
  );

/**
 * The machine with every shorthand transition (`SUBMIT: "paying"`) written as
 * `{ target: "paying" }`, the only form Autovisualizer draws.
 */
/** An object, as the run's schema promises; anything else is drawn as written. */
export const isMachine = (value: unknown): value is StatechartMachine =>
  value instanceof Object && !Array.isArray(value);

export function withTargets(machine: StatechartMachine): StatechartMachine {
  return {
    ...machine,
    on: expandEach(machine.on),
    after: expandEach(machine.after),
    always: machine.always === undefined ? undefined : expandAll(machine.always),
    states:
      machine.states &&
      Object.fromEntries(Object.entries(machine.states).map(([name, state]) => [name, withTargets(state)])),
  };
}
