# executable-stories-blood

Write story tests in [Blood](https://blood-lang.org) `test` blocks and get executable-stories reports from them.

Experimental, for Blood 0.0.28.

## Install

Add the library to your package, with a tag of this repository:

```bash
blood pkg add github:jagreehal/executable-stories@TAG \
  --path packages/executable-stories-blood/story --name story --test --caps .Stdio
```

Build the reporter from this folder and put it on your PATH:

```bash
blood build report.main -o executable-stories-blood
```

## Write a story

```rust
test "adds two numbers" {
    provide { story.Live } {
        story.given("two numbers 5 and 3")
        story.when("the numbers are added")
        let result = example.add(5, 3)
        story.expect("the result is 8") { assert result == 8 }
    }
}
```

A helper that calls `story` functions declares `needs { story.Sink }`.

| Use                                                                                                                                                                 | For                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `given`, `when`, `then`, `and`, `but`                                                                                                                               | Steps. A repeated `given`, `when` or `then` reads as "And"                   |
| `expect(claim) { .. }`                                                                                                                                              | A Then step with a counted assertion. Add `?` after the block if it can fail |
| `note`, `tag`, `kv`, `json`, `code`, `table`, `link`, `section`, `mermaid`, `screenshot`, `video`, `html`, `html_file`, `html_url`, `state`, `statechart`, `custom` | Docs on the current step, or on the scenario before the first step           |
| `attach(name, media_type, body)`                                                                                                                                    | Text attached to the current step                                            |
| `feature(title, narrative)`                                                                                                                                         | What the file is for. Call it in one test                                    |
| `tags`, `ticket`, `covers`                                                                                                                                          | Scenario metadata                                                            |
| `planned()`                                                                                                                                                         | A scenario you have specified and not built                                  |

Pass `""` to leave out a title, alt text, caption, label or language. Values for `kv`, `json`, `state`, `statechart` and `custom` need `@derive(std.Json)`.

## Run it

Run the reporter where you would run `blood test`, with the same arguments:

```bash
executable-stories-blood
executable-stories-blood -k checkout
executable-stories format --format html
```

It writes `.executable-stories/raw-run.json` in the project root, prints failures, and exits with the code from `blood test`. Set `EXECUTABLE_STORIES_OUTPUT` to change the path and `EXECUTABLE_STORIES_QUIET` to hide the `next:` hint.

- A seeded test is one scenario: the case that failed, or the last one, with the number of cases run.
- Blood runs a story each time, because a story writes to stdout.
- A test marked `@skip` appears as skipped, with its reason.

## Work on it

Run `pnpm build`, then `pnpm run verify:blood`.

- `story/`: the library. It prints each event to stdout as a line of JSON.
- `report/`: runs `blood test --show-output --json` and turns the events into a RawRun.
- `example/`: a calculator with stories.
