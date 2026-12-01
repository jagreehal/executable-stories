import { trace } from 'autotel';
import { story } from 'executable-stories-vitest';
import { describe, expect, it } from 'vitest';

const chargeCard = trace('payments.charge', async (amount: number) => {
  await new Promise((resolve) => setTimeout(resolve, 5));
  return { charged: amount };
});

const checkout = trace('checkout.submit', async (total: number) => chargeCard(total));

describe('Traced checkout', () => {
  it('Checkout charges the card, and the scenario carries its spans', async ({ task }) => {
    story.init(task);
    story.given('a basket worth 42');
    story.when('the customer checks out');
    const receipt = await checkout(42);
    story.then('the card is charged 42');
    expect(receipt).toEqual({ charged: 42 });
  });
});
