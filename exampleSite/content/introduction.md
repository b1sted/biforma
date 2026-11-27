---
title: "Introduction"
description: "A tour of the demo site: how the content tree, the guides, the blog, and the generated assets fit together."
icon: "🚀"
date: 2026-09-01
lastmod: 2026-11-24
weight: 10
group: "Orientation"
group_description: "A short tour before you dive into the guides"
tags: ["overview", "getting-started"]
difficulty: "Easy"
---

This example site is the canonical showcase for the **Biforma** Hugo theme. It
is a working site rather than a gallery: the documentation, the blog, the file
listing, and the About page all come from the same content tree and the same
build.

The tour below follows the same path a new reader would take through the
navigation.

## Start with the guides

The [Guides](/guides/) section is the documentation half of the site. It has two
nested sections:

- **Getting Started** covers installation, configuration, and content
  organization.
- **Advanced** covers customization, deployment, and the
  [Feature Showcase](/guides/advanced/feature-showcase/), which exercises every
  shortcode and layout component in the theme.

The sidebar is generated from the filesystem. Directories become sections,
`weight` values order them, and the `group` front matter field collects related
articles into collapsible categories. There is no hand-written navigation file
to keep in sync.

## Then look at the blog

The [Blog](/blog/) section uses the same content model with a different reading
rhythm. It has a bento feed, dated posts, tags, categories, featured entries, and
a [three-part series](/blog/static-pipeline/) about the static publishing
pipeline.

A series is just a section with `series: true` in its `_index.md`. The blog home
renders the whole series as one card, while the series page keeps its own
ordering through `weight`.

## Browse the generated assets

The [Files](/files/) page is a directory listing rendered from
`data/listings.json`. It demonstrates a table layout, direct file links, and
responsive scrolling without a custom template.

The [RSS](/rss/) page collects the site's feeds in one place, and the footer
links to the PWA manifest, the offline page, and the license modals. The
[About](/about/) page shows the profile layout with contact links and project
cards.

## How the pieces fit together

Every section declares its own mode in `_index.md`:

| Section | Mode | What it renders |
|:--------|:-----|:----------------|
| `/` | landing | The product page from `data/landing.yaml` |
| [Guides](/guides/) | docs | Tree sidebar, grouped articles, section navbox |
| [Blog](/blog/) | blog | Bento feed, profile, categories, featured posts |
| [Files](/files/) | listing | Table from a JSON data file |
| [About](/about/) | about | Profile, projects, contact links |

The nearest section wins over the site default, and a page can override both
with its own `themeMode`. That is the whole configuration model.

## Next steps

Continue with [Installation](/guides/getting-started/installation/) if you want
to build your own site, or open the
[Feature Showcase](/guides/advanced/feature-showcase/) to see the components in
context.
