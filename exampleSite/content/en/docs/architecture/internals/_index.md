---
title: "Plugin internals"
description: "The optional plugin seam: manifests, capabilities, and signed archives."
icon: "🧩"
date: 2026-10-01
lastmod: 2026-12-08
weight: 40
translationKey: "docs-internals"
---

Plugins are optional and live behind a narrow capability boundary. A plugin
ships as a signed `.kpkg` archive whose manifest declares the Kestrel series
it supports, the capabilities it requests, and the entrypoint Kestrel invokes.

Because a plugin never becomes part of the core resolver loop, its metadata
can be verified independently of the lockfile plan. See
[plugin internals](/docs/architecture/internals/plugin-internals/) for the
manifest check sequence and offline verification flow.
