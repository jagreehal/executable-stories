"use client";

import type { ReportDocStatechart } from "executable-stories-core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";
import { cachedCdnModule } from "../../lib/cdn";
import { cn } from "../../lib/utils";
import { StatechartDefinition, StatechartSource, StatechartSteps } from "./DocStatechart";
import { EmbeddedElement } from "./EmbeddedElement";
import { useFocusHandover } from "./focus-handover";
import { playerAttributes, playerOptions } from "./player-attributes";
import { isMachine, withTargets } from "./statechart-targets";

/** Defines the `<auto-visualizer>` element. */
export type AutovisualizerLoader = () => Promise<void>;

const loadEmbed = cachedCdnModule<object>("https://cdn.jsdelivr.net/npm/autovisualizer@0.10.0/public/embed/embed.js");

async function loadAutovisualizerFromCdn(): Promise<void> {
  await loadEmbed();
}

/** XState serialises inline functions as `@code` and `@expr`, which Autovisualizer would run. */
const carriesCode = (machine: string): boolean => /"@(?:code|expr)"\s*:/.test(machine);

/** `StatechartPlayer` options, and the attribute each one sets. */
const OPTIONS = {
  autoplay: "autoplay",
  speak: "speak",
  voice: "voice",
  rate: "rate",
};

/** Autovisualizer has no option for its canvas buttons. The attribution is not one of them. */
const HIDE_TOOLBAR = ".react-flow__panel:not(.react-flow__attribution){display:none}";

/** Called once the chart is ready, when the child holding its canvas has its shadow root. */
function hideToolbar(element: Element): void {
  const root = [...element.children].find((child) => child.shadowRoot !== null)?.shadowRoot;
  const style = document.createElement("style");

  style.textContent = HIDE_TOOLBAR;
  root?.append(style);
}

type Export = (options: { title?: string; direction: "right" | "down" }) => Promise<string>;

/** The machine as Autovisualizer reads it; as written when it is not shaped like one, for the chart to report. */
function drawable(entry: ReportDocStatechart): string {
  try {
    return JSON.stringify(isMachine(entry.machine) ? withTargets(entry.machine) : (entry.machine ?? null));
  } catch {
    return JSON.stringify(entry.machine ?? null);
  }
}

/** The element's `toAnimatedSvg`, which it gains once its chart is ready. */
function exportOf(element: Element): Export | undefined {
  // SAFETY: Autovisualizer assigns this documented method to its element.
  return (element as Element & { toAnimatedSvg?: Export }).toAnimatedSvg;
}

/** Resolves once the element is on screen, so a chart nobody scrolls to costs nothing. */
function inView(element: Element, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        seen.disconnect();
        resolve();
      }
    });

    seen.observe(element);
    signal.addEventListener("abort", () => {
      seen.disconnect();
      resolve();
    });
  });
}

/** How long a chart in view may take to load before the report gives up on it. */
const LOAD_TIMEOUT_MS = 20_000;

/**
 * Waits for the chart, or throws the reason it did not load. Autovisualizer
 * loads a chart only once a reader scrolls to it, so the time limit starts then.
 */
