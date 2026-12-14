---
title: "Changelog"
description: "What changed in the example site, grouped by audience and ordered newest first."
icon: "🗒️"
date: 2026-09-15
lastmod: 2026-11-24
weight: 20
group: "Release Notes"
group_description: "What changed in this demo"
tags: ["changelog", "release"]
difficulty: "Easy"
---

The example site follows the same release-note format it recommends: a short
summary, a few grouped entries, and a clear note when something needs action.
The dates are part of the demo, but the shape is meant to be copied.

## 2026.11

**Summary.** The blog became a full showcase, with a nine-card bento feed, a
three-part series, pinned and featured posts, and a complete feature page.

**For site owners**

- Added the [Static Publishing Pipeline](/blog/static-pipeline/) series and a
  direct link to it from the landing page.
- Added five standalone posts covering search, security, structure,
  typography, and release notes.
- Added a pinned post with `rank: 1` and three `featured: true` entries.
- Added `sectionNav: true` to the feature showcase so the section navbox is
  visible below the article.

**For template authors**

- No template changes were required for the new content. The existing feed,
  series card, sidebar categories, and section navbox handled everything.
- The `where` and `define mode="math"` examples now appear in the showcase.

## 2026.10

**Summary.** The home page became a product landing page, and the documentation
and blog were separated into explicit modes.

**For site owners**

- `/` now renders `data/landing.yaml` instead of the documentation home.
- `guides/` keeps the docs layout; `blog/` renders the bento feed.
- Header navigation is configured through `menus.header`; the demo links the
  key guides, blog, files and about pages there.

**For template authors**

- Section and page `themeMode` values now resolve from the nearest parent
  section, then the site default.
- The listing and About layouts no longer render the documentation sidebar.

## 2026.09

**Summary.** First public version of the demo site.

**For site owners**

- Added the multi-level guides section, three sample blog posts, and the About
  page.
- Added the file listing, RSS directory, PWA manifest, and offline page.
- Added the feature showcase with math, diagrams, footnotes, and every major
  shortcode.

{{< admonition type="note" title="About this page" >}}
The version numbers and dates are fictional. Keep the headings and the
impact-first entries; replace the details with your own project history.
{{< /admonition >}}
