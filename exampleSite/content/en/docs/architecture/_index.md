---
title: "Architecture"
description: "How Kestrel resolves dependencies, lays out lockfile v3, and extends the plugin boundary."
icon: "🧭"
date: 2026-09-01
lastmod: 2026-12-10
weight: 20
translationKey: "docs-architecture"
---

These pages explain the moving parts behind Kestrel: how the dependency
solver turns version constraints into a deterministic plan, how release
binaries embed verifiable attestations, and how the plugin boundary stays
small and auditable.

- Start with the [dependency resolver](/docs/architecture/resolver/) for the
  solving model and lockfile format.
- Read [inspecting a release binary](/docs/architecture/binary-inspection/)
  when you need to verify an artifact by hand.
- Continue to [plugin internals](/docs/architecture/internals/) for the
  optional extension seam.
