---
name: cypress-story-api
description: >
  Use when writing BDD story tests in Cypress with executable-stories-cypress:
  story.init(), given/when/then steps, doc entries, or the browser-Node bridge
  via cy.task. Load it before adding or editing any *.story.cy.ts file,
  renames and scripted bulk edits included, before changing behaviour those
  tests cover, and when one fails, times out or is flaky.
metadata:
  type: core
  library: executable-stories-cypress
  library_version: "9.1.0"
  sources:
    - 'jagreehal/executable-stories:packages/executable-stories-cypress/src/story-api.ts'
    - 'jagreehal/executable-stories:packages/executable-stories-cypress/src/index.ts'
---

# executable-stories-cypress — Story API

## Setup

Three wiring steps are required:

```typescript
// 1. cypress.config.ts — register the plugin
import { defineConfig } from 'cypress';
import { registerExecutableStoriesPlugin } from 'executable-stories-cypress/plugin';

export default defineConfig({
  e2e: {
    setupNodeEvents(on, config) {
      return registerExecutableStoriesPlugin(on, config);
    },
  },
});
```

```typescript
// 2. cypress/support/e2e.ts — import the support file
import 'executable-stories-cypress/support';
```

```typescript
// 3. cypress/e2e/checkout.story.cy.ts — write a story test
import { story } from 'executable-stories-cypress';

describe('Cart checkout', () => {
  it('applies discount code', () => {
    story.init({
      tags: ['checkout'],
      ticket: 'CART-42',
      covers: ['src/checkout.ts'],
    });

    story.given('a cart with items totaling $100');
    cy.visit('/cart');
    cy.get('[data-testid=total]').should('contain', '$100');

    story.when('a 20% discount code is applied');
    cy.get('#discount-code').type('SAVE20');
    cy.get('#apply-discount').click();

    story.then('the total is $80');
    cy.get('[data-testid=total]').should('contain', '$80');
  });
});
```

File naming: `*.story.cy.ts`.

## Core Patterns

### Step markers with Auto-And conversion

```typescript
it('blocks suspended user login', () => {
  story.init();

  story.given('the user account exists'); // renders "Given"
  story.given('the account is suspended'); // renders "And" (auto-converted)
  story.when('the user submits valid credentials');
  cy.get('#email').type('user@test.com');
  cy.get('#submit').click();

  story.then('the user sees an error message');
  cy.get('.error').should('be.visible');

  story.but('the user is not logged in'); // renders "But" (always)
  cy.url().should('include', '/login');
});
```

### Doc entries

```typescript
it('processes payment', () => {
  story.init();

  story.given('a valid payment request');
  story.json({ label: 'Payload', value: { amount: 50, currency: 'USD' } });

  story.when('the payment is submitted');
  cy.get('#pay').click();

  story.then('the order is confirmed');
  story.table({
    label: 'Order summary',
    columns: ['Item', 'Qty', 'Price'],
    rows: [['Widget', '2', '$25']],
  });
  story.screenshot({
    path: 'screenshots/confirmation.png',
    alt: 'Confirmation',
  });
  story.note('Payment processed in sandbox mode');
});
```

### Feature narrative and glossary (story.feature)

Scenarios say what the system does. `story.feature` says why the feature exists and defines its terms, so a reader meets the intent before the examples. Call it once per file at module scope. It heads every scenario in the file and applies its `tags` to all of them.

```typescript
story.feature({
  title: 'Fruit machine',
  kind: 'ability', // "feature" (default) | "ability" | "business-need"
  narrative: `
    A fruit machine holds a **pot** of money. You pay to spin four slots.
    Match the colours and you win some of the pot; if the machine cannot
    afford your prize it owes you *free plays* instead.
  `,
  tags: ['fruit-machine'],
  glossary: [
    {
      term: 'float',
      definition: 'The money the machine starts with, before anyone plays.',
    },
    {
      term: 'free play',
      definition:
        'A go you do not pay for. Owed when the pot could not cover a prize.',
    },
  ],
});
```

The HTML report renders the narrative above the scenarios and the glossary as an aligned term/definition list; the Markdown report prints both under the feature heading.

### Prose with Markdown (story.section)

`narrative` and `story.section({ title, markdown })` are the two places that take **Markdown** (CommonMark plus GFM tables). Everything else (`note`, `kv`, `table` cells, step text) is plain text. Use a section wherever a scenario needs explanation a note cannot carry: why this rule comes first, the trap a reader is likely to fall into, a worked example.

