---
title: "Kestrel 2.4: a resolver that explains itself"
description: "Lockfile v3, faster conflict reporting, and a smaller plugin interface are now available in the 2.4 release line."
date: 2026-12-10
lastmod: 2026-12-10
weight: 10
tags: ["release", "performance"]
categories: ["Releases"]
image: "/images/cover-release.svg"
featured: true
difficulty: "Easy"
translationKey: "blog-release"
---

Kestrel 2.4.1 is the first stable release built around lockfile v3. The headline
change is not a new command: it is that the resolver now records *why* it made
each choice, so conflict messages read like a short explanation instead of a
stack of version ranges.

{{< img src="/images/cover-release.svg" alt="Kestrel 2.4 release banner with the resolver tagline" caption="Kestrel 2.4: lockfile v3 and a resolver that explains its decisions." loading="eager" fetchpriority="high" />}}

## What changed

- **Lockfile v3** records content hashes, canonical dependency edges, and the
  pinned index snapshot. Existing v2 lockfiles are rewritten on the next
  `kestrel install`.
- **Explainable conflicts** print the decision chain that produced an empty
  version set, including the package that introduced each range.
- **Faster warm resolves** reuse the previous plan as a preference ordering;
  unchanged workspaces hash-check instead of re-solving.
- **Plugin manifests** gained an explicit `requires-kestrel` range, so an
  incompatible plugin fails during resolution rather than at runtime.

## Upgrade a workspace

Update the CLI, then let it rewrite the lockfile and verify the new plan:

```bash
kestrel self-update --channel stable
kestrel install
kestrel verify --lockfile kestrel.lock
kestrel store status
```

The `install` step is the only one that resolves. On a 148-package workspace
the migration took 0.42 seconds locally and produced a lockfile diff limited to
the new `index-snapshot`, `store`, and normalized dependency fields.

> [!NOTE]
> Lockfile v3 requires Kestrel 2.4 or newer. If you share a repository with
> teammates on 2.3, upgrade everyone before committing the rewritten lockfile.

## Release artifacts

Signed archives for Linux, macOS, Windows, and the source tarball are available
in the [packages catalog](/packages/). Each release includes a
`sha256sums.txt` bundle and an embedded attestation that can be inspected
offline with `kestrel-verify` or standard binutils, as described in
[binary inspection](/docs/architecture/binary-inspection/).

For the full design rationale behind the lockfile changes, see the
[resolver architecture notes](/docs/architecture/resolver/). The next release
line focuses on incremental store exports and faster cold starts in CI.
