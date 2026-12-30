#!/usr/bin/env bash
# Verify executable-stories-blood: run its stories, assert raw-run.json, then check a failing story.
# Run from anywhere when Blood is available and the formatters are built.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PACKAGE="$ROOT/packages/executable-stories-blood"
RAW_RUN="$PACKAGE/.executable-stories/raw-run.json"
SCHEMA="$ROOT/packages/executable-stories-formatters/schemas/raw-run.schema.json"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# shellcheck source=lib/validate-raw-run.sh
source "$ROOT/scripts/lib/validate-raw-run.sh"

echo "[verify-blood] Running the package's stories..."
cd "$PACKAGE"
blood check
blood build report.main -o "$WORK/executable-stories-blood"
# Removed first so a stale file from an earlier run cannot pass the checks below.
rm -f "$RAW_RUN"
"$WORK/executable-stories-blood"

validate_raw_run "$RAW_RUN" "verify-blood"

node -e '
  const run = require(process.argv[1]);
  const schema = require(process.argv[2]);
  if (!run.gitSha) throw new Error("no gitSha in the run");
  if (!run.features.length) throw new Error("no feature declaration in the run");
  if (!(run.finishedAtMs >= run.startedAtMs && run.startedAtMs > 0)) {
    throw new Error("run is missing usable timestamps");
  }
  const docs = run.testCases.flatMap(({ story }) => [...story.docs, ...story.steps.flatMap((s) => s.docs)]);
  const written = new Set(docs.map((doc) => doc.kind));
  const missing = schema.$defs.DocEntry.oneOf
    .map((entry) => entry.properties.kind.const)
    .filter((kind) => !written.has(kind));
  if (missing.length) throw new Error("doc kinds not written: " + missing.join(", "));
' "$RAW_RUN" "$SCHEMA"
echo "[verify-blood] ✓ run carries its provenance, a feature and each doc kind"

echo "[verify-blood] Running a failing story..."
cp -R story "$WORK/story"
mkdir "$WORK/app"
sed 's/members: .*/members: ["story", "app"]/' workspace.blood >"$WORK/workspace.blood"
echo 'Package { name: "app", test_deps: [Dep { name: "story", caps: [.Stdio] }] }' >"$WORK/app/package.blood"
cat >"$WORK/app/app_tests.blood" <<'BLOOD'
namespace app.app_tests

test "wrong sum" {
    provide { story.Live } {
        story.given("two and two")
        let two: i64 = 2
        story.expect("they make five") { assert two + 2 == 5 }
    }
}
BLOOD
if (cd "$WORK" && ./executable-stories-blood app/app_tests.blood >/dev/null 2>&1); then
  echo "[verify-blood] ERROR: a failing story exited 0" >&2
  exit 1
fi

node -e '
  const [test] = require(process.argv[1]).testCases;
  const step = test.stepEvents.at(-1);
  if (test.status !== "fail" || step.status !== "fail") throw new Error("failure not recorded");
  if (!step.errorMessage.includes("4 != 5")) throw new Error("no compared values in: " + step.errorMessage);
  if (step.errorMessage.includes("::executable-stories::")) throw new Error("markers in the failure");
' "$WORK/.executable-stories/raw-run.json"
echo "[verify-blood] ✓ a failing story carries its values and its exit code"

echo "[verify-blood] OK: adapter-specific checks passed"
