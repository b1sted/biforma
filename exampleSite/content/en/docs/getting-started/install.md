---
title: "Install Kestrel"
description: "Install the CLI, pin your first toolchain, and materialize a reproducible environment."
icon: "🚀"
date: 2026-12-10
lastmod: 2026-12-10
weight: 10
group: "getting-started"
group_title: "Getting started"
sectionNav: true
tags: []
difficulty: "Beginner"
translationKey: "docs-install"
---

Kestrel ships as a single static binary with no runtime dependencies. The
installer downloads the archive for your platform, verifies its checksum and
attestation, and writes `kestrel` to `~/.local/bin`.

## Choose an install method

{{< tabs tabs="Linux & macOS,Windows,From source" >}}
```bash
curl -fsSL https://get.kestrel.dev/install.sh | sh
kestrel --version
# kestrel 2.4.1 (x86_64-unknown-linux-gnu)
```

<!-- tab -->

```powershell
irm https://get.kestrel.dev/install.ps1 | iex
kestrel --version
# kestrel 2.4.1 (x86_64-pc-windows-msvc)
```

<!-- tab -->

```bash
git clone https://github.com/kestrel-pm/kestrel.git
cd kestrel
cargo build --release --locked
install -m 0755 target/release/kestrel ~/.local/bin/kestrel
```
{{< /tabs >}}

The installer refuses to overwrite an existing binary unless `--force` is
passed. To pin a specific release, add `--version 2.4.1`. Downloaded archives
are cached under `~/.cache/kestrel/install` so repeated installs on a CI runner
can reuse them.

> [!WARNING]
> Make sure `~/.local/bin` is on your `PATH` before running `kestrel` from a new
> shell. The installer prints the exact export line for bash, zsh, fish, and
> PowerShell.

## Create your first environment

Change into a project directory and let `kestrel init` scaffold a manifest. The
generated file pins the language toolchain and declares runtime and development
dependencies separately.

```bash
mkdir demo-app && cd demo-app
kestrel init --name demo-app
```

```toml
# kestrel.toml
[project]
name = "demo-app"
channel = "stable"

[toolchains.python]
version = "3.12.7"

[dependencies]
httpx = "^0.28"

[dependencies.dev]
pytest = "^8.3"
```

Run the resolver and materialize the environment:

```bash
kestrel install
# Resolving 148 packages in 0.42s
# Fetched 12 artifacts · 18.4 MB from cache
# Environment ready in ./kestrel-env

kestrel run -- python -c "import httpx; print(httpx.__version__)"
# 0.28.1
```

`kestrel install` writes `kestrel.lock` on the first run and reuses it on later
runs. Commit both files: `kestrel.toml` is the input you edit, and
`kestrel.lock` is the exact plan your teammates and CI will reproduce.

## Verify what was installed

Before linking an environment, confirm that every artifact matches the lockfile
digest and the release attestation:

```bash
kestrel verify --lockfile kestrel.lock
kestrel store status
```

The first command verifies the local store against the lockfile and reports any
missing or modified object. The second prints store size, cache hits, and the
number of environments referencing each hash.

> [!TIP]
> On a disposable CI runner, `kestrel install --lockfile-only` resolves and
> writes the lockfile without downloading artifacts. Save that step for jobs
> that only need to validate a pull request's manifest changes.

{{< admonition type="tip" title="Shell completions" >}}
Run `kestrel completions bash > ~/.local/share/bash-completion/completions/kestrel`
(or request `zsh`, `fish`, or `powershell`) to add command and flag completion.
{{< /admonition >}}

## Next steps

- Read how the [resolver](/docs/architecture/resolver/) turns constraints into
  a deterministic plan.
- Download a [signed release](/packages/) if you install on machines without
  access to the installer script.
- Inspect the [binary layout](/docs/architecture/binary-inspection/) when
  debugging attestations or packaging Kestrel for a Linux distribution.
