/**
 * A retried test keeps the earlier attempts' errors on one result, so the step
 * trail must be added once per error. This file runs in the `retry` project of
 * vitest.config.ts, which retries each test once.
 */
import { describe, it, expect, onTestFailed } from 'vitest';
import { story } from '../index';
import { STEP_TRAIL_MARKER } from '../step-trail';

let message = '';
let attempt = 0;

describe('step trail on a retried test', () => {
  it.fails('fails on both attempts', ({ task }) => {
    onTestFailed(({ task: failed }) => {
      message = String(failed.result?.errors?.[0]?.message);
    });
    story.init(task);
    story.given(`attempt ${++attempt}`);
    expect(attempt).toBe(0);
  });

  it('lists the steps once per error', () => {
    expect(message.split(STEP_TRAIL_MARKER)).toHaveLength(2);
  });
});
