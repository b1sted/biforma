---
title: "Part 1: Audit and pin the baseline"
description: "Inventory existing lockfiles, generate one kestrel.toml, and freeze today's resolved versions before changing anything else."
date: 2026-11-03
lastmod: 2026-11-03
weight: 10
tags: ["architecture", "performance"]
categories: ["Engineering"]
difficulty: "Medium"
translationKey: "blog-series-01"
---

The riskiest moment in any package manager migration is the first install: a
fresh resolver may pick newer versions than production runs today. We avoid
that by importing the exact versions currently resolved by each workspace and
freezing them as the initial Kestrel lockfile.

## Inventory the workspace

Start by listing every manifest and lockfile outside build caches. For a
workspace with `services/api`, `services/worker`, and `web/`, the audit script
collects Python requirement pins and Node `package-lock.json` versions into one
inventory file:

```bash
find . -maxdepth 3 \( -name requirements.txt -o -name package-lock.json \) \
  -not -path '*/node_modules/*' -not -path '*/.venv/*'
```

The output is intentionally boring: one file per service, no version ranges
expanded yet. Commit this inventory in a temporary `migration/` directory so
reviewers can compare the before and after states.

## Create one manifest

Kestrel supports toolchains and dependencies per group. Declare shared
toolchains at the workspace root and pin Python and Node packages in separate
groups so the resolver keeps both ecosystems in one plan:

```toml
# kestrel.toml
[project]
name = "acme-workspace"
channel = "stable"

[toolchains.python]
version = "3.12.7"

[toolchains.node]
version = "22.11.0"

[dependencies]
fastapi = "=0.115.6"
uvicorn = "=0.34.0"

[dependencies.node]
next = "=15.1.3"
react = "=19.0.0"
```

Exact `=` pins are temporary for the baseline. Once the first lockfile is
verified, ranges can be widened in a separate change with a clear diff.

## Freeze the baseline

Run the resolver with `--lockfile-only` first. This produces `kestrel.lock`
without downloading artifacts, so the diff can be reviewed quickly:

```bash
kestrel install --lockfile-only
kestrel verify --lockfile-only
git diff --stat
```

Check three things before moving on:

1. **No unexpected upgrades** — compare the pinned versions with the inventory.
2. **One snapshot** — every package resolves from the same `index-snapshot`.
3. **Complete edges** — packages imported by both services are listed once with
   both dependents recorded.

> [!WARNING]
> Do not widen version ranges in the same pull request as the migration. If a
> review comment asks for a newer library, merge that change after the baseline
> is green so any regression is easy to attribute.

## Checkpoint

At the end of part 1 the repository has a working `kestrel install`, a reviewed
`kestrel.lock`, and unchanged application code. Run a full install locally and
start one service through `kestrel run` to confirm the environment behaves like
the old virtualenv.

Continue with [Part 2](/blog/migrating-a-monorepo/02-ci-cache-and-rollout/) to
cache the store in CI and move the team over in stages.
