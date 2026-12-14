---
title: "Plugins"
description: "Official Kestrel plugins for registries, SBOM export, and Nix bridges."
icon: "🧩"
date: 2026-11-28
lastmod: 2026-11-28
weight: 31
layout: "listing"
listing_data: "listings_en"
listing_key: "/packages/plugins/"
listing_path: "/packages/plugins/"
translationKey: "packages-plugins"
---

Plugins extend Kestrel with extra registries, exporters, and environment
backends without changing the core CLI. A plugin is a `.kpkg` archive with a
signed manifest; it is resolved and verified like any other package, and it is
only loaded by commands that request its capability.

Each release below targets a specific Kestrel series. Check the compatibility
line in the plugin manifest before pinning a version:

```toml
[plugin]
name = "kestrel-plugin-sbom"
version = "0.4.0"
requires-kestrel = ">=2.4, <3"
entrypoint = "sbom"
```

Plugins are installed into the same content-addressed store as regular
packages. Removing a plugin from `kestrel.toml` does not delete its cached
archive until `kestrel store gc` runs, so switching branches stays fast and
reversible.
