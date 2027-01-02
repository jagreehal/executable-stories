# executable-stories-rattle

Write story tests in [Rattle](https://github.com/anthropics/rattle) `#[test]` functions and get executable-stories reports from them.

Experimental, for Rattle at commit `3237c14` on x86-64 Linux.

## Install

Start from a Bazel module that builds with Rattle. Add this to its `MODULE.bazel`, with a commit of this repository:

```starlark
bazel_dep(name = "executable_stories_rattle")
git_override(
    module_name = "executable_stories_rattle",
    remote = "https://github.com/jagreehal/executable-stories.git",
    commit = "COMMIT",
    strip_prefix = "packages/executable-stories-rattle",
)
```

Name the library in your crate's `test_deps`, which Rattle leaves out of what you ship:

```starlark
rattle_library(
    name = "calculator",
    test_deps = ["@executable_stories_rattle//story"],
    deps = ["@rattle//library/std"],
)

rattle_test(
    name = "calculator_test",
    crate = ":calculator",
)
```

Download the reporter, a single file for Node 22 or later:

```bash
curl -O https://raw.githubusercontent.com/jagreehal/executable-stories/COMMIT/packages/executable-stories-rattle/report.mjs
```

## Write a story

```rust
#[test]
fn adds_two_numbers() {
    story::init("adds two numbers");
    story::given("two numbers 5 and 3");
    story::when("the numbers are added");
    let result = add(5, 3);
    story::expect("the result is 8", || assert_eq!(result, 8));
}
```

Call `story::init` first. It puts the test in the report.

| Use                                                                                                                                                                 | For                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `given`, `when`, `then`, `and`, `but`                                                                                                                               | Steps. A repeated `given`, `when` or `then` reads as "And"           |
| `expect(claim, \|\| ..)`                                                                                                                                            | A Then step with a counted assertion                                 |
| `note`, `tag`, `kv`, `json`, `code`, `table`, `link`, `section`, `mermaid`, `screenshot`, `video`, `html`, `html_file`, `html_url`, `state`, `statechart`, `custom` | Docs on the current step, or on the scenario before the first step   |
| `attach(name, media_type, body)`                                                                                                                                    | Text attached to the current step                                    |
| `feature(title, narrative)`                                                                                                                                         | What the file is for. Call it in one test                            |
| `tags`, `ticket`, `covers`                                                                                                                                          | Scenario metadata                                                    |
| `planned(scenario)`                                                                                                                                                 | A scenario you have specified and not built, as the test's only call |

Pass `""` to leave out a title, alt text, caption, label or language. `json`, `state`, `statechart` and `custom` take JSON text.

### In plain Rattle

In a crate outside the Rust dialect, mark each story's test `#[unconfined]`, because `story` prints. Assertions there panic without a message, so record the values with `kv` before the `expect`.

Keep `story` calls out of tests with `io` clauses.

## Run it

Run the reporter where you would run `bazel test`, with the same arguments:

```bash
node report.mjs //...
executable-stories format --format html
```

It writes `.executable-stories/raw-run.json` in the workspace and exits with Bazel's code. Set `EXECUTABLE_STORIES_OUTPUT` to change the path and `EXECUTABLE_STORIES_QUIET` to hide the `next:` hint.

- The reporter reads cached tests from their logs.
- An `#[ignore]`d story appears as skipped.
- Bazel runs a crate's tests once its proofs pass. Until then, the report keeps the crate's scenarios from the last run.
- To read the output of Rattle's own `run_tests.sh`, save both of its streams to a file and pass `--log FILE`.

## Work on it

Run `pnpm build`, then `RATTLE_HOME=/path/to/rattle/rattle pnpm run verify:rattle` on x86-64 Linux. `node --test packages/executable-stories-rattle/report.test.mjs` tests the reporter on any machine.

- `story/`: the library. It prints each event as a line of JSON.
- `report.mjs`: runs `bazel test` and turns the logs into a RawRun.
- `example/`: a calculator with stories.
