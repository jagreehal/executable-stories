# executable-stories-action

Surface [executable-stories](https://github.com/jagreehal/executable-stories) test output in pull requests. Posts a Markdown summary as a PR comment and uploads the full HTML report as a downloadable artifact.

Works with all supported frameworks — zero configuration for the common case.

> **Looking for the user-friendly docs?** See [docs.executablestories.com/guides/github-action](https://docs.executablestories.com/guides/github-action/).

## Contents

- [Quick start](#quick-start)
- [Prerequisites](#prerequisites)
- [How it works](#how-it-works)
- [Examples by framework](#examples-by-framework)
- [Recipes](#recipes)
  - [Always post the comment, even on test failure](#always-post-the-comment-even-on-test-failure)
  - [Multiple reports per PR](#multiple-reports-per-pr)
  - [Render screenshots inline (opt-in)](#render-screenshots-inline-in-pr-comments-opt-in)
  - [Custom output paths](#custom-output-paths)
  - [Pinned formatter version](#pinned-formatter-version)
  - [Using the action's outputs](#using-the-actions-outputs)
  - [Publish run JSON for a multi-repo docs hub](#publish-run-json-for-a-multi-repo-docs-hub-mode-publish-run)
  - [Upload reports to S3 (or GCS, Azure)](#upload-reports-to-s3-or-gcs-azure)
- [Inputs](#inputs)
- [Outputs](#outputs)
- [Permissions](#permissions)
- [What you see in PRs](#what-you-see-in-prs)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)
- [Supported frameworks](#supported-frameworks)

## Quick start

```yaml
- uses: jagreehal/executable-stories-action@v2
```

The action auto-detects your test output. No inputs are required for the default flow.

## Prerequisites

The action does **not** run your tests. It surfaces the output of an `executable-stories` reporter that has already run, so set up an adapter first: [Install](https://docs.executablestories.com/getting-started/install/) covers Vitest, Jest, Playwright, Cypress, Go, Python, Ruby, Rust, Kotlin, and C#.

If your test command does not produce **either** `reports/test-results.{html,md}` **or** `.executable-stories/raw-run.json`, the action has nothing to surface and will fail with a "no reports found" error. See [Troubleshooting](#troubleshooting).

## How it works

The action checks for test output in two places, in order:

1. **Pre-generated reports** — if `reports/test-results.html` and `reports/test-results.md` exist (the default output from JS/TS framework reporters), the action uses them directly.
2. **Raw run JSON** — if `.executable-stories/raw-run.json` exists (the default output from non-JS adapters like pytest, Go, Rust, JUnit 5, xUnit), the action downloads the `executable-stories` CLI binary and generates the reports.

In both cases the action then:

- Uploads `test-results.html` as a workflow artifact
- Posts (or updates) a PR comment that leads with a verdict and a ranked list of findings
- Annotates the changed files in the diff, so findings appear next to the code
- Writes the same summary to the job summary, so a push or scheduled build is not silent
- Sets outputs you can chain to subsequent steps

## Examples by framework

All examples assume you already have an executable-stories reporter configured (see [Prerequisites](#prerequisites)).

### Vitest / Jest / Playwright

The reporter generates HTML and Markdown directly:

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: pnpm install
      - run: pnpm test

      - uses: jagreehal/executable-stories-action@v2
        if: always()  # post the comment even when tests fail
```

### Cypress

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: pnpm install
      - run: pnpm cypress run

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

### Python (pytest)

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -e ".[test]"
      - run: pytest

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

### Go

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v5
        with:
          go-version: "1.22"
      - run: go test ./...

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

### Rust

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
      - run: cargo test

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

### Ruby (Minitest)

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ruby/setup-ruby@v1
        with:
          ruby-version: "3.3"
          bundler-cache: true
      - run: bundle exec rake test

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

### JUnit 5 (Kotlin)

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "21"
      - run: ./gradlew test

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

### xUnit (C#)

```yaml
name: CI
on: [pull_request]
permissions:
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-dotnet@v4
        with:
          dotnet-version: "8.0"
      - run: dotnet test

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

## Recipes

### Always post the comment, even on test failure

Without `if: always()`, the action only runs if the previous step succeeded. For test feedback, you almost always want the comment to post even when tests fail:

```yaml
      - run: pnpm test

      - uses: jagreehal/executable-stories-action@v2
        if: always()
```

### Multiple reports per PR

You can run the action more than once per workflow — for example, separate Vitest and Playwright suites that should each get their own PR comment. Use a unique `comment-title` for each invocation; the action looks for an existing comment matching `<!-- executable-stories: ${comment-title} -->`, so distinct titles produce distinct comments that update independently:

```yaml
      - run: pnpm test:unit
      - if: always() && hashFiles('docs/evidence/vitest-tests.html') != ''
        uses: jagreehal/executable-stories-action@v2
        with:
          report-dir: docs/evidence
          output-name: vitest-tests
          artifact-name: executable-stories-vitest
          comment-title: Vitest Stories

      - run: pnpm test:e2e
      - if: always() && hashFiles('docs/evidence/playwright-tests.html') != ''
        uses: jagreehal/executable-stories-action@v2
        with:
          report-dir: docs/evidence
          output-name: playwright-tests
          artifact-name: executable-stories-playwright
          comment-title: Playwright Stories
```

The `hashFiles(...)` guards skip the action when a test suite produced no output (e.g. earlier suite errored before writing).

### Render screenshots inline in PR comments (opt-in)

By default, media referenced in your stories stays in the HTML artifact and the comment shows a `📎 alt (see HTML report)` label. A comment cannot fetch either shape your run produces:

| In the markdown | Where it comes from | Why a comment cannot show it |
| --- | --- | --- |
| `![alt](data:image/png;base64,…)` | a reporter inlining the bytes | GitHub blocks `data:` URIs in comment markdown |
| `![alt](assets/dashboard.png)` | `--asset-mode copy`, and Playwright's colocated reports | GitHub resolves relative image paths in a repository file, never in a comment |

A label is honest where a broken image icon is not, which is why that is the default. To make them render inline instead, opt in:

```yaml
permissions:
  pull-requests: write
  contents: write          # required: action commits images on a dedicated branch

jobs:
  test:
    steps:
      # ...run tests...
      - uses: jagreehal/executable-stories-action@v2
        with:
          host-images: branch
          # images-branch: executable-stories-images   # optional, this is the default
```

What this does:

- Per PR run, the action commits each screenshot and video to an orphan branch (`executable-stories-images` by default) under `pr-{number}/{run-id}/`. Both shapes above are covered, and the same file referenced twice uploads once
- The PR comment is rewritten to `https://raw.githubusercontent.com/...` URLs, so screenshots render inline
- The branch is created automatically on first use, with a small README explaining what it is. Old `pr-*/` directories are safe to delete at any time
- If the upload fails (e.g. `contents: write` not granted, or a concurrent run races on the ref), the action falls back to labels and posts a warning. The comment still renders cleanly.

Limits, each announced in a warning rather than failing the run — what fits is hosted, the rest stays in the HTML report:

| Limit | Why |
| --- | --- |
| 10 MB per file | A PR comment is not the place for a full session recording. |
| 50 files and 50 MB per run | Every asset costs one API call, and `GITHUB_TOKEN` gets roughly a thousand an hour per repo. A three-hundred-frame storyboard would otherwise spend the job's whole budget on screenshots and then fail the calls that post the comment. |
| Nothing outside the workspace | Report content is not trusted input — on a fork PR the paths in it come from a contributor's code, and hosting is a publish. `![x](../../../etc/passwd)` is dropped rather than committed to a public branch. |

**Videos become a link, never a player.** `<video>` is not in GitHub's comment HTML allowlist, so the tag renders as nothing at all — the one asset shape that fails silently. The action rewrites it to `▶️ Watch the recording` pointing at the hosted file, or to a `▶️ Video (see HTML report)` label when it is not hosted. A real inline player needs the media uploaded through `user-attachments`, which only `gh pr comment --attach` can do — not the API this action posts through.

> **Concurrency note.** The action commits using the GitHub Git Data API with the branch's current tip as the parent. When two PR runs push to the same `images-branch` at once, the loser re-reads the tip and retries (up to 3 attempts). The PR comment is only written if the run tested the PR's current head, checked immediately before the write. GitHub has no conditional comment write, so one API round trip remains in which an older run can still land last. To rule that out, serialize the workflow per PR with `concurrency: { group: ${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: false }`.

### Custom output paths

If your reporter is configured with custom `outputDir` or `outputName`:

```yaml
      - uses: jagreehal/executable-stories-action@v2
        with:
          report-dir: docs/stories
          output-name: user-stories
```

### Pinned formatter version

Pin the `executable-stories` CLI version that the action downloads (only relevant for the raw-JSON path used by non-JS adapters):

```yaml
      - uses: jagreehal/executable-stories-action@v2
        with:
          formatter-version: "0.7.3"
```

### Using the action's outputs

```yaml
      - id: stories
        uses: jagreehal/executable-stories-action@v2

      - name: Echo report paths
        run: |
          echo "html: ${{ steps.stories.outputs.html-report-path }}"
          echo "md:   ${{ steps.stories.outputs.markdown-report-path }}"
          echo "comment id: ${{ steps.stories.outputs.comment-id }}"

      - name: Reply to the comment with a chained note
        if: github.event_name == 'pull_request' && steps.stories.outputs.comment-id != ''
        uses: actions/github-script@v7
        with:
          script: |
            await github.rest.issues.createComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: context.issue.number,
              body: `Stories comment id: ${{ steps.stories.outputs.comment-id }}`,
            });
```

### Gate a release against a dev baseline (`mode: gate-release`)

Fail the build if a release candidate regresses, drops, or (optionally) adds scenarios versus a known-good dev run. The comparison report is uploaded as an artifact and the `gate-failed` output is set.

```yaml
- uses: jagreehal/executable-stories-action@v2
  with:
    mode: gate-release
    raw-run: .executable-stories/rc-run.json        # the release candidate
    gate-dev-run: .executable-stories/dev-run.json  # the baseline
    # gate-fail-on-new: true                          # also fail on unexpected new scenarios
    # gate-release-policy: .es/release-policy.json    # allow specific exceptions
```

By default regressions and removals fail the gate; new scenarios do not (`gate-fail-on-new: false`).

### Record a deployment (`mode: deploy`)

Append a deployment to an environment ledger so later runs (and `gate-release`) can reason about what's where.

```yaml
- uses: jagreehal/executable-stories-action@v2
  with:
    mode: deploy
    deploy-env: production
    deploy-tag: ${{ github.ref_name }}
    # deploy-ledger: .executable-stories/deployments.json   # default
```

Persist the ledger (artifact, cache, or committed file) if later jobs should compare environments. The written path is exposed as `deploy-ledger-path`.

### Publish run JSON for a multi-repo docs hub (`mode: publish-run`)

To collate stories from many repositories into one docs site, each repo publishes its run JSON to an orphan branch with a stable path. A hub repo then fetches each file by URL at build time — no cross-repo artifact APIs, no artifact expiry, no extra tokens for public repos.

In each product repo, after tests:

```yaml
permissions:
  contents: write   # commit to the runs branch

steps:
  - uses: actions/checkout@v4
  - run: npm test   # writes the run JSON
  - uses: jagreehal/executable-stories-action@v2
    with:
      mode: publish-run
      raw-run: reports/raw-run.json
```

Every run commits the JSON to the `executable-stories-runs` branch (created automatically), making it available at:

```
https://raw.githubusercontent.com/<owner>/<repo>/executable-stories-runs/raw-run.json
```

Unchanged runs are skipped — no empty commits on scheduled builds. Before any
API write, the action rejects JSON that is not structurally safe for the raw to
canonical transform. A late older job cannot overwrite a run with a newer
`finishedAtMs`; the ordering guard also fetches large blobs whose content is not
inlined by GitHub's Contents API. If one repo has several suites, publish each
under its own `runs-path`.

In the hub repo, fetch the files and build the site:

```yaml
steps:
  - uses: actions/checkout@v4
  - name: Fetch run JSON from each repo
    run: |
      mkdir -p reports
      curl -fsSL -o reports/web.json https://raw.githubusercontent.com/acme/web/executable-stories-runs/raw-run.json
      curl -fsSL -o reports/api.json https://raw.githubusercontent.com/acme/api/executable-stories-runs/raw-run.json
  - run: pnpm install && pnpm build   # the site build reads reports/*.json
```

> **Concurrency note.** Like `host-images: branch`, publishing uses the Git Data API with the branch tip as parent, so two simultaneous runs publishing to the same branch race at `updateRef`. The loser automatically retries on the new tip (up to 3 attempts), which resolves the common overlap. If your repo runs many parallel publishers, serialize the workflow with [`concurrency`](https://docs.github.com/en/actions/using-jobs/using-concurrency) or use per-suite `runs-path` values.

### Upload reports to S3 (or GCS, Azure)

The action writes reports to `report-dir`, so any later step can copy them. Use the cloud's own login action and the CLI already installed on GitHub's runners. No extra package or long-lived key is needed: OIDC gives the job short-lived credentials.

```yaml
permissions:
  id-token: write        # OIDC login to AWS
  contents: read
  pull-requests: write   # the PR comment

steps:
  - uses: actions/checkout@v4
  - run: npm test
  - uses: jagreehal/executable-stories-action@v2
    if: always()
  - uses: aws-actions/configure-aws-credentials@v6
    if: always()
    with:
      role-to-assume: arn:aws:iam::123456789012:role/test-reports
      aws-region: eu-west-2
  - run: aws s3 sync reports/ "s3://my-test-reports/${{ github.run_id }}/"
    if: always()
```

`if: always()` uploads failing runs too, which are the ones you want to read. For Google Cloud, swap in `google-github-actions/auth@v3` and `gcloud storage rsync --recursive reports/ gs://…`. For Azure, use `azure/login@v3` and `az storage blob upload-batch --auth-mode login --account-name <account> -s reports -d <container> --destination-path "$GITHUB_RUN_ID"`. To post a Slack message that links to the uploaded copy, see [Send your run anywhere](https://docs.executablestories.com/guides/send-your-run-anywhere/).

## Inputs

| Input | Default | Description |
|---|---|---|
| `mode` | `report` | `report`, `review`, `gate-release`, `deploy`, `publish-run`, or `ingest` |
| `report-dir` | `reports` | Directory containing or receiving generated reports |
| `output-name` | `test-results` | Base filename for reports (without extension) |
| `raw-run` | `.executable-stories/raw-run.json` | Path to raw run JSON |
| `formatter-version` | `latest` | Version of `executable-stories` binary (`latest` or semver, e.g. `0.7.12`) |
| `artifact-name` | `executable-stories-report` | Name for the uploaded GitHub artifact. Carries the HTML report and its `assets/` directory, so referenced screenshots and videos open. |
| `comment-title` | `Executable Stories` | Header text for the PR comment; also used as the marker that lets the action find and update its own comment on subsequent runs |
| `host-images` | `false` | Set to `branch` to commit screenshots and videos to an orphan branch, so screenshots render inline in the PR comment and videos become a link. Requires `contents: write`. See [Render screenshots inline](#render-screenshots-inline-in-pr-comments-opt-in). |
| `images-branch` | `executable-stories-images` | Branch used when `host-images: branch`. Holds screenshots and videos. Created as orphan on first use. |
| `run-json` | — | (review) Path to the run JSON to correlate against the PR diff. Defaults to `raw-run` |
| `base-ref` | — | (review) Base ref to diff against. Defaults to the PR base branch |
| `changed-files` | — | (review) Optional precomputed changed-files file. If unset, computed from git |
| `fail-on` | — | (review) Opt-in gate: `uncovered` or `weak` — fail when changed code lacks evidence |
| `min-evidence` | — | (review) Opt-in gate: `weak`, `moderate`, or `strong` — fail when claims are below this strength |
| `baseline-run` | — | (review) Base branch run JSON. Scenarios removed, newly skipped, or making fewer steps or assertions than on it become `weakened` findings |
| `formatter-binary` | — | Path to a prebuilt `executable-stories` binary instead of downloading from Releases |
| `gate-dev-run` | — | (gate-release) Path to the dev test run used as the baseline |
| `gate-fail-on-regression` | `true` | (gate-release) Fail if scenarios regressed from dev to the RC |
| `gate-fail-on-removal` | `true` | (gate-release) Fail if scenarios present in dev are missing from the RC |
| `gate-fail-on-new` | `false` | (gate-release) Fail if the RC adds scenarios not in dev |
| `gate-release-policy` | — | (gate-release) Path to a release-policy JSON with allowed exceptions |
| `deploy-env` | — | (deploy) Environment name to record the deployment against (e.g. `staging`) |
| `deploy-tag` | — | (deploy) Git tag for this deployment (e.g. `v1.2.3`) |
| `deploy-ledger` | `.executable-stories/deployments.json` | (deploy) Path to the deployment ledger JSON |
| `runs-branch` | `executable-stories-runs` | (publish-run) Branch the run JSON is committed to. Created as orphan on first use |
| `runs-path` | `raw-run.json` | (publish-run) Path of the published file within `runs-branch` |
| `api-key` | — | (ingest) Cloud ingest API key (`es_…`). Store as a secret |
| `ingest-url` | `https://app.executablestories.com` | (ingest) Cloud instance to push runs to |
| `ingest-gate` | `false` | (ingest) Fail the step when the cloud's release gate blocks this commit. On a pull request the blocking reasons are posted as the PR comment, and annotated on the Checks tab, before the step fails. With the gate off, the comment still headlines the run's own outcome. A commit with no release recorded reports *"the release gate was not evaluated"* — never a clear verdict, because nothing was checked |
| `cloud-links` | `false` | Link the run in Executable Stories Cloud from the PR comment. Off until the cloud is generally available; the comment links the workflow run instead. Nothing else about `ingest` depends on it |

## Outputs

| Output | Description |
|---|---|
| `html-report-path` | Path to the generated HTML report file |
| `markdown-report-path` | Path to the generated Markdown report file |
| `comment-id` | Numeric ID of the PR comment that was created or updated. Empty string when the action runs outside a `pull_request` event. |
| `gate-failed` | (gate-release, review) `true`/`false` — whether the gate failed |
| `deploy-ledger-path` | (deploy) Path to the deployment ledger written in deploy mode |
| `published-run-url` | (publish-run) Stable `raw.githubusercontent.com` URL of the published run JSON |
| `ingest-run-id` | (ingest) Id of the run stored by the cloud ingest endpoint. Set whenever the run was accepted, including when `ingest-gate` then blocks the commit |

## Permissions

The minimum required permissions:

```yaml
permissions:
  pull-requests: write   # post and update PR comments
```

`mode: publish-run` and `host-images: branch` both commit to a branch, so they need `contents: write`:

```yaml
permissions:
  pull-requests: write
  contents: write
```

A permission belongs to the whole job, not just the action's step. Your test step runs the pull request's code and every dependency's install script, and with `contents: write` on the job a compromised package can push to your branches. To keep write access away from that code, run the tests in one job and the action in another:

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v6
      # ...install and run tests...
      - uses: actions/upload-artifact@v7
        with:
          name: stories
          path: reports/

  report:
    needs: test
    if: always()
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
      contents: write # only if you use host-images: branch
    steps:
      - uses: actions/download-artifact@v7
        with:
          name: stories
          path: reports/
      - uses: jagreehal/executable-stories-action@v2
        with:
          host-images: branch
```

The `report` job runs no code from the pull request: it reads the files the tests wrote. Upload every folder the report points at, e.g. Playwright's `test-results/` when screenshots live there. `mode: review` also reads the diff, so add an `actions/checkout` with `fetch-depth: 0` to that job; it still runs nothing from the PR.

For PRs from forks, GitHub restricts the default `GITHUB_TOKEN` to read-only — see [FAQ](#faq) for workarounds.

## What you see in PRs

The comment answers "can I merge this?" before you expand anything:

```
## Executable Stories

**Merge risk: 🔴 High** · 1 scenario failed, 2 changed files ship with no evidence

❌ 1 failed · 🔴 2 uncovered · 🟠 1 weak · 🟢 4 covered · ✅ 11/12 scenarios passed

### Findings (4)

▸ ❌ Unproven claim: Checkout blocks a suspended user — src/cart/checkout.e2e.test.ts:12
▸ 🔴 Changed with no evidence — src/cart/discount.ts
▸ 🟡 Weak evidence only — src/cart/totals.ts

▸ 🤖 Prompt for AI agents
▸ 📖 Full report
```

Each invocation produces:

- **A verdict line.** `Merge risk` is graded on the worst finding, not the count: one red
  scenario outranks ten weakly evidenced files, because a red scenario is a claim the change
  does not honour. Grades are High / Moderate / Low / Clear.
- **A counts strip** — failed, unasserted, uncovered, weak, covered, and how many scenarios
  passed. Zeroes are omitted.
- **Ranked findings**, worst first, each collapsible and each carrying **How this was verified**
  so a reader can check the claim rather than take it. Four kinds:

  | Finding | Severity | What it means |
  | --- | --- | --- |
  | `failed` | Blocker | A scenario states a claim about the change and does not pass. |
  | `unasserted` | Major | A scenario passed without asserting anything, so it cannot fail and proves nothing. Worse than a missing test, because it reads as proof. |
  | `uncovered` | Major | A changed source file has no claim behind it at all. |
  | `skipped` | Minor | A scenario did not run, so its claim is unproven. Deliberately the mildest kind — otherwise every `it.skip` blocks a merge. |
  | `weak` | Minor | A changed file's only claims are weakly evidenced. |
  | `policy` | Blocker or Minor | An organisation release policy this commit does not satisfy. Decided by Executable Stories Cloud rather than by this run, so it is the one kind with no file to anchor to. |

  `uncovered`, `weak` and `skipped` need `mode: review`, which correlates the run to the PR
  diff. `policy` comes from `mode: ingest` with `ingest-gate: true`. Everything else works in
  the default `report` mode.
- **A "Prompt for AI agents" block** you can paste straight into a coding agent. It opens by
  naming its own contents as untrusted data, because scenario titles and error messages are
  attacker-influenced in any repo that takes contributions.
- **Inline annotations** on the changed files — blockers as errors, majors as warnings, minors
  as notices — so findings show up in the Files changed tab.
- **A job summary** carrying the same content, so runs with no PR still report.
- The full Markdown story output, collapsed, and a link to the HTML artifact. The artifact
  carries the report's `assets/` directory alongside the HTML, so the screenshots and videos
  a `📎` label points at actually open.
- (Optional, with `host-images: branch`) Screenshots rendered inline in the comment, and
  videos as a link. See [Render screenshots inline](#render-screenshots-inline-in-pr-comments-opt-in).

`mode: review` also writes `reports/<output-name>.review.json` — the machine contract behind
all of the above (ranked findings, evidence bands, per-claim strength). Read that rather than
scraping the comment if you are building on top of it.

On subsequent pushes to the same PR, the comment is **updated in place** rather than duplicated,
and an unchanged body is skipped entirely rather than re-posted.

Each invocation is independent. A workflow may use this action more than once (see
[Multiple reports per PR](#multiple-reports-per-pr)), and every file the action passes
between its own steps is cleared at the start of each invocation — so a second suite can
never render the first suite's screenshots, verdict, or comment body. Both suites
conventionally reference `assets/…`, so without that the swap would be silent. Comments are matched by an HTML marker (`<!-- executable-stories: ${comment-title} -->`), so the same `comment-title` always updates the same comment, while different titles produce different comments (see [Multiple reports per PR](#multiple-reports-per-pr)).

## Troubleshooting

### "No reports found"

The action's first step says it could not find pre-generated reports or a raw run JSON. Causes:

- Your test command finished but did not write anything to `reports/test-results.{html,md}` or `.executable-stories/raw-run.json`. Check the reporter is wired up — see [Prerequisites](#prerequisites) for the per-framework setup guide.
- You configured a custom output path. Match it with `report-dir` / `output-name` (or `raw-run` for the JSON path).
- The previous step (your test runner) errored before writing output, and you did not use `if: always()` on the action step.

### The PR comment never appears

- Confirm the workflow has `permissions: pull-requests: write`.
- Confirm the action ran on a `pull_request` event (not a `push` to a branch — the action only comments on PRs).
- For PRs from forks, the default `GITHUB_TOKEN` is read-only by design; the action will silently skip the comment step. See [FAQ](#faq).

### Screenshots show as 📎 labels, not images

This is the default, and it applies to both an inlined `data:` URI and a relative `assets/…` path — a comment can fetch neither, so a label is shown instead of a broken image. Opt in to [host-images: branch](#render-screenshots-inline-in-pr-comments-opt-in) to render them inline. The media is in the HTML artifact either way.

A video is labelled `▶️ Video (see HTML report)` rather than shown, even with hosting on: see [Render screenshots inline](#render-screenshots-inline-in-pr-comments-opt-in).

### `host-images: branch` warned and fell back to labels

Four known causes. The first two fail the whole step; the last two skip one file and say which:

1. **Missing `contents: write` permission.** Add it to the workflow permissions block.
2. **Concurrent run race.** More than three simultaneous workflows pushed to the same `images-branch` and this run lost every retry. Serialize PR runs (e.g. `concurrency: group: ${{ github.ref }}`), or use a per-workflow `images-branch`.
3. **`Skipping '…' — N MB exceeds the 10 MB hosting limit.`** The file stays in the HTML report.
4. **`Refusing to host '…' — it resolves outside the workspace.`** A reference escaped the checkout. This is deliberate: report content is not trusted input, and hosting publishes bytes to a branch.

### `Schema validation failed` from the formatter binary

Your raw-run JSON was produced by an older adapter than the formatter expects. Either upgrade your adapter, or pin `formatter-version` to a compatible version.

### Comment is showing partial markdown / "Report truncated"

GitHub caps comments at ~65 KB, and refuses a comment over it outright. The verdict is written
first and always survives. Findings get a fixed budget and are rendered worst-first, so what
you see is what to read first; the heading says how many were shown out of how many
(`Findings (200, showing the 47 most severe)`) and a line names the rest. The full report gets
whatever budget is left, is cut at a newline, and any block the cut lands inside is closed so
the footer still renders.

The complete set is always in `<output-name>.review.json` and the HTML artifact. If you see
this routinely, consider splitting suites with
[Multiple reports per PR](#multiple-reports-per-pr).

## FAQ

**Does this work on private repositories?**
Yes. No external services are involved — the action runs entirely inside GitHub Actions and uses only the repo's own `GITHUB_TOKEN`.

**Does this work for PRs from forks?**
The default `GITHUB_TOKEN` for fork PRs is read-only, so neither the comment nor the orphan-branch commit can be written. Common workarounds: run the comment step under `pull_request_target` (be aware of the [security implications](https://securitylab.github.com/research/github-actions-preventing-pwn-requests/)), or use a workflow that gates on `github.event.pull_request.head.repo.full_name == github.repository`.

**Does this run my tests?**
No. The action surfaces the output of a reporter that has already run. See [Prerequisites](#prerequisites).

**Can I customize the comment template?**
Not currently. The header is configurable via `comment-title`; the body is the markdown produced by the formatter. If you need richer customization, you can read the markdown via the `markdown-report-path` output and post your own comment with `actions/github-script`.

**What permissions does `GITHUB_TOKEN` need?**
At minimum `pull-requests: write`. Add `contents: write` only if using `host-images: branch`. The action does not require any classic-PAT or app-token configuration.

**Will the orphan `images-branch` grow without bound?**
Yes — there is no automatic cleanup yet. Old `pr-*/` directories are safe to delete manually at any time (they are referenced by historical PR comments, but the comments degrade gracefully to broken-image icons). A cleanup recipe / retention input may land in a future release.

**Where do I report bugs or request features?**
[github.com/jagreehal/executable-stories-action/issues](https://github.com/jagreehal/executable-stories-action/issues)

## Supported frameworks

| Framework | Output type | Action config needed |
|---|---|---|
| Vitest | HTML + Markdown (via StoryReporter) | None |
| Jest | HTML + Markdown (via reporter) | None |
| Playwright | HTML + Markdown (via reporter) | None |
| Cypress | HTML + Markdown (via reporter) | None |
| pytest | Raw JSON | None |
| Go | Raw JSON | None |
| Rust | Raw JSON | None |
| Ruby (Minitest) | Raw JSON | None |
| JUnit 5 (Kotlin) | Raw JSON | None |
| xUnit (C#) | Raw JSON | None |

## License

[MIT](LICENSE)
