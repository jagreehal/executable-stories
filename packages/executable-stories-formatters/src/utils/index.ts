/**
 * Utility exports.
 */

export { readGitSha, findGitDir, readBranchName } from "./git-info";
export { formatDuration, msToNanoseconds, nanosecondsToMs } from "executable-stories-core/utils/duration";
export { detectCI } from "./ci-detect";

export {
  tryGetActiveOtelContext,
  resolveTraceUrl,
  type OtelTraceContext,
} from "executable-stories-core/utils/otel-detect";
