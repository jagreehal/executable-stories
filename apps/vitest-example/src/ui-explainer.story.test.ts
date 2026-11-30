// @vitest-environment jsdom
/**
 * An agent-built interactive explainer, embedded with story.html().
 *
 * The test runs the real code, records what it returned, and hands that record
 * to a small UI built from ui-sdk web components (tabs + slider). The reader
 * scrubs through results the run produced, so the explainer cannot drift from
 * the behaviour it explains. The same markup and wiring are then checked here:
 * ui-sdk's ARIA pattern checks, and its agent bridge driving the slider.
 */
// begin-snippet: explainer-imports
import '@ui-sdk/web/tabs';
import '@ui-sdk/web/slider';
import { checkPattern, settle } from '@ui-sdk/core/testing';
import { createAgent } from '@ui-sdk/web/agent';
// end-snippet
import { story } from 'executable-stories-vitest';
import { describe, expect, it } from 'vitest';
import { divide } from './calculator.js';

// Loaded from esm.sh; inline a pinned bundle for reports read offline.
// Pinned to the newest release the repo's 7-day minimumReleaseAge allows, matching the test's own install.
const UI_SDK = 'https://esm.sh/@ui-sdk/web@0.1.0-beta.16';

type Outcome = { divisor: number; result?: number; error?: string };

/** Runs in the report's iframe (inlined with toString) and in this test, so it must not close over anything. */
function wire(doc: Document, outcomes: Outcome[], dividend: number) {
  const out = doc.getElementById('out')!;
  const show = (divisor: number) => {
    const o = outcomes.find((x) => x.divisor === Number(divisor))!;
    out.textContent = o.error
      ? `divide(${dividend}, ${o.divisor}) throws: ${o.error}`
      : `divide(${dividend}, ${o.divisor}) = ${o.result}`;
    out.dataset.error = o.error ? 'true' : 'false';
  };
  const slider = doc.querySelector('ui-slider')!;
  slider.addEventListener('valuechange', (e) =>
    show((e as CustomEvent<{ value: number }>).detail.value),
  );
  show(Number(slider.getAttribute('default-value')));
}

function explainerBody(dividend: number, divisors: number[]): string {
  return `<ui-tabs default-value="try">
  <ui-tabs-list aria-label="Division explainer">
    <ui-tabs-tab value="try"><button type="button">Try it</button></ui-tabs-tab>
    <ui-tabs-tab value="why"><button type="button">Why it throws</button></ui-tabs-tab>
  </ui-tabs-list>
  <ui-tabs-panel value="try">
    <p>Drag the divisor. Every result below came from this test run.</p>
    <ui-slider aria-label="Divisor" default-value="2" min="${Math.min(...divisors)}" max="${Math.max(...divisors)}" step="1">
      <ui-slider-control>
        <ui-slider-track>
          <ui-slider-indicator></ui-slider-indicator>
          <ui-slider-thumb aria-label="Divisor"></ui-slider-thumb>
        </ui-slider-track>
      </ui-slider-control>
    </ui-slider>
    <p id="out" aria-live="polite"></p>
  </ui-tabs-panel>
  <ui-tabs-panel value="why">
    <p>Plain JavaScript returns <code>Infinity</code> for <code>${dividend} / 0</code>.
    That value flows on into totals and charts without anyone noticing, so
    <code>divide</code> throws instead and the caller has to decide what zero means.</p>
  </ui-tabs-panel>
</ui-tabs>`;
}

function explainerPage(dividend: number, outcomes: Outcome[]): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  body { font: 14px/1.5 system-ui, sans-serif; margin: 16px; color: #111; }
  ui-tabs-list { display: flex; gap: 4px; border-bottom: 1px solid #ddd; margin-bottom: 12px; }
  ui-tabs-tab button { border: 0; background: none; padding: 6px 10px; cursor: pointer; font: inherit; }
  ui-tabs-tab button[aria-selected="true"] { border-bottom: 2px solid #2563eb; font-weight: 600; }
  ui-slider { display: block; max-width: 360px; }
  ui-slider-control { display: block; padding: 10px 0; }
  ui-slider-track { display: block; position: relative; height: 4px; background: #ddd; border-radius: 2px; }
  ui-slider-indicator { display: block; height: 100%; background: #2563eb; border-radius: 2px; }
  ui-slider-thumb { display: block; width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 2px solid #2563eb; top: 50%; translate: -50% -50%; }
  ui-slider-thumb:has(:focus-visible) { outline: 2px solid #2563eb; outline-offset: 2px; }
  #out { font-family: ui-monospace, monospace; padding: 8px 10px; background: #f1f5f9; border-radius: 6px; }
  #out[data-error="true"] { background: #fee2e2; color: #991b1b; }
</style>
</head>
<body>
${explainerBody(
  dividend,
  outcomes.map((o) => o.divisor),
)}
<script type="module">
  import "${UI_SDK}/tabs";
  import "${UI_SDK}/slider";
  (${wire.toString()})(document, ${JSON.stringify(outcomes)}, ${dividend});
</script>
</body>
</html>`;
}

describe('Interactive explainers', () => {
  it('explains the divide-by-zero guard with a scrubbable result', async ({
    task,
  }) => {
    // begin-snippet: explainer-test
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
    // end-snippet

    // begin-snippet: explainer-check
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
    // end-snippet
  });
});
