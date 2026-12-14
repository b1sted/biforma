---
title: "Static Publishing Pipeline"
description: "Three notes on turning a Hugo build into a searchable, offline-friendly static site."
icon: "⚙️"
date: 2026-10-30
lastmod: 2026-11-18
weight: 10
series: true
tags: ["static-site", "build", "series"]
categories: ["Deep Dive"]
difficulty: "Medium"
---

A static site is a build artifact. That sounds obvious until something goes
wrong in the last five minutes before a deploy: the search index is stale, a
diagram renders only in dark mode, or the service worker serves yesterday's
HTML.

This series follows the path from a content tree to a published directory. The
three articles are short on purpose; each one covers a single stage of the
pipeline and the trade-offs that matter at that stage.

| Part | Topic | What you get |
|:-----|:------|:-------------|
| 1 | [The Content Tree](/blog/static-pipeline/01-content-tree/) | A predictable input for the build |
| 2 | [Math and Diagrams During the Build](/blog/static-pipeline/02-math-and-diagrams-ssr/) | Optional build-time HTML and SVG pre-rendering |
| 3 | [Offline Caching and the PWA](/blog/static-pipeline/03-pwa-and-caching/) | A site that keeps working when the network does not |

The articles are ordered by `weight`, so the series reads top to bottom even
when new notes are added later. On the blog home, the whole series appears as a
single card and links back to this page.
