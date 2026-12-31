# Biforma theme documentation

These notes describe the behaviour implemented by the templates in `layouts/`,
the UI catalogs in `i18n/`, and the bundled assets in `assets/` and `static/`.
They complement the main [README](../README.md), the minimal
[`starter/`](../starter/) and the bilingual [`exampleSite/`](../exampleSite/).

| Document | Topics |
|:---------|:-------|
| [Theme modes](theme-modes.md) | `themeMode`, mixed docs/blog/landing sections, `menus.header`, mobile drawer |
| [Shell options](shell-options.md) | `params.sidebar`, `sidebar: false`, drawer-only pages, 404 |
| [Landing layout](landing-layout.md) | `layout: "landing"`, data priority, sections, automatic asset detection |
| [Listing layout](listing-layout.md) | `layout: "listing"`, entries, `data/listings.json`, multilingual links, SEO |
| [Configuration, assets, and donations](configuration.md) | All `params`, licensing, donations, asset bundles, PWA assets, known limitations |
| [Languages and cross-domain pairs](i18n.md) | Multilingual sites, `alternateLanguage`/`defaultLanguage`, `hreflang`, `x-default`, noTranslation overrides |
| [Front matter](front-matter.md) | Page and section front matter keys |
| [Shortcodes](shortcodes.md) | Admonitions, equations, citations, code, disassembly, Mermaid, tabs, define, project boxes |
| [Page components](components.md) | Section groups, blog bento and categories, series, About and project pages |
| [Icons and social links](icons-and-social.md) | Sprite ids, `params.social`, custom networks, About social list, overriding `icons.svg` |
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
npm --prefix scripts run typecheck
npm --prefix scripts test
node scripts/render-math.ts exampleSite/public
node scripts/render-mermaid.ts exampleSite/public
```

For the minimal starter:

```bash
HUGO_ENV=production hugo --source starter --gc --minify --panicOnWarning
npx pagefind --site starter/public
```

## Example site map

The example site is a bilingual (EN + RU) Kestrel package manager site with
matching `translationKey` values in `content/en/` and `content/ru/`:

- `/` — landing page via `themeMode = "landing"` with
  `data/landing_en.yaml` / `data/landing_ru.yaml`;
- `/packages/` and `/packages/plugins/` — `layout: "listing"` with
  `data/listings_en.json` / `data/listings_ru.json`;
- `/docs/` and `/guides/` — two `themeMode: "docs"` roots with grouped documentation pages;
- `/blog/` — `themeMode: "blog"` with a bento feed and a `series: true` section;
- `/about/` — `type: "about"` with project/showcase tabs (repositories, issues, pull requests, vulnerabilities), donations and license modal data.

The landing renderer is not tied to the home page: any regular page can use
`layout: "landing"` (see [Landing layout](landing-layout.md)).
