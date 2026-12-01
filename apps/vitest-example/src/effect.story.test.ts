import { expect, it } from '@effect/vitest';
import { Effect } from 'effect';
import { story } from 'executable-stories-vitest';

const applyDiscount = (total: number, code: string) =>
  code === 'SAVE10'
    ? Effect.succeed(total * 0.9)
    : Effect.fail(new Error(`Unknown code ${code}`));

// begin-snippet: effect-vitest
it.effect('A known discount code takes 10% off', ({ task }) =>
  Effect.gen(function* () {
    story.init(task);
    story.given('a basket worth 200');
    story.when('the customer applies SAVE10');
    const total = yield* applyDiscount(200, 'SAVE10');
    story.then('the total is 180');
    expect(total).toBe(180);
  }));
// end-snippet

it.effect('An unknown discount code fails with its name', ({ task }) =>
  Effect.gen(function* () {
    story.init(task);
    story.given('a basket worth 200');
    story.when('the customer applies NOPE');
    const error = yield* Effect.flip(applyDiscount(200, 'NOPE'));
    story.then('the error names the code');
    expect(error.message).toBe('Unknown code NOPE');
  }));
