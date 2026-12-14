# Biforma theme documentation

These notes describe the behaviour implemented by the templates in `layouts/`
and the defaults in `data/`. They complement the main [README](../README.md),
the minimal [`starter/`](../starter/) and the full [`exampleSite/`](../exampleSite/).

| Document | Topics |
|:---------|:-------|
| [Theme modes](theme-modes.md) | `themeMode`, mixed docs/blog sections, `menus.header`, mobile drawer |
| [Shell options](shell-options.md) | `params.sidebar`, `sidebar: false`, drawer-only pages, 404 |
| [Landing layout](landing-layout.md) | `layout: "landing"`, data priority, sections, automatic asset detection |
| [Listing layout](listing-layout.md) | `layout: "listing"`, entries, `data/listings.json`, multilingual links, SEO |
| [Configuration, assets, and donations](configuration.md) | All `params`, licensing, donations, module bundles, PWA assets, known limitations |
| [Front matter](front-matter.md) | Page and section front matter keys |
| [Shortcodes](shortcodes.md) | Admonitions, equations, citations, code, Mermaid, tabs, define, project boxes |
| [Page components](components.md) | Section groups, blog bento and categories, series, About and project pages |
| [Assets, analytics, sitemap](assets-analytics-sitemap.md) | `main.css`/`app.bundle.js`, feature bundles, GTM, sitemap output |
| [AI-ready outputs](llms-and-markdown.md) | Markdown page output, `/llms.txt`, exclusions, opt-out |
| [Print and PDF](print-and-pdf.md) | print palette, page breaks, tabs/details, external URLs |

## Canonical build commands

Build the example site (or `starter/`) from the repository root:

```bash
HUGO_ENV=production hugo --source exampleSite --gc --minify --panicOnWarning
npx pagefind --site exampleSite/public
```

Math and Mermaid are client-side and lazy-loaded by default. Optional
build-time SSR lives in `scripts/` (dependencies and npm scripts are declared
in `scripts/package.json`):

```bash
npm --prefix scripts install
node scripts/render-math.js exampleSite/public
node scripts/render-mermaid.js exampleSite/public
```

For the minimal starter:

```bash
HUGO_ENV=production hugo --source starter --gc --minify --panicOnWarning
npx pagefind --site starter/public
```

## Example site map

- `/` — landing page via `themeMode = "landing"` with `data/landing.yaml`;
- `/guides/` — `themeMode: "docs"`;
- `/blog/` — `themeMode: "blog"`;
- `/files/` — `layout: "listing"` with `data/listings.json`.

The landing renderer is not tied to the home page: any regular page can use
`layout: "landing"` (see [Landing layout](landing-layout.md)).
