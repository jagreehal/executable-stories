---
name: rust-story-api
description: >
  Use when writing BDD story tests in Rust with executable-stories-rust: the
  Story::new() builder, given/when/then/and/but steps, or raw-run JSON output.
metadata:
  type: core
  library: executable-stories-rust
  library_version: '0.2.0'
  sources:
    - 'jagreehal/executable-stories:packages/executable-stories-rust/src/story.rs'
    - 'jagreehal/executable-stories:packages/executable-stories-rust/src/doc_entry.rs'
---

# executable-stories-rust — Story API

## Setup

Add the crate as a dev-dependency:

```toml
[dev-dependencies]
executable-stories = "0.1"
```

The crate name is `executable-stories`, so the import path is `executable_stories` (hyphens become underscores).

```rust
use executable_stories::Story;

#[test]
fn applies_discount_code() {
    let mut s = Story::new("Applies discount code")
        .with_tags(&["checkout"])
        .with_tickets(&["CART-42"])
        .with_covers(&["src/checkout.rs"]);

    s.given("a cart with items totaling $100");
    let mut cart = create_cart(vec![item("Shirt", 100)]);

    s.when("a 20% discount code is applied");
    apply_discount(&mut cart, "SAVE20");

    s.then("the total is $80");
    assert_eq!(cart.total, 80);

    s.and("the discount is shown in the summary");
    assert_eq!(cart.discounts.len(), 1);
}
```

Nothing else to wire up. The story records its own status on drop, and the first
story registers a process-exit hook that writes the run JSON.

**Status.** A failing assertion panics, and a story dropped while the thread
unwinds records `fail`. Everything else records `pass`. The one exception is a
`#[test]` returning `Result`, which fails by returning `Err` without panicking:
pass the fallible call through `s.record_result(...)`, or call `s.fail()`.

**Output.** The hook writes `.executable-stories/raw-run.json` under the project
root after the last test in the binary finishes. Override the path with
`EXECUTABLE_STORIES_OUTPUT` — a relative path resolves against the project root,
an absolute one is used as given — or call `write_results()` yourself to choose
the moment. The file is renamed into place, so a reader never sees a half-written
run. Rust builds each file under `tests/` as its own binary writing the same
path, so keep story tests in one file unless you give each binary its own output
path. The run JSON opens with a `$schema` pointer so editors validate it as it is
written, and the adapter prints a `next:` hint to stderr (silence it with
`EXECUTABLE_STORIES_QUIET`). Render with `executable-stories format` (the path
argument is optional) or inspect with `executable-stories doctor`.

**Provenance.** Each run carries `startedAtMs`/`finishedAtMs` (which stamp a
scenario's freshness in the report), `gitSha` (from CI's environment, else
`git rev-parse HEAD`), `packageVersion`, and `runScope` — `"filtered"` when the
test binary's arguments narrowed the run with a positional filter, `--skip`, or
`--ignored`.

## Core Patterns

### Step markers with Auto-And conversion

First call to `given()`, `when()`, or `then()` renders the keyword as-is. Subsequent calls to the same keyword auto-convert to "And". Explicit `and()` always renders "And". Explicit `but()` always renders "But" and never auto-converts.

```rust
#[test]
fn blocks_suspended_user_login() {
    let mut s = Story::new("Blocks suspended user login");

    s.given("the user account exists");          // renders "Given"
    s.given("the account is suspended");          // renders "And" (auto-converted)
    s.when("the user submits valid credentials");
    s.then("the user sees an error message");
    s.but("the user is not logged in");           // renders "But" (always)
}
```

### Step aliases

AAA pattern: `arrange()` (Given), `act()` (When), `assert_that()` (Then).

Additional: `setup()`, `context()` (Given), `execute()`, `action()` (When), `verify()` (Then).

Note: The Then alias is `assert_that()` because `assert` is a Rust macro.

### Doc entries attached to steps

```rust
#[test]
fn processes_payment() {
    let mut s = Story::new("Processes payment");

    s.given("a valid payment request");
    s.json("Request payload", &serde_json::json!({"amount": 50, "currency": "USD"}));
    s.kv("Gateway", serde_json::json!("stripe"));

    s.when("the payment is submitted");
    s.code("Response", r#"{ "status": "ok" }"#, Some("json"));

    s.then("the order is confirmed");
    s.table("Order summary",
        &["Item", "Qty", "Price"],
        &[&["Widget", "2", "$25"]],
    );
    s.link("API docs", "https://docs.example.com/payments");
    s.note("Payment processed in sandbox mode");
}
```

