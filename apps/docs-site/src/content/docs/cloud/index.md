---
title: What Cloud adds
description: The hosted layer on top of the open-source libraries, and where the line between them sits
---

:::note[Private beta]
Executable Stories Cloud is in private beta. Sign-up is open to invited teams, and beta teams pay nothing while we set prices with them. [Request access](https://app.executablestories.com/pricing).
:::

Everything that works from one run on one machine is open source and stays
free: the adapters, the reports, the CLI, the GitHub Action, the local MCP
server. Cloud is for what needs memory across runs, more than one person, or
someone accountable for a decision.

| Open source                                                             | Cloud                                                |
| ----------------------------------------------------------------------- | ---------------------------------------------------- |
| A report for this run                                                   | Every run, with history, trends and flaky tracking   |
| One repository at a time                                                | Every repository and team in one catalogue           |
| `gate-release` against a baseline file                                  | Releases with a recorded decision and an audit trail |
| Stories from code                                                       | Code stories and manual test cases side by side      |
| MCP over local reports                                                  | MCP over the whole history, with per-person access   |
| Reports on disk, or [your own storage](/guides/send-your-run-anywhere/) | Hosted evidence, or your own S3-compatible bucket    |

Your tests don't change. Cloud reads the same run JSON the reporters already
write, plus JUnit XML, Playwright JSON and Allure results from tools that
aren't executable-stories at all.

## Plans

**Free**: the latest run on every branch, one repository, screenshots up to
100 MB, three published shares, unlimited viewers. Cleared after 30 days with
no sign-in or push.

**Team**: every run (90 days to a year), videos and traces, compare and
analytics, notifications on new failures, unlimited repositories, your own
bucket. Billed per contributor; people who only read are free on every plan.

**Enterprise**: SSO, SCIM, per-agent API keys and an audit trail that keeps
agent claims apart from human confirmations.

## Next

- [Connect a repository](/cloud/connect-a-repo/)
- [Agents over MCP](/cloud/mcp/)
- [Evidence and storage](/cloud/evidence-storage/)
- [Move in from TestRail or a spreadsheet](/cloud/migrate/)
