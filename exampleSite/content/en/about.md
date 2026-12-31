---
title: "About Kestrel"
description: "Who maintains Kestrel, the related subprojects, and how the project is funded and licensed."
type: "about"
layout: "about"
translationKey: "about"
icon: "🪶"
date: 2026-09-01
lastmod: 2026-12-10
weight: 90
profile:
  name: "Kestrel Maintainers"
  avatar: "🪶"
  role: "Package manager & environment builder"
social:
  - name: "GitHub"
    icon: "github"
    url: "https://github.com/kestrel-pm"
    label: "github.com/kestrel-pm"
    weight: 10
  - name: "Packages"
    icon: "packages"
    url: "https://github.com/kestrel-pm/kestrel/packages"
    label: "Release packages"
    weight: 20
  - name: "Telegram"
    icon: "telegram"
    url: "https://t.me/kestrel_pm"
    label: "@kestrel_pm"
    weight: 30
  - name: "Email"
    icon: "mail"
    url: "#"
    label: "hello@kestrel.dev"
    data_email: "aGVsbG9Aa2VzdHJlbC5kZXY="
    weight: 40
bio:
  title: "A small team building predictable toolchains"
  text: >-
    Kestrel is maintained by a small group of systems and tooling engineers who
    spent too many afternoons debugging "works on my machine" environments. The
    core CLI is written in Rust, the resolver is a separate crate, and every
    release is built reproducibly from a tagged commit. We favor readable
    lockfiles, explicit verification, and features that work without a daemon.
