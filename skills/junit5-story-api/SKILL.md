---
name: junit5-story-api
description: >
  Use when writing BDD story tests in JUnit 5 (Kotlin/Java) with
  executable-stories-junit5: the static Story.init/given/when/then/and/but
  API, wrapped steps, or automatic JSON output via TestExecutionListener.
metadata:
  type: core
  library: executable-stories-junit5
  library_version: '0.1.0'
  sources:
    - 'jagreehal/executable-stories:packages/executable-stories-junit5/src/main/kotlin/dev/executablestories/junit5/Story.kt'
---

# executable-stories-junit5 — Story API

## Setup

```kotlin
import dev.executablestories.junit5.Story
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.Assertions.assertEquals

class CartCheckoutTest {
    @Test
    fun `applies discount code`() {
        Story.init("Applies discount code", "checkout")
        Story.covers("src/main/kotlin/checkout/Total.kt")

        Story.given("a cart with items totaling $100")
        val cart = createCart(listOf(Item("Shirt", 100)))

        Story.`when`("a 20% discount code is applied")
        applyDiscount(cart, "SAVE20")

        Story.then("the total is $80")
        assertEquals(80, cart.total)

        Story.and("the discount is shown in the summary")
        assertEquals(1, cart.discounts.size)
    }
}
```

Note: `when` is a Kotlin keyword, so it must be escaped with backticks: ``Story.`when`("...")``.

Output is automatic via JUnit 5's `TestExecutionListener` SPI — `.executable-stories/raw-run.json` is written after all tests complete, relative to the working directory, which is the project directory under both Gradle and Maven. Override with the `EXECUTABLE_STORIES_OUTPUT` env var. The file is renamed into place, so a watch task reading it mid-run always sees a whole document. The run JSON's first key is a `$schema` pointer, so editors validate it as it is written; the listener also prints a `next:` hint to stderr (silence with `EXECUTABLE_STORIES_QUIET`). Render it with `executable-stories format` (path optional — defaults to `.executable-stories/raw-run.json`) or diagnose it with `executable-stories doctor`.

## Core Patterns

### Declaring what a class's scenarios are for

Scenarios say what the system does. A declaration says why the feature exists and
who it serves, so a reader meets the intent before the examples. The JVM reports
no source path, so the declaring class is the key the report groups by — declare
it once per test class from `@BeforeAll`.

```kotlin
class CheckoutTest {
    companion object {
        @JvmStatic
        @BeforeAll
        fun feature() = Story.feature(
            title = "Shoppers can check out without an account",
            kind = "ability",   // "feature" (default), "ability", or "business-need"
            narrative = "Forcing a signup before payment is where carts get abandoned.",
            glossary = mapOf("basket" to "The items a shopper has chosen but not yet paid for."),
        )
    }
}
```

### Scenarios you have specified but not built

`Story.planned` marks the scenario as `todo`; it appears in the report as planned,
under the class that declared it, and stops being planned once someone writes it
as a real story with `Story.init`.

```kotlin
@Test
fun `checkout is blocked for a suspended account`() {
    Story.planned("Checkout is blocked for a suspended account")
}
```

`@Disabled` means "do not run this now", which is a different claim from "we have
not built this yet", so this does not disable the test. The plan only counts when
the test itself came out clean: code after the declaration can still fail, and
reporting that as planned would hide a broken test behind a plan.

### Step markers with Auto-And conversion

First call to `given()`, `when()`, or `then()` renders the keyword as-is. Subsequent calls to the same keyword auto-convert to "And". Explicit `and()` always renders "And". Explicit `but()` always renders "But" and never auto-converts.

```kotlin
@Test
fun `blocks suspended user login`() {
    Story.init("Blocks suspended user login")

    Story.given("the user account exists")         // renders "Given"
    Story.given("the account is suspended")         // renders "And" (auto-converted)
    Story.`when`("the user submits valid credentials")
    Story.then("the user sees an error message")
    Story.but("the user is not logged in")          // renders "But" (always)
}
```

### Step aliases

AAA pattern: `Story.arrange()` (Given), `Story.act()` (When), `Story.assertThat()` (Then).

Additional: `Story.setup()`, `Story.context()` (Given), `Story.execute()`, `Story.action()` (When), `Story.verify()` (Then).

### Doc entries attached to steps

```kotlin
@Test
fun `processes payment`() {
    Story.init("Processes payment")

    Story.given("a valid payment request")
    Story.json("Request payload", mapOf("amount" to 50, "currency" to "USD"))
    Story.kv("Gateway", "stripe")

    Story.`when`("the payment is submitted")
    Story.code("Response", """{ "status": "ok" }""", "json")

    Story.then("the order is confirmed")
    Story.table("Order summary",
        arrayOf("Item", "Qty", "Price"),
        arrayOf(arrayOf("Widget", "2", "$25"))
    )
    Story.link("API docs", "https://docs.example.com/payments")
    Story.note("Payment processed in sandbox mode")
}
```

### Diagrams and state machines (mermaid, statechart, player)

| The reader needs to...                   | Use                                       |
| ---------------------------------------- | ----------------------------------------- |
| see a flow, sequence or other diagram    | `Story.mermaid(code, title)`              |
| follow that flow one step at a time      | the same, with `player`                   |
| see a state machine your code defines    | `Story.statechart(machine, title)`        |
| watch events move it from state to state | the same, with a walkthrough and `player` |

Without `player` the report shows the diagram alone, so start there. Add `player` when the order
of events is the point, and ask the user which controls they want if it is not obvious.