### Diagrams and state machines (mermaid, statechart, player)

| The reader needs to...                   | Use                                       |
| ---------------------------------------- | ----------------------------------------- |
| see a flow, sequence or other diagram    | `story.mermaid(code, title)`              |
| follow that flow one step at a time      | the same, with `player`                   |
| see a state machine your code defines    | `story.statechart(machine, title, &[])`   |
| watch events move it from state to state | the same, with a walkthrough and `player` |

Without `player` the report shows the diagram alone, so start there. Add `player` when the order
of events is the point, and ask the user which controls they want if it is not obvious.

```rust
story.statechart(machine.clone(), Some("Order lifecycle"), &[]);

// Live, with a play bar:
story.statechart_with_player(
    machine,
    Some("A declined card"),
    &[("SUBMIT", "The shopper checks out.")],
    json!(true),
);

story.mermaid_with_player("flowchart LR; A-->B", Some("Flow"), json!({"controls": "previous next"}));
```

**Options for a Mermaid `player`:** `controls` (`playback`, `viewer`, `full`, `none`, or button names such as
`"previous next"`), `mode` (`sequential` or `interactive`), `narration`, `progress`, `captions`, `chapters`,
`karaoke`, `minimap`, `autoplay`, `autoCenter`, `speed`, `stepMs`, `step`, `size`, `speak`, `voice`.

**Options for a statechart `player`:** `toolbar` (zoom, pan, reset and full screen), `autoplay`, `speak`,
`voice`, `rate`.

- The machine is an XState config as plain data: `{ id, initial, states }`, with transitions as
  `'paying'` or `{ target: 'paying' }`. From a live XState machine pass `machine.config`, not
  `machine.toJSON()`. A machine holding inline code (`@code`, `@expr`) shows as JSON.
- `%% narrate <node>: <text>` lines in the Mermaid source caption each step of the player. Without
  `player`, Mermaid ignores them.
- The player steps through flowcharts, sequence, state, class, ER, Gantt and journey diagrams. Other
  kinds show as the plain diagram.
- A walkthrough sends each event by name. A transition whose guard reads the event's data
  cannot be stepped through; show that case with `story.state` or a second machine.
- The drawings load from a CDN. Offline, and in Markdown, readers get the source and the numbered steps.

### State snapshots (state)

`s.state(label: Option<&str>, value: serde_json::Value)` captures what the world looks like at the current step. Steps carrying state docs (or screenshots) become storyboard frames: a label's first appearance shows the full snapshot, consecutive snapshots with the same label render as a diff (`total: 0 → 45`), and multiple labels appear as side-by-side lanes; `None` gives an anonymous lane. Labels are scoped to the scenario: snapshots in different scenarios never diff against each other.

Reach for it wherever you would otherwise _assert_ a difference. Run the same operation for two actors or two inputs, snapshot under one label after each, and the report states the delta itself instead of leaving a reader to compare two blocks of JSON.

```rust
s.given("an empty basket");
s.state(Some("Basket"), serde_json::json!({"items": [], "total": 0}));

s.when("the shopper adds a hoodie");
s.state(Some("Basket"), serde_json::json!({"items": ["hoodie"], "total": 45}));
```

Capture the business-relevant projection, not the ORM entity.

### Embedded HTML

Embed generated HTML (charts, single-file reports, skill/agent output) in an
always-sandboxed iframe in the report. Exactly one of `path` / `url` / `content`
is required; optional `title` and `height` (number → px, string passed through; default 400px).

```rust
s.html(HtmlOptions { content: Some(&chart_html), title: Some("Latency chart"), height: Some(serde_json::json!(600)), ..Default::default() });
s.html(HtmlOptions { url: Some("https://dash.example.com/run/42"), height: Some(serde_json::json!(600)), ..Default::default() });
s.html(HtmlOptions { path: Some("./reports/summary.html"), title: Some("Summary"), ..Default::default() });
```

**Source guidance:** generated/ephemeral HTML (a skill writing to a temp dir) → pass `content`
(captured now, survives temp-dir cleanup). Stable on-disk artifact → pass `path` (inlined at format time).

