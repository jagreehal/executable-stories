#!/usr/bin/env bash
# Verify executable-stories-rattle: prove and run its stories, assert raw-run.json, then check a failing story.
# Needs x86-64 Linux, Bazelisk as `bazel`, and RATTLE_HOME: the rattle/ folder of a Rattle checkout with
# build/rattle in it. The first run also proves Rattle's standard library.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PACKAGE="$ROOT/packages/executable-stories-rattle"
RAW_RUN="$PACKAGE/.executable-stories/raw-run.json"
SCHEMA="$ROOT/packages/executable-stories-formatters/schemas/raw-run.schema.json"

echo "[verify-rattle] Testing the reporter..."
node --test "$PACKAGE/report.test.mjs"

if [ ! -x "${RATTLE_HOME:-}/build/rattle" ]; then
  echo "[verify-rattle] ERROR: set RATTLE_HOME to a rattle/ folder that has build/rattle" >&2
  exit 1
fi

# shellcheck source=lib/validate-raw-run.sh
source "$ROOT/scripts/lib/validate-raw-run.sh"

echo "[verify-rattle] Proving and running the package's stories..."
cd "$PACKAGE"
# Removed first so a stale file from an earlier run cannot pass the checks below.
rm -f "$RAW_RUN"
node report.mjs //... "--override_module=rattle=$RATTLE_HOME"

validate_raw_run "$RAW_RUN" "verify-rattle"

node -e '
  const run = require(process.argv[1]);
  const schema = require(process.argv[2]);
  if (!run.gitSha) throw new Error("no gitSha in the run");
  if (run.runScope !== "full") throw new Error("a run of //... is not full");
  if (!run.features.length) throw new Error("no feature declaration in the run");
  const statuses = new Set(run.testCases.map(({ status }) => status));
  for (const status of ["pass", "todo", "skip"]) {
    if (!statuses.has(status)) throw new Error("no story with status " + status);
  }
  for (const { sourceFile } of run.testCases) {
    if (sourceFile !== "example/src/tests.rt") throw new Error("wrong source file: " + sourceFile);
  }
  const docs = run.testCases.flatMap(({ story }) => [...story.docs, ...story.steps.flatMap((s) => s.docs)]);
  const written = new Set(docs.map((doc) => doc.kind));
  const missing = schema.$defs.DocEntry.oneOf
    .map((entry) => entry.properties.kind.const)
    .filter((kind) => !written.has(kind));
  if (missing.length) throw new Error("doc kinds not written: " + missing.join(", "));
' "$RAW_RUN" "$SCHEMA"
echo "[verify-rattle] ✓ run carries its provenance, a feature and each doc kind"

echo "[verify-rattle] Running a failing story..."
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/src" "$WORK/proofs"
cp .bazelversion "$WORK"
cat >"$WORK/MODULE.bazel" <<'BAZEL'
bazel_dep(name = "rattle")
bazel_dep(name = "executable_stories_rattle")
BAZEL
cat >"$WORK/BUILD.bazel" <<'BAZEL'
load("@rattle//bazel:rules.bzl", "rattle_library", "rattle_test")

rattle_library(
    name = "failing",
    test_deps = ["@executable_stories_rattle//story"],
    deps = ["@rattle//library/std"],
)

rattle_test(
    name = "failing_test",
    size = "small",
    crate = ":failing",
)
BAZEL
# Plain Rattle, where a story's test has to say that it prints.
cat >"$WORK/src/lib.rt" <<'RATTLE'
#![targets("x86_64-linux")]

#[test]
#[unconfined]
fn wrong_sum() {
    story::init("wrong sum");
    story::given("two and two");
    story::expect("they make five", || assert!(2u8 + 2 == 5));
}
RATTLE
echo 'pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic' >"$WORK/proofs/Lib.antt"
if (cd "$WORK" && node "$PACKAGE/report.mjs" //... "--override_module=rattle=$RATTLE_HOME" \
  "--override_module=executable_stories_rattle=$PACKAGE" >"$WORK/log" 2>&1); then
  echo "[verify-rattle] ERROR: a failing story exited 0" >&2
  exit 1
fi

node -e '
  const [test] = require(process.argv[1]).testCases;
  const step = test.stepEvents.at(-1);
  if (test.status !== "fail" || step.status !== "fail") throw new Error("failure not recorded");
  if (!step.errorMessage.startsWith("panicked")) throw new Error("no panic in: " + step.errorMessage);
  if (test.sourceFile !== "src/lib.rt") throw new Error("wrong source file: " + test.sourceFile);
' "$WORK/.executable-stories/raw-run.json" || { cat "$WORK/log" >&2; exit 1; }
echo "[verify-rattle] ✓ a failing story in another module carries its panic and its exit code"

echo "[verify-rattle] OK: adapter-specific checks passed"
