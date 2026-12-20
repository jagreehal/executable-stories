---
name: verify
description: Prove a change to this monorepo works by building the package, running a real example suite through it, and looking at the report it produces. Use before committing a change to a package's code.
---

# Verify

The product is what a test run produces: the raw run, the CLI's output and the HTML report.
Drive that. `pnpm quality` is the separate gate for lint, types and tests.

Run from the repo root, after `pnpm install`.

## Launch

Example apps read each package's `dist/`, so build what you changed, what it depends on and
the CLI:

```bash
pnpm turbo run build --filter=<changed package>... --filter=executable-stories-formatters...
```

## Drive

Run one story file that exercises the change. Give an uncovered behaviour a scenario first.

```bash
(cd apps/vitest-example && npx vitest run src/calculator.story.test.ts)
out=$(mktemp -d)
node packages/executable-stories-formatters/dist/cli.js format apps/vitest-example/reports/raw-run.json \
  --format html --output-dir "$out" --output-name report
echo "$out/report.html"
```

Pick the app by what changed. Each example app writes its own `reports/raw-run.json`; format that
one:

| Changed                                                | Drive                                           |
| ------------------------------------------------------ | ----------------------------------------------- |
| Formatters, core, the React report, the Vitest adapter | `apps/vitest-example`, as above                 |
| Jest, Playwright or Cypress adapter                    | `apps/<name>-example`, one story file           |
| Go, Rust, pytest, JUnit 5, xUnit, Ruby adapter         | `./scripts/verify-<name>.sh`                    |
| Showcase                                               | `apps/showcase`, with the steps in its README   |
| Another CLI command                                    | That command on the raw run, reading its output |

## Look

For anything the HTML report shows, open `report.html` in a browser. Find the thing you
changed, use it (expand, filter, switch theme), check the console for errors, and take a
screenshot. The change is verified once you have seen it there.

## Report

Name the command you ran, what you saw, and the screenshot's path. Say `not verified`, with
the reason, when a toolchain is missing or the change has no scenario. Close the browser and
check `git status` shows only your own changes.
