"use client";

import type { ReportDocMermaid } from "executable-stories-core";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { cachedCdnModule } from "../../lib/cdn";
import { MermaidSource } from "./DocMermaid";
import { EmbeddedElement } from "./EmbeddedElement";
import { useFocusHandover } from "./focus-handover";
import { playerAttributes, playerOptions } from "./player-attributes";
import { sanitizeDiagramMarkup } from "./sanitize-svg";
import type { ElementAttributes } from "./player-attributes";

/** Compiles Mermaid source to the markup `<ondine-player>` reads. Throws on a kind Ondine cannot step through. */
export type OndineCompile = (source: string) => { html: string };

export type OndineLoader = () => Promise<OndineCompile>;

const ONDINE_CDN = "https://cdn.jsdelivr.net/npm/ondine-player@0.1.1";

const loadElement = cachedCdnModule<unknown>(`${ONDINE_CDN}/dist/ondine-player.element.js`);

const loadAutoInit = cachedCdnModule<{
  loadCompiler: (wasmUrl: string) => Promise<OndineCompile>;
}>(`${ONDINE_CDN}/dist/auto-init.js`);

let compiler: Promise<OndineCompile> | undefined;

function loadOndineFromCdn(): Promise<OndineCompile> {
  // One compiler for every diagram on the page: the download is about 740 kB.
  compiler ??= Promise.all([loadAutoInit(), loadElement()])
    .then(([{ loadCompiler }]) => loadCompiler(`${ONDINE_CDN}/wasm/ondine.wasm`))
    .catch((error: unknown) => {
      compiler = undefined;
      throw error;
    });

  return compiler;
}

/** `MermaidPlayer` options, and the attribute each one sets. */
const OPTIONS = {
  controls: "controls",
  mode: "mode",
  narration: "narration",
  progress: "progress",
  captions: "captions",
  chapters: "chapters",
  karaoke: "karaoke",
  minimap: "minimap",
  autoplay: "autoplay",
  autoCenter: "auto-center",
  speed: "speed",
  stepMs: "step-ms",
  step: "step",
  size: "size",
  speak: "speak",
  voice: "voice",
};

function ondineAttributes(player: ReportDocMermaid["player"]): ElementAttributes {
  const options = playerOptions(player);

  const controls =
    options.mode === "interactive"
      ? "restart all-paths zoom-out fit zoom-in"
      : "play-pause restart previous next speed zoom-out fit zoom-in";

  return playerAttributes({ controls, narration: true, progress: true, ...options }, OPTIONS);
}

export interface OndineViewProps {
  entry: ReportDocMermaid;
  /** Shown when Ondine cannot load or cannot compile this diagram. */
  fallback: ReactNode;
  load?: OndineLoader;
}

/**
 * A Mermaid diagram with `player` set, as an `<ondine-player>`: play it, or
 * step through it with each `%% narrate` line as the caption. The source shows
 * until the player is ready.
 */
export function OndineView({ entry, fallback, load = loadOndineFromCdn }: OndineViewProps): ReactNode {
  // null: still loading. undefined: failed, so the fallback takes over.
  const [html, setHtml] = useState<string | null | undefined>(null);
  // Settled either way: the player, or the plain diagram in its place.
  const focus = useFocusHandover(html !== null);
  const { capture } = focus;

  const attributes = useMemo(() => ondineAttributes(entry.player), [entry.player]);

  useEffect(() => {
    let cancelled = false;

    setHtml(null);

    void load()
      .then((compile) => sanitizeDiagramMarkup(compile(entry.code).html))
      // Offline, or a diagram kind Ondine does not step through. The plain
      // diagram reports a syntax error itself.
      .catch(() => undefined)
      .then((compiled) => {
        if (!cancelled) {
          capture();
          setHtml(compiled);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [entry.code, load, capture]);

  if (html === undefined) {
    return (
      // Focusable from script only, to take focus from the source it replaces.
      <div
        ref={(node) => {
          focus.to.current = node;
        }}
        tabIndex={-1}
        className="outline-none"
      >
        {fallback}
      </div>
    );
  }

  if (html === null) {
    return (
      <div ref={focus.from}>
        <MermaidSource entry={entry} />
      </div>
    );
  }

  return (
    // Focusable from script only, to take focus from the source it replaces.
    <figure
      ref={focus.to}
      tabIndex={-1}
      className="es-diagram-player my-3 outline-none"
      aria-label={entry.title ?? "Diagram walkthrough"}
    >
      {entry.title !== undefined ? (
        <figcaption className="mb-1.5 text-xs font-medium text-muted-foreground">{entry.title}</figcaption>
      ) : null}
      <EmbeddedElement tag="ondine-player" attributes={attributes} html={html} />
    </figure>
  );
}
