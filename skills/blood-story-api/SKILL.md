---
name: blood-story-api
description: >
  Use when writing BDD story tests in Blood with executable-stories-blood:
  provide story.Live, given/when/then/and/but steps, expect blocks, doc
  entries, or the executable-stories-blood reporter.
metadata:
  type: core
  library: executable-stories-blood
  library_version: '0.1.0'
  sources:
    - 'jagreehal/executable-stories:packages/executable-stories-blood/story'
---

# Writing Blood Story Tests

## Overview

`executable-stories-blood` adds story steps and docs to Blood `test` blocks. Its reporter runs `blood test` and writes the run that `executable-stories format` reads. Experimental, for Blood 0.0.28.

## Installation

Add the library with a tag of the executable-stories repository, then build the reporter from `packages/executable-stories-blood` in a checkout:

```bash
blood pkg add github:jagreehal/executable-stories@TAG \
  --path packages/executable-stories-blood/story --name story --test --caps .Stdio

blood build report.main -o executable-stories-blood
```

## Basic Usage

```rust
namespace shop.cart_tests

test "adds an item to the cart" {
    provide { story.Live } {
        story.given("an empty cart")
        let cart = shop.Cart.new()

        story.when("the shopper adds a book")
        cart.add("book")

        story.expect("the cart holds one item") { assert cart.len() == 1 }
    }
}
```

- `story.Live` goes in the test's `provide`, next to any layers the test needs.
- The scenario title is the test name. Its namespace groups it in the report.
- A helper that calls `story` functions declares `needs { story.Sink }`.
- A test can provide `std.sys.Stdio.Capture` inside `story.Live` and still record steps.

## Steps

```rust
story.given("a precondition")   // a repeat of given, when or then reads as "And"
story.when("an action")
story.then("an outcome")
story.and("another outcome")    // always "And"
story.but("a contrast")         // always "But"
```

Put each claim in `expect`. Blood exposes no assertion counter, so `expect` is how a step records that it checked something:

```rust
story.expect("the total is 8") { assert total == 8 }
story.expect("the order parses") { assert decode(text)?.id == 7 }?   // `?` when the block can fail
```

## Docs

A doc attaches to the current step, or to the scenario when no step has started. Pass `""` to leave out an optional title, alt text, caption, label or language.

```rust
story.note("a note")
story.tag(["smoke", "fast"])
story.kv("Payment ID", "pay_123")
story.json("Order", order)                       // order's type has @derive(std.Json)
story.code("Config", "port: 3000", "yaml")
story.table("Users", ["Name", "Role"], [["Alice", "Admin"]])
story.link("API docs", "https://docs.example.com")
story.section("Details", "This is **important**")
story.mermaid("graph LR; A-->B", "Flow")
story.screenshot("shots/result.png", "Final result")
story.video("clips/checkout.mp4", "Checkout")
story.html("<b>chart</b>", "Latency")            // or html_file(path, title), html_url(url, title)
story.state("Basket", basket)                    // snapshots with one label show as a diff
story.statechart(machine, "Order lifecycle")     // an XState definition: id, initial, states
story.custom("metrics", metrics)
story.attach("notes.md", "text/markdown", "## Notes")
```

Embedded HTML renders in a sandboxed iframe, so keep it to a single self-contained file.

## Scenario metadata

```rust
story.feature("Checkout", "Lets a shopper pay for a cart.")   // once per file, in any test
story.tags(["smoke"])
story.ticket("SHOP-42")
story.covers(["shop/cart.blood"])
```

## Planned, skipped and seeded tests

```rust
test "refunds a cancelled order" { provide { story.Live } { story.planned() } }

@skip("needs the payment sandbox")
test "charges a card" { provide { story.Live } { story.given("a saved card") } }

test "adding zero changes nothing" (seed: u64) {
    provide { story.Live } {
        let n = seed.to_i64()
        story.given("the number $n")
        story.expect("adding zero gives $n") { assert shop.add(n, 0) == n }
    }
}
```

A seeded test is one scenario: the case that failed, or the last one. A "Cases run" entry gives the count.

## Run and report

Run the reporter where you would run `blood test`. It takes the same arguments and exits with the same code:

```bash
executable-stories-blood
executable-stories-blood -k cart
executable-stories format --format html
```

It writes `.executable-stories/raw-run.json` in the project root (`EXECUTABLE_STORIES_OUTPUT` changes the path) and prints each failure with Blood's `Rerun:` command. A run with arguments reports `runScope: "filtered"`, and one without reports `"full"`.

A story the compiler refuses appears as a failing scenario with the compiler's message. When a name in the project does not resolve, Blood runs no tests and the reporter leaves the previous run in place.
