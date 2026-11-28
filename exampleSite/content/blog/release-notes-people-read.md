---
title: "Release Notes People Actually Read"
description: "A changelog format that answers what changed, who it affects, and what to do next."
date: 2026-11-06
lastmod: 2026-11-06
tags: ["changelog", "writing", "release"]
categories: ["Writing"]
image: "/images/cover-blog-3.png"
difficulty: "Easy"
---

Most changelogs are generated from commit messages. That explains why they read
like commit messages: technically accurate, practically useless. A reader wants
to know whether the release breaks their site and what to do about it.

## Lead with the impact

Start each entry with the effect, not the implementation:

- **Breaking:** `params.sidebar.generalTitle` is now `params.sidebar.generalTitle`
  in the `params` table. Move the key before upgrading.
- **New:** The blog feed renders a series section as a single card.
- **Fixed:** Nested section counts no longer include hidden pages.

The reader can stop after the first line if the change does not affect them.

## Group by audience

A release often contains changes for site owners, theme developers, and
translators. Grouping by audience is more useful than grouping by internal
module:

| Audience | What they need |
|:---------|:---------------|
| Site owners | Migration steps and visible changes |
| Template authors | Renamed partials and new parameters |
| Translators | New or changed interface strings |

If a release has nothing for one group, omit the group instead of writing “no
changes”.

## Link to the explanation

A changelog is an index, not a manual. Link each non-trivial change to the guide
or article that explains it. That keeps the release page short and gives the
reader a path from “what changed” to “how it works now”.

## Keep a stable shape

Use the same headings, the same date format, and the same order every time. A
reader who checks the page once a month should be able to scan it in seconds.

The [changelog](/changelog/) in this example site follows that pattern: a short
summary, a few grouped entries, and a note when something needs action.