**The embedded HTML must be self-contained (a single file).** Local files are inlined as the
iframe's `srcdoc`; relative references to sibling CSS/JS/images are not rewritten, so a multi-file
report renders broken. Use a single-file/inline mode or pass markup via `content`. Directory bundling is planned.

**Sandbox-safe contract:** renders inside `<iframe sandbox="allow-scripts">` (opaque origin, no
allow-same-origin). CDN scripts (Tailwind, Mermaid) and inline DOM scripts work; `localStorage`/
`sessionStorage`/cookies throw `SecurityError` (and an unguarded access aborts the rest of that
script block) — guard with try/catch or avoid. No `window.top`/parent access; no popups.

### Inline docs via with_docs

```rust
use executable_stories::StepDoc;

s.given("valid credentials");
s.with_docs(vec![
    StepDoc::kv("username", serde_json::json!("alice")),
    StepDoc::note("Password masked for security"),
]);
```

### Step wrappers with timing

```rust
s.given("a registered user");

let profile = s.fn_step("When", "the profile is fetched", || {
    fetch_profile("user-123")
});

s.expect_step("the profile contains the correct name", || {
    assert_eq!(profile.name, "Alice");
});
```

`fn_step` and `expect_step` wrap a closure with automatic timing. Panics are caught (duration still recorded) then re-raised. Both return the closure's result.

Rust exposes no assertion counter. `expect_step` therefore declares one assertion for
that claim step. A plain `then` followed by `assert!` remains unobserved, not zero. The
adapter reports positional libtest filters and `--skip` as `runScope: "filtered"`;
ordinary runner flags leave the run `"full"`.

### Manual step timing

```rust
s.given("a step to time");
let token = s.start_timer();
// ... work ...
s.end_timer(token);
```

### Attachments

```rust
s.attach("debug.log", "text/plain", "/tmp/debug.log");
s.attach_inline("config", "application/json", r#"{"key":"val"}"#, "IDENTITY");
s.attach_inline("notes.md", "text/markdown", "## Notes\n\nRetried once.", "IDENTITY");
```

The HTML report previews `text/plain`, `text/markdown` and `text/html` attachments inline, next to the download link. Inline text needs the `IDENTITY` encoding.

### OTel trace integration (opt-in)

OTel methods and trace-URL templating are gated behind the optional `otel` Cargo feature. Without it enabled, those methods compile as no-ops and emit nothing. Enable it on the dependency:

```toml
[dev-dependencies]
executable-stories = { version = "0.1", features = ["otel"] }
```

### Read a failure

When a story test panics, its captured output ends with a `Story steps:` list: ✓ for each step the test passed, ✗ where it failed. A wrapped step that panics gets the ✗; otherwise the last step does. The raw run keeps the original error.

## Common Mistakes

### HIGH Test returns Result and fails without panicking

Wrong:

```rust
#[test]
fn parses_a_price() -> Result<(), std::num::ParseIntError> {
    let mut s = Story::new("Parses a price");
    s.then("the string parses");
    let parsed: u32 = "not a number".parse()?; // test fails, story records "pass"
    assert_eq!(parsed, 499);
    Ok(())
}
```

Correct:

```rust
#[test]
fn parses_a_price() -> Result<(), std::num::ParseIntError> {
    let mut s = Story::new("Parses a price");
    s.then("the string parses");
    let parsed = s.record_result("not a number".parse::<u32>())?;
    assert_eq!(parsed, 499);
    Ok(())
}
```

Status detection keys off panics. Returning `Err` fails the test without one, so
route the fallible call through `record_result`, or call `s.fail()`.

Source: packages/executable-stories-rust/src/story.rs

### HIGH Splitting story tests across files under tests/

Wrong:

```
tests/checkout.rs   → writes .executable-stories/raw-run.json
tests/billing.rs    → writes .executable-stories/raw-run.json (overwrites)
```

Correct:

```
tests/stories.rs    → one binary, one raw-run.json
```

Cargo compiles each file under `tests/` into its own binary, and each writes the
same default path. Keep story tests in one file, or set
`EXECUTABLE_STORIES_OUTPUT` per binary and format each run separately.

Source: packages/executable-stories-rust/src/collector.rs

### HIGH Using assert() as alias

Wrong:

```rust
s.assert("result is correct"); // No such method — assert is a Rust macro
```

Correct:

```rust
s.assert_that("result is correct");
```

The Then alias is `assert_that()` because `assert!` is a built-in Rust macro.

Source: packages/executable-stories-rust/src/story.rs
