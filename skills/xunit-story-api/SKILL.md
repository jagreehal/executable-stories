---
name: xunit-story-api
description: >
  Use when writing BDD story tests in xUnit (C#) with ExecutableStories.Xunit:
  the static Story.Init/Given/When/Then/And/But API, wrapped steps, or the
  [assembly: StoryRecording] attribute that records them.
metadata:
  type: core
  library: ExecutableStories.Xunit
  library_version: '0.1.0'
  sources:
    - 'jagreehal/executable-stories:packages/executable-stories-xunit/ExecutableStories.Xunit/Story.cs'
---

# ExecutableStories.Xunit — Story API

## Setup

Add the recording attribute once per test project, in any file:

```csharp
using ExecutableStories.Xunit;

[assembly: StoryRecording]
```

Then write tests:

```csharp
using ExecutableStories.Xunit;
using Xunit;

public class CartCheckoutTests
{
    [Fact]
    public void Applies_discount_code()
    {
        Story.Init("Applies discount code", "checkout");
        Story.Covers("src/Checkout/Total.cs");

        Story.Given("a cart with items totaling $100");
        var cart = CreateCart(new[] { new Item("Shirt", 100) });

        Story.When("a 20% discount code is applied");
        ApplyDiscount(cart, "SAVE20");

        Story.Then("the total is $80");
        Assert.Equal(80, cart.Total);

        Story.And("the discount is shown in the summary");
        Assert.Single(cart.Discounts);

    }
}
```

`[assembly: StoryRecording]` runs after every test, reads the outcome xUnit
already computed, and records the story with its status, failure message, and
the test class as its suite. The attribute also works on one class or one
method. `Story.RecordAndClear(...)` stays available for hand-rolled setups.

Recorded cases are held in process and written to
`.executable-stories/raw-run.json` on exit, under the test project directory —
found by walking up from the test assembly, since `dotnet test` sets the working
directory to `bin/<config>/<tfm>` and the report would otherwise be buried there.
`EXECUTABLE_STORIES_OUTPUT` overrides the path — a relative one resolves against
that same project directory, so it cannot land back under `bin/` — and
`EXECUTABLE_STORIES_PROJECT_ROOT` the directory both resolve against. The file is
renamed into place, so a watch task reading it mid-run always sees a complete
document. The run JSON opens with a `$schema` pointer so editors
validate it as it is written, and the collector prints a `next:` hint to stderr
(silence it with `EXECUTABLE_STORIES_QUIET`). Render with
`executable-stories format` (the path argument is optional) or inspect with
`executable-stories doctor`.

## Core Patterns

### Declaring what a class's scenarios are for

Scenarios say what the system does. A declaration says why the feature exists and
who it serves, so a reader meets the intent before the examples. .NET reports no
source path, so the declaring class is the key the report groups by — call it once
per test class from a static constructor.

```csharp
public class CheckoutTests
{
    static CheckoutTests() => Story.Feature(
        "Shoppers can check out without an account",
        kind: "ability",   // "feature" (default), "ability", or "business-need"
        narrative: "Forcing a signup before payment is where carts get abandoned.",
        glossary: new Dictionary<string, string>
        {
            ["basket"] = "The items a shopper has chosen but not yet paid for.",
        });
}
```

### Scenarios you have specified but not built

`Story.Planned` records the scenario immediately with status `todo`; it appears in
the report as planned, under the class that declared it, and stops being planned
once someone writes it as a real story with `Story.Init`.

```csharp
[Fact]
public void Checkout_is_blocked_for_a_suspended_account()
{
    Story.Planned("Checkout is blocked for a suspended account");
}
```

`Skip = "..."` means "do not run this now", which is a different claim from "we
have not built this yet", so this does not skip the test. The record is written as
the call returns, so keep it the only statement in the test: an assertion failure
afterwards cannot revise a record already written.

### Step markers with Auto-And conversion

First call to `Given()`, `When()`, or `Then()` renders the keyword as-is. Subsequent calls to the same keyword auto-convert to "And". Explicit `And()` always renders "And". Explicit `But()` always renders "But" and never auto-converts.

```csharp
[Fact]
public void Blocks_suspended_user_login()
{
    Story.Init("Blocks suspended user login");

    Story.Given("the user account exists");         // renders "Given"
    Story.Given("the account is suspended");         // renders "And" (auto-converted)
    Story.When("the user submits valid credentials");
    Story.Then("the user sees an error message");
    Story.But("the user is not logged in");          // renders "But" (always)

}
```

### Step aliases

AAA pattern: `Story.Arrange()` (Given), `Story.Act()` (When), `Story.Assert()` (Then).

Additional: `Story.Setup()`, `Story.Context()` (Given), `Story.Execute()`, `Story.Action()` (When), `Story.Verify()` (Then).

### Doc entries attached to steps

```csharp
[Fact]
public void Processes_payment()
{
    Story.Init("Processes payment");

    Story.Given("a valid payment request");
    Story.Json("Request payload", new { amount = 50, currency = "USD" });
    Story.Kv("Gateway", "stripe");

    Story.When("the payment is submitted");
    Story.Code("Response", "{ \"status\": \"ok\" }", "json");

    Story.Then("the order is confirmed");
    Story.Table("Order summary",
        new[] { "Item", "Qty", "Price" },
        new[] { new[] { "Widget", "2", "$25" } }
    );
    Story.Link("API docs", "https://docs.example.com/payments");
    Story.Note("Payment processed in sandbox mode");

}
```

### Diagrams and state machines (mermaid, statechart, player)

| The reader needs to...                   | Use                                       |
| ---------------------------------------- | ----------------------------------------- |
| see a flow, sequence or other diagram    | `Story.Mermaid(code, title)`              |
| follow that flow one step at a time      | the same, with `player`                   |
| see a state machine your code defines    | `Story.Statechart(machine, title)`        |
| watch events move it from state to state | the same, with a walkthrough and `player` |

Without `player` the report shows the diagram alone, so start there. Add `player` when the order
of events is the point, and ask the user which controls they want if it is not obvious.

```csharp
Story.Statechart(machine, "Order lifecycle");

// Live, with a play bar:
Story.Statechart(
    machine,
    "A declined card",
    [new StatechartStep("SUBMIT", "The shopper checks out.")],
    player: true);

Story.Mermaid("flowchart LR; A-->B", "Flow",
    player: new Dictionary<string, object> { ["controls"] = "previous next" });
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

### State snapshots (State)

`Story.State(value, label)` captures what the world looks like at the current step as a JSON-serializable snapshot (label optional). Steps carrying state docs (or screenshots) become storyboard frames: a label's first appearance shows the full snapshot, consecutive snapshots with the same label render as a diff (`total: 0 → 45`), and multiple labels appear as side-by-side lanes. Labels are scoped to the scenario: snapshots in different scenarios never diff against each other.

Reach for it wherever you would otherwise _assert_ a difference. Run the same operation for two actors or two inputs, snapshot under one label after each, and the report states the delta itself instead of leaving a reader to compare two blocks of JSON.

```csharp
Story.Given("an empty basket");
Story.State(new { items = new string[0], total = 0 }, "Basket");

Story.When("the shopper adds a hoodie");
Story.State(new { items = new[] { "hoodie" }, total = 45 }, "Basket");
```

Capture the business-relevant projection, not the ORM entity.

### Screenshots and video

```csharp
Story.Screenshot("artifacts/checkout.png", "The confirmation page");
Story.Video("artifacts/checkout.webm", caption: "Checkout", poster: "artifacts/checkout.png");
```

Both are rendered inline in the HTML report; paths resolve against the project
directory the run reports.

### Embedded HTML

Embed generated HTML (charts, single-file reports, skill/agent output) in an
always-sandboxed iframe in the report. Exactly one of `path` / `url` / `content`
is required; optional `title` and `height` (number → px, string passed through; default 400px).

```csharp
Story.Html(content: chartHtml, title: "Latency chart", height: 600);
Story.Html(url: "https://dash.example.com/run/42", height: 600);
Story.Html(path: "./reports/summary.html", title: "Summary");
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

### Inline docs via params DocEntry

```csharp
Story.Given("valid credentials",
    DocEntry.Kv("username", "alice"),
    DocEntry.Note("Password masked for security")
);
```

### Step wrappers with timing

```csharp
var profile = Story.Fn<Profile>("When", "the profile is fetched", () =>
    FetchProfile("user-123")
);

Story.Expect("the profile contains the correct name", () =>
{
    Assert.Equal("Alice", profile.Name);
});
```

`Fn` and `Expect` wrap a delegate with automatic timing. Both have `Action` (void) and `Func<T>` (returns value) overloads.

xUnit exposes no assertion counter. `Story.Expect` therefore declares one assertion for
that claim step. A plain `Story.Then()` followed by `Assert.*` remains unobserved, not
zero. Because `dotnet test --filter` is hidden from the adapter, set
`EXECUTABLE_STORIES_FILTERED=1` for narrowed runs (`=0` declares a complete run).

### Manual step timing

```csharp
Story.Given("a step to time");
var token = Story.StartTimer();
// ... work ...
Story.EndTimer(token);
```

### Attachments

```csharp
Story.Attach("debug.log", "text/plain", "/tmp/debug.log");
Story.AttachInline("config", "application/json", "{\"key\":\"val\"}");
Story.AttachInline("notes.md", "text/markdown", "## Notes\n\nRetried once.");
```

The HTML report previews `text/plain`, `text/markdown` and `text/html` attachments inline, next to the download link. Inline attachments default to the `IDENTITY` encoding.

### Read a failure

When a story test fails under `[StoryRecording]`, `dotnet test` prints a `Story steps:` list under the test's Standard Output Messages: ✓ for each step the test passed, ✗ where it failed. A wrapped step that throws gets the ✗; otherwise the last step does. The raw run keeps the original error message.

## Common Mistakes

### CRITICAL Missing [assembly: StoryRecording]

Wrong:

```csharp
// no attribute anywhere in the test project

[Fact]
public void My_test()
{
    Story.Init("My scenario");
    Story.Given("something");
    // Test ends, nothing is recorded
}
```

Correct:

```csharp
[assembly: StoryRecording]

[Fact]
public void My_test()
{
    Story.Init("My scenario");
    Story.Given("something");
}
```

Nothing else hooks the test lifecycle, so without the attribute no story reaches
the collector.

Source: packages/executable-stories-xunit/ExecutableStories.Xunit/StoryRecordingAttribute.cs

### CRITICAL Missing Story.Init() before steps

Wrong:

```csharp
[Fact]
public void My_test()
{
    Story.Given("something"); // No context — steps are lost
}
```

Correct:

```csharp
[Fact]
public void My_test()
{
    Story.Init("My scenario");
    Story.Given("something");
}
```

Source: packages/executable-stories-xunit/ExecutableStories.Xunit/Story.cs

### HIGH Wrapping the test body in try/finally to record failures

Wrong:

```csharp
[Fact]
public void My_test()
{
    Story.Init("My scenario");
    try
    {
        Story.Given("something");
        Assert.True(false);
    }
    finally
    {
        Story.RecordAndClear("fail");
    }
}
```

Correct:

```csharp
[Fact]
public void My_test()
{
    Story.Init("My scenario");
    Story.Given("something");
    Assert.True(false);
}
```

The recording attribute already sees the failure, along with its message and
stack. A `finally` that hard-codes `"fail"` marks passing tests red, and one
that hard-codes `"pass"` marks failing tests green.

Source: packages/executable-stories-xunit/ExecutableStories.Xunit/StoryRecordingAttribute.cs
