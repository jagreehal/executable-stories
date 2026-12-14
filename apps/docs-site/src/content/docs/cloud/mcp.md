---
title: Agents over MCP
description: Connect Claude Code, Cursor or any MCP client to the whole run history
---

:::note[Private beta]
Executable Stories Cloud is in private beta. Sign-up is open to invited teams, and beta teams pay nothing while we set prices with them. [Request access](https://app.executablestories.com/pricing).
:::

Cloud serves MCP at `https://app.executablestories.com/api/mcp` (streamable
HTTP). The [local MCP server](/guides/agent-loops/) answers from the reports on
your disk; this one answers from every run your organisation has pushed.

## Connect

**As a person**: give your client the URL and nothing else. It signs you in
through OAuth, and the agent gets your role's access, revocable from the Team
page.

**From CI or a script**: send an API key.

```json
{
  "mcpServers": {
    "executable-stories": {
      "type": "http",
      "url": "https://app.executablestories.com/api/mcp",
      "headers": { "Authorization": "Bearer es_..." }
    }
  }
}
```

**Read-only review**: add `?tools=read` to the URL and the session can look
but not write.

## What an agent can do

- Find behaviours and runs with ESQ queries, such as
  `tag == smoke and status != passed`.
- Read one behaviour's versions, recent executions and latest failure.
- Get flaky, slow and never-run analytics.
- Record manual and eval results, comment, create releases and record release
  decisions, each scope-checked.

Every write an agent makes is tagged with its session in the audit trail, kept
apart from what a person confirmed.

The `cloud-mcp` [skill](/ai-skills/catalogue/) teaches an agent the tools and
the query language.
