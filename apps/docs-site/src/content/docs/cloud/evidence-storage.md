---
title: Evidence and storage
description: Share reports with their screenshots and videos, and keep evidence in your own bucket
---

:::note[Private beta]
Executable Stories Cloud is in private beta. Sign-up is open to invited teams, and beta teams pay nothing while we set prices with them. [Request access](https://app.executablestories.com/pricing).
:::

## Share a report

```bash
executable-stories share reports/
executable-stories share reports/ --emails pm@acme.com --expires-days 90
```

This uploads the HTML report with the screenshots and videos it links to, and
prints a link anyone you allow can open. See
[Sharing reports](/guides/sharing-reports/) for every option.

Free keeps screenshots, up to 100 MB across shares and manual-run attachments,
and three live shares. Files the plan doesn't keep are listed by name, and the
share still publishes. Team keeps videos and traces with no quota.

## Bring your own bucket (Team)

In **Settings → Evidence storage**, enter an S3-compatible endpoint, bucket,
region and access key: AWS S3, Cloudflare R2, MinIO or similar. New evidence
goes to your bucket. Anything already in the hosted bucket stays readable, and
each file remembers which store holds it, so switching never breaks a link.
The secret is encrypted at rest and never shown again.

Give the key read, write and delete on that bucket only. Deleting the
organisation deletes its files from your bucket too.

## Without Cloud

You don't need Cloud to keep reports in your own storage:
[Send your run anywhere](/guides/send-your-run-anywhere/) shows the S3, GCS
and Azure commands, and webhooks for Slack, Teams or your own endpoint.
