import { describe, expect, it } from 'vitest';
import { statechartMarkdown } from './statechart.js';

const machine = { id: 'order', initial: 'cart', states: { cart: {} } };

describe('statechartMarkdown', () => {
  it('writes the machine as JSON and the steps as a list', () => {
    const md = statechartMarkdown({
      machine,
      title: 'Order',
      walkthrough: [{ event: 'SUBMIT', note: 'check out' }, { event: 'PAID' }],
    }).join('\n');

    expect(md).toContain('**Order**\n\n```json\n{');
    expect(md).toContain('"initial": "cart"');
    expect(md).toContain('1. SUBMIT: check out\n2. PAID');
  });

  it('leaves the list off without a walkthrough', () => {
    expect(statechartMarkdown({ machine }).at(-1)).toBe('```');
  });
});
