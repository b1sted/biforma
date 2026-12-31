---
title: "Verifying plugin manifests"
description: "Check a plugin archive offline before loading its capability into the CLI."
icon: "🔐"
date: 2026-10-05
lastmod: 2026-12-08
weight: 10
group: "architecture"
group_title: "Architecture"
sectionNav: true
translationKey: "docs-plugin-verify"
---

A plugin archive is loaded only after its manifest has been parsed and its
signature verified. The check is intentionally local: no network request is
needed to decide whether an archive can be trusted.

## Offline check sequence

1. Read the archive footer and locate the manifest digest.
2. Verify the Ed25519 signature with the release keyring.
3. Confirm that `requires-kestrel` matches the running CLI series.
4. Check the requested capabilities against the command being executed.

If any step fails, Kestrel refuses to load the plugin and exits with a short
explanation of which manifest field did not match. This page intentionally
sits below the sidebar's two-level limit so its parent
[plugin internals](/docs/architecture/internals/) stays the active sidebar
link.