```typescript
it('four matching colours wins the jackpot', () => {
  story.init();

  // Before the first step: attached to the scenario, rendered after the steps.
  story.section({
    title: 'The big one',
    markdown: `
      Four slots, all the same colour. The machine hands over everything it has:
      the float, every pound other players lost, *and* the pound you just put in.

      | You see          | You get       |
      | ---------------- | ------------- |
      | Four the same    | The whole pot |
      | Four different   | Half the pot  |

      The pot is counted **after** your pound went in, not before.
    `,
  });

  story.given('a machine with a £10 float');
  // After a step: attached to that step and rendered beneath it.
  story.section({ title: 'Where the money went', markdown: '…' });
});
```

Template-literal indentation is stripped before parsing, so write the Markdown indented to match the surrounding code; a fenced block keeps its own relative indent. The `title` is the section's heading; do not add `#` headings inside the body, use **bold** run-in labels for sub-parts. Prefer `story.table` over a Markdown table when the rows are data the test already holds; Markdown tables are for prose that happens to line up.

### Diagrams and state machines (mermaid, statechart, player)

| The reader needs to...                   | Use                                       |
| ---------------------------------------- | ----------------------------------------- |
| see a flow, sequence or other diagram    | `story.mermaid({ code, title? })`         |
| follow that flow one step at a time      | the same, with `player`                   |
| see a state machine your code defines    | `story.statechart({ machine, title? })`   |
| watch events move it from state to state | the same, with a walkthrough and `player` |

Without `player` the report shows the diagram alone, so start there. Add `player` when the order
of events is the point, and ask the user which controls they want if it is not obvious.

The machine, then the chart alone:

<!-- snippet: statechart-machine -->
<!-- prettier-ignore-start -->
```ts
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
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

<!-- snippet: statechart -->
<!-- prettier-ignore-start -->
```ts
story.statechart({ title: 'Order lifecycle', machine: orderMachine });
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

The same machine, stepped through. Each `note` explains its event:

<!-- snippet: statechart-player -->
<!-- prettier-ignore-start -->
```ts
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
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

A Mermaid diagram with narration:

<!-- snippet: narrated-mermaid -->
<!-- prettier-ignore-start -->
```ts
story.mermaid({
  title: 'Loading an order',
  code: `flowchart LR
    Validate[Validate token] --> Load[Load order] --> Reply[Reply]
    %% narrate Validate: First we check the caller's token.
    %% narrate Load: Only then do we read the order.
    %% narrate Reply: The caller gets the order back.`,
  player: true,
});
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

Change the player with an object: `player: { controls: 'previous next', autoplay: true }`.

**Options for a Mermaid `player`:** `controls` (`playback`, `viewer`, `full`, `none`, or button names such as
`"previous next"`), `mode` (`sequential` or `interactive`), `narration`, `progress`, `captions`, `chapters`,
`karaoke`, `minimap`, `autoplay`, `autoCenter`, `speed`, `stepMs`, `step`, `size`, `speak`, `voice`.

**Options for a statechart `player`:** `toolbar` (zoom, pan, reset and full screen), `autoplay`, `speak`,
`voice`, `rate`.

- The machine is an XState config as plain data: `{ id, initial, states }`, with transitions as
  `'paying'` or `{ target: 'paying' }`. From a live XState machine pass `machine.config`, not
  `machine.toJSON()`. A machine holding inline code (`@code`, `@expr`) shows as JSON.
- `%% narrate <node>: <text>` lines in the Mermaid source caption each step of the player. Without
  `player`, Mermaid ignores them.
- The player steps through flowcharts, sequence, state, class, ER, Gantt and journey diagrams. Other
  kinds show as the plain diagram.
- A walkthrough sends each event by name. A transition whose guard reads the event's data
  cannot be stepped through; show that case with `story.state` or a second machine.
- The drawings load from a CDN. Offline, and in Markdown, readers get the source and the numbered steps.

### State snapshots (story.state)

`story.state({ label?, value })` captures what the world looks like at the current step as a JSON-serializable snapshot. Steps carrying state docs (or screenshots) become storyboard frames: a label's first appearance shows the full snapshot, consecutive snapshots with the same label render as a diff (`items[0].qty: 1 → 2`), and multiple labels appear as side-by-side lanes. Labels are scoped to the scenario: snapshots in different scenarios never diff against each other.

Reach for it wherever you would otherwise _assert_ a difference. Run the same operation for two actors or two inputs, snapshot under one label after each, and the report states the delta itself (`+ tools[2]: "update_case"`) instead of leaving a reader to compare two blocks of JSON.

```typescript
story.given('an empty basket');
story.state({ label: 'Basket', value: { items: [], total: 0 } });

story.when('the shopper adds a hoodie');
cy.get('[data-testid=add-hoodie]').click();
story.state({
  label: 'Basket',
  value: { items: [{ sku: 'hoodie', qty: 1 }], total: 45 },
});
```

