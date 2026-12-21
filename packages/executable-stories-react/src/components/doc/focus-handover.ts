import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";

export interface FocusHandover {
  /** The wrapper around the source block that may hold focus. */
  from: RefObject<HTMLDivElement | null>;
  /** The diagram that replaces it. */
  to: RefObject<HTMLElement | null>;
  /** Notes whether the source holds focus. Call it just before the swap. */
  capture: () => void;
}

/**
 * Moves keyboard focus to a diagram when the source block a reader had focused
 * is swapped for it, so they keep their place instead of landing on the page.
 * Call `capture` just before the swap; put `from` on the source's wrapper and
 * `to` on the diagram (with tabIndex -1).
 */
export function useFocusHandover(ready: boolean): FocusHandover {
  const from = useRef<HTMLDivElement>(null);
  const to = useRef<HTMLElement>(null);
  const held = useRef(false);

  const capture = useCallback(() => {
    held.current = from.current?.contains(document.activeElement) ?? false;
  }, []);

  useEffect(() => {
    if (ready && held.current) {
      held.current = false;
      to.current?.focus();
    }
  }, [ready]);

  return { from, to, capture };
}
