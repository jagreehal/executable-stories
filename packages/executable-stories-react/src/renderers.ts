/**
 * Renderer registries — extension points for custom rendering of doc entries.
 *
 * - customRenderers: keyed by user-defined `story.custom({ type })` strings.
 * - renderers: optional overrides for the four heavy built-ins
 *   (mermaid, statechart, code, section). Other doc kinds are not overridable; drop
 *   to primitives if you need a fully custom layout.
 */

import type { ReactNode } from "react";
import type {
  ReportDocCode,
  ReportDocCustom,
  ReportDocMermaid,
  ReportDocSection,
  ReportDocStatechart,
} from "executable-stories-core";

export type CustomRenderer = (entry: ReportDocCustom) => ReactNode;

export type CustomRenderers = Record<string, CustomRenderer>;

export interface BuiltinRenderers {
  mermaid?: (entry: ReportDocMermaid) => ReactNode;
  statechart?: (entry: ReportDocStatechart) => ReactNode;
  code?: (entry: ReportDocCode) => ReactNode;
  section?: (entry: ReportDocSection) => ReactNode;
}
