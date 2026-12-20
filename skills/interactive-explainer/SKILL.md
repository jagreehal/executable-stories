---
name: interactive-explainer
description: Use when a story needs more than a table or a note to land with its reader (a stakeholder, engineer or tester), and an agent should build a small interactive UI inside the story to explain it. Builds the UI from ui-sdk web components inside story.html({ content }), fed with data the test itself recorded, so the explainer cannot drift from the behaviour it explains.
---

# Interactive Explainer

Sometimes a reader understands a behaviour only by playing with it: dragging an input and
watching the output change, flipping between before and after, stepping through a state
machine. `story.html({ content })` already embeds any HTML in a sandboxed iframe in the
HTML report. This skill is about putting a small, correct UI there.

**Show what the run recorded.** The test calls the real code, collects the results and
serialises them into the page, so every value the reader sees came from the run.

## First, check you need one

Most stories do not. Reach for the cheapest doc kind that makes the point:

| The reader needs to...                       | Use                                              |
| -------------------------------------------- | ------------------------------------------------ |
| see a handful of inputs and outputs          | `story.table`                                    |
| see a flow or sequence                       | `story.mermaid`                                  |
| see a state of the data                      | `story.json` / `story.state`                     |
| step through a flow, or a state machine      | `player` on `story.mermaid` / `story.statechart` |
| see the screen                               | `story.screenshot`                               |
| explore a range, compare views, step through | **this skill**                                   |

If the table would have more than about a dozen rows, or the point is how the output
_moves_ as the input changes, an explainer earns its place.

## Shape of the test

Inside `it('…', async ({ task }) => { … })`, as `apps/vitest-example/src/ui-explainer.story.test.ts` does it:

<!-- snippet: explainer-test -->
<!-- prettier-ignore-start -->
```ts
story.init(task);

story.given('a dividend of 12 and divisors from -4 to 4');
const dividend = 12;
const divisors = [-4, -3, -2, -1, 0, 1, 2, 3, 4];

story.when('divide runs for every divisor');
const outcomes: Outcome[] = divisors.map((divisor) => {
  try {
    return { divisor, result: divide(dividend, divisor) };
  } catch (error) {
    return { divisor, error: (error as Error).message };
  }
});

story.then(
  'only zero throws, and the reader can scrub through every result',
);
expect(outcomes.filter((o) => o.error).map((o) => o.divisor)).toEqual([0]);
expect(outcomes.find((o) => o.divisor === 3)?.result).toBe(4);
story.html({
  content: explainerPage(dividend, outcomes),
  title: 'Explore divide()',
});
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

Assert on the recorded data in the test, then hand the same data to the page.

## Building the page

Write one self-contained HTML document. Use ui-sdk web components for anything a reader
operates (tabs, sliders, toggles, disclosure), because they get keyboard support, focus and
ARIA from the library.

```html
<script type="module">
  import 'https://esm.sh/@ui-sdk/web@0.1.0-beta.16/tabs';
  import 'https://esm.sh/@ui-sdk/web@0.1.0-beta.16/slider';

  const outcomes = [/* JSON.stringify(outcomes), written in by the test */];
</script>

<ui-tabs default-value="try">
  <ui-tabs-list aria-label="Division explainer">
    <ui-tabs-tab value="try"><button type="button">Try it</button></ui-tabs-tab>
    <ui-tabs-tab value="why"><button type="button">Why</button></ui-tabs-tab>
  </ui-tabs-list>
  <ui-tabs-panel value="try">
    <ui-slider aria-label="Divisor" default-value="2" min="-4" max="4" step="1">
      <ui-slider-control>
        <ui-slider-track>
          <ui-slider-indicator></ui-slider-indicator>
          <ui-slider-thumb aria-label="Divisor"></ui-slider-thumb>
        </ui-slider-track>
      </ui-slider-control>
    </ui-slider>
    <p id="out" aria-live="polite"></p>
  </ui-tabs-panel>
  <ui-tabs-panel value="why">...</ui-tabs-panel>
