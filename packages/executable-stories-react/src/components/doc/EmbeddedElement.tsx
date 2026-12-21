"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { prefersDark } from "./MermaidView";
import type { ElementAttributes } from "./player-attributes";

export interface EmbeddedElementProps {
  /** The custom element's tag. Its script must have loaded already. */
  tag: string;
  /** Keep the object stable across renders: a new one restarts the player. */
  attributes: ElementAttributes;
  /** Markup the element reads when it connects. */
  html?: string;
  /** Called with the element once it is on the page; may return a cleanup. Keep it stable across renders. */
  onElement?: (element: HTMLElement) => (() => void) | undefined;
}

/**
 * Mounts a third-party custom element and keeps its `theme` in step with the
 * report. The element is built by hand rather than in JSX because it edits its
 * own children, which a React re-render would undo.
 */
export function EmbeddedElement({ tag, attributes, html = "", onElement }: EmbeddedElementProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;

    if (!host) {
      return;
    }

    const element = document.createElement(tag);

    for (const [name, value] of attributes) {
      element.setAttribute(name, value);
    }

    const applyTheme = () => element.setAttribute("theme", prefersDark(host) ? "dark" : "light");

    applyTheme();
    element.innerHTML = html;
    host.append(element);

    const release = onElement?.(element);

    const themed = host.closest("[data-theme]");
    const observer = new MutationObserver(applyTheme);

    if (themed) {
      observer.observe(themed, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }

    return () => {
      observer.disconnect();
      release?.();
      element.remove();
    };
  }, [tag, attributes, html, onElement]);

  return <div ref={ref} />;
}
