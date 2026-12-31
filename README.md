<h3 align="center">biforma</h3>

<p align="center">
    <strong>
    A minimal, fast, and feature-rich multi-mode Hugo theme for documentation, blogs, and product pages.
    </strong>
</p>
<p align="center">
    <a href="https://gohugo.io">
        <img src="https://img.shields.io/badge/Hugo-v0.170.1%2B-blue?style=flat-square&logo=hugo" alt="Hugo Version">
    </a>
    <a href="#license">
        <img src="https://img.shields.io/badge/License-GPL--3.0-green?style=flat-square" alt="License" />
    </a>
</p>
<p align="center">
    <a href="#features">Features</a> •
    <a href="#quick-start">Quick Start</a> •
    <a href="#example-site">Example Site</a> •
    <a href="#documentation">Documentation</a> •
    <a href="#license">License</a>
</p>
<hr>

<p align="center">
  <img src="https://raw.githubusercontent.com/b1sted/biforma/main/images/screenshot.png" alt="biforma demo" width="600"/>
</p>

## Features

Biforma ships one content tree with explicit page modes, a static-friendly asset
pipeline, and a comprehensive set of technical-writing components.

- **Theme modes (`themeMode`)**: `docs` (tree sidebar, TOC, grouped sections),
  `blog` (balanced bento feed, profile/category sidebar), and `landing`
  (configurable product page), set per site, section, or page so docs, blog,
  landing, and listing routes coexist on one site.
- **Standalone layouts**: data-driven `landing` pages (`data/landing*.yaml` or
  front matter) and a responsive `listing` directory layout
  (`data/listings*.json` or front matter) with optional metadata fields for
  catalogs and release artifacts.
- **Blog and series**: adaptive bento grid for any post count, chronological
  feed with the newest post as the hero, `featured` posts in the sidebar,
  configurable category sorting (alphabetical, manual, or hybrid order),
  a capped 5-row categories block, a dedicated `/categories/` catalog, a
  separate compact courses/series block, cover images, clickable tags, real
  blog sections with an all-sections catalog, and multi-part series sections
  (`series: true`).
- **Documentation components**: grouped sections with filters and expand/collapse,
  table of contents, heading anchors, breadcrumbs, page navigation, opt-in
  section navbox, citations with `sources`, `define` inline/modal terms, tabs,
  side-by-side code comparison, admonitions and GitHub-style `> [!NOTE]` alerts,
  equations (`equation`, `eqref`, `where`), `details`, and image lightbox.
- **Code and binary inspection**: Chroma syntax highlighting with copy buttons,
  plus a dedicated disassembly renderer (`x86asm`, `armasm`, `aarch64`, `disasm`,
  `objdump`) that colors addresses, bytes, opcodes, registers, and symbols.
- **Math and diagrams**: KaTeX formulas and Mermaid diagrams load on demand;
  optional build-time SSR is available through `scripts/render-math.ts` and
  `scripts/render-mermaid.ts` (`scripts/package.json` declares `jsdom` and
  `puppeteer-core`).
- **Search**: Pagefind is built after Hugo with `npx pagefind --site public`;
  the search modal lazy-loads the index and filters by language.
- **Bilingual sites**: Hugo multilingual setup with per-language content trees,
  `translationKey` mirrors, language-aware menus, localized landing/listing
  data, `hreflang` alternates, and `x-default`.
- **AI-ready outputs**: plain Markdown mirrors (`index.md`) for every page and
  per-language `/llms.txt` indexes, with `searchHidden`/`noindex`/`llmsHidden`
  exclusions.
- **Print and PDF**: shared `@media print` styles in `main.css` produce clean
  printable articles with code, math, Mermaid, tabs, and `<details>` intact.
- **Opt-in donations and licenses**: both stay disabled by default. Donations
  come from the site's `data/donations.yaml` (card providers and crypto wallets
  with build-time QR codes); the license modal reads the site's own
  `data/licenses.yaml` and keeps no bundled license catalogue.
- **PWA and offline**: manifest, installable icons, service worker, offline
  fallback, and intent-based link prefetching.
- **Assets without per-page module maps**: one shared `main.css` (with
  `print.css` last), per-layout `landing.css`/`listing.css`, `katex.min.css`
  only on math pages, a shared `app.bundle.js`, and lazy feature bundles
  (`define`, `lightbox`, `license`, `donation`).
- **Site plumbing**: About layout with configurable contribution and vulnerability
  showcase tabs, project metadata and `project-infobox`, structured data, CSP
  defaults, RSS feeds, sitemap, and theme/language toggles.

## Quick Start

### Starter (recommended for new sites)

`starter/` is a minimal working site with a clean `hugo.toml` and one docs and
blog section. It deliberately ships no `landing.yaml`, `listings.json`,
`donations.yaml`, or `licenses.yaml`; opt into those features only when needed.