</ui-tabs>
```

- **Pin the version** in every import, to the same exact version the test installs, so the
  page and the test run the same components.
- **Name every control on the component itself** (`aria-label` on `ui-slider`, not only on
  its thumb). An unnamed slider passes the ARIA check but an agent cannot find it by name.
- **Listen for `valuechange`** on `ui-slider` (`event.detail.value`). Events do not bubble.
- **Style it yourself.** ui-sdk ships no styles. Give `ui-slider-track` a height and
  `position: relative`, give `ui-slider-thumb` a size, and mark the selected tab with
  `ui-tabs-tab button[aria-selected="true"]`. Assume a light page: the frame has a white
  background.
- **Announce live output** with `aria-live="polite"` so screen readers hear the result.
- For the full component list and markup, read the ui-sdk docs (`docs/llms.txt` in
  `@ui-sdk/web`) or its `ui-sdk` skill.

## Limits

- **Online.** The components load from a CDN. For a report read offline, use a table.
- **Keep it small.** One idea per explainer, under about 150 lines of HTML. Two ideas are
  two explainers.
- **No network calls for data.** Everything the page shows is serialised in by the test.
  The frame runs sandboxed (`allow-scripts` only).
- **It sizes itself.** Inline `content` reports its height to the report (up to 5000px),
  so do not set `height` unless the page fills the frame on purpose.

## Check it in the test

Write the page's wiring as one function that closes over nothing, inline it into the page
with `(${wire.toString()})(document, data)`, and call the same function in the test. The
test then checks the code the reader runs, not a copy of it.

Install `@ui-sdk/core`, `@ui-sdk/web` and `jsdom` as exact dev dependencies, run the
file under `// @vitest-environment jsdom`, and render the same markup:

<!-- snippet: explainer-imports -->
<!-- prettier-ignore-start -->
```ts
import '@ui-sdk/web/tabs';
import '@ui-sdk/web/slider';
import { checkPattern, settle } from '@ui-sdk/core/testing';
import { createAgent } from '@ui-sdk/web/agent';
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

Then, after the `story.html` call:

<!-- snippet: explainer-check -->
<!-- prettier-ignore-start -->
```ts
story.and('the explainer meets the WAI-ARIA tabs and slider patterns');
// jsdom has no animations or form-value internals; the stubs ui-sdk's own web tests use.
Element.prototype.getAnimations ??= () => [];
ElementInternals.prototype.setFormValue ??= () => {};
ElementInternals.prototype.setValidity ??= () => {};
document.body.innerHTML = explainerBody(dividend, divisors);
wire(document, outcomes, dividend);
await settle();
await checkPattern(document.querySelector('ui-tabs')!, 'tabs');
await checkPattern(document.querySelector('ui-slider')!, 'slider');

story.and('an agent can drag the divisor to zero and read the error');
const agent = createAgent();
const result = await agent.act({
  steps: [
    { ref: 'Division explainer', action: 'setValue', args: ['Try it'] },
    { ref: 'Divisor', action: 'setValue', args: [0] },
  ],
});
expect(result).not.toHaveProperty('error');
expect(agent.snapshot().find((c) => c.label === 'Divisor')).toMatchObject({
  component: 'slider',
  value: 0,
});
expect(document.getElementById('out')?.textContent).toBe(
  'divide(12, 0) throws: Cannot divide by zero',
);
story.json({ label: 'What an agent sees', value: agent.snapshot() });
```
<!-- prettier-ignore-end -->
<!-- endSnippet -->

- `checkPattern` tests roles, names, states and keys against the WAI-ARIA pattern, and
  leaves the tabs where its keyboard test left them. Have the agent open the tab it needs.
- In a Vitest config whose other tests run in node, add
  `server: { deps: { external: [/executable-stories-/] } }` so the jsdom file does not
  make Vite transform the adapter's `dist`.
- Then generate the HTML report and open it once in a browser to see the styling.