tech_stack: ["Rust", "TOML", "Ed25519", "GitHub Actions", "Linux ELF", "WebAssembly"]
tabs:
  title: "Kestrel on GitHub"
  description: "Repositories maintained by the team, along with notable issues, pull requests and vulnerability advisories from recent releases."
  items:
    - id: "repositories"
      title: "Repositories"
      icon: "github"
      filter:
        field: "research"
        badge: "Research"
        icon: "search"
        show: "Show research"
        hide: "Hide research"
        showTitle: "Show research repositories"
        hideTitle: "Hide research repositories"
      items:
        - name: "kestrel"
          icon: "📦"
          description: "Core CLI, manifest and lockfile format, and content-addressed store."
          meta: "Rust • CLI"
          badge: "Core"
          badge_icon: "check"
          links:
            - text: "GitHub"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel"
            - text: "Packages"
              icon: "packages"
              url: "https://github.com/kestrel-pm/kestrel/packages"
        - name: "kestrel-resolver"
          icon: "🧭"
          description: >-
            The PubGrub-based version solver and lockfile v3 writer, published as a
            standalone crate for tools that need the same conflict explanations.
          meta: "Rust • Cargo"
          badge: "Subproject"
          badge_icon: "check"
          links:
            - text: "GitHub"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel-resolver"
            - text: "Architecture notes"
              icon: "file"
              url: "/docs/architecture/resolver/"
        - name: "kestrel-verify"
          icon: "🔐"
          description: >-
            Offline verifier for release archives and embedded binary attestations.
            No resolver, no registry client, no plugin loader.
          meta: "Rust • ELF / Mach-O / PE"
          badge: "Subproject"
          badge_icon: "check"
          links:
            - text: "GitHub"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel-verify"
            - text: "Inspection guide"
              icon: "file"
              url: "/docs/architecture/binary-inspection/"
        - name: "resolver-notes"
          icon: "📐"
          description: >-
            Formalized invariants and property-test benchmarks for version-set
            intersection and backjumping in the Kestrel resolver.
          meta: "Rust • Property testing"
          research: true
          links:
            - text: "Read the summary"
              icon: "external"
              url: "https://github.com/kestrel-pm/resolver-notes"
    - id: "issues"
      title: "Issues"
      icon: "tag"
      sort: "status"
      items:
        - name: "Explain conflicting version constraints"
          icon: "search"
          state: "closed"
          description: "Triaged a resolver conflict report, wrote property tests for the backjumping path, and documented the resulting error format in the lockfile guide."
          meta: "kestrel #412 • 2026"
          badge: "Resolved"
          badge_icon: "check"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/412"
        - name: "Reduce CI cache restore time"
          icon: "clock"
          state: "closed"
          description: "Investigated slow store exports, proposed incremental exports, and coordinated the fix with the release automation maintainers."
          meta: "kestrel #398 • 2026"
          badge: "Completed"
          badge_icon: "check"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/398"
        - name: "Cache exports grow without bound"
          icon: "clock"
          state: "open"
          description: "Store exports accumulate unreferenced entries until a full garbage collection; an incremental prune path is being designed for CI caches."
          meta: "kestrel #436 • 2026"
          badge: "Open"
          badge_icon: "clock"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/436"
    - id: "pull-requests"
      title: "Pull requests"
      icon: "list"
      sort: "status"
      items:
        - name: "Add lockfile v3 schema validation"
          icon: "file"
          state: "merged"
          description: "Added a strict schema check before store materialization, including fixtures for duplicate keys and missing digests."
          meta: "kestrel #421 • +312 −48"
          badge: "Merged"
          badge_icon: "check"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/421"
        - name: "Verify embedded release attestations"
          icon: "file"
          state: "merged"
          description: "Extended kestrel-verify to check ELF, Mach-O, and PE binaries and added reproducible-build smoke tests to CI."
          meta: "kestrel-verify #57 • +186 −22"
          badge: "Merged"
          badge_icon: "check"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel-verify/pull/57"
        - name: "Add incremental store exports"
          icon: "file"
          state: "open"
          description: "Introduces incremental store exports so CI runners can refresh cached content-addressed plans without rebuilding the full snapshot."
          meta: "kestrel #439 • +428 −96"
          badge: "Open"
          badge_icon: "clock"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/439"
        - name: "Shrink plugin ABI"
          icon: "file"
          state: "open"
          description: "Drops legacy host callbacks from the plugin ABI and documents the smaller surface for package exporters and mirror bridges."
          meta: "kestrel #441 • +164 −212"
          badge: "Open"
          badge_icon: "clock"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/441"
        - name: "Replace resolver with SAT solver"
          icon: "file"
          state: "closed"
          reason: "Superseded by the PubGrub-based resolver"
          description: "Proposed a generic SAT encoding for dependency resolution; closed after the team chose PubGrub for clearer conflict explanations."
          meta: "kestrel #287 • +940 −120"
          badge: "Closed"
          badge_icon: "caution"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/287"
    - id: "vulnerabilities"
      title: "Vulnerabilities"
      icon: "shield"
      sort: "severity"
      items:
        - name: "Cache poisoning through symlinked store entries"
          icon: "bug"
          severity: "critical"
          state: "fixed"
          affected: "kestrel < 2.4.1"
          fixed: "2.4.1"
          description: "A crafted lockfile could point a cache entry at an arbitrary path and let a dependency swap verified archive contents."
          meta: "GHSA-7q2v-kestrel-cache • 2026"
          links:
            - text: "Advisory"
              icon: "shield-check"
              url: "https://github.com/kestrel-pm/kestrel/security/advisories/GHSA-7q2v"
        - name: "Plugin ABI allows unsigned callbacks"
          icon: "bug"
          severity: "high"
          state: "open"
          affected: "kestrel-verify <= 0.9.2"
          description: "Host callbacks exported through the plugin ABI are loaded before the signature manifest is checked."
          meta: "GHSA-3m8x-kestrel-abi • 2026"
          links:
            - text: "Advisory"
              icon: "shield-alert"
              url: "https://github.com/kestrel-pm/kestrel-verify/security/advisories/GHSA-3m8x"
        - name: "Manifest parser denial of service"
          icon: "bug"
          severity: "medium"
          state: "fixed"
          affected: "kestrel-manifest < 1.6.0"
          fixed: "1.6.0"
          description: "Deeply nested dependency tables could exhaust the parser stack while reading a manifest."
          meta: "GHSA-9f4k-kestrel-manifest • 2026"
          links:
            - text: "Advisory"
              icon: "shield-check"
              url: "https://github.com/kestrel-pm/kestrel/security/advisories/GHSA-9f4k"
        - name: "Predictable temporary directory names"
          icon: "bug"
          severity: "low"
          state: "fixed"
          affected: "kestrel < 2.3.0"
          fixed: "2.3.0"
          description: "Temporary extraction directories used a time-based suffix instead of random bytes."
          meta: "kestrel #341 • 2026"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/341"
---

Kestrel started as an internal tool for pinning Python and Node toolchains in
one repository. The first version replaced a pile of shell scripts with a
manifest, a lockfile, and a content-addressed store; the resolver and release
verifier were split out once other teams asked to reuse them.

Today the project ships stable releases on Linux, macOS, and Windows, with
signed archives and reproducible builds. The public roadmap focuses on
incremental store exports for CI and a smaller plugin ABI. Design discussions
happen in the open on GitHub, and release notes live in the
[blog](/blog/).

## Support the project

Kestrel is free software and has no commercial edition. Ongoing work is funded
by individual sponsors and small infrastructure grants. The header and footer
heart buttons open the donation dialog with card providers and crypto wallets;
every contribution goes toward CI runners, signing infrastructure, and
documentation upkeep.

## Licensing

The CLI, resolver, and verifier are released under the **Apache License 2.0**.
Documentation and blog articles are published under **CC BY-SA 4.0**, and the
small code snippets in the docs are available under the **MIT License**. Open
the license links in the footer to read the permissions summary and full text
for each license.
