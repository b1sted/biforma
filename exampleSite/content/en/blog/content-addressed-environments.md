---
title: "Content-addressed environments without a daemon"
description: "How Kestrel reuses one local store across projects while keeping every environment isolated and garbage-collected."
date: 2026-11-20
lastmod: 2026-11-24
weight: 10
tags: ["performance", "architecture"]
categories: ["Engineering"]
difficulty: "Medium"
translationKey: "blog-environments"
---

Most package managers either copy files into every project or run a background
service that tracks which environments use which versions. Kestrel does
neither: objects in the store are immutable and named by SHA-256, while an
environment is just a directory of links plus a manifest of the plan that
created it.

## Store layout

The default store lives at `~/.local/share/kestrel/store`. Objects are sharded
by the first two hex characters of their digest:

```text
~/.local/share/kestrel/store/
├── objects/
│   ├── 43/76e8b995ff6df3…      # kestrel-v2.4.1-linux-x86_64
│   └── 7e/1c9b4a08d3e1c2…      # httpx-0.28.1
└── tmp/                        # downloads awaiting verification
```

Downloads land in `tmp/` and are moved into `objects/` only after the digest
matches `kestrel.lock`. Because the final path contains the digest, a completed
object never changes; there is no lock file inside the store and no database to
repair after a crash.

## Environments are cheap

`kestrel install` creates `./kestrel-env` by linking the selected objects into
the expected toolchain layout and writing a small `.kestrel-env.json` marker:

```json
{
  "lock-version": 3,
  "lockfile-hash": "sha256:91c4…",
  "store": "/home/dev/.local/share/kestrel/store",
  "links": 148
}
```

Switching to another branch with a different lockfile rewrites the links. If
both branches share packages, the objects are already present and no download
happens. Removing `./kestrel-env` is safe and leaves the store untouched.

> [!TIP]
> `kestrel install --offline` works whenever every digest in the lockfile
> already exists in `objects/`. It still verifies local hashes before linking,
> so a corrupted cache is caught without network access.

## Garbage collection by reachability

Unused objects are removed only when `kestrel store gc` runs. The collector
walks the lockfiles and environment markers registered under
`~/.local/share/kestrel/environments/`, marks every reachable digest, and
deletes unmarked objects older than the grace period.

```bash
kestrel store status
# 1,284 objects · 2.3 GB · 4 environments
kestrel store gc --dry-run
# would remove 37 objects (86 MB) unreachable for 14 days
kestrel store gc
```

| Operation | Network | Store mutation | Typical time |
|:----------|:--------|:---------------|:-------------|
| `kestrel install` (warm) | no | adds missing objects | < 50 ms |
| `kestrel env switch` | no | rewrites links | ~20 ms |
| `kestrel store verify` | no | reads only | ~1.2 s |
| `kestrel store gc` | no | deletes unreachable | ~300 ms |

The result is a local package cache that behaves like a build cache: safe to
share between projects, safe to delete, and deterministic enough to reproduce in
CI. The [migration series](/blog/migrating-a-monorepo/) shows how this layout
cuts runner minutes on a large monorepo.
