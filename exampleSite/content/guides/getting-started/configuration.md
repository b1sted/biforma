---
title: "Configuration"
description: "The theme parameters you are most likely to change first."
icon: "🎛️"
date: 2026-09-04
lastmod: 2026-10-20
weight: 20
group: "Fundamentals"
tags: ["configuration", "toml", "theme-mode"]
difficulty: "Easy"
---

The example `hugo.toml` documents every parameter used by the theme. The most
important ones are grouped below.

## Layout mode

```toml
[params]
  themeMode = "docs" # or "blog"
```

- `docs` renders the tree-view sidebar, the documentation landing page, and
  grouped article lists.
- `blog` renders a bento post feed on the home page and a profile/category
  sidebar.

## Branding

```toml
[params]
  logo = "📘"
  description = "A canonical example site for the Biforma Hugo theme."
  author = "Demo Author"
  role = "Documentation Maintainer"
  avatar = "/images/avatar.png"
```

`logo` accepts an emoji or a path to an image. `avatar` is used by the blog
profile and the About page; `avatarEmoji` takes precedence in blog mode.

## Navigation

```toml
[[menus.header]]
  identifier = "guides"
  name = "Guides"
  pageRef = "/guides"
  weight = 10
  [menus.header.params]
    icon = "file"

[params]
  showAbout = true

  [params.social]
    github = "https://github.com/example"
    telegram = "https://t.me/example"
    email = "hello@example.org"
    packages = "https://github.com/example/biforma/packages"

  [params.externalLinks]
    donateUrl = "https://example.org/donate"
    # packagesUrl = "https://example.org/packages"  # fallback for social.packages
```

`menus.header` drives the desktop header and mobile drawer. The header, footer,
sidebar, and donation block share the same contact-link fallback chain.
`packages` (or `externalLinks.packagesUrl`) adds an optional package-repository
icon to the blog sidebar profile when `themeMode = "blog"`.

## Manual ordering

Reorder the profile and footer icons without changing the contact links:

```toml
[params]
  socialOrder = ["packages", "github", "telegram", "email", "donate"]
```

Icons that are not listed keep their default relative order, and keys that a
given area does not render (for example `packages` in the footer) are ignored.

Blog entries can be pinned independently of their dates with the `rank` front
matter key:

```yaml
---
title: "Pinned article"
date: 2026-10-12
rank: 10   # lower values come first
---
```

Ranked entries appear before unranked ones; unranked entries stay in
reverse-chronological order. Series (`Params.series` on a section) are ranked
with `rank` on the section's `_index.md`. The About page also sorts `social`,
`projects.items` and project `links` by an optional `weight`.

## Search

Pagefind is a separate build step. The theme only needs `searchPlaceholder`:

```toml
[params]
  searchPlaceholder = "Search the demo..."
```

Build the index after Hugo:

```bash
npx pagefind --site exampleSite/public
```

## AI-ready Markdown and llms.txt

The demo enables plain Markdown mirror pages and a per-language `llms.txt`:

```toml
[outputs]
  home = ["HTML", "RSS", "LLMS"]
  section = ["HTML", "RSS", "Markdown"]
  page = ["HTML", "Markdown"]

[params]
  enableLlmsTxt = true
```

Hugo merges the theme's output format definitions, but not the `[outputs]`
table, so copy those three lines into your project. Set `enableLlmsTxt = false`
to stop advertising the index, or remove `"LLMS"`/`"Markdown"` to stop
generating the files. See
[AI Output & Print](/guides/advanced/ai-ready-and-print/) for the generated
URLs and exclusions.

## Print and PDF

Printing needs no configuration. Press **Ctrl+P** to get a light, high-contrast
copy without the header, sidebars, TOC, search, theme controls, modals, code
copy buttons, or page navigation. Tabs, section groups, and closed `<details>`
are expanded for print and restored afterwards.

{{< admonition type="tip" title="Keep the TOC depth in sync" >}}
`params.tocMaxLevel` controls heading anchors. Set it to the same value as
`markup.tableOfContents.endLevel`; Hugo does not expose that setting to
templates.
{{< /admonition >}}
