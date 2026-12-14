---
title: Send your run anywhere
description: Post results to Slack, Teams or your own webhook, and keep reports in any storage, with the CLI you already run
---

A run ends as files: `reports/raw-run.json` and whatever you format from it. You
don't need a plugin to get them somewhere else. `executable-stories format` can
post a summary when it finishes, and anything that copies files can store the
rest.

## Slack and Microsoft Teams

Add a webhook flag to the `format` call you already have:

```bash
executable-stories format reports/raw-run.json --format html --output-dir reports \
  --slack-webhook "$SLACK_WEBHOOK_URL" \
  --notify on-failure \
  --report-url "https://reports.example.com/${GITHUB_RUN_ID}/"
```

- `--slack-webhook` and `--teams-webhook` take an incoming-webhook URL. Without
  the flag, the CLI reads `SLACK_WEBHOOK_URL` and `TEAMS_WEBHOOK_URL`.
- `--notify` is `on-failure` (the default), `always` or `never`.
- `--report-url` adds a button that opens the report. Point it at wherever the
  next section puts the files.
- `--max-failed-tests` caps how many failures the message lists (default 5).

## Your own endpoint

`--webhook-url` posts a versioned JSON envelope to any URL. Repeat it to post to
several:

```bash
executable-stories format reports/raw-run.json --format story-report-json --output-dir reports \
  --webhook-url https://hooks.example.com/test-runs \
  --webhook-header "Authorization: Bearer $HOOK_TOKEN" \
  --webhook-hmac-secret "$HOOK_SECRET" \
  --webhook-hmac-timestamp \
  --report-url "https://reports.example.com/${GITHUB_RUN_ID}/" \
  --notify always
```

The body:

```json
{
  "schemaVersion": 1,
  "event": "test_run_finished",
  "summary": {
    "total": 42,
    "passed": 40,
    "failed": 2,
    "skipped": 0,
    "durationMs": 18234,
    "failedTests": [
      { "testId": "…", "name": "Refund over the limit", "error": "…" }
    ],
    "ci": {
      "provider": "github",
      "displayName": "GitHub Actions",
      "url": "…",
      "branch": "main",
      "commitSha": "…"
    },
    "reportUrl": "https://reports.example.com/1234/"
  }
}
```

With `--webhook-hmac-secret`, the `X-Signature` header (rename it with
`--webhook-hmac-header`) carries `sha256=<hex>`, the HMAC-SHA256 of the raw
body. With `--webhook-hmac-timestamp`, the signed input is
`<timestamp>.<body>` and the timestamp goes in `X-Timestamp`. Check the
signature with a constant-time compare, and reject old timestamps to stop
replays.

The summary carries counts and the first failures. When your endpoint needs every scenario,
have it fetch `index.story-report.json` from the report URL. That file is the
[agent artifact contract](/guides/agent-artifact-contract/), and its shape is
versioned.

All `--webhook-url` entries share one method, header set and secret. A refused
post logs a warning and leaves the exit code alone. `format` exits 0 when tests
fail, so gate the build on the test command or `executable-stories check`.

## Storage: S3, GCS, Azure, anywhere

Copy the output directory with the tool your cloud already gives CI. Use a
prefix per run so links stay stable:

```bash
# Amazon S3, or any S3-compatible store (R2, MinIO) with --endpoint-url
aws s3 sync reports/ "s3://my-test-reports/$GITHUB_RUN_ID/"

# Google Cloud Storage
gcloud storage rsync --recursive reports/ "gs://my-test-reports/$GITHUB_RUN_ID/"

# Azure Blob Storage
az storage blob upload-batch --auth-mode login --account-name mytestreports \
  -s reports -d test-reports --destination-path "$GITHUB_RUN_ID"
```

Upload first, then run `format` with `--report-url` pointing at the uploaded
copy, so the Slack button opens a page that exists. Use
`--asset-mode copy` for HTML you host, so screenshots and videos travel with
the page (see [Sharing reports](/guides/sharing-reports/)).

In GitHub Actions, log in with OIDC instead of storing keys: see
[Upload reports to S3](/guides/github-action/#upload-reports-to-s3-or-gcs-azure).

## Writing your own connector

For a destination with no flag (a database, a dashboard, a chat tool),
read the artifacts rather than hooking into the test run. The run JSON and the
StoryReport are the stable contract, and a script that reads them keeps working
when you change test framework:

```ts
import { readFile } from 'node:fs/promises';

const report = JSON.parse(
  await readFile('reports/index.story-report.json', 'utf8'),
);
// post report.summary, or each failing scenario, wherever you like
```

`executable-stories list reports/by-file --list-format json` gives the same
scenarios as one flat list when that's easier to loop over.
