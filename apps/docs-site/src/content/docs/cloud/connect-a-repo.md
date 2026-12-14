---
title: Connect a repository
description: Push runs to Cloud from the CLI or the GitHub Action, with scoped API keys
---

:::note[Private beta]
Executable Stories Cloud is in private beta. Sign-up is open to invited teams, and beta teams pay nothing while we set prices with them. [Request access](https://app.executablestories.com/pricing).
:::

## Create a key

On the **Team** page, create an API key. Each key carries scopes (`read`,
`ingest`, `write:results`, `write:cases`, `write:releases`, `share`) on
every repository or on named ones.

- A **service** key belongs to the organisation and outlives the person who
  made it. Use one for CI.
- A **personal** key acts for one person, never holds more than they do, and
  stops working when they leave.

Store it as `EXECUTABLE_STORIES_API_KEY`.

## From the GitHub Action

```yaml
- uses: jagreehal/executable-stories-action@v2
  if: always()
  with:
    mode: ingest
    api-key: ${{ secrets.EXECUTABLE_STORIES_API_KEY }}
    ingest-gate: true # optional: fail when the release gate blocks this commit
```

See [GitHub Action](/guides/github-action/) for every input.

## From any CI, with the CLI

```bash
executable-stories push reports/raw-run.json
executable-stories push junit.xml              # any JUnit producer
executable-stories push playwright-report.json
executable-stories push allure-results/
```

The CLI reads the repository, branch and commit from git. Useful flags:
`--env <name>`, `--title <text>`, `--description <text|@file.md>`,
`--base <ref>` (sends the changed files, so Cloud can recommend what to run),
`--gate` (exit 5 when the release gate blocks), and `--force` (a failed upload
doesn't fail the build).

Each push prints the run's URL. A run from a filtered test command updates
only the files it ran; scenarios from other files are left as they were.

## Is this commit safe to release?

```bash
curl -sS "$EXECUTABLE_STORIES_URL/api/v1/releases/gate?repo=acme/api&sha=$SHA" \
  -H "Authorization: Bearer $EXECUTABLE_STORIES_API_KEY"
```

It returns `{ status, blocking[], warnings[] }`, each with its reason. When
no release covers the commit, the status is `no-release`: nothing was
checked, so treat it as neither a pass nor a fail.

## The HTTP API

The full API (ingest, gate, export, restore, shares) is described in
OpenAPI at `/api/v1/openapi.json` and rendered at
[app.executablestories.com/docs/api](https://app.executablestories.com/docs/api).
That page always matches the deployed server.
