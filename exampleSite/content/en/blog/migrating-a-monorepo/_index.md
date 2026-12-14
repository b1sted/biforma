---
title: "Migrating a monorepo to Kestrel"
description: "A two-part field log from a 42-package Python and Node workspace: audit and pin the baseline, then rebuild CI around the content-addressed store."
icon: "🧭"
date: 2026-11-05
lastmod: 2026-11-06
weight: 10
series: true
tags: ["architecture", "performance"]
categories: ["Engineering"]
difficulty: "Medium"
translationKey: "blog-series"
---

This series follows a real migration template used by teams moving a mixed
workspace from per-directory virtualenvs and npm installs to one Kestrel
lockfile. We keep the steps small enough to review in a single pull request and
reversible enough to stop after either part.

| Part | Topic | Outcome |
|:-----|:------|:--------|
| 1 | [Audit and pin the baseline](/blog/migrating-a-monorepo/01-audit-and-pin/) | A single lockfile that matches today's production versions |
| 2 | [CI cache and rollout](/blog/migrating-a-monorepo/02-ci-cache-and-rollout/) | Faster runners and a staged switch for the team |

Read the parts in order; each ends with a checkpoint you can verify before
continuing. The examples use Python and Node, but the same pattern applies to
any set of toolchains Kestrel can pin.
