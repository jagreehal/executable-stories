/**
 * Diagrams in the HTML report: the chart alone by default, and with `player`
 * one the reader can step through.
 */
import { story } from 'executable-stories-vitest';
import { describe, expect, it } from 'vitest';
import { createActor, createMachine } from 'xstate';

// begin-snippet: statechart-machine
const orderMachine = {
  id: 'order',
  initial: 'cart',
  states: {
    cart: { on: { SUBMIT: { target: 'paying' } } },
    paying: {
      on: { PAID: { target: 'confirmed' }, DECLINED: { target: 'cart' } },
    },
    confirmed: { type: 'final' },
  },
};
// end-snippet

/** The code under test: what each event does to an order. */
function transition(state: string, event: string): string {
  const states: Record<
    string,
    { type?: string; on?: Record<string, { target: string }> }
  > = orderMachine.states;

  return states[state]?.on?.[event]?.target ?? state;
}

describe('Diagrams that step through a flow', () => {
  it('A declined card returns the order to the cart', ({ task }) => {
    story.init(task, { tags: ['diagrams'] });

    story.given('an order that starts as a cart');
    // begin-snippet: statechart
    story.statechart({ title: 'Order lifecycle', machine: orderMachine });
    // end-snippet

    story.when('the first card is declined and the second is accepted');
    // begin-snippet: statechart-player
    const walkthrough = [
      { event: 'SUBMIT', note: 'The shopper checks out.' },
      { event: 'DECLINED', note: 'The bank refuses, so the cart comes back.' },
      { event: 'SUBMIT', note: 'They try another card.' },
      { event: 'PAID', note: 'The order is confirmed.' },
    ];

    story.statechart({
      title: 'A declined card, step by step',
      machine: orderMachine,
      walkthrough,
      player: true,
    });
    // end-snippet
    const visited = walkthrough.reduce<string[]>(
      (states, { event }) => [
        ...states,
        transition(states.at(-1) ?? 'cart', event),
      ],
      [orderMachine.initial],
    );

    story.then('the order goes back to the cart, then confirms');
    expect(visited).toEqual(['cart', 'paying', 'cart', 'paying', 'confirmed']);
  });

  it('A token is checked before the order is loaded', ({ task }) => {
    story.init(task, { tags: ['diagrams'] });
    const calls: string[] = [];
    const checkToken = (token: string) => {
      calls.push('validate');
      return token === 'good';
    };

    story.given('a request with a bad token');
    // begin-snippet: narrated-mermaid
    story.mermaid({
      title: 'Loading an order',
      code: `flowchart LR
        Validate[Validate token] --> Load[Load order] --> Reply[Reply]
        %% narrate Validate: First we check the caller's token.
        %% narrate Load: Only then do we read the order.
        %% narrate Reply: The caller gets the order back.`,
      player: true,
    });
    // end-snippet

    story.when('the order is requested');
    if (checkToken('bad')) calls.push('load');

    story.then('the order is never read');
    expect(calls).toEqual(['validate']);
  });

  it('A live XState machine is drawn from its config', ({ task }) => {
    story.init(task, { tags: ['diagrams'] });

    // begin-snippet: statechart-xstate
    const doorMachine = createMachine({
      id: 'door',
      initial: 'closed',
      states: {
        closed: { on: { OPEN: 'open', LOCK: 'locked' } },
        open: { on: { CLOSE: 'closed' } },
        locked: { on: { UNLOCK: 'closed' } },
      },
    });

    story.statechart({ title: 'Door', machine: doorMachine.config });
    // end-snippet

    story.when('the door is locked, then opened');
    const door = createActor(doorMachine).start();
    door.send({ type: 'LOCK' });
    door.send({ type: 'OPEN' });

    story.then('it stays locked');
    expect(door.getSnapshot().value).toBe('locked');
  });
});
