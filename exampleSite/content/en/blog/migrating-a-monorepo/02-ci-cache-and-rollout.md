---
title: "Part 2: CI cache and rollout"
description: "Key the CI cache by the lockfile hash, verify offline on runners, and roll out Kestrel to the team in two steps."
date: 2026-11-05
lastmod: 2026-11-06
weight: 20
tags: ["performance", "release"]
categories: ["Engineering"]
difficulty: "Medium"
translationKey: "blog-series-02"
---

With a reviewed lockfile from [Part 1](/blog/migrating-a-monorepo/01-audit-and-pin/),
the remaining work is operational: make CI fast and predictable, then switch
developer environments without a big-bang cutover.

## Cache the content-addressed store

Because every object is named by its digest, the CI cache key only needs the
lockfile hash plus a cache schema version. There is no per-run invalidation
logic and no upload of mutable environment tarballs.

```yaml
# .github/workflows/ci.yml (excerpt)
- name: Restore Kestrel store
  uses: actions/cache@v4
  with:
    path: ~/.local/share/kestrel/store
    key: kestrel-${{ runner.os }}-${{ hashFiles('kestrel.lock') }}
    restore-keys: |
      kestrel-${{ runner.os }}-

- name: Install environment
  run: |
    kestrel verify --lockfile kestrel.lock
    kestrel install --offline

- name: Test
  run: kestrel run -- pytest -q
```

On a cache hit the install step links existing objects and finishes in under a
second. On a miss it downloads only digests missing from the restored store.

> [!NOTE]
> Keep `kestrel verify --lockfile kestrel.lock` before `install --offline` in CI.
> The verify step checks restored objects against the lockfile and fails fast if
> a cache archive was truncated or modified.

## Measure before switching everything

We ran the migration in a branch on the three largest services for one week.
The numbers below are from a 42-package workspace on 4-core Linux runners:

| Metric | Before | After |
|:-------|:-------|:------|
| Cold install (no cache) | 3m 12s | 1m 34s |
| Warm CI install | 48s | 9s |
| Cache archive size | 1.8 GB | 620 MB |
| Lockfile review diff (typical) | n/a | ~40 lines |

The cache is smaller because the store contains only content-addressed objects
and omits per-project copies of the same package versions.

## Roll out in two steps

**Step 1 — make Kestrel optional.** Add `kestrel install` to onboarding docs
and keep the old `make dev` target while it delegates to `kestrel run`. The
existing command still works, so nobody is blocked on day one.

**Step 2 — make it the default.** Once CI uses the Kestrel store and the
checkpoint tests pass for a week, switch `make dev` to `kestrel run` and remove
the per-service virtualenv bootstrap. Keep the migration inventory for one
release cycle in case a rollback is needed.

> [!TIP]
> Run `kestrel store gc --dry-run` on a developer machine after the rollout to
> see how much old cache can be reclaimed. The collector only removes objects
> unreachable from registered lockfiles, so active projects are safe.

The two parts together replace several per-language install paths with one
manifest, one lockfile, and one verified store. Start from the
[installation guide](/docs/getting-started/install/) if you want to reproduce
the setup on a fresh machine.
