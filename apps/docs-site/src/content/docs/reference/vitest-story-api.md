---
title: Vitest story & doc API
description: story.init(), story.given/when/then, StoryOptions, and doc methods for executable-stories-vitest
---

Vitest uses a **native describe/it** pattern: call **`story.init(task)`** at the start of each test, then use **`story.given`**, **`story.when`**, **`story.then`**, and doc methods on the **`story`** object. Vitest intentionally does **not** export top-level step helpers because a top-level `then` export can break tooling that treats module namespaces as thenables.

## story.init(task, [options])

Initializes a story for the current test. Must be called at the start of each test that wants documentation.

| Item        | Description                                                                            |
| ----------- | -------------------------------------------------------------------------------------- |
| **task**    | The Vitest task from `it('...', ({ task }) => { ... })`.                               |
| **options** | Optional `StoryOptions`: `tags`, `ticket`, `covers`, `meta`, `traceUrlTemplate`.       |
| **Example** | `it('adds two numbers', ({ task }) => { story.init(task); story.given('...'); ... });` |

**Example with options:**

```typescript
it('admin deletes user', ({ task }) => {
  story.init(task, {
    tags: ['admin', 'destructive'],
    ticket: 'JIRA-456',
  });
  story.given('the admin is logged in');
  story.when('the admin deletes the user');
  story.then('the user is removed');
});
```

## Step markers (story.given, story.when, story.then, story.and, story.but)

Use the **`story`** object to mark steps. Each step can take optional inline docs as a second argument.

| Method                     | Renders as  | Description                                              |
| -------------------------- | ----------- | -------------------------------------------------------- |
| `story.given(text, docs?)` | Given / And | First given → "Given"; subsequent in same story → "And". |
| `story.when(text, docs?)`  | When / And  | Same auto-And rule for repeated when.                    |
| `story.then(text, docs?)`  | Then / And  | Same for then.                                           |
| `story.and(text, docs?)`   | And         | Always "And" (never auto-converted).                     |
| `story.but(text, docs?)`   | But         | Always "But" (negative intent).                          |

**Keyword resolution:** The first `given` in a story renders as "Given"; any further `given` in the same story renders as "And". The same rule applies to repeated `when` and `then`. Using **`story.and()`** or **`story.but()`** explicitly never changes: **and** always renders "And", **but** always renders "But" (for negative or contrasting intent).

**Example:**

```typescript
import { story } from 'executable-stories-vitest';
import { describe, expect, it } from 'vitest';

describe('Calculator', () => {
  it('adds two numbers', ({ task }) => {
    story.init(task);

    story.given('two numbers 5 and 3');
    const a = 5,
      b = 3;

    story.when('I add them together');
    const result = a + b;

    story.then('the result is 8');
    expect(result).toBe(8);
  });
});
```

### Inline docs on steps (second argument)

Pass a **`StoryDocs`** object as the second argument to any step to attach notes, JSON, tables, etc. to that step:

```typescript
story.given('valid credentials', {
  json: {
    label: 'Credentials',
    value: { email: 'test@example.com', password: '***' },
  },
  note: 'Password is masked for security',
});
story.then('the user is logged in', {
  table: {
    label: 'Session',
    columns: ['key', 'value'],
    rows: [['userId', '123']],
  },
});
```

Supported keys: `note`, `tag`, `kv`, `code`, `json`, `state`, `table`, `link`, `section`, `mermaid`, `statechart`, `screenshot`, `video`, `html`, `custom`. Same shapes as the standalone doc methods below.

## AAA and other aliases

| Alias                                           | Maps to |
| ----------------------------------------------- | ------- |
| `story.arrange`, `story.setup`, `story.context` | given   |
| `story.act`, `story.execute`, `story.action`    | when    |
| `story.assert`, `story.verify`                  | then    |

## Doc methods (standalone)

Attach rich documentation to the **current step** (or story-level if called before any step). All take an options object except `note` and `tag`.

| Method                           | Description                                                                                                                                                                                   | Example                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `story.note(text)`               | Free-text note.                                                                                                                                                                               | `story.note("But guest checkout is enabled");`                                                            |
| `story.tag(name \| names)`       | Tag(s).                                                                                                                                                                                       | `story.tag(["wip"]);`                                                                                     |
| `story.kv(options)`              | Key-value.                                                                                                                                                                                    | `story.kv({ label: "Version", value: "1.0" });`                                                           |
| `story.code(options)`            | Code block.                                                                                                                                                                                   | `story.code({ label: "Invoice", content: "<xml>...</xml>", lang: "xml" });`                               |
| `story.json(options)`            | JSON block.                                                                                                                                                                                   | `story.json({ label: "Payload", value: { id: 1 } });`                                                     |
| `story.state(options)`           | State snapshot (label optional). Same-label snapshots render as diffs; multiple labels as side-by-side lanes.                                                                                 | `story.state({ label: "Basket", value: { total: 45 } });`                                                 |
| `story.table(options)`           | Markdown table.                                                                                                                                                                               | `story.table({ label: "Users", columns: ["email"], rows: [["a@x.com"]] });`                               |
| `story.link(options)`            | Link.                                                                                                                                                                                         | `story.link({ label: "Spec", url: "https://..." });`                                                      |
| `story.section(options)`         | Section with markdown.                                                                                                                                                                        | `story.section({ title: "Notes", markdown: "**Bold**" });`                                                |
| `story.mermaid(options)`         | Mermaid diagram. `player` adds a play bar.                                                                                                                                                    | `story.mermaid({ code: "graph LR; A-->B" });`                                                             |
| `story.statechart(options)`      | XState machine, drawn as a statechart.                                                                                                                                                        | `story.statechart({ machine, title: "Order" });`                                                          |
| `story.screenshot(options)`      | Screenshot reference.                                                                                                                                                                         | `story.screenshot({ path: "screen.png" });`                                                               |
| `story.video(options)`           | Video reference.                                                                                                                                                                              | `story.video({ path: "run.webm", caption: "Full run" });`                                                 |
| `story.html(options)`            | Embed self-contained HTML in a sandboxed iframe (one of `path` / `url` / `content`).                                                                                                          | `story.html({ content: chartHtml, title: "Chart" });`                                                     |
| `story.custom(options)`          | Custom entry (use `customRenderers` in reporter).                                                                                                                                             | `story.custom({ type: "myType", data });`                                                                 |
| `story.attach(options)`          | File or inline attachment (`path` or `body`). The HTML report previews `text/plain`, `text/markdown` and `text/html` inline.                                                                  | `story.attach({ name: "notes.md", mediaType: "text/markdown", body: "## Notes", encoding: "IDENTITY" });` |
| `story.attachSpans(spans, ids?)` | OTel spans for the trace waterfall and `--format span-graph`. Collected for you when Vitest's OpenTelemetry support is on. See [Vitest config](/reference/vitest-config#opentelemetry-spans). | `story.attachSpans(finishedSpans);`                                                                       |