```bash
hugo server --source starter
```

To use it as your own site, copy `starter/`, add the theme as a submodule, and
remove the `themesDir` line from `hugo.toml`:

```bash
git submodule add https://github.com/b1sted/biforma.git themes/biforma
```

Build it from the theme repository with:

```bash
HUGO_ENV=production hugo --source starter --gc --minify --panicOnWarning
npx pagefind --site starter/public
```

### Production build

Canonical commands from the repository root:

```bash
HUGO_ENV=production hugo --source exampleSite --gc --minify --panicOnWarning
npx pagefind --site exampleSite/public
```

Pagefind writes the search index after Hugo finishes. Without the index, the
search modal shows a short build instruction instead of results.

CI runs the optional KaTeX and Mermaid pre-render scripts on the production
build before Pagefind, the UI audit, and Lighthouse. Pre-rendering Mermaid
keeps the multi-megabyte client runtime off documentation pages, which contain
near-above-the-fold diagrams.

### Optional build-time rendering

The client-side KaTeX and Mermaid modules work without any Node step. To
pre-render math and diagrams for production, install the scripts' dependencies
and run them after Hugo:

```bash
npm --prefix scripts install
npm --prefix scripts run typecheck
node scripts/render-math.ts exampleSite/public
node scripts/render-mermaid.ts exampleSite/public
```

The same commands are available as npm scripts:

```bash
cd scripts
npm run render:math -- ../exampleSite/public
npm run render:mermaid -- ../exampleSite/public
```

Both scripts are optional; `render-math.ts` requires `jsdom` and
`render-mermaid.ts` requires `jsdom` plus `puppeteer-core` and a local
Chromium/Chrome binary. Client modules in `assets/js/**/*.ts` and scripts in
`scripts/*.ts` are checked by strict TypeScript configs (`tsconfig.json` and
`tsconfig.scripts.json`) via `npm --prefix scripts run typecheck`; scripts use
native Node ESM TypeScript on Node >= 22.18.

Data contracts are documented as JSON Schemas in `schemas/` and verified by
`npm --prefix scripts test` (`scripts/test/schemas.test.ts`).

## Example Site

`exampleSite/` is a compact bilingual (English + Russian) site for the fictional
package manager **Kestrel** rather than a feature gallery. It exercises every
theme mode and component in realistic content:

- `/` — landing page driven by `data/landing_en.yaml` / `data/landing_ru.yaml`;
- `/packages/` and `/packages/plugins/` — listing catalog with release
  artifacts, versions, platforms, sizes, and SHA-256 digests;
- `/docs/` — grouped documentation with tabs, KaTeX, Mermaid, `define`,
  `compare`, `cite`/`sources`, `disasm`, `<details>`, print, and lightbox;
- `/guides/` — second `themeMode: "docs"` root demonstrating collapsible
  multi-root documentation navigation and publishing guides;
- `/blog/` — bento feed with the newest post as the hero, featured sidebar
  entries, a two-part series, and project infobox;
- `/categories/` — localized all-categories catalog (empty-state friendly on
  the demo site, which only uses one series section);
- `/about/` — profile, related subprojects, configurable contribution and vulnerability tabs, donation dialog, and license modal.

Run it locally with:

```bash
hugo server --source exampleSite
```

Content lives in `content/en/` and `content/ru/` with matching `translationKey`
values; the header language toggle always links to the mirrored translation.

## Documentation

Detailed references live in [`docs/`](docs/README.md):

- [Theme modes](docs/theme-modes.md) — docs/blog/landing modes and header menu;
- [Shell options](docs/shell-options.md) — sidebar and drawer behaviour;
- [Landing layout](docs/landing-layout.md) and
  [Listing layout](docs/listing-layout.md);
- [Configuration, assets, and donations](docs/configuration.md) — params,
  licensing, donations, PWA assets, and known limitations;
- [Front matter](docs/front-matter.md) and [Shortcodes](docs/shortcodes.md);
- [Page components](docs/components.md) — sections, series, About and project pages;
- [Icons and social links](docs/icons-and-social.md) — sprite icons, `params.social`, custom networks;
- [Assets, analytics, sitemap](docs/assets-analytics-sitemap.md);
- [AI-ready outputs](docs/llms-and-markdown.md) and
  [Print and PDF](docs/print-and-pdf.md).

The theme minimum is Hugo **0.170.1+**. Use `starter/` for a clean starting
point, `exampleSite/` as a realistic bilingual reference, and `docs/` as the
single source of truth for configuration details.

## License

Distributed under the **GNU General Public License v3.0**. The GPL applies to
the theme's source code, templates, and styling; site content created with
Biforma remains the property of its respective author under their chosen
license.

Full text: [LICENSE](./LICENSE). Third-party components and their licenses are
listed in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
