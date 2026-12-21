/**
 * executable-stories-core — types + canonicalize transform + doc model +
 * theme tokens. Node-only (attachment resolution reads the filesystem); no CLI,
 * server, publishers, or notifiers. Depended on by the formatters CLI and the
 * Astro integration so canonicalization never forks.
 */

// Types (Layer 1 raw + Layer 2 canonical + report + doc model)
export * from "./types/raw.js";
export * from "./types/test-result.js";
export * from "./types/story.js";
export * from "./types/story-report.js";
export * from "./types/cucumber-messages.js";
export * from "./types/otel.js";
export * from "./types/canonicalize.js";
export * from "./types/ci.js";

// Disambiguate names that story-report.ts re-exports from story/test-result
// (TS2308): the explicit re-export below wins over the `export *` overlap.
export type { StepKeyword, StepMode } from "./types/story.js";
export type { TestStatus, CIInfo } from "./types/test-result.js";

// ACL: raw -> canonical
export * from "./converters/acl/index.js";

// Canonical -> StoryReport + synthesis + ndjson
export * from "./converters/synthesize.js";
export * from "./converters/story-report.js";
export * from "./converters/ndjson-parser.js";

// Theme tokens (shared design system)
export * from "./theme/tokens.js";

// Session trajectory primitive (ported from serve.ts)
export * from "./trajectory.js";

// Storyboard derivation (step screenshots + state snapshots → filmstrip frames)
export * from "./storyboard.js";

// State diffing (frame-to-frame changes for story.state() snapshots)
export * from "./state-diff.js";

// Screen diffing (what changed between screenshots, from their aria snapshots)
export * from "./aria-diff.js";

// Journey derivation (journey:<id>[:<n>] tags → ordered multi-scenario walkthroughs)
export * from "./journeys.js";

// Architecture derived from the spans a run emitted (components, edges, lanes,
// blast radius) rendered as Mermaid. Empty unless the run carries OTel spans.
export * from "./span-graph.js";

// Explainer freshness contract (also available via the ./explainer subpath,
// which browser bundles use to avoid pulling the Node-only helpers).
export * from "./explainer.js";

// Agent queries over a StoryReport, shared by the MCP server and the WebMCP
// tools the HTML report registers in the browser. Browser bundles import the
// ./report-queries subpath directly; this barrel is Node-only.
export * from "./report-queries.js";

// Local files a report points at (screenshots, video, html fragments): what to
// upload when a report leaves the machine, and how to re-point it on arrival.
export * from "./report-assets.js";

// Pure doc/render helpers
export * from "./utils/scenario-markdown.js";
export * from "./utils/statechart.js";
export * from "./utils/doc-builders.js";
export * from "./utils/source-file.js";
export * from "./utils/duration.js";
export * from "./utils/url.js";
export * from "./utils/humanize.js";
export * from "./utils/assertive-steps.js";
export * from "./utils/assert-never.js";