Capture the business-relevant projection, not the ORM entity — the adapter warns above ~100KB.

### Embedded HTML

Embed generated HTML (charts, single-file reports, skill/agent output) in an
always-sandboxed iframe in the report. Exactly one of `path` / `url` / `content`
is required; optional `title` and `height` (number → px, string passed through; default 400px).

```ts
story.html({ content: chartHtml, title: 'Latency chart', height: '60vh' });
story.html({ url: 'https://dash.example.com/run/42', height: 600 });
story.html({ path: './reports/summary.html', title: 'Summary' });
```

**Source guidance:** generated/ephemeral HTML (a skill writing to a temp dir) → pass `content`
(captured now, survives temp-dir cleanup). Stable on-disk artifact → pass `path` (inlined at format time).

**The embedded HTML must be self-contained (a single file).** Local files are inlined as the
iframe's `srcdoc`; relative references to sibling CSS/JS/images are not rewritten, so a multi-file
report renders broken. Use a single-file/inline mode or pass markup via `content`. Directory bundling is planned.

**Sandbox-safe contract:** renders inside `<iframe sandbox="allow-scripts">` (opaque origin, no
allow-same-origin). CDN scripts (Tailwind, Mermaid) and inline DOM scripts work; `localStorage`/
`sessionStorage`/cookies throw `SecurityError` (and an unguarded access aborts the rest of that
script block) — guard with try/catch or avoid. No `window.top`/parent access; no popups.

### Attachments (story.attach)

```typescript
story.attach({
  name: 'debug.log',
  mediaType: 'text/plain',
  path: '/tmp/debug.log',
});
story.attach({
  name: 'notes.md',
  mediaType: 'text/markdown',
  body: '## Notes\n\nRetried once.',
  encoding: 'IDENTITY',
});
```

The HTML report previews `text/plain`, `text/markdown` and `text/html` attachments inline, next to the download link. Pass inline text with `encoding: "IDENTITY"`; a body without an encoding is read as base64.

### Step wrappers

```typescript
const result = story.fn('When', 'the calculation runs', () => {
  return calculate(2, 3);
});

story.expect('the result is correct', () => {
  expect(result).to.equal(5);
});
```

Cypress has no live assertion counter. `story.expect` therefore **declares** one
assertion for its claim step; it does not inspect the callback. A normal `story.then()`
followed by queued `.should()` commands stays unobserved rather than becoming zero. Use
the wrapper when assertion evidence must be visible in reports.

### Read a failure

When a story test fails, the reporter prints the error followed by a `Story steps:` list. A failing command marks the last step the queue reached with ✗ and the steps after it with `·`. A throw in the test body itself marks the last step written. Reports keep the original error message.

## Common Mistakes

### CRITICAL Missing plugin registration

Wrong:

```typescript
// cypress.config.ts
export default defineConfig({
  e2e: {
    setupNodeEvents(on) {
      // No plugin registered
    },
  },
});
```

Correct:

```typescript
import { registerExecutableStoriesPlugin } from 'executable-stories-cypress/plugin';

export default defineConfig({
  e2e: {
    setupNodeEvents(on, config) {
      return registerExecutableStoriesPlugin(on, config);
    },
  },
});
```

The plugin registers `cy.task` handlers for `executableStories:recordMeta`. Without it, the support file's `afterEach` hook fails silently and no story metadata is captured.

Source: packages/executable-stories-cypress/src/plugin.ts

### CRITICAL Missing support file import

Wrong:

```typescript
// cypress/support/e2e.ts
// (no executable-stories import)
```

Correct:

```typescript
// cypress/support/e2e.ts
import 'executable-stories-cypress/support';
```

The support file registers an `afterEach` hook that sends story metadata from the browser to Node via `cy.task`. Without it, stories are recorded in the browser but never reach the reporter.

Source: packages/executable-stories-cypress/src/support.ts

### HIGH Using wrong file extension

Wrong:

```
cypress/e2e/checkout.story.test.ts
```

Correct:

```
cypress/e2e/checkout.story.cy.ts
```

Cypress uses `.cy.ts` file extensions. The reporter expects `.story.cy.ts` for story test files.

Source: CLAUDE.md — "Story test files use .story.cy.ts (cypress)"

### MEDIUM Calling steps before story.init()

Wrong:

```typescript
it('my test', () => {
  story.given('something');
  story.init();
});
```

Correct:

```typescript
it('my test', () => {
  story.init();
  story.given('something');
});
```

Steps called before `init()` are silently dropped because no story context exists.

Source: packages/executable-stories-cypress/src/story-api.ts
