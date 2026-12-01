// The OpenTelemetry SDK Vitest loads (experimental.openTelemetry.sdkPath in vitest.config.ts).
// storySpanCollector() hands each story the spans that ended during its test. As a span
// enricher it sits beside autotel's own export, which OTEL_EXPORTER_OTLP_ENDPOINT turns on.
import { init, shutdown } from 'autotel';
import { storySpanCollector } from 'executable-stories-vitest/otel';

init({ service: 'vitest-example', spanEnrichers: [storySpanCollector()] });

export default { shutdown };
