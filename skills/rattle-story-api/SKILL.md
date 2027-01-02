---
name: rattle-story-api
description: >
  Use when writing BDD story tests in Rattle with executable-stories-rattle:
  story::init, given/when/then/and/but steps, expect closures, doc entries,
  or the reporter that runs bazel test.
metadata:
  type: core
  library: executable-stories-rattle
  library_version: '0.1.0'
  sources:
    - 'jagreehal/executable-stories:packages/executable-stories-rattle/story'
---

# Writing Rattle Story Tests

## Overview

`executable-stories-rattle` adds story steps and docs to Rattle `#[test]` functions. Its reporter runs `bazel test` and writes the run that `executable-stories format` reads. Experimental, for Rattle at commit `3237c14` on x86-64 Linux.

## Installation

In `MODULE.bazel`, next to the module's override for `rattle`:

```starlark
bazel_dep(name = "executable_stories_rattle")
git_override(
    module_name = "executable_stories_rattle",
    remote = "https://github.com/jagreehal/executable-stories.git",
    commit = "COMMIT",
    strip_prefix = "packages/executable-stories-rattle",
)
```

In the crate's `BUILD.bazel`, use `test_deps`, which Rattle leaves out of what ships:

```starlark
rattle_library(
    name = "cart",
    test_deps = ["@executable_stories_rattle//story"],
    deps = ["@rattle//library/std"],
)

rattle_test(name = "cart_test", crate = ":cart")
```

Download the reporter, a single file for Node 22 or later:

```bash
curl -O https://raw.githubusercontent.com/jagreehal/executable-stories/COMMIT/packages/executable-stories-rattle/report.mjs
```

## Basic Usage

```rust
#[test]
fn adds_an_item() {
    story::init("adds an item to the cart");
    story::given("an empty cart");
    let mut cart = Cart::new();

    story::when("the shopper adds a book");
    cart.add("book");

    story::expect("the cart holds one item", || assert_eq!(cart.len(), 1));
}
```

- `story::init` comes first. It puts the test in the report and gives the scenario its title.
- The crate and its modules group the scenario. A module called `tests` is left out of the path.
- Helpers can call `story` functions directly.

## Steps

```rust
story::given("a precondition");   // a repeat of given, when or then reads as "And"
story::when("an action");
story::then("an outcome");
story::and("another outcome");    // always "And"
story::but("a contrast");         // always "But"
```

Put each claim in `expect`, which records that the step checked something:

```rust
story::expect("the total is 8", || assert_eq!(total, 8));
```

## Docs

A doc attaches to the current step, or to the scenario when no step has started. Pass `""` to leave out an optional title, alt text, caption, label or language.

```rust
story::note("a note");
story::tag(&["smoke", "fast"]);
story::kv("Payment ID", "pay_123");                 // any Display value
story::json("Order", "{\"id\": 7}");                // JSON text
story::code("Config", "port: 3000", "yaml");
story::table("Users", &["Name", "Role"], &[&["Alice", "Admin"]]);
story::link("API docs", "https://docs.example.com");
story::section("Details", "This is **important**");
story::mermaid("graph LR; A-->B", "Flow");
story::screenshot("shots/result.png", "Final result");
story::video("clips/checkout.mp4", "Checkout");
story::html("<b>chart</b>", "Latency");             // or html_file(path, title), html_url(url, title)
story::state("Basket", "{\"items\": 2}");           // JSON text; snapshots with one label show as a diff
story::statechart(machine_json, "Order lifecycle"); // an XState definition as JSON text
story::custom("metrics", "{\"ms\": 12}");           // JSON text
story::attach("notes.md", "text/markdown", "## Notes");
```

## Scenario metadata

```rust
story::feature("Checkout", "Lets a shopper pay for a cart.");   // once per file, in any test
story::tags(&["smoke"]);
story::ticket("SHOP-42");
story::covers(&["cart/src/lib.rt"]);
```

## Planned, skipped and panicking tests

```rust
#[test]
fn refunds_an_order() { story::planned("refunds a cancelled order"); }

#[test]
#[ignore = "needs the payment sandbox"]
fn charges_a_card() {
    story::init("charges a card");
    story::given("a saved card");
}

#[test]
#[should_panic]
fn refuses_a_bad_index() {
    story::init("refuses a bad index");
    story::then("it panics");
    let _ = item_at(&[], 0);
}
```

## Plain Rattle

The examples above are for a crate whose root has `#![dialect(Rust)]`. In a plain Rattle crate:

- Put `#[unconfined]` on each test that calls `story`, since it prints.
- Record the values with `kv` before the `expect`, since assertions there panic without a message.
- Keep `story` calls out of tests with `io` clauses.

The report shows the tests that ran. Bazel's build checks the contracts and proofs.

## Run and report

Run the reporter where you would run `bazel test`. It takes the same arguments and exits with the same code:

```bash
node report.mjs //...
node report.mjs //cart:cart_test
executable-stories format --format html
```

It writes `.executable-stories/raw-run.json` in the workspace (`EXECUTABLE_STORIES_OUTPUT` changes the path). A run of `//...` that builds each target reports `runScope: "full"`. Other runs report `"filtered"`, which keeps the earlier scenarios of the targets they leave out.
