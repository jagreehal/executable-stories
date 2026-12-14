---
title: Move in from TestRail or a spreadsheet
description: Import manual test cases and run history, and take everything out again
---

:::note[Private beta]
Executable Stories Cloud is in private beta. Sign-up is open to invited teams, and beta teams pay nothing while we set prices with them. [Request access](https://app.executablestories.com/pricing).
:::

Imported cases become **manual behaviours** in the same catalogue as the
stories from your code, with the same tags, priorities and manual runner.
Every import matches on section and title, so you can run it again without
creating duplicates.

## TestRail

Open **Import**, then enter the TestRail URL, email, API key and project.
Sections become section paths, cases become manual behaviours, and run history
comes across as executions. The raw case is kept on each behaviour. Run it
again after your cutover date to pick up anything added since.

## Any other tool: CSV

Export from Xray, Qase, Zephyr, Testmo, qTest or a spreadsheet, and upload it
on **Import**. The preview shows the cases it will create, the columns it
mapped and the columns it ignored, **before anything is written**. Check the
ignored columns: their data stays out of Cloud.

Headers are matched by common names (`title`, `section`, `steps`,
`expected`, `priority` and their usual variants). Rows with an empty title
continue the case above, which handles one-row-per-step exports.

## Taking it out

`GET /api/v1/export` returns every row your organisation owns as JSON, or
one table at a time as CSV or Markdown. `POST /api/v1/restore` reads an
export back into an empty organisation. We test the second against the first,
so you can check that leaving works before you commit to staying.

The `cloud-migrate` [skill](/ai-skills/catalogue/) walks an agent through
preparing a CSV.
