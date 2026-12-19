---
title: "Documentation"
description: "Install Kestrel, understand the resolver, and inspect release artifacts."
icon: "📚"
date: 2026-09-01
lastmod: 2026-12-10
weight: 10
themeMode: "docs"
translationKey: "docs"
---

Kestrel is a declarative package manager and environment builder. You describe
the toolchains and dependencies your project needs in `kestrel.toml`; Kestrel
solves that request into a complete `kestrel.lock`, fetches artifacts into a
content-addressed store, and creates an isolated environment for your shell or
CI job.

The pages below are grouped into two tracks:

- **Getting started** covers installation and the first pinned environment.
- **Architecture** explains the resolver, lockfile format, and binary layout.

Publishing, search, and AI outputs live in the separate [Guides](/guides/)
documentation root.

> [!TIP]
> Every page in this documentation section is also available as a plain
> Markdown file at the same path with `index.md`, and the full index lives at
> `/llms.txt` (or `/ru/llms.txt` for the Russian edition).

Start with [Install Kestrel](/docs/getting-started/install/) if this is your
first time using the CLI, or jump straight to the
[resolver architecture](/docs/architecture/resolver/) if you are evaluating
Kestrel for an existing workspace.
