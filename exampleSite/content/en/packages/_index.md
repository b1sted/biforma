---
title: "Packages"
description: "Signed Kestrel releases, checksums, and official plugins."
icon: "📦"
date: 2026-12-10
lastmod: 2026-12-10
weight: 30
layout: "listing"
listing_data: "listings_en"
listing_key: "/packages/"
listing_path: "/packages/"
translationKey: "packages"
---

Every Kestrel release is built from a tagged commit and published with a
SHA-256 checksum and an embedded attestation. Download the archive for your
platform, then verify it with `kestrel-verify` before adding the binary to your
`PATH` or mirroring it into an internal registry.

```bash
curl -fLO https://github.com/kestrel-pm/kestrel/releases/download/v2.4.1/kestrel-v2.4.1-x86_64-unknown-linux-gnu.tar.gz
kestrel-verify artifact kestrel-v2.4.1-x86_64-unknown-linux-gnu.tar.gz
kestrel-verify checksums kestrel-v2.4.1-sha256sums.txt
```

The `plugins/` directory contains versioned `.kpkg` archives maintained by the
Kestrel team. Each plugin declares the Kestrel series it supports in its manifest
and is signed with the same release key as the CLI.

> [!NOTE]
> The checksum shown in the table is abbreviated for readability. Hover over a
> hash to see the full SHA-256 value, or download the `sha256sums.txt` file for
> every artifact in this release.

Release artifacts are immutable. When a new patch is published, the previous
files remain available under their versioned URLs so existing lockfiles keep
resolving. See [binary inspection](/docs/architecture/binary-inspection/) for
the format of the embedded `.kestrel-attest` section.
