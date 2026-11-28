---
title: "Files"
description: "A responsive table-based directory index rendered by the built-in listing layout."
icon: "🗂️"
date: 2026-11-10
lastmod: 2026-11-27
weight: 40
layout: "listing"
listing_key: "/files/"
---

This page uses `layout: "listing"`. The table below comes from
`data/listings.json`, keyed by `listing_key`. Directories keep the active
language prefix when their target exists as a listing key; file links stay raw so
downloads keep working. The `images/` and `icons/` rows open real nested indexes
built from `static/images/` and `static/icons/`; each nested page returns here
with its `..` row.

The intro is regular Markdown, so the page can explain the directory without a
custom template. Directory names always end with a slash. The table scrolls
horizontally on narrow screens, and the date cells use `<time>` elements when a
`datetime` value is present.
