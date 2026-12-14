<h3 align="center">biforma</h3>

<p align="center">
    <strong>
    A minimal, fast, and feature-rich dual-mode Hugo theme for documentation and blogging.
    </strong>
</p>
<p align="center">
    <a href="https://gohugo.io">
        <img src="https://img.shields.io/badge/Hugo-v0.156.0%2B-blue?style=flat-square&logo=hugo" alt="Hugo Version">
    </a>
    <a href="#license">
        <img src="https://img.shields.io/badge/License-GPL--3.0-green?style=flat-square" alt="License" />
    </a>
</p>
<p align="center">
    <a href="#features">Features</a> •
    <a href="#quick-start">Quick Start</a> •
    <a href="#documentation">Documentation</a> •
    <a href="#license">License</a>
</p>
<hr>

<br>
<p align="center">
  <img src=".github/assets/demo.webp" alt="biforma demo" width="600"/>
</p>
<br>

## Features

- **Dual mode (`themeMode`)**: `docs` (tree sidebar, TOC, grouped sections) and
  `blog` (bento post feed, profile/category sidebar), set per site, section or
  page so docs and blog sections can coexist in one content tree.
- **Standalone layouts**: configurable `landing` pages driven by front matter
  or `data/landing.yaml`, and a responsive `listing` directory layout driven by
  front matter or `data/listings.json`.
- **Blog feed**: a shared bento grid that rebalances 1, 2, 3, 4, 5 or more
  cards, pagination, series cards, clickable tags/categories, and a category
  sidebar aligned with the `categories` taxonomy.
- **Documentation features**: grouped sections with filters and expand/collapse,
  table of contents, heading anchors, breadcrumbs, page navigation, section
  navbox, citations/sources, `define` modal terms, tabs, compare blocks,
  admonitions (shortcode and GitHub-style `> [!NOTE]` alerts).
- **Search**: Pagefind search built after Hugo; the theme lazy-loads the
  Pagefind bundle when the search modal opens.
- **Math and diagrams**: KaTeX formulas and Mermaid diagrams are rendered
  client-side and lazy-loaded by default. Optional build-time SSR via
  `scripts/render-math.js` and `scripts/render-mermaid.js` pre-renders them to
  static HTML/SVG (`scripts/package.json` lists `jsdom` and `puppeteer-core`).
- **AI-ready output**: optional Markdown mirror pages (`index.md`) and a
  per-language `/llms.txt` index, with sitemap/Pagefind/service-worker-safe
  defaults.
- **Print and PDF**: dedicated `@media print` stylesheet that removes site
  chrome and keeps code, math, diagrams, tabs and `<details>` readable.
- **PWA and offline**: manifest, installable icons, service worker, offline
  fallback page, and intent-based link prefetching.
- **Opt-in donations and licenses**: both are disabled by default. Donations
  are configured in the site's `data/donations.yaml` (card providers and
  crypto wallets with build-time QR codes). License disclosure reads the site's
  own `data/licenses.yaml`; no sample license texts or footer labels are
  bundled in the theme.
- **Components and content**: About page, project metadata/infobox,
  multilingual UI with language switcher, structured data, security headers,
  and per-page CSS/JS module bundles.

## Quick Start

### Starter (recommended for new sites)

`starter/` is a minimal working site with a clean `hugo.toml` and one docs and
blog section. It intentionally has no `landing.yaml`, `donations.yaml`,
`licenses.yaml`, or `listings.json`.

```bash
hugo server --source starter
```

To use it as your own site, copy `starter/`, add the theme as a submodule, and
remove the `themesDir` line from `hugo.toml`:

```bash
git submodule add https://github.com/b1sted/biforma.git themes/biforma
```

### Example site

`exampleSite/` is the full showcase: mixed landing/docs/blog/listing modes,
nested sections, feature shortcodes, KaTeX, Mermaid, donations, license modal,
PWA assets, `llms.txt`, print styles, About page and project pages.

```bash
hugo server --source exampleSite
```

### Production build

Canonical commands from the repository root:

```bash
HUGO_ENV=production hugo --source exampleSite --gc --minify --panicOnWarning
npx pagefind --site exampleSite/public
```

Pagefind writes the search index after Hugo finishes. Without the index, the
search modal shows a short build instruction instead of results.

### Optional build-time rendering

The client-side KaTeX and Mermaid modules work without any Node step. To
pre-render math and diagrams for production (eliminating client hydration and
layout shift), install the scripts' dependencies and run them after Hugo:

```bash
npm --prefix scripts install
node scripts/render-math.js exampleSite/public
node scripts/render-mermaid.js exampleSite/public
```

The same commands are available as npm scripts:

```bash
cd scripts
npm run render:math -- ../exampleSite/public
npm run render:mermaid -- ../exampleSite/public
```

Both scripts are optional; `render-math.js` requires `jsdom` and
`render-mermaid.js` requires `jsdom` plus `puppeteer-core` and a local
Chromium/Chrome binary. Copy `scripts/package.json` together with the scripts
if you vendor them into your project.

## Documentation

Detailed references live in [`docs/`](docs/README.md):

- [Theme modes](docs/theme-modes.md) — docs/blog/landing modes and header menu;
- [Shell options](docs/shell-options.md) — sidebar and drawer behaviour;
- [Landing layout](docs/landing-layout.md) and
  [Listing layout](docs/listing-layout.md);
- [Configuration, assets, and donations](docs/configuration.md) — all params,
  PWA assets, module bundles, donation schema and known limitations;
- [Front matter](docs/front-matter.md) and [Shortcodes](docs/shortcodes.md);
- [Page components](docs/components.md) — sections, series, About and project pages;
- [Assets, analytics, sitemap](docs/assets-analytics-sitemap.md);
- [AI-ready outputs](docs/llms-and-markdown.md) and
  [Print and PDF](docs/print-and-pdf.md).

The theme minimum is Hugo **0.156.0+**. Use `exampleSite/` as a live reference
and `docs/` as the single source of truth for configuration details.

## License

Distributed under the **GNU General Public License v3.0**. The GPL applies to
the theme's source code, templates, and styling; site content created with
Biforma remains the property of its respective author under their chosen
license.

Full text: [LICENSE](./LICENSE).
