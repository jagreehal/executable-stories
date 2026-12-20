"""Thread-safe BDD story API.

Usage in tests::

    from executable_stories import story

    def test_login():
        story.init("User logs in with valid credentials", tags=["auth", "smoke"])
        story.given("a registered user")
        story.when("they submit valid credentials")
        story.then("they see the dashboard")
"""

from __future__ import annotations

import inspect
import json
import os
import threading
import time
from collections.abc import Sequence
from typing import Any, Callable, TypeVar, Union

from executable_stories._collector import _collector

_T = TypeVar("_T")

#: A ticket id, a ticket object, or a list mixing the two.
TicketArg = Union[str, dict[str, Any], Sequence[Union[str, dict[str, Any]]], None]


class _StoryContext:
    """Per-test story context stored in thread-local storage."""

    __slots__ = (
        "scenario",
        "steps",
        "tags",
        "tickets",
        "covers",
        "meta",
        "suite_path",
        "docs",
        "seen_primary_keywords",
        "step_counter",
        "attachments",
        "_current_step",
        "active_timers",
        "timer_counter",
        "otel_spans",
        "planned",
        "started_at_ms",
        "failed_step",
    )

    def __init__(
        self,
        scenario: str,
        *,
        tags: list[str] | None = None,
        tickets: list[dict[str, Any]] | None = None,
        covers: list[str] | None = None,
        meta: dict[str, Any] | None = None,
    ) -> None:
        self.scenario = scenario
        self.steps: list[dict[str, Any]] = []
        self.tags = tags or []
        self.tickets: list[dict[str, Any]] = tickets or []
        self.covers = covers or []
        self.meta = meta or {}
        self.suite_path: list[str] = []
        self.docs: list[dict[str, Any]] = []
        self.seen_primary_keywords: set[str] = set()
        self.step_counter: int = 0
        self.attachments: list[dict[str, Any]] = []
        self._current_step: dict[str, Any] | None = None
        self.active_timers: dict[int, dict[str, Any]] = {}
        self.timer_counter: int = 0
        self.otel_spans: list[dict[str, Any]] | None = None
        self.planned: bool = False
        self.started_at_ms: float = time.time() * 1000
        # The wrapped step whose body raised, if one did.
        self.failed_step: dict[str, Any] | None = None