async function chartReady(element: Element, signal: AbortSignal): Promise<Export> {
  await inView(element, signal);

  const deadline = Date.now() + LOAD_TIMEOUT_MS;

  while (!signal.aborted) {
    if (Date.now() > deadline) {
      throw new Error("The chart did not load.");
    }

    const toSvg = exportOf(element);

    if (toSvg) {
      return toSvg;
    }

    const alert = [...element.children]
      .map((child) => child.shadowRoot?.querySelector("[role=alert]")?.textContent ?? "")
      .find((text) => text !== "");

    if (alert !== undefined) {
      throw new Error(alert);
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  }

  throw new Error("Aborted");
}

const svgWidth = (svg: string): number => Number(/ width="([\d.]+)"/.exec(svg)?.[1] ?? 0);

/** Reads across when that fits the report's column, else down. */
async function drawStatic(toSvg: Export, width: number, title: string | undefined): Promise<string> {
  const across = await toSvg({ title, direction: "right" });

  return svgWidth(across) <= width ? across : toSvg({ title, direction: "down" });
}

/**
 * The SVG as an image URL in one theme, on the report's own background. The
 * export follows the reader's system setting, and a report has its own switch.
 * As an image it cannot run anything.
 */
function imageUrl(svg: string, theme: "light" | "dark"): string {
  const themed = svg
    .replace("@media (prefers-color-scheme:dark)", theme === "dark" ? "@media all" : "@media not all")
    .replaceAll(/--canvas:[^;]+/g, "--canvas:transparent");

  return `data:image/svg+xml,${encodeURIComponent(themed)}`;
}

/** `loaded`: Autovisualizer is defined. Until then the view shows the definition, so focus has one place to stay. */
interface ChartProps {
  entry: ReportDocStatechart;
  definition: string;
  loaded: boolean;
}

/** The chart on its own: a picture, with no controls. The definition shows until it is drawn. */
function StaticStatechart({ entry, definition, loaded }: ChartProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>();
  const [error, setError] = useState<string>();
  const focus = useFocusHandover(svg !== undefined);
  const { capture } = focus;

  useEffect(() => {
    const host = ref.current;

    setSvg(undefined);
    setError(undefined);

    if (!host || !loaded) {
      return;
    }

    const controller = new AbortController();
    const element = document.createElement("auto-visualizer");
    element.setAttribute("definition", definition);
    host.append(element);

    chartReady(element, controller.signal)
      .then((toSvg) => drawStatic(toSvg, host.clientWidth, entry.title))
      .then(
        (drawn) => {
          if (!controller.signal.aborted) {
            capture();
            setSvg(drawn);
          }
        },
        (error_: unknown) => {
          if (!controller.signal.aborted) {
            setError(error_ instanceof Error ? error_.message : String(error_));
          }
        },
      )
      .finally(() => element.remove());

    return () => {
      controller.abort();
      element.remove();
    };
  }, [definition, entry.title, capture, loaded]);

  if (svg === undefined) {
    return (
      <div ref={focus.from} className="relative overflow-hidden">
        <LoadError error={error} />
        <StatechartSource entry={entry} />
        {/* The chart loads only where a reader could see it, so it sits over the source, unseen. */}
        <div ref={ref} inert className="pointer-events-none absolute inset-0 opacity-0" />
      </div>
    );
  }

  const label = entry.title ?? "Statechart";

  return (
    <>
      <ChartFigure entry={entry} ref={focus.to}>
        <div className="overflow-x-auto rounded-md border border-border bg-card p-3">
          {/* Natural size on a phone, where shrinking would make the labels unreadable; the box scrolls. */}
          <img src={imageUrl(svg, "light")} alt={label} className={cn("block dark:hidden", IMAGE)} />
          <img src={imageUrl(svg, "dark")} alt={label} className={cn("hidden dark:block", IMAGE)} />
        </div>
      </ChartFigure>
      <details className="my-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer">Definition</summary>
        <StatechartDefinition entry={entry} />
      </details>
      <StatechartSteps entry={entry} />
    </>
  );
}

const IMAGE = "mx-auto h-auto max-w-none sm:max-w-full";

function LoadError({ error }: { error: string | undefined }): ReactNode {
  return error === undefined ? null : (
    <p
      role="alert"
      className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      Statechart failed to render: {error}
    </p>
  );
}

function ChartFigure({
  entry,
  children,
  ref,
}: {
  entry: ReportDocStatechart;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
}): ReactNode {
  return (
    // Focusable from script only, to take focus from the source it replaces.
    <figure ref={ref} tabIndex={-1} className="my-3 outline-none" aria-label={entry.title ?? "Statechart"}>
      {entry.title !== undefined ? (
        <figcaption className="mb-1.5 text-xs font-medium text-muted-foreground">{entry.title}</figcaption>
      ) : null}
      {children}
    </figure>
  );
}

/**
 * The chart with `player` set: send events to it, or step through the
 * walkthrough. The definition shows until the chart is ready, and stays with
 * the reason when it does not load.
 */
function LiveStatechart({ entry, definition, loaded }: ChartProps): ReactNode {
  const { player } = entry;
  const walkthrough = JSON.stringify(entry.walkthrough ?? []);
  const toolbar = playerOptions(player).toolbar ?? (entry.walkthrough ?? []).length === 0;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  const focus = useFocusHandover(ready);
  const { capture } = focus;

  const attributes = useMemo(
    () =>
      new Map([
        ...playerAttributes(playerOptions(player), OPTIONS),
        ["definition", definition],
        ["walkthrough", walkthrough],
      ]),
    [player, definition, walkthrough],
  );

  const watch = useCallback(
    (element: HTMLElement) => {
      const controller = new AbortController();

      setReady(false);
      setError(undefined);
      chartReady(element, controller.signal).then(
        () => {
          if (!toolbar) {
            hideToolbar(element);
          }

          capture();
          setReady(true);
        },
        (error_: unknown) => {
          if (!controller.signal.aborted) {
            setError(error_ instanceof Error ? error_.message : String(error_));
          }
        },
      );

      return () => controller.abort();
    },
    [toolbar, capture],
  );

  return (
    <ChartFigure entry={entry} ref={focus.to}>
      <div ref={focus.from} className="relative overflow-hidden">
        {ready ? null : <LoadError error={error} />}
        {ready ? null : <StatechartSource entry={entry} />}
        {/* Unseen over the source until the chart is ready: it loads only where a reader could see it. */}
        <div inert={!ready} className={ready ? undefined : "pointer-events-none absolute inset-0 opacity-0"}>
          {loaded ? <EmbeddedElement tag="auto-visualizer" attributes={attributes} onElement={watch} /> : null}
        </div>
      </div>
    </ChartFigure>
  );
}

/**
 * A `story.statechart()` entry drawn by Autovisualizer: the chart alone, or
 * live when the entry sets `player`. The JSON definition shows until it loads,
 * and stays when it cannot.
 *
 * A report never runs code from a doc entry on its own page, so a machine that
 * carries some stays as its definition, with the reason.
 */
export function StatechartView({
  entry,
  load = loadAutovisualizerFromCdn,
}: {
  entry: ReportDocStatechart;
  load?: AutovisualizerLoader;
}): ReactNode {
  const [ready, setReady] = useState(false);
  const definition = drawable(entry);
  const blocked = carriesCode(definition);

  useEffect(() => {
    if (blocked) {
      return;
    }

    let cancelled = false;

    load().then(
      () => {
        if (!cancelled) {
          setReady(true);
        }
      },
      // Offline or a blocked CDN: the definition is already on the page.
      () => {},
    );

    return () => {
      cancelled = true;
    };
  }, [load, blocked]);

  if (blocked) {
    return (
      <>
        <StatechartSource entry={entry} />
        <p className="my-3 text-xs text-muted-foreground">
          Shown as its definition because the machine contains inline code, which a report does not run.
        </p>
      </>
    );
  }

  // An empty options object still asks for the player.
  return entry.player !== undefined && entry.player !== false ? (
    <LiveStatechart entry={entry} definition={definition} loaded={ready} />
  ) : (
    // Keyed so a changed entry starts again from its source, with a fresh loader.
    <StaticStatechart
      key={`${entry.title ?? ""}\n${definition}`}
      entry={entry}
      definition={definition}
      loaded={ready}
    />
  );
}
