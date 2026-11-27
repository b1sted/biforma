---
title: "Search and Sitemap Flags"
description: "A utility page that demonstrates searchHidden and noindex without appearing in the sitemap or search index."
icon: "🕶️"
date: 2026-11-10
lastmod: 2026-11-27
weight: 90
toc: false
noindex: true
searchHidden: true
---

This page is intentionally excluded from the generated sitemap and from the
Pagefind index.

- `noindex: true` adds `<meta name="robots" content="noindex, nofollow">` and
  removes the URL from `sitemap.xml`.
- `searchHidden: true` does the same and also adds `data-pagefind-ignore`, so
  the page is skipped by Pagefind.

Use these flags for legal pages, thank-you screens, and other utilities that
should stay reachable but not be advertised to search engines.
