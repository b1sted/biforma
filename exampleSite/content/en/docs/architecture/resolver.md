---
title: "Inside the dependency resolver"
description: "How Kestrel turns version constraints into a deterministic lockfile v3 plan."
icon: "🧭"
date: 2026-12-02
lastmod: 2026-12-09
weight: 20
group: "architecture"
group_title: "Architecture"
sectionNav: true
math: true
mermaid: true
difficulty: "Intermediate"
sources:
  - id: pubgrub
    author: "Natalie Weizenbaum et al."
    title: "PubGrub: Version solving"
    publisher: "Dart team"
    year: 2019
    url: "https://github.com/dart-lang/pub/blob/master/doc/solver.md"
  - id: cargo-resolver
    author: "The Cargo Team"
    title: "Cargo Reference: Resolver"
    publisher: "Rust Project"
    year: 2026
    url: "https://doc.rust-lang.org/cargo/reference/resolver.html"
  - id: slsa
    author: "OpenSSF"
    title: "SLSA specification v1.0"
    publisher: "OpenSSF"
    year: 2024
    url: "https://slsa.dev/spec/v1.0/"
translationKey: "docs-resolver"
---

Kestrel resolves package version constraints with a
{{< define term="PubGrub" >}}an incremental version-solving algorithm that learns conflict clauses and produces human-readable explanations{{< /define >}}-style
solver{{< cite "pubgrub" >}}. The resolver reads `kestrel.toml`, queries a pinned
index snapshot, and writes a complete plan to `kestrel.lock`. Nothing in the
plan depends on installed packages or the machine's clock.[^1]

## The resolution pipeline

The pipeline is deliberately small: index snapshots are immutable, requirements
are translated into version sets, and the solver either returns a plan or an
explanation of the first conflict.

{{< mermaid caption="From manifest and lockfile to a verified content-addressed plan." >}}
flowchart LR
    M[kestrel.toml] --> R[Requirement builder]
    L[kestrel.lock] --> R
    I[Index snapshot] --> S[PubGrub solver]
    R --> S
    S -->|decision| P[Resolution plan]
    S -->|conflict| E[Explanation tree]
    P --> H[Content hashes]
    H --> L3[kestrel.lock v3]
{{< /mermaid >}}

A requirement is a package name plus a version range. For a candidate $v$, the
set of compatible versions is the intersection of the ranges requested by its
dependents:

{{< equation label="version-set" >}}
C(v) = \bigcap_{(d, r) \in D(v)} \left\{ u \in V_{\text{index}} : u \models r \right\}
{{< /equation >}}

{{< where >}}
$v$ :: candidate version under consideration
$D(v)$ :: direct dependencies declared by $v$
$r$ :: version requirement from a dependent
$V_{\text{index}}$ :: versions present in the pinned index snapshot
{{< /where >}}

The solver chooses the highest version in the intersection, records the choice,
and propagates its dependencies. If an intersection becomes empty, it backjumps
to the most recent decision responsible for the conflict and records a learned
clause. Equation {{< eqref "version-set" >}} is the basic compatibility test;
the practical work is tracking which decision introduced each term.

A {{< define term="content-addressed store" title="Content-addressed store" mode="modal" >}}
A **content-addressed store** stores each artifact under a digest of its
contents rather than under its package name.{{< cite "pubgrub" >}}[^store]

- Two versions with identical contents share one blob.
- `kestrel.lock` references artifacts by digest, so a mirror cannot substitute
  different bytes under the same filename.
- Environments contain links into the store; removing an environment never
  mutates the store until garbage collection runs.

{{< tabs tabs="Store,GC" >}}
Store keeps blobs under digest keys.
<!-- tab -->
GC removes unreferenced blobs.
{{< /tabs >}}

| Property | Value |
|----------|-------|
| Key | SHA-256 digest |
| Value | Artifact bytes |

{{< mermaid caption="Store lookup" >}}
flowchart LR
    A[Artifact] --> B[Digest]
    B --> C[Store]
{{< /mermaid >}}

![Content-addressed store overview](/images/packages-preview.webp)

[^store]: Local note resolved inside the modal.
{{< /define >}} receives artifacts only after their digest matches the plan.
Determinism comes from sorting packages by name and version, then writing
dependency edges in canonical order.

> [!IMPORTANT]
> Resolution always uses an immutable index snapshot recorded in the manifest
> or lockfile. Updating `channel` or running `kestrel update` selects a newer
> snapshot explicitly; ordinary installs never drift.

## Incremental solving cost

For a graph with $n$ packages and average dependency degree $k$, the fast path
visits each package once and sorts candidate ranges in
$O(n \log n + nk)$ time. Backtracking adds work only when incompatible ranges
intersect; learned clauses prevent the solver from revisiting the same
conflict.

```rust
// Simplified acceptance step from crates/resolver/src/lib.rs
fn accept(candidate: &Candidate, constraints: &[Range]) -> bool {
    constraints.iter().all(|range| range.contains(&candidate.version))
}
```

In practice the cold solve for a 150-package workspace stays below half a
second on a laptop, and a warm solve with an unchanged lockfile is a single hash
check. The resolver reuses the previous plan as a preference ordering, which
keeps lockfile diffs minimal when a dependency changes{{< cite "cargo-resolver" >}}.

## Lockfile v2 vs v3

Lockfile v2 stored package names and resolved versions but left store hashes out
of the graph. Lockfile v3 records digest references, normalized dependency
edges, and the index snapshot, making verification possible without a registry
lookup.

{{< compare copy="true" >}}
  {{< compare-left title="kestrel.lock v2" lang="toml" >}}
lock-version = 2

[[package]]
name = "httpx"
version = "0.27.2"
dependencies = ["anyio 4.6.2"]
  {{< /compare-left >}}

  {{< compare-right title="kestrel.lock v3" lang="toml" >}}
lock-version = 3
index-snapshot = "2026-12-01"

[[package]]
name = "httpx"
version = "0.28.1"
store = "sha256:7e1c9b4a..."
dependencies = ["anyio@4.7.0"]
  {{< /compare-right >}}
{{< /compare >}}

{{< compare >}}
  {{< compare-left title="Before" >}}
Version constraints came from the installed graph{{< cite "cargo-resolver" >}} and were pinned by a footnote[^compare-note].
  {{< /compare-left >}}

  {{< compare-right title="After" >}}
Version constraints are resolved against the immutable index snapshot and recorded as digests.
  {{< /compare-right >}}
{{< /compare >}}

The migration is automatic: `kestrel install` detects a v2 lockfile, resolves
against the pinned snapshot, and rewrites it as v3. Because every artifact is
verified on download, the upgrade also produces an attestation log that can be
checked with standard supply-chain tooling{{< cite "slsa" >}}.

[^1]: Index snapshots are content-addressed archives; the [publishing guide](/guides/publishing-and-ai/) describes how they are signed and mirrored.
[^compare-note]: Compare panels render Markdown references and citations with the rest of the page.