**Example:**

```typescript
it('login with credentials', ({ task }) => {
  story.init(task);
  story.given('the user has valid credentials');
  story.note('Credentials are loaded from fixtures.');
  story.when('the user submits the login form');
  story.json({ label: 'Request', value: { email: 'u@x.com' } });
  story.then('the user is logged in');
});
```

## Diagrams and state machines

| The reader needs to...                   | Use                                       |
| ---------------------------------------- | ----------------------------------------- |
| see a flow, sequence or other diagram    | `story.mermaid({ code, title? })`         |
| follow that flow one step at a time      | the same, with `player`                   |
| see a state machine your code defines    | `story.statechart({ machine, title? })`   |
| watch events move it from state to state | the same, with a walkthrough and `player` |

Without `player` the report shows the diagram alone, so start there. Add `player` when the order
of events is the point.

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

Already using XState? Pass the live machine's `config`:

<!-- snippet: statechart-xstate -->
<!-- prettier-ignore-start -->
```ts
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

## Effect tests

With [`@effect/vitest`](https://www.npmjs.com/package/@effect/vitest), `it.effect` passes Vitest's test context, so call `story.init(task)` at the top of the `Effect.gen` body. Steps count assertions made with `expect`, which `@effect/vitest` re-exports; its `assert` is Node's and Vitest does not count it.

<!-- snippet: effect-vitest -->
<!-- prettier-ignore-start -->
```ts
it.effect('A known discount code takes 10% off', ({ task }) =>
  Effect.gen(function* () {
    story.init(task);
    story.given('a basket worth 200');
    story.when('the customer applies SAVE10');
    const total = yield* applyDiscount(200, 'SAVE10');
    story.then('the total is 180');
    expect(total).toBe(180);
  }));
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

## When a test fails

The failure message lists the story's steps, so you can see how far the story got without opening the report:

```
AssertionError: expected 150 to be 151

Story steps:
  ✓ Given a balance of 50
  ✓ When 100 is deposited
  ✗ Then the balance is 150
```

A wrapped step whose body throws gets the ✗. Otherwise the last step before the failing assertion does, since a marker states a claim and the assertion after it checks the claim. A failed `expect.soft` marks the step it ran in, and a story with several soft failures marks each one. The reporter keeps the original error message.

## StoryOptions

| Option             | Type                      | Default | Description                                                                                                 |
| ------------------ | ------------------------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `tags`             | `string[]`                | —       | Tags for filtering and categorizing (e.g. `["smoke", "auth"]`).                                             |
| `ticket`           | `string \| string[]`      | —       | Ticket/issue reference(s) for requirements traceability.                                                    |
| `covers`           | `string[]`                | —       | Product-code paths/globs this scenario exercises (e.g. `["src/auth/**"]`). Powers `scenariosCoveringPaths`. |
| `meta`             | `Record<string, unknown>` | —       | Arbitrary user-defined metadata.                                                                            |
| `traceUrlTemplate` | `string`                  | —       | Trace URL template using `{traceId}`. Also supported via `OTEL_TRACE_URL_TEMPLATE`.                         |

## Reporter

Import the reporter from the **`/reporter`** subpath in your config (do not import from the main package in `vitest.config.ts`):

```typescript
import { StoryReporter } from 'executable-stories-vitest/reporter';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    reporters: ['default', new StoryReporter()],
  },
});
```

See [Vitest reporter options](/reference/vitest-config/) for all options.

## Types

Exported from `executable-stories-vitest`: `story`, `StoryMeta`, `StoryStep`, `DocEntry`, `StepKeyword`, `StoryDocs`, `StoryOptions`, `VitestTask`, `VitestSuite`, `StepMode`, `DocPhase`, `STORY_META_KEY`.

Reporter types come from `executable-stories-vitest/reporter`, including `StoryReporterOptions`, `OutputFormat`, `OutputMode`, `ColocatedStyle`, `OutputRule`, and `FormatterOptions`.
