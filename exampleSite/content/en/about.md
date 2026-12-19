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
projects:
  title: "Related subprojects"
  filter:
    field: "research"
    badge: "Research"
    icon: "search"
    show: "Show research"
    hide: "Hide research"
    showTitle: "Show research projects"
    hideTitle: "Hide research projects"
  items:
    - name: "kestrel-resolver"
      icon: "🧭"
      description: >-
        The PubGrub-based version solver and lockfile v3 writer, published as a
        standalone crate for tools that need the same conflict explanations.
      tech: "Rust • Cargo"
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
      tech: "Rust • ELF / Mach-O / PE"
      links:
        - text: "GitHub"
          icon: "github"
          url: "https://github.com/kestrel-pm/kestrel-verify"
        - text: "Inspection guide"
          icon: "file"
          url: "/docs/architecture/binary-inspection/"
    - name: "Resolver verification notes"
      icon: "📐"
      description: >-
        Formalized invariants and property-test benchmarks for version-set
        intersection and backjumping in the Kestrel resolver.
      tech: "Rust • Property testing"
      research: true
      links:
        - text: "Read the summary"
          icon: "external"
          url: "https://github.com/kestrel-pm/resolver-notes"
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
