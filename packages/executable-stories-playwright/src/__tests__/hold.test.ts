/**
 * `story.screenshot({ hold })` only waits while the page is recorded, so these run with video on.
 * They read the wait it asks the page for, so a busy machine cannot change the result.
 */
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { story } from "../story-api";

test.use({ video: "on" });

/** Records each wait instead of sleeping through it. */
function recordWaits(page: Page): Array<number> {
  const waits: Array<number> = [];

  page.waitForTimeout = async (ms: number) => {
    waits.push(ms);
  };

  return waits;
}

test("hold 'auto' stays until the step's line has been on screen long enough to read", async ({ page }, testInfo) => {
  story.init({ page }, testInfo);
  await page.setContent("<p>hi</p>");
  const waits = recordWaits(page);
  const line = "the reviewer reads every word of this deliberately long step before the next one begins on screen";
  // Its reading time at 170 words a minute, keyword included, less the moment it has already been on screen.
  const readMs = Math.round(((line.split(" ").length + 1) / 170) * 60_000);
  story.when(line);
  await story.screenshot({ page, hold: "auto" });
  expect(waits).toHaveLength(1);
  expect(waits[0]).toBeLessThanOrEqual(readMs);
  expect(waits[0]).toBeGreaterThan(readMs - 500);
});

test("hold 'auto' still holds a short step for a second", async ({ page }, testInfo) => {
  story.init({ page }, testInfo);
  await page.setContent("<p>hi</p>");
  const waits = recordWaits(page);
  story.when("save");
  await story.screenshot({ page, hold: "auto" });
  expect(waits).toEqual([1_000]);
});