```kotlin
Story.statechart(machine, "Order lifecycle")

// Live, with a play bar:
Story.statechart(
    machine,
    "A declined card",
    listOf(StatechartStep("SUBMIT", "The shopper checks out.")),
    player = true,
)

Story.mermaid("flowchart LR; A-->B", "Flow", mapOf("controls" to "previous next"))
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

`Story.state(value, label = null)` captures what the world looks like at the current step as a JSON-serializable snapshot. Steps carrying state docs (or screenshots) become storyboard frames: a label's first appearance shows the full snapshot, consecutive snapshots with the same label render as a diff (`total: 0 → 45`), and multiple labels appear as side-by-side lanes. Labels are scoped to the scenario: snapshots in different scenarios never diff against each other.

Reach for it wherever you would otherwise _assert_ a difference. Run the same operation for two actors or two inputs, snapshot under one label after each, and the report states the delta itself instead of leaving a reader to compare two blocks of JSON.

```kotlin
Story.given("an empty basket")
Story.state(mapOf("items" to emptyList<String>(), "total" to 0), label = "Basket")

Story.`when`("the shopper adds a hoodie")
Story.state(mapOf("items" to listOf("hoodie"), "total" to 45), label = "Basket")
```

Capture the business-relevant projection, not the ORM entity.

### Screenshots and video

```kotlin
Story.screenshot("artifacts/checkout.png", "The confirmation page")
Story.video("artifacts/checkout.webm", caption = "Checkout", poster = "artifacts/checkout.png")
```

Both render inline in the HTML report; paths resolve against the project directory
the run reports.

### Embedded HTML

Embed generated HTML (charts, single-file reports, skill/agent output) in an
always-sandboxed iframe in the report. Exactly one of `path` / `url` / `content`
is required; optional `title` and `height` (number → px, string passed through; default 400px).

```kotlin
Story.html(content = chartHtml, title = "Latency chart", height = 600)
Story.html(url = "https://dash.example.com/run/42", height = 600)
Story.html(path = "./reports/summary.html", title = "Summary")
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

### Inline docs via vararg DocEntry

```kotlin
Story.given("valid credentials",
    DocEntry.kv("username", "alice"),
    DocEntry.note("Password masked for security")
)
```

### Step wrappers with timing

```kotlin
val profile = Story.fn<Profile>("When", "the profile is fetched") {
    fetchProfile("user-123")
}

Story.expect("the profile contains the correct name") {
    assertEquals("Alice", profile.name)
}
```

`fn` and `expect` wrap a callable as a step with automatic timing. Both have `Runnable` (void) and `Supplier<T>` (returns value) overloads.

JUnit 5 exposes no assertion counter. `Story.expect` therefore declares one assertion
for that claim step. A plain `Story.then()` followed by `assertEquals` remains
unobserved, not zero. Maven Surefire's `-Dtest=...` is detected; for other discovery
filters set `EXECUTABLE_STORIES_FILTERED=1` (`=0` declares a complete run). The run also reports `coveredSourceFiles`, every test class that executed, so a class emptied of scenarios is distinguishable from one the run never reached, and `incompleteSourceFiles` for any container that did not succeed or was skipped, so a `@TestFactory` that failed or is disabled never lets a full-scope run retire what its class used to report. A `@Disabled` test marks its class the same way, so switching one off keeps what it last documented rather than deleting it.

### Manual step timing

```kotlin
Story.given("a step to time")
val token = Story.startTimer()
// ... work ...
Story.endTimer(token)
```

### Attachments

```kotlin
Story.attach("debug.log", "text/plain", "/tmp/debug.log")
Story.attachInline("config", "application/json", """{"key":"val"}""", "IDENTITY")
Story.attachInline("notes.md", "text/markdown", "## Notes\n\nRetried once.", "IDENTITY")
```

The HTML report previews `text/plain`, `text/markdown` and `text/html` attachments inline, next to the download link. Inline text needs the `IDENTITY` encoding.

### Read a failure

When a story test fails, the listener prints the test's name and a `Story steps:` list to stderr: ✓ for each step the test passed, ✗ where it failed. Gradle shows it under the test class in its report and with `--info`. A wrapped step that throws gets the ✗; otherwise the last step does. The raw run keeps the original error message.

## Common Mistakes

### CRITICAL Missing Story.init() before steps

Wrong:

```kotlin
@Test
fun `my test`() {
    Story.given("something") // No context — steps are lost
}
```

Correct:

```kotlin
@Test
fun `my test`() {
    Story.init("My scenario")
    Story.given("something")
}
```

`Story.init()` creates the ThreadLocal context. Without it, step calls have no effect.

Source: packages/executable-stories-junit5/src/main/kotlin/dev/executablestories/junit5/Story.kt

### HIGH Forgetting backticks on `when`

Wrong:

```kotlin
Story.when("something") // Compile error: 'when' is a Kotlin keyword
```

Correct:

```kotlin
Story.`when`("something")
```

In Kotlin, `when` is a reserved keyword. Use backtick-escaping or the alias `Story.execute()`.

Source: packages/executable-stories-junit5/src/main/kotlin/dev/executablestories/junit5/Story.kt

### MEDIUM Not registering the TestExecutionListener

The listener is auto-discovered via JUnit 5's SPI (`META-INF/services/org.junit.platform.launcher.TestExecutionListener`). If you're using a custom launcher configuration that disables auto-discovery, register it manually:

```properties
# src/test/resources/META-INF/services/org.junit.platform.launcher.TestExecutionListener
dev.executablestories.junit5.StoryTestExecutionListener
```

Source: packages/executable-stories-junit5/src/main/kotlin/dev/executablestories/junit5/StoryTestExecutionListener.kt
