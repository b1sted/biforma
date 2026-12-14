# Front matter

Supported page parameters in Markdown headers:

```yaml
---
title: "Article Title"
subtitle: "Optional subtitle shown under the title" # Falls back to `description` if omitted
description: "Brief summary of the article"
icon: "🚀"            # Emoji icon displayed in cards and sidebar
group: "Getting Started" # Group notes into collapsible sections & filters
group_description: "Core guides for beginners"
difficulty: "Easy"    # Difficulty level badge shown on article cards.
                      # "Easy"/"Medium"/"Hard" (or "Легко"/"Средне"/"Сложно") get a colored badge;
                      # any other value is shown with a neutral badge.
tags: ["hugo", "css"] # Shown as chips on cards and at the bottom of the article
featured: true        # Pins the article into the "Featured" block of the blog sidebar
                      # (up to 3 posts; if none are marked, the 3 most recent are shown instead)
rank: 10              # Optional manual position in the blog feed, taxonomy lists
                      # and "Featured" block. Lower values come first. Ranked
                      # entries appear before unranked ones, which stay in
                      # reverse-chronological order.
                      # Sections with `Params.series` are ranked by `rank` on their
                      # `_index.md`; the latest article date is still shown on the card.
math: true            # Enable KaTeX math rendering ($E = mc^2$)
toc: true             # Enable/disable Table of Contents sidebar
tocDisable: false     # Alternative way to hide the TOC (either this or `hideToc`)
hideToc: false        # Alias for `tocDisable`
searchHidden: false   # Exclude page from Pagefind search & site search engines.
                      # Also adds <meta name="robots" content="noindex, nofollow">
                      # (same effect as `noindex`, see below).
noindex: false        # Add <meta name="robots" content="noindex, nofollow"> to the page
                      # without excluding it from the on-site Pagefind search.
themeMode: "blog"     # Per-section/per-page override: "docs" or "blog".
                      # Falls back to the nearest section, then params.themeMode.
layout: "landing"     # Built-in standalone layouts: "landing" or "listing".
sidebar: false        # false removes the sidebar and menu toggle on this page;
                      # true forces the full sidebar. `sidebarDrawerOnly: true`
                      # keeps it as a mobile drawer only.
---
```

---
