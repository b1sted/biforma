# Front matter

Supported page parameters in Markdown headers:

```yaml
---
title: "Article Title"
subtitle: "Optional subtitle shown under the title" # Falls back to `description` if omitted
description: "Brief summary of the article"
translationKey: "docs-install" # Stable key linking translations to the same page
image: "/images/cover.svg"     # Open Graph fallback image (and article cover when used)
ogImage: "/images/custom-og.png" # Explicit OG/Twitter image; skips generated card
ogDescription: "Custom social description" # Overrides description for OG/Twitter meta
ogGenerate: false     # Disable generated 1200x630 OG card for this article
icon: "🚀"            # Emoji icon displayed in cards and sidebar
group: "Getting Started" # Group notes into collapsible sections, filters, and virtual sidebar groups
group_title: "Getting Started" # Localized display title for the group
group_description: "Core guides for beginners"
weight: 10            # Ordering inside its section/sidebar level (lower first)
difficulty: "Easy"    # Difficulty badge on article cards and generated OG cards.
                      # "Easy"/"Medium"/"Hard" (or "Легко"/"Средне"/"Сложно") get a colored badge;
                      # any other value is shown with a neutral badge.
tags: ["hugo", "css"] # Shown as chips on cards and at the bottom of the article
# Blog categories are real content sections, not Hugo taxonomy terms.
featured: true        # Pins the article into the "Featured" block of the blog sidebar
                      # (up to 3 posts; if none are marked, the 3 most recent are shown instead)
rank: 10              # Optional manual position inside a blog category
                      # section listing. Lower values come first; ranked entries
                      # appear before unranked ones, which stay in reverse-
                      # chronological order. The main blog feed and its latest
                      # post hero always follow publication date, and taxonomy
                      # lists stay reverse-chronological.
                      # Sections with `Params.series` are ranked by `rank` on their
                      # `_index.md`; the latest article date is still shown on the card.
series: true          # On a section `_index.md`: render the section as one blog series card
order: 10             # Optional blog category order (lower first). Used by the
                      # sidebar/catalog "manual" and default "hybrid" sorting.
math: true            # Enable KaTeX math rendering ($E = mc^2$)
mermaid: true         # Enable Mermaid diagram assets on the page
toc: true             # Enable/disable the TOC, or set a mode: "auto" | "inline" | "sidebar" | "off"
tocPosition: "auto"   # Per-page TOC placement override (same modes as params.toc.position)
tocDisable: false     # Alternative way to hide the TOC (either this or `hideToc`)
hideToc: false        # Alias for `tocDisable`
sectionLayout: "list" # Docs section override: "grid" | "list"
breadcrumbs: false    # Per-page breadcrumbs override (about pages default to false)
searchHidden: false   # Exclude page from Pagefind search & site search engines.
                      # Also adds <meta name="robots" content="noindex, nofollow">
                      # (same effect as `noindex`, see below).
noindex: false        # Add <meta name="robots" content="noindex, nofollow"> to the page
                      # without excluding it from the on-site Pagefind search.
llmsHidden: false     # Exclude page and descendants from llms.txt / Markdown lists
markdownLink: false   # Hide the "View Markdown" action on this page (or section)
editPage: false       # Hide the "Edit on GitHub" action on this page
editURL: "https://github.com/user/repo/edit/main/content/docs/page.md"
                      # Explicit edit URL; overrides params.editPage for this page
themeMode: "blog"     # Per-section/per-page override: "docs", "blog", "landing"
                      # or "listing". Falls back to the nearest section, then
                      # params.themeMode.
layout: "landing"     # Built-in standalone layouts: "landing", "listing" or
                      # "blog-section" (bento blog category stream).
sectionStyle: "bento" # On a blog category section: "bento" renders the same
                      # cards feed as the blog home (ignored for series: true).
series: "mini-series" # On regular pages: a lightweight cross-section mini-series
                      # for prev/next navigation. On a section `_index.md` keep
                      # `series: true` for the course/series card behaviour.
noTranslation: true   # Cross-domain pair only: hide hreflang/sitemap alternate and
                      # point the language toggle at alternateLanguage.baseURL.
alternatePath: "/other/path/" # Cross-domain pair only: path on the other domain
alternateURL: "https://..."   # Cross-domain pair only: full alternate page URL
sidebar: false        # false removes the sidebar and menu toggle on this page;
                      # true forces the full sidebar. `sidebarDrawerOnly: true`
                      # keeps it as a mobile drawer only.
sectionNav: true      # Show the opt-in section navigation box after prev/next navigation
sources:              # Citations for the `cite` shortcode and automatic Sources block
  - id: pubgrub
    author: "Natalie Weizenbaum et al."
    title: "PubGrub: Version solving"
    year: 2019
    url: "https://github.com/dart-lang/pub/blob/master/doc/solver.md"
screenshot: "/images/project.png" # Optional project metadata screenshot (lightbox)
projectMeta: true     # Render the project metadata block above the article
projectType: "CLI"
language: "Rust"
year: 2026
status: "Stable"
github: "https://github.com/example/project"
demo: "https://example.com"
documentation: "https://example.com/docs"
---
```

Inside the docs sidebar, `group` on pages directly under a docs root creates a
virtual group row (unless a real child section with its own `_index.md` exists
at that path). Inside a real child section, `group` is ignored because the
real section hierarchy takes priority. The sidebar renders at most two levels
below each docs root; deeper pages remain reachable through their section,
which is highlighted while one of those pages is open. See
[Page components](components.md#docs-sidebar-navigation-tree).

Listing pages also accept `listing_data`, `listing_key`, `listing_path`, and
`parent_href` (see [Listing layout](listing-layout.md)); landing pages accept
`landing_data` or inline landing sections (see
[Landing layout](landing-layout.md)). Bilingual content pairs pages in
`content/en/` and `content/ru/` using the same `translationKey`.
