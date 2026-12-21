import type { ReportDocStatechart } from "executable-stories-core";
import { statechartSteps } from "executable-stories-core/utils/statechart";
import type { ReactNode } from "react";
import { useBuiltinRenderers } from "../../hooks/useRenderers";
import { CodeFigure } from "./DocCode";

/** The walkthrough as a numbered list. */
export function StatechartSteps({ entry }: { entry: ReportDocStatechart }): ReactNode {
  const steps = statechartSteps(entry.walkthrough);

  return steps.length > 0 ? (
    <ol aria-label="Walkthrough" className="my-3 list-decimal pl-6 text-sm">
      {steps.map((step, i) => (
        <li key={i}>{step}</li>
      ))}
    </ol>
  ) : null;
}

/** The machine as JSON. */
export function StatechartDefinition({ entry }: { entry: ReportDocStatechart }): ReactNode {
  return (
    <CodeFigure label={entry.title ?? "Statechart"}>
      <code className="font-mono text-xs language-json">{JSON.stringify(entry.machine ?? null, null, 2)}</code>
    </CodeFigure>
  );
}

/**
 * The machine as JSON, then its walkthrough as a list. The default render and
 * the fallback for `<StatechartView>`: AI agents, screen readers and no-JS
 * views all get the definition.
 */
export function StatechartSource({ entry }: { entry: ReportDocStatechart }): ReactNode {
  return (
    <>
      <StatechartDefinition entry={entry} />
      <StatechartSteps entry={entry} />
    </>
  );
}

/**
 * Renders a `story.statechart()` entry as its JSON definition by default. Supply
 * `renderers.statechart`, such as the shipped `StatechartView`, to draw it.
 */
export function DocStatechart({ entry }: { entry: ReportDocStatechart }): ReactNode {
  const renderers = useBuiltinRenderers();

  if (renderers.statechart) {
    return <>{renderers.statechart(entry)}</>;
  }

  return <StatechartSource entry={entry} />;
}