class Story:
    """Thread-safe BDD story builder.

    Each test thread gets its own context via ``threading.local()``.
    """

    def __init__(self) -> None:
        self._local = threading.local()

    # ── context management ─────────────────────────────────────────

    @property
    def _ctx(self) -> _StoryContext | None:
        return getattr(self._local, "ctx", None)

    @staticmethod
    def _normalize_tickets(ticket: TicketArg) -> list[dict[str, Any]] | None:
        """Normalize ticket input to list of ``{"id": ...}`` dicts."""
        if ticket is None:
            return None
        tickets = [ticket] if isinstance(ticket, (str, dict)) else ticket
        return [{"id": t} if isinstance(t, str) else dict(t) for t in tickets]

    def init(
        self,
        scenario: str,
        *,
        tags: list[str] | None = None,
        ticket: TicketArg = None,
        covers: list[str] | None = None,
        meta: dict[str, Any] | None = None,
        trace_url_template: str | None = None,
    ) -> None:
        """Start a new story context for the current test."""
        tickets = self._normalize_tickets(ticket)
        self._local.ctx = _StoryContext(scenario, tags=tags, tickets=tickets, covers=covers, meta=meta)

        # OTel bridge: detect active span, flow data bidirectionally
        ctx = self._local.ctx
        try:
            from opentelemetry import trace as otel_trace  # type: ignore[import-not-found,attr-defined]

            span = otel_trace.get_current_span()
            span_ctx = span.get_span_context()
            if span_ctx and span_ctx.trace_id and span_ctx.trace_id != 0:
                trace_id = format(span_ctx.trace_id, "032x")
                span_id = format(span_ctx.span_id, "016x")

                # OTel -> Story: capture traceId in structured meta
                ctx.meta["otel"] = {"traceId": trace_id, "spanId": span_id}

                # OTel -> Story: inject human-readable doc entries
                ctx.docs.append({"kind": "kv", "label": "Trace ID", "value": trace_id, "phase": "runtime"})

                template = trace_url_template or os.environ.get("OTEL_TRACE_URL_TEMPLATE")
                if template:
                    url = template.replace("{traceId}", trace_id)
                    ctx.docs.append({"kind": "link", "label": "View Trace", "url": url, "phase": "runtime"})

                # Story -> OTel: enrich active span with story attributes
                span.set_attribute("story.scenario", scenario)
                if tags:
                    span.set_attribute("story.tags", tags)
                if ticket:
                    ticket_list = [ticket] if isinstance(ticket, str) else ticket
                    span.set_attribute("story.tickets", ticket_list)
        except ImportError:
            pass  # opentelemetry not installed
        except Exception:
            pass  # OTel not available or no active span

    def feature(
        self,
        title: str,
        *,
        kind: str | None = None,
        narrative: str | None = None,
        tags: list[str] | None = None,
        glossary: list[dict[str, str]] | None = None,
        source_file: str | None = None,
    ) -> None:
        """Declare what a module's scenarios are for, ahead of the examples.

        Scenarios say what the system does. A declaration says why the feature
        exists and who it serves, so a reader meets the intent before the
        examples. Call it once per test module, at module scope::

            story.feature(
                "Anyone can do arithmetic without a calculator app",
                kind="ability",
                narrative="Switching apps for a quick sum loses your place.",
            )

        ``kind`` is ``"feature"`` by default. ``"ability"`` frames it as
        something a person can now do; ``"business-need"`` covers cross-cutting
        concerns like security or performance that nobody asks for by name.

        The source file is taken from the caller, so the declaration lands on
        the module that made it.
        """
        declared: dict[str, Any] = {
            "title": title,
            "sourceFile": source_file or _caller_file(),
        }
        if kind is not None:
            declared["kind"] = kind
        if narrative is not None:
            declared["narrative"] = narrative
        if tags:
            declared["tags"] = tags
        if glossary:
            declared["glossary"] = [{"term": t["term"], "definition": t["definition"]} for t in glossary]

        _collector.record_feature(declared)

    def planned(
        self,
        scenario: str,
        *,
        tags: list[str] | None = None,
        ticket: TicketArg = None,
        covers: list[str] | None = None,
        meta: dict[str, Any] | None = None,
    ) -> None:
        """Declare a scenario that is specified but not built yet.

        It appears in the report marked "planned" and stops being planned once
        someone writes it as a real story with ``story.init``::

            def test_checkout_blocks_suspended_account():
                story.planned("checkout is blocked for a suspended account")

        ``pytest.mark.skip`` means "do not run this now", which is a different
        claim from "we have not built this yet", so this does not skip for you.
        """
        self.init(scenario, tags=tags, ticket=ticket, covers=covers, meta=meta)
        ctx = self._ctx
        if ctx is not None:
            ctx.planned = True

    def is_planned(self) -> bool:
        """True when the current test declared a planned scenario."""
        ctx = self._ctx
        return bool(ctx and ctx.planned)

    def _get_meta(self) -> dict[str, Any] | None:
        """Return the StoryMeta dict for the current test, or None."""
        ctx = self._ctx
        if ctx is None:
            return None

        result: dict[str, Any] = {"scenario": ctx.scenario}
        if ctx.steps:
            result["steps"] = list(ctx.steps)
        if ctx.tags:
            result["tags"] = list(ctx.tags)
        if ctx.tickets:
            result["tickets"] = list(ctx.tickets)
        if ctx.covers:
            result["covers"] = list(ctx.covers)
        if ctx.meta:
            result["meta"] = dict(ctx.meta)
        if ctx.suite_path:
            result["suitePath"] = list(ctx.suite_path)
        if ctx.docs:
            result["docs"] = list(ctx.docs)
        if ctx.otel_spans:
            result["otelSpans"] = ctx.otel_spans
        # A planned scenario never ran, so it has no start time.
        if not ctx.planned:
            result["startedAtMs"] = ctx.started_at_ms
        return result

    def _step_trail(self) -> str | None:
        """The story's steps as a checklist for a failed test's report.

        The failing step is the wrapped step whose body raised, else the last
        step: a marker states a claim and the assertion that broke follows it.
        When the last step is a wrapped body that finished, the failure came
        after it.
        """
        ctx = self._ctx
        if ctx is None or not ctx.steps:
            return None
        last = ctx.steps[-1]
        failed = ctx.failed_step or (None if last.get("wrapped") else last)
        lines = [f"  {'✗' if s is failed else '✓'} {s['keyword']} {s['text']}" for s in ctx.steps]
        if failed is None:
            lines.append("  ✗ (failed after the last step)")
        return "\n".join(lines)

    def _get_attachments(self) -> list[dict[str, Any]]:
        """Return the attachments list for the current test."""
        ctx = self._ctx
        if ctx is None:
            return []
        return list(ctx.attachments)

    def _require_context(self) -> _StoryContext:
        """Return the current context or raise."""
        ctx = self._ctx
        if ctx is None:
            raise RuntimeError("story method called before story.init()")
        return ctx

    def _clear(self) -> None:
        """Clear the current test's story context."""
        self._local.ctx = None

    # ── BDD steps ──────────────────────────────────────────────────

    def _add_step(
        self,
        keyword: str,
        text: str,
        *,
        mode: str | None = None,
        docs: list[dict[str, Any]] | None = None,
    ) -> None:
        ctx = self._ctx
        if ctx is None:
            raise RuntimeError(f"story.{keyword.lower()}() called before story.init()")
        # A new step means the test caught an earlier wrapped step's exception.
        ctx.failed_step = None
        # Auto-And: repeated primary keywords render as "And"
        if keyword in ("Given", "When", "Then"):
            if keyword in ctx.seen_primary_keywords:
                keyword = "And"
            else:
                ctx.seen_primary_keywords.add(keyword)
        step: dict[str, Any] = {"keyword": keyword, "text": text, "startedAtMs": time.time() * 1000}
        step["id"] = f"step-{ctx.step_counter}"
        ctx.step_counter += 1
        if mode is not None:
            step["mode"] = mode
        if docs:
            step["docs"] = list(docs)
        ctx.steps.append(step)
        ctx._current_step = step

    def given(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        self._add_step("Given", text, mode=mode, docs=docs)

    def when(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        self._add_step("When", text, mode=mode, docs=docs)

    def then(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        self._add_step("Then", text, mode=mode, docs=docs)

    def and_(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        self._add_step("And", text, mode=mode, docs=docs)

    def but(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        self._add_step("But", text, mode=mode, docs=docs)

    # ── AAA pattern aliases ────────────────────────────────────────

    def arrange(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add an Arrange step (alias for Given)."""
        self._add_step("Given", text, mode=mode, docs=docs)

    def act(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add an Act step (alias for When)."""
        self._add_step("When", text, mode=mode, docs=docs)

    def assert_(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add an Assert step (alias for Then). Uses assert_ because assert is reserved."""
        self._add_step("Then", text, mode=mode, docs=docs)

    # ── Additional aliases ─────────────────────────────────────────

    def setup(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add a Setup step (alias for Given)."""
        self._add_step("Given", text, mode=mode, docs=docs)

    def context(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add a Context step (alias for Given)."""
        self._add_step("Given", text, mode=mode, docs=docs)

    def execute(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add an Execute step (alias for When)."""
        self._add_step("When", text, mode=mode, docs=docs)

    def action(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add an Action step (alias for When)."""
        self._add_step("When", text, mode=mode, docs=docs)

    def verify(self, text: str, *, docs: list[dict[str, Any]] | None = None, mode: str | None = None) -> None:
        """Add a Verify step (alias for Then)."""
        self._add_step("Then", text, mode=mode, docs=docs)

    # ── Wrapped step execution ────────────────────────────────────

    def fn(self, keyword: str, text: str, body: Callable[[], _T]) -> _T:
        """Wrap a callable as a BDD step with automatic timing.

        Creates a step marked as ``wrapped=True``, executes *body*,
        records ``durationMs``, and re-raises any exception.
        """
        self._add_step(keyword, text)
        ctx = self._require_context()
        step = ctx._current_step
        assert step is not None
        step["wrapped"] = True
        # Wrapping a claim is the only signal pytest can give that the step
        # checked something: the body ran to completion. Setup steps arrange, so
        # only a claim counts — tested against the keyword as written, since
        # auto-And rewrites a repeated Then before the step is stored.
        if keyword == "Then":
            step["assertions"] = 1

        start = time.perf_counter()
        try:
            result = body()
            return result
        except BaseException:
            # A nested step that raised first keeps the mark.
            if ctx.failed_step is None:
                ctx.failed_step = step
            raise
        finally:
            step["durationMs"] = (time.perf_counter() - start) * 1000.0

    def expect(self, text: str, body: Callable[[], _T]) -> _T:
        """Shorthand for ``fn("Then", text, body)``."""
        return self.fn("Then", text, body)

    # ── Step timing ────────────────────────────────────────────────

    def start_timer(self) -> int:
        """Start a high-resolution timer tied to the current step.
        Returns a token to pass to end_timer().
        """
        ctx = self._require_context()
        token = ctx.timer_counter
        ctx.timer_counter += 1

        entry: dict[str, Any] = {
            "start": time.perf_counter(),
            "consumed": False,
        }
        if ctx._current_step is not None:
            entry["step_index"] = len(ctx.steps) - 1
            entry["step_id"] = ctx._current_step.get("id")

        ctx.active_timers[token] = entry
        return token

    def end_timer(self, token: int) -> None:
        """Stop the timer and record durationMs on the step that was active
        when start_timer() was called. Double-end is a no-op.
        """
        ctx = self._require_context()
        entry = ctx.active_timers.get(token)
        if entry is None or entry["consumed"]:
            return
        entry["consumed"] = True

        duration_ms = (time.perf_counter() - entry["start"]) * 1000.0

        step = None
        step_id = entry.get("step_id")
        if step_id is not None:
            for s in ctx.steps:
                if s.get("id") == step_id:
                    step = s
                    break
        if step is None:
            step_index = entry.get("step_index")
            if step_index is not None and step_index < len(ctx.steps):
                step = ctx.steps[step_index]

        if step is not None:
            step["durationMs"] = duration_ms

    # ── attachments ───────────────────────────────────────────────

    def attach(
        self,
        name: str,
        media_type: str,
        *,
        path: str | None = None,
        body: str | None = None,
        encoding: str | None = None,
        charset: str | None = None,
        file_name: str | None = None,
    ) -> "Story":
        """Attach a file or inline content to the current test."""
        ctx = self._require_context()
        a: dict[str, Any] = {"name": name, "mediaType": media_type}
        if path is not None:
            a["path"] = path
        if body is not None:
            a["body"] = body
        if encoding is not None:
            a["encoding"] = encoding
        if charset is not None:
            a["charset"] = charset
        if file_name is not None:
            a["fileName"] = file_name
        if ctx._current_step is not None:
            steps = ctx.steps
            idx = len(steps) - 1
            a["stepIndex"] = idx
            a["stepId"] = ctx._current_step.get("id")
        ctx.attachments.append(a)
        return self

    def attach_spans(self, spans: list[dict[str, Any]]) -> "Story":
        """Attach OTel spans for trace waterfall rendering in HTML reports."""
        ctx = self._require_context()
        ctx.otel_spans = spans
        return self

    # ── doc helpers ────────────────────────────────────────────────

    def _attach_doc(self, entry: dict[str, Any]) -> None:
        """Attach a doc entry to the current step or story-level docs."""
        ctx = self._ctx
        if ctx is None:
            raise RuntimeError("Doc method called before story.init()")
        if ctx.steps:
            # Attach to last step
            last = ctx.steps[-1]
            if "docs" not in last:
                last["docs"] = []
            last["docs"].append(entry)
        else:
            # Attach to story-level docs
            ctx.docs.append(entry)

    def _current_step_docs(self) -> list[dict[str, Any]]:
        """Return the docs list of the current (last) step."""
        ctx = self._require_context()
        last = ctx.steps[-1]
        if "docs" not in last:
            last["docs"] = []
        docs: list[dict[str, Any]] = last["docs"]
        return docs

    def _story_docs(self) -> list[dict[str, Any]]:
        """Return the story-level docs list."""
        return self._require_context().docs

    def _dedup_children(self, children: list[dict[str, Any]]) -> None:
        """Remove children from all flat containers so they only appear nested."""
        child_ids = {id(c) for c in children}
        ctx = self._require_context()
        ctx.docs[:] = [d for d in ctx.docs if id(d) not in child_ids]
        for step in ctx.steps:
            docs = step.get("docs")
            if docs is not None:
                step["docs"] = [d for d in docs if id(d) not in child_ids]

    def _apply_children(self, entry: dict[str, Any], children: list[dict[str, Any]] | None) -> None:
        """If children are provided, attach them and deduplicate."""
        if children:
            entry["children"] = children
            self._dedup_children(children)

    def note(self, text: str, *, children: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Add a free-text note."""
        entry: dict[str, Any] = {"kind": "note", "text": text, "phase": "runtime"}
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def tag(self, name_or_names: str | list[str], *, children: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Add tag(s) as a doc entry."""
        names = [name_or_names] if isinstance(name_or_names, str) else list(name_or_names)
        entry: dict[str, Any] = {"kind": "tag", "names": names, "phase": "runtime"}
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def kv(self, label: str, value: Any, *, children: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Add a key-value pair."""
        entry: dict[str, Any] = {"kind": "kv", "label": label, "value": value, "phase": "runtime"}
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def json(self, label: str, value: Any, *, children: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Add a JSON code block (serialized with indent=2)."""
        entry: dict[str, Any] = {
            "kind": "code",
            "label": label,
            "content": json.dumps(value, indent=2),
            "lang": "json",
            "phase": "runtime",
        }
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def code(
        self, label: str, content: str, *, lang: str | None = None, children: list[dict[str, Any]] | None = None
    ) -> dict[str, Any]:
        """Add a code block."""
        entry: dict[str, Any] = {
            "kind": "code",
            "label": label,
            "content": content,
            "phase": "runtime",
        }
        if lang is not None:
            entry["lang"] = lang
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def table(
        self, label: str, columns: list[str], rows: list[list[str]], *, children: list[dict[str, Any]] | None = None
    ) -> dict[str, Any]:
        """Add a table."""
        entry: dict[str, Any] = {
            "kind": "table",
            "label": label,
            "columns": columns,
            "rows": rows,
            "phase": "runtime",
        }
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def link(self, label: str, url: str, *, children: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Add a hyperlink."""
        entry: dict[str, Any] = {"kind": "link", "label": label, "url": url, "phase": "runtime"}
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def section(self, title: str, markdown: str, *, children: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Add a titled markdown section."""
        entry: dict[str, Any] = {
            "kind": "section",
            "title": title,
            "markdown": markdown,
            "phase": "runtime",
        }
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def mermaid(
        self,
        code: str,
        *,
        title: str | None = None,
        player: bool | dict[str, Any] | None = None,
        children: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Add a Mermaid diagram.

        ``player=True`` adds a play bar in the HTML report; a dict changes it.
        """
        entry: dict[str, Any] = {"kind": "mermaid", "code": code, "phase": "runtime"}
        if title is not None:
            entry["title"] = title
        if player is not None:
            entry["player"] = player
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def screenshot(
        self, path: str, *, alt: str | None = None, children: list[dict[str, Any]] | None = None
    ) -> dict[str, Any]:
        """Add a screenshot reference."""
        entry: dict[str, Any] = {"kind": "screenshot", "path": path, "phase": "runtime"}
        if alt is not None:
            entry["alt"] = alt
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def video(
        self,
        path: str,
        *,
        caption: str | None = None,
        poster: str | None = None,
        children: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Add a video reference, played inline in HTML reports."""
        entry: dict[str, Any] = {"kind": "video", "path": path, "phase": "runtime"}
        if caption is not None:
            entry["caption"] = caption
        if poster is not None:
            entry["poster"] = poster
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def state(
        self, value: Any, *, label: str | None = None, children: list[dict[str, Any]] | None = None
    ) -> dict[str, Any]:
        """Add a state snapshot (storyboard frame). Value must be JSON-serializable."""
        entry: dict[str, Any] = {"kind": "state", "value": value, "phase": "runtime"}
        if label is not None:
            entry["label"] = label
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def statechart(
        self,
        machine: dict[str, Any],
        *,
        title: str | None = None,
        walkthrough: list[dict[str, str]] | None = None,
        player: bool | dict[str, Any] | None = None,
        children: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Draw an XState machine (its JSON definition) as a statechart.

        Each walkthrough step is ``{"event": ..., "note": ...}``; the note is optional.
        ``player=True`` makes the chart live in the HTML report; a dict changes it.
        """
        entry: dict[str, Any] = {"kind": "statechart", "machine": machine, "phase": "runtime"}
        if title is not None:
            entry["title"] = title
        if walkthrough:
            entry["walkthrough"] = walkthrough
        if player is not None:
            entry["player"] = player
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def html(
        self,
        *,
        path: str | None = None,
        url: str | None = None,
        content: str | None = None,
        title: str | None = None,
        height: int | str | None = None,
        children: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Embed HTML in an always-sandboxed iframe.

        Exactly one of ``path``, ``url``, or ``content`` must be provided.
        """
        sources = [s for s in (path, url, content) if s is not None]
        if len(sources) != 1:
            raise ValueError("story.html() requires exactly one of path, url, or content")
        entry: dict[str, Any] = {"kind": "html", "phase": "runtime"}
        if path is not None:
            entry["path"] = path
        if url is not None:
            entry["url"] = url
        if content is not None:
            entry["content"] = content
        if title is not None:
            entry["title"] = title
        if height is not None:
            entry["height"] = height
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry

    def custom(self, type: str, data: Any, *, children: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """Add a custom doc entry."""
        entry: dict[str, Any] = {
            "kind": "custom",
            "type": type,
            "data": data,
            "phase": "runtime",
        }
        if children:
            entry["children"] = children
            self._dedup_children(children)
        self._attach_doc(entry)
        return entry


# Module-level singleton
story = Story()


def _caller_file() -> str:
    """Source file of whoever called into this module.

    ``story.feature(...)`` runs at import time, before pytest has a current
    item, so the stack is the only place the module path is available.
    """
    frame = inspect.currentframe()
    try:
        while frame is not None:
            filename = frame.f_code.co_filename
            if not filename.endswith(os.sep + "_story_api.py"):
                return filename
            frame = frame.f_back
    finally:
        del frame

    return ""
