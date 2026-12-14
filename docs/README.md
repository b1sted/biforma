# Biforma theme documentation

These notes describe the behaviour implemented by the templates in `layouts/`
and the defaults in `data/`. They complement the main [README](../README.md) and
the live examples in [`exampleSite/`](../exampleSite/).

| Document | Topics |
|:---------|:-------|
| [Theme modes](theme-modes.md) | `themeMode`, mixed docs/blog sections, `menus.header`, mobile drawer |
| [Shell options](shell-options.md) | `params.sidebar`, `sidebar: false`, drawer-only pages, 404 |
| [Landing layout](landing-layout.md) | `layout: "landing"`, data priority, sections, automatic asset detection |
| [Listing layout](listing-layout.md) | `layout: "listing"`, entries, `data/listings.json`, multilingual links, SEO |
| [Assets, analytics, sitemap](assets-analytics-sitemap.md) | `cssModules`, `jsModules`, tree-shaking, GTM, sitemap output |
| [AI-ready outputs](llms-and-markdown.md) | Markdown page output, `/llms.txt`, exclusions, opt-out |
| [Print and PDF](print-and-pdf.md) | print palette, page breaks, tabs/details, external URLs |

The example site now demonstrates the mixed mode and both standalone layouts:

- `/` — the landing page via `themeMode = "landing"` with `data/landing.yaml`;
- `/guides/` — `themeMode: "docs"`;
- `/blog/` — `themeMode: "blog"`;
- `/files/` — `layout: "listing"` with `data/listings.json`.

The landing renderer is not tied to the home page: any regular page can use
`layout: "landing"` (see [Landing layout](landing-layout.md)).

Build it with warnings as errors:

```bash
HUGO_ENV=production hugo --source exampleSite --themesDir ../.. \
  --gc --minify --panicOnWarning --baseURL http://127.0.0.1:4173/
```
