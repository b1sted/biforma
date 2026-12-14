---
title: "Signed releases and reproducible builds"
description: "How every Kestrel artifact is verifiable from source tag to installed binary, and how kestrel-verify checks the chain offline."
date: 2026-12-04
lastmod: 2026-12-08
weight: 10
rank: 1
tags: ["security", "release"]
categories: ["Engineering"]
image: "/images/kestrel-verify.svg"
featured: true
difficulty: "Hard"
translationKey: "blog-security"
---

A package manager is part of the build supply chain, so Kestrel treats release
verification as a local operation. Artifacts are signed from a protected release
environment, the build recipe is recorded, and an attestation note is embedded
in each compiled binary. Installing a release does not require trusting a
mutable registry response.

## The verification chain

There are three links between a source tag and a file in the store:

1. **Source tag** — the release workflow runs only for protected `v*` tags and
   records the commit id and toolchain digest.
2. **Artifact signature** — each archive is signed with an Ed25519 release key;
   the public keyring ships in `release-keys/2026.pub`.
3. **Embedded attestation** — the binary carries a `.kestrel-attest` section
   containing the payload hash and signer id, so inspecting the binary needs no
   detached signature file.

`kestrel-verify` checks all three links without network access and prints the
resulting facts:

```bash
kestrel-verify artifact kestrel-v2.4.1-linux-x86_64.tar.gz
# ✓ trusted root       kestrel-release-2026.pub
# ✓ signature          ed25519:9a7c…4f21
# ✓ provenance         kestrel-pm/kestrel @ 8c1d2e7
# ✓ source match       reproducible-build-2026-12-10
# ✓ sha256             4376e8b995ff6df30f825972…
# ✓ embedded note      .kestrel-attest (ELF64)
```

> [!IMPORTANT]
> `kestrel-verify` refuses to fetch keys from the network by default. Import a
> new root key explicitly with `kestrel-verify key import` after comparing its
> fingerprint with the published release announcement.

## The verifier as a separate tool

The verification logic lives in its own small repository so it can be audited
and packaged independently from the package manager. It shares the attestation
format with the CLI but has no resolver, registry client, or plugin loader.

{{< project-infobox
    title="kestrel-verify"
    image="/images/kestrel-verify.svg"
    type="CLI verifier"
    status="Stable"
    year="2026"
    language="Rust"
    platform="Linux, macOS, Windows"
    architecture="Single static binary"
    lines="~6.4k"
    dependencies="ed25519-dalek, serde, object"
    performance="~40 ms per artifact"
    license="Apache-2.0"
    tags="verification, attestation, supply-chain, offline"
    github="https://github.com/kestrel-pm/kestrel-verify"
    documentation="/docs/architecture/binary-inspection/"
>}}

## Reproducible builds in practice

The release workflow rebuilds each target twice: once in the publishing job and
once in a clean container from the same source archive. The build fails if the
two archives differ. To make that comparison meaningful, the build recipe pins
the compiler version, sets `SOURCE_DATE_EPOCH` from the tag timestamp, and
disables machine-specific path prefixes.

You can reproduce a release locally on Linux:

```bash
git clone --depth 1 --branch v2.4.1 https://github.com/kestrel-pm/kestrel.git
cd kestrel
KESTREL_REPRODUCIBLE=1 cargo build --release --locked
sha256sum target/release/kestrel
```

A matching hash is useful evidence, but the important property is narrower and
more practical: the verifier rejects any artifact whose digest, signer, or
embedded payload differs from what the release metadata claims. Whatever
happened between the build and your download, Kestrel will not link it into an
environment silently.

## What to do when verification fails

| Symptom | Likely cause | Safe action |
|:--------|:-------------|:------------|
| `signature mismatch` | Archive was modified or wrong keyring | Re-download; report the mirror |
| `unknown signer` | New release key not imported | Compare fingerprint with announcement |
| `provenance mismatch` | Tag moved or metadata replaced | Do not install; notify maintainers |
| `missing attestation` | Old or unsupported binary format | Use a signed 2.4 release artifact |

The next post in this series is the [migration field log](/blog/migrating-a-monorepo/),
which shows how verification fits into a CI pipeline alongside the
content-addressed store.
