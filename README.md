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
    <a href="#configuration">Configuration</a> •
    <a href="#front-matter">Front Matter</a> •
    <a href="#shortcodes">Shortcodes</a> •
    <a href="#license">License</a>
</p>
<hr>

<br>
<p align="center">
  <img src=".github/assets/demo.webp" alt="biforma demo" width="600"/>
</p>
<br>

## Features

- **Dual Mode (`themeMode`)**: Switch between `docs` (tree navigation, Table of Contents, category filters) and `blog` (clean post feed, metadata). A section or page can override the site default, so docs and blog sections can coexist in one content tree.
- **Standalone Layouts**: A configurable `landing` layout (hero, stats, showcase, highlights, channels, split, FAQ, CTA) and a responsive `listing` layout for directory indexes, both enabled from front matter.
- **Documentation Landing**: An automatically generated docs index with section cards and recent updates, using the same card components and typography as the blog.
- **Blog Series**: Collapse a multi-part guide into a single card on the blog home while keeping every article accessible from the section page.
- **Manual Ordering**: Reorder social icons with `params.socialOrder`, pin blog entries with the `rank` front matter key, and weight About-page social links, projects and project links.
- **Multilingual & i18n**: Built-in internationalization with localized UI strings and an optional header language switcher for multi-language sites.
- **Performance First**: Zero-FOUC dark/light theme toggle, local variable fonts (*Inter*, *JetBrains Mono*), lazy-loaded analytics, lazy license texts, and a strict script CSP without `unsafe-inline`.
- **Instant Search**: Powered by Pagefind for zero-config, ultra-fast client-side search.
- **Math & Typography**: Built-in KaTeX math rendering (including optional build-time SSR), Chroma syntax highlighting, side-by-side code comparison, tabs, inline/modal `define` explanations, and admonitions (shortcode and GitHub-style `> [!NOTE]` callouts).
- **AI-Ready Output**: Optional Markdown mirror pages (`index.md`) and a per-language `/llms.txt` index for LLMs, editors, and copy/paste workflows, with sitemap/Pagefind/SW-safe defaults.
- **Print to PDF**: A showcase-grade `@media print` palette that strips site chrome, keeps code/math/diagrams readable, and expands tabs and `<details>` without inline scripts.
- **Diagrams (Mermaid.js)**: Lazy-loaded (IntersectionObserver) offline Mermaid rendering that auto-switches between dark/light themes, with a zoom & pan lightbox for every diagram. Build-time SSR renders both themes and avoids shipping the Mermaid runtime.
- **Enhanced Media**: Auto-calculated image dimensions for page resources and site `static/` files (prevents CLS), eager/high priority for the first article image, and a built-in image zoom lightbox.
- **Heading Anchors**: Hover-revealed anchor links next to headings (up to the configured TOC depth), with TOC-consistent smooth scrolling.
- **Citation Anchors**: Zero-JS smooth scrolling and a CLS-safe `:target` pulse for footnotes, bibliography entries, and numbered formulas, with fixed-header offsets and a reduced-motion fallback.
- **License Modal & Footer Credit**: Per-page code/content license disclosure via modal (license texts are fetched from a fingerprinted JSON file on first open), plus an optional "Theme: Biforma" credit line in the footer.
- **Obfuscated Email Links**: Base64-encoded `mailto:` links to reduce scraping by spam bots.
- **PWA & Offline**: Web app manifest, installable icons, a service worker with cache-first fonts/icons and stale-while-revalidate CSS/JS, an offline fallback page, plus intent-based link prefetching.
- **Section Components**: Collapsible, filterable article groups with an expand-all control, persistent state, data-driven group metadata, and a per-section navigation box on article pages.
- **Project Components**: Optional project metadata block (screenshot, specs, links), a project-infobox shortcode, and a project archetype.
- **Security & SEO**: Configurable Content-Security-Policy with externalized scripts, robots.txt, locale-aware dates, hreflang with `x-default`, Open Graph/Twitter metadata, and JSON-LD for articles, collections, breadcrumbs and the author profile.
- **Zero Bloat**: Modular CSS/JS bundle compilation — loads only the assets needed for each specific page.

## Quick Start

### Installation

Add `biforma` as a Git submodule to your Hugo site:

```bash
git submodule add https://github.com/b1sted/biforma.git themes/biforma
```

### Example Site

A complete, self-contained example lives in `exampleSite/`. It demonstrates
both layout modes, nested documentation sections, rich Markdown, math,
footnotes, shortcodes, Pagefind search, the About page, and PWA assets:

```bash
hugo server --source exampleSite
```

The demo mixes modes on one site: `/` uses `themeMode = "landing"` with
`data/landing.yaml`, `/guides/` sets `themeMode: "docs"`, `/blog/` sets
`themeMode: "blog"`, and `/files/` uses `layout: "listing"` with
`data/listings.json`. See `exampleSite/README.md` for the content map and build
commands, and `docs/` for the template-level reference.

### Search Indexing

Generate the search index after building your site:

```bash
hugo --gc --minify
npx pagefind --site public
```

Pagefind detects the language from `<html lang>` and the theme adds an explicit
`language` filter, so `/en/` searches return English pages and `/ru/` searches
return Russian pages. Dates in templates use `i18n "date_format"` and are
locale-aware.

### Build-time Rendering (Optional)

The theme can pre-render KaTeX math and Mermaid diagrams to static HTML/SVG
before deployment, eliminating client-side layout shift and flashes of
unstyled content. Copy the scripts from `themes/biforma/scripts/` into your
site's `scripts/` directory and run them after `hugo`:

```bash
node scripts/render-math.js public
node scripts/render-mermaid.js public
```

- `render-math.js` pre-renders all formulas, including those inside `define`
  modal templates. Requires `jsdom`.
- `render-mermaid.js` renders both light and dark themes at build time.
  Requires `jsdom` and `puppeteer-core` with a local Chromium/Chrome binary.

Both scripts are optional: without them the client-side modules render the
same content on demand.

### PWA & Offline

The theme ships with a web app manifest, installable icons, an offline fallback
page, and a service worker that is registered automatically after page load.
Fonts and icons use a cache-first strategy, CSS/JS use stale-while-revalidate,
and pages use network-first with a cached/offline fallback. Bump
`CACHE_VERSION` when changing the precache list.

The bundled `static/manifest.json` is intentionally generic. To brand the
installed app, override it by placing your own `static/manifest.json` in the
site root (site static files take precedence over theme files). Keep the icon
paths relative if the site is hosted under a subpath.

`static/sw.js` derives its scope from its own URL, so it works both at the site
root and under a base path. The service worker skips Pagefind assets to avoid
caching the search index.

### Theme Assets and Hugo Modules

The root `go.mod` makes the theme installable as a Hugo Module. Templates look
up theme-owned static assets (icons, the manifest, the service worker) through
Hugo assets first; the theme's `hugo.toml` mounts `static` to `assets/static`
so this works for Git submodules and Hugo Modules alike. If you vendor the
theme outside `themes/`, point `params.themeAssetsDir` at its directory:

```toml
[params]
  themeAssetsDir = "vendor/biforma"
```

---

## Configuration

Add the following options to your `hugo.toml`:

```toml
baseURL = "https://example.com"
title = "My Site"
theme = "biforma"

# Optional Multilingual Configuration
defaultContentLanguage = "ru"

[languages]
  [languages.ru]
    label = "Русский"
    weight = 1

  [languages.en]
    label = "English"
    weight = 2

[params]
  # Select the default theme mode: "docs", "blog", or "landing" (home page).
  # Sections and pages may override it with `themeMode` in front matter.
  themeMode = "docs"

  logo = "📝"          # Emoji or a path/URL to an SVG/PNG image
  description = "Notes & Technical Documentation"
  author = "Your Name"
  keywords = ["hugo", "documentation", "blog"]  # Default <meta name="keywords"> fallback

  # Content-Security-Policy. The theme ships a policy that allows local assets,
  # Pagefind WASM and the built-in analytics. All scripts are external files;
  # inline styles (critical CSS) still require style-src 'unsafe-inline'.
  # Set to false to disable the meta tag, or replace it with your own policy.
  csp = "default-src 'self'; ..."

  # Navigation & Links
  mainSite = "https://example.com"
  github = "https://github.com/b1sted"
  donate = "https://provider.example/pay"  # Legacy single-link fallback; see data/donations.yaml
  searchPlaceholder = "Search..."

  # About link in the header/sidebar (default: true)
  showAbout = true

  # Contact links can also come from params.social / params.externalLinks:
  #   [params.social]
  #     github = "https://github.com/..."
  #     telegram = "https://t.me/..."
  #     email = "you@example.com"
  #     packages = "https://github.com/.../packages"  # optional package repository
  #     obtainium = "https://..."                      # optional Obtainium instance
  #   [params.externalLinks]
  #     donateUrl = "https://..."
  #     packagesUrl = "https://..."  # fallback for params.social.packages
  #     obtainiumUrl = "https://..."  # fallback for params.social.obtainium
  # Header, footer, sidebar and donation blocks share the same fallback chain.
  #
  # Manual icon order (blog sidebar and footer). Unlisted icons keep their
  # default relative order; keys not supported by a given area are ignored.
  # socialOrder = ["packages", "obtainium", "github", "telegram", "email", "donate"]

  # Default Open Graph image (used when a page has no `image` param)
  defaultImage = "/images/og-default.png"

  # Analytics (only rendered by production builds with real IDs)
  googleAnalytics = "G-XXXXXXXXXX"
  googleTagManager = "GTM-XXXXXXX"
  yandexMetrika = 12345678
  yandexWebvisor = false

  # Verification Meta Tags
  googleVerification = "your-google-verification-code"
  yandexVerification = "your-yandex-verification-code"

  # Table of Contents
  tocMaxLevel = 3   # Deepest heading level (h2=2 ... h6=6) that gets a hover anchor link;
                    # should match markup.tableOfContents.endLevel

  # Blog pagination (only used when themeMode = "blog")
  blogPageSize = 14  # Posts per page on the blog home (default: 14). The bento grid
                     # layout assumes a full page (hero + wide cards at fixed positions),
                     # so keep this >= 8 or the layout will look sparse on the last page.
  blogSections = ["blog", "notes"]  # Optional: limit the blog feed to these sections.
                                    # When omitted, all regular pages except `rss`,
                                    # `searchHidden` and `type: about` are included,
                                    # including pages stored in the content root.

  # Footer Theme Credit
  showThemeCredit = true                            # Set false to hide the "Theme: Biforma" footer line
  themeName = "Biforma"                             # Override the displayed theme name
  themeURL = "https://github.com/b1sted/biforma"    # Override the link target

  # Content licenses
  # Keys must match data/licenses.yaml in the theme. The footer opens the
  # built-in license modal with permissions and the full license text.
  # [params.license]
  #   enable = true
  #   code = "polyform"
  #   codeName = "PolyForm Noncommercial 1.0.0"
  #   content = "cc_by_nc"
  #   contentName = "CC BY-NC 4.0"
  #
  # Optional Markdown prepended/appended to a license body in the modal.
  # Keys are license IDs; values can be plain strings (both languages) or
  # tables with `ru`/`en`. Handy for PolyForm's "Required Notice:" line.
  #   [params.license.prepend.polyform]
  #     ru = "Required Notice: Copyright [Author] ([Website])"
  #     en = "Required Notice: Copyright [Author] ([Website])"
  #   [params.license.append.polyform]
  #     ru = "Additional text after the license body."

  # RSS feed
  rssSections = ["blog", "notes"]     # Optional: limit the home feed to these sections.
                                      # When omitted, all sections except `rss` and
                                      # pages marked `searchHidden`/`type: about` are included.
  rssFullContent = true               # Include full rendered article HTML in <description>.
                                      # Set false to fall back to description/summary.

  # Sidebar customization. `hideOnHome` hides the desktop column on the home
  # page only; `drawerOnly` keeps a mobile drawer everywhere. The top-level
  # `params.sidebarDrawerOnly` and per-page `sidebarDrawerOnly: true` are
  # aliases for drawer-only. A page may also set `sidebar: false` or
  # `sidebar: true`; landing pages and the 404 page are drawer-only by default.
  [params.sidebar]
    generalTitle = "General"           # Rename root section (default: "Общее")
    hideGeneralTitle = false           # Set true to hide root section title
    # hideOnHome = true
    # drawerOnly = true

# Optional header navigation. Entries are sorted by weight and shown in the
# top bar on desktop and in the mobile drawer at <= 1024px. `icon` may be an
# id from icons.svg ("file", "user", "icon-list") or an emoji; `iconName` is
# an alias for sites that store the sprite id separately.
[[menus.header]]
  name = "Docs"
  pageRef = "/docs"
  weight = 10
  [menus.header.params]
    icon = "file"

[[menus.header]]
  name = "Blog"
  pageRef = "/blog"
  weight = 20
  [menus.header.params]
    icon = "📝"

# The legacy params.mainSite, params.showAbout (with showHeaderAbout) and
# params.donate links keep working; entries that duplicate a menu URL are
# skipped so the header and drawer stay free of repeated links.

# Optional: customize how deep headings are collected into the sidebar TOC.
# If you change this, update params.tocMaxLevel above to match — Hugo doesn't
# expose this section to templates, so the theme can't read it directly.
[markup.tableOfContents]
  startLevel = 2
  endLevel = 3
```

The theme ships a fallback `static/robots.txt`. For an absolute sitemap URL,
enable Hugo's robots template so the theme's `layouts/robots.txt` is used:

```toml
enableRobotsTXT = true
```

Sections are not paginated: only the blog home uses `blogPageSize`. This avoids
duplicate `/section/page/N/` pages with identical content. Use
`params.blogSections` to control which sections appear in the blog feed.

---

## Donations

The theme never ships a payment provider URL or wallet addresses. Donation
methods live in the site's `data/donations.yaml`, so moving from one payment
provider to another (or adding a wallet) is a data-only change. QR codes are
generated by Hugo at build time with `images.QR`; there are no third-party QR
services and no client-side QR library.

```yaml
# data/donations.yaml
enabled: true

modal:
  title: "Support the author"   # optional
  eyebrow: ""                   # empty hides the uppercase line

card:
  url: "https://provider.example/pay"
  title: "Bank card"
  description: "Visa, Mastercard, SEPA"
  button: "Continue to payment"

crypto:
  title: "Cryptocurrency"
  note: "Send funds only on the selected network."
  wallets:
    - id: evm
      label: "EVM"
      assets: ["ETH", "USDT", "USDC"]
      address: "0x..."
      networks:
        - name: "Ethereum"
          short: "ERC20"
          assets: ["ETH", "USDT", "USDC"]
        - name: "Arbitrum"
          short: "Arbitrum One"
          assets: ["ETH", "USDT", "USDC"]

    - id: ton
      label: "TON"
      assets: ["TON", "USDT"]
      network: "TON"
      address: "UQ..."
      uri: "ton://transfer/UQ..."
```

- One wallet entry renders one QR code and one address. Multiple `networks`
  share that address and QR; the modal only switches the network label and
  warning. Use a separate wallet entry when the address is different.
- `assets` can be set per wallet and overridden per network. The warning next
  to the address is generated from the active network's assets.
- Keep a shared-address wallet's `networks` list short (two or three). The
  address and QR do not change between networks, so each extra entry only adds
  another way for a donor to pick the wrong network; more than three chips also
  wrap to a second row in the modal.
- `uri` is optional. When set, it is encoded in the QR code (for example
  `bitcoin:...`, `ton://transfer/...`, `solana:...`); otherwise the plain
  address is encoded. Add `memo` when a network requires a tag.
- `qr.level` (`low`, `medium`, `quartile`, `high`) and `qr.scale` (pixels per
  module) are optional; defaults are `medium` and `16`.
- `modal.title` and `modal.eyebrow` override the modal copy. An explicitly
  empty `modal.eyebrow` hides the uppercase line above the title.
- `card.url` is the legacy single-link form and remains the first-choice link
  for the header, sidebar, footer and menu donate entries. A menu entry marked
  with `params.donation = true` takes its href from the data file
  automatically. In card-only mode, `params.donateButtonText` overrides the
  card button label. The old `params.donate` /
  `params.externalLinks.donateUrl` values remain as a fallback for sites that
  do not use `data/donations.yaml`. Once the data file exists it is
  authoritative: leave the card URLs empty to run a crypto-only setup.

### Several card providers

Use `card.items` when more than one payment page should accept cards:

```yaml
card:
  title: "Bank card"
  description: "Choose a payment provider"
  button: "Continue to payment"   # default for every item
  items:
    - title: "CloudTips"
      description: "Visa, Mastercard, MIR"
      url: "https://provider-a.example/pay"
    - title: "Boosty"
      description: "Card payments via Boosty"
      url: "https://provider-b.example/pay"
      button: "Open Boosty"       # optional per-item override
```

`items` may also be a plain list of URL strings (`urls:` inside `card`, or the
card value itself as a list); each item title then falls back to the link's
host. `card.url` remains a one-item shortcut and is still used for the
no-JavaScript links.

A single card link keeps the old behaviour: the article Card button is a direct
redirect to the provider. With two or more card items the button opens the
shared modal on the card panel, where every provider is a separate link. The
same rule applies to the header, sidebar and footer donate entries when crypto
is disabled; with crypto enabled they open the modal with tabs as usual.

When crypto is configured, all entry points share one modal. The header,
sidebar and footer icons open it with the Card/Crypto switcher, and the modal
starts on the card tab. Method-specific triggers open the same dialog locked to
that method: the article block's Crypto button shows only the crypto panel and
has no switcher. The article Card button links straight to the provider when
there is one card, and opens the card panel when there are several. A
card-only setup with one link skips the modal; a crypto-only setup opens the
modal on the crypto panel.

The example site ships a complete `exampleSite/data/donations.yaml` and a guide
at `/guides/advanced/donations/` with card-only, crypto-only, memo, and menu
examples. Replace its demo addresses before using them.

---

## Asset Loading

CSS and JS are selected per page kind from data files, not from hard-coded
lists in templates.

- `data/css_modules.yaml` defines `core` modules (loaded everywhere) and
  `by_kind` modules. The theme also appends content-specific modules when a
  page actually needs them: code blocks (`chroma`, `code`), tables, tabs, compare
  blocks, images/lightbox, mermaid, math, project meta/infobox and section
  navbox. The donation module loads on every page while donations are enabled,
  because the header, sidebar and footer triggers share one modal. Content
  modules are detected on `single`, `home`, `section`, `taxonomy` and `term`
  pages. Shortcodes set page-scratch flags so
  nested content (for example math inside `define`) is detected reliably. The
  responsive shell rules (header, mobile drawer, sidebar overlays, breakpoints)
  live in the `sidebar-overlay` module, which is part of `core` in
  `data/css_modules.yaml`. Core modules are concatenated first, so page-specific
  modules (`by_kind` and content-detected ones) come later in the bundle and can
  override the shared breakpoint rules. The exception is `print`, which is
  appended last so `@media print` styles always override component modules.
- `data/js_modules.yaml` maps each page kind to an entry in
  `assets/js/entries/` and documents the core/page-specific module split. The
  entry imports only its own modules; `fallback` loads everything for
  unknown page kinds. `layouts/partials/scripts.html` turns the detected
  features into esbuild `defines`, so unused imports are removed from each
  page bundle. The defines are hashed into `targetPath`, which keeps pages
  with the same entry but different features in separate bundle files.

Site-level `data/css_modules.yaml` and `data/js_modules.yaml` files override
the theme maps, so you can tune the module sets per site. Keep the same schema:
`core`, `by_kind` and (for JS) `entries`. `by_kind` keys are `home`, `list`,
`single`, `about`, `listing`, `landing`, `feeds`, `404` and `fallback`.

You can also extend the module lists without copying the theme data files:

```toml
[params.cssModules]
  core = ["lightbox"]
  [params.cssModules.by_kind]
    single = ["section-navbox"]

[params.jsModules]
  core = ["tables"]
```

Front matter can request modules for a single page:

```yaml
cssModules: ["code", "lightbox"]
jsModules: ["toc", "tables"]
```

`layouts/partials/page-features.html` merges these requests with the rendered
content, so `search-modal`/`license-modal` CSS and the corresponding JS are
dropped when `enableSearch`/`license.enable` is false, and requesting `code`
or `chroma` preloads the JetBrains Mono subset.

---

## Front Matter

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

## Landing Pages

Any page can render the configurable landing layout with
`layout: "landing"`. The content is resolved from, in order:

1. a complete `landing` map in front matter;
2. individual section keys in front matter (`hero`, `stats`, `showcase`,
   `highlights`, `channels`, `split`, `faq`, `cta`);
3. `data/<landing_data>` (`params.landingData`, default `landing`), preferring
   `landing_<lang>` over the shared file;
4. a site-owned `partials/landing-fallback.html` returning a map.

```yaml
---
title: "Product"
layout: "landing"
landing_data: "landing"
---
```

Every section is optional: `hero` (with `terminal` or a lightbox `image`),
`stats`, `showcase` (screenshot, chips, links), `highlights`, `channels`
(copyable code steps), `split`, `faq`, and `cta`. Values may be language-keyed
maps (`{ en: "...", ru: "..." }`) resolved by `landing-text.html`. Code blocks
and images enable `code`, `chroma`, and `lightbox` automatically through
`page-features.html`. Landing pages default to a drawer-only sidebar.

The live example is the example site home page `/` (`themeMode = "landing"`)
with `data/landing.yaml`. A standalone page still uses `layout: "landing"` and
an optional `landing_data` file. Full field reference:
[`docs/landing-layout.md`](docs/landing-layout.md).

---

## Directory Listings

Any regular page can render a table-based directory index with
`layout: "listing"`. The built-in layout hides the table of contents and page
navigation, uses `CollectionPage` structured data, and loads only the
`listing.css` module plus whatever content modules the intro needs.

### Inline entries

```yaml
---
title: "Downloads"
layout: "listing"
listing_path: "/downloads/"   # Shown in the "Index of ..." heading
parent_href: "/"              # Optional ".." row
entries:
  - name: "docs"
    href: "/docs/"
    is_dir: true
    date: "2026-01-10"
    datetime: "2026-01-10"
  - name: "archive.zip"
    href: "/files/archive.zip"
    size: "12.4 MB"
    date: "2025-12-20"
    datetime: "2025-12-20"
---
```

Entry fields: `name`, `href` (or `url`), `is_dir`, `size`, `date`, and
`datetime`. The date cell renders a `<time>` element when `datetime` is set.
Instead of `entries`, a page may provide a complete listing map via
`listing: { path, parent_href, entries }`.

### Data-driven listings

Put shared indexes in `data/listings.json` (or another file selected with
`listing_data` / `params.listingData`). A page looks up its listing by
`listing_key`, falling back to its `RelPermalink`:

```json
{
  "__root__": {
    "path": "/",
    "entries": [
      { "name": "docs", "href": "/docs/", "is_dir": true },
      { "name": "manual.pdf", "href": "/files/manual.pdf", "size": "2.1 MB" }
    ]
  },
  "/docs/": {
    "path": "/docs/",
    "parent_href": "/",
    "entries": [
      { "name": "guide.pdf", "href": "/docs/guide.pdf", "size": "3.4 MB" }
    ]
  }
}
```

`__root__` is treated as an alias for `/`, so root-level listings and parent
links resolve consistently. Sites can generate entries dynamically with
`layouts/partials/listing-fallback.html`: the partial may `return` either a
listing map or an entries slice. Directory and parent links receive the active
language prefix only when their target exists as a listing key, while file links
stay unprefixed so direct downloads keep working.

Listing pages are `CollectionPage` documents: the TOC and page navigation are
disabled, and `noindex`/`searchHidden`/`sitemap.disable` keep them out of the
sitemap. The live example is `/files/` with `data/listings.json`. Full reference:
[`docs/listing-layout.md`](docs/listing-layout.md).

---

## Section Components

Section pages group articles by the `group` front matter value. Groups are
collapsible, have an expand/collapse-all control, and remember their state in
`localStorage`. When a section has more than one article, article pages also
show a collapsible navigation box for the current section.

Group metadata is resolved in this order:

1. `data/section_categories.yaml` in the site:
   ```yaml
   - key: "Getting Started"
     icon: "🚀"
     description: "Installation, configuration and first steps"
   ```
   The `key` is the stable group ID and must match the `group` value exactly.
   The optional `group_title` front matter key supplies the displayed title
   for a group, so the ID can stay language-neutral while the label is
   translated per page:
   ```yaml
   ---
   title: "Installation"
   group: "getting-started"
   group_title: "Начало работы"
   ---
   ```
   When `group_title` is absent the theme falls back to `group`.
2. `group_icon` / `group_description` params on the first page in the group.
3. Neutral defaults (`📁`, no description).

```yaml
---
title: "Installation"
group: "getting-started"
group_title: "Getting Started"
group_icon: "🚀"
group_description: "Installation, configuration and first steps"
---
```

The section filter bar and collapsible groups are rendered for every section
regardless of `themeMode`. The section navbox is **opt-in**: it is disabled by
default so article pages stay free of duplicated navigation.

Enable it for a single page:

```yaml
---
title: "Installation"
sectionNav: true
---
```

Or globally in the site configuration:

```yaml
params:
  sectionNav: true
```

A page-level `sectionNav: false` overrides a global `true`. The navbox still
requires the section to contain more than one regular page; otherwise there is
nothing to navigate to.

---

## Blog Series

When `themeMode = "blog"`, a section can be presented as a single card in the
home feed instead of showing every article from that section. This is useful for
multi-part guides and courses such as a "C Language" series.

Enable it with `series: true` in the section's `_index.md`:

```yaml
---
title: "C Language"
description: "A hands-on guide to the C programming language."
icon: "🅲"
series: true
---
```

The blog home then renders one card for the whole section. The card uses the
section title, description and optional icon, shows the number of articles and
links to the section page. Articles remain available on the section page and in
search. The card is placed in the feed according to the newest article in the
series.

---

## About Page

The `/about/` page is rendered by `layouts/_default/about.html` when the page
uses `type: about` or `layout: about`. It supports both structured front matter
and regular Markdown body content (rendered below the bio):

```yaml
---
title: "About"
type: "about"
layout: "about"
searchHidden: true
profile:
  name: "Your Name"
  avatar: "👨‍💻"          # Emoji, or a path/URL to an image
  role: "Software Engineer"
social:
  - name: "GitHub"
    icon: "github"          # Must match an id in icons.svg (icon-github)
    url: "https://github.com/you"
    weight: 10              # Optional order; lower values come first
  - name: "Email"
    icon: "mail"
    url: "#"
    label: "you@example.com"
    data_email: "eW91QGV4YW1wbGUuY29t"  # Already base64-encoded
    weight: 20
bio:
  title: "About me"
  text: "Markdown is supported **here**."
tech_stack: ["Hugo", "Go", "JavaScript"]
projects:
  title: "Projects"
  items:
    - name: "Project"
      icon: "🚀"
      description: "Short **description** with *emphasis* and a [link](https://example.org/)."
      tech: "Hugo • Go"
      academic: false
      links:
        - text: "GitHub"
          url: "https://github.com/you/project"
        - text: "Packages"
          icon: "packages"     # Any id from icons.svg: github, mail, packages, obtainium, external
          url: "https://packages.example.org"
---
Regular Markdown body content is rendered here.
```

Notes:

- `social[].icon` must match an id from `static/icons.svg`; unknown icons render
  empty. The theme ships `packages` (package repositories) and `obtainium`
  (gem) icons alongside `github`, `telegram`, `mail`, `link` and others.
- `projects.items[].links[].icon` optionally selects an icon from the same
  sprite. Without it, the theme falls back to `github` for "GitHub" links and
  `external` for everything else.
- `social`, `projects.items` and project `links` accept an optional numeric
  `weight`. Lower values come first; items without a weight keep their list
  order after the weighted ones.
- `social[].data_email` is expected to be base64-encoded already. In contrast,
  `params.email` used by the sidebar/footer is encoded automatically.
- `projects.items[].description` is rendered as Markdown, so emphasis, inline
  code, links and lists work there. The generated HTML is plain crawlable text
  for search engines.
- Academic projects are visible without JavaScript. The toggle hides them on
  initialization when it is unchecked.
- Page `icon` front matter is used in sidebar/cards where applicable; the blog
  bento cards do not render per-card icons.

---

## Project Pages

Set `projectMeta: true` in front matter to render a metadata block above the
article content. All fields are optional:

```yaml
---
title: "CorporateDirectory"
projectMeta: true
screenshot: "/images/projects/corporate-directory.webp"
projectType: "REST API"
language: "Java 21"
year: 2026
linesOfCode: "~4k"
modules: 12
duration: "3 weeks"
status: "Active"
github: "https://github.com/example/project"
demo: "https://example.com"
documentation: "https://docs.example.com"
---
```

The screenshot opens in the theme lightbox. The block renders type, language,
year, lines of code, modules, duration, status and GitHub/Demo/Documentation
links.

For an in-article summary card, use the shortcode:

```markdown
{{< project-infobox
    title="CorporateDirectory"
    type="REST API"
    status="Active"
    year="2026"
    language="Java 21"
    framework="Spring Boot"
    database="PostgreSQL"
    lines="~4k"
    modules="12"
    tags="Java, Spring Boot, REST"
    github="https://github.com/example/project"
    demo="https://example.com"
>}}
```

Supported shortcode fields: `title`, `image`, `type`, `status`, `year`,
`language`, `framework`, `platform`, `architecture`, `lines`, `files`,
`modules`, `dependencies`, `database`, `api`, `performance`, `accuracy`,
`coverage`, `grade`, `team`, `duration`, `license`, `tags` (comma-separated),
`github`, `demo`, `documentation`.

Create a new project page with:

```bash
hugo new content projects/my-project.md --kind project
```

---

## Shortcodes

- **Admonitions (`admonition.html`)**:
  `{{< admonition type="note" title="Note" >}}Content{{< /admonition >}}`
  *(Types: `note`, `tip`, `important`, `warning`, `caution`; `danger` and
  `error` remain accepted for backwards compatibility.)*

  Native GitHub-style blockquote alerts work without the shortcode:

  ```markdown
  > [!NOTE]
  > The title is localized and can be overridden with `> [!NOTE] Custom title`.
  ```

  Supported alert types: `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`.

- **Quotes (`quote.html`)**:  
  `{{< quote translation="Перевод цитаты" source="Автор, «Источник»" >}}Original quote{{< /quote >}}`  
  *(Both `translation` and `source` are optional. `source` supports Markdown links; it is always separated by a horizontal rule.)*

- **Numbered Equations (`equation.html`, `eqref.html`)**:  
  ```markdown
  {{< equation label="mass-energy" >}}
  E = mc^2
  {{< /equation >}}

  Формула {{< eqref "mass-energy" >}} ...
  ```
  *(Equations are numbered automatically in document order. The label is used for the anchor and for `eqref` links.)*

- **Citations & Sources (`cite.html`, `sources.html`)**:  
  Define sources in the page front matter:
  ```yaml
  sources:
    - id: knuth-taocp
      author: "Donald E. Knuth"
      title: "The Art of Computer Programming"
      publisher: "Addison-Wesley"
      year: 1997
      url: "https://example.com"
  ```
  Then cite them in the text: `{{< cite "knuth-taocp" >}}`. The sources block is rendered automatically at the end of the article; inline citations link to the matching entry. A source entry may also use a free-form `text` field instead of structured fields.

- **Custom Code Block (`code.html`)**:  
  `{{< code lang="c" title="main.c" >}}code{{< /code >}}`  
  *(Options: `noheader="true"`, `center="true"`)*

- **Diagrams (Mermaid.js)**: use a fenced code block with the `mermaid` language:
  ````markdown
  ```mermaid
  graph TD
    A[Start] --> B[End]
  ```
  ````
  *(Optional attributes: `scale="1.5"` to resize, `caption="..."` / `title="..."` for a figure caption. Diagrams lazy-load when they approach the viewport and re-render on theme switch, with a zoom & pan lightbox on click. When `scripts/render-mermaid.js` runs, both themes are pre-rendered and no client Mermaid runtime is loaded.)*

  The shortcode form is equivalent and is useful when attributes are easier to
  pass explicitly:
  ```markdown
  {{< mermaid scale="1.5" caption="Request flow" >}}
  graph TD
    A[Start] --> B[End]
  {{< /mermaid >}}
  ```

  ELK is available as an opt-in layout engine (usually better for large
  flowcharts and orthogonal edge routing). Select it per diagram with front
  matter:
  ````markdown
  ```mermaid
  ---
  config:
    layout: elk
  ---
  flowchart TD
    A[Start] --> B[End]
  ```
  ````
  or with an init directive: `%%{init: {"layout": "elk"}}%%`. The older
  `%%{init: {'flowchart': {'defaultRenderer': 'elk'}}}%%` form is supported as
  well. The available layouts are `elk` (default layered), `elk.stress`,
  `elk.force`, `elk.mrtree` and `elk.sporeOverlap`. They are registered
  automatically; the vendored `@mermaid-js/layout-elk` 0.2.2 bundle is loaded
  only when a diagram requests one.

- **Code Compare (`compare.html`, `compare-left.html`, `compare-right.html`)**:  
  ```markdown
  {{< compare copy="true" >}}
    {{< compare-left title="Old Way" lang="c" >}}old code{{< /compare-left >}}
    {{< compare-right title="New Way" lang="c" >}}new code{{< /compare-right >}}
  {{< /compare >}}
  ```

- **Tabs (`tabs.html`)**:  
  ```markdown
  {{< tabs tabs="C++, Rust" >}}
  // C++ code
  <!-- tab -->
  // Rust code
  {{< /tabs >}}
  ```  
  *(Use `style="content"` for Markdown content tabs)*

- **Definitions (`define.html`)**: inline or modal explanations for terms,
  with KaTeX support and keyboard-accessible triggers.

  ```markdown
  {{< define term="RAII" >}}Resource Acquisition Is Initialization — a C++
  idiom that ties resource lifetime to object scope.{{< /define >}}
  ```

  The term itself is rendered as Markdown, so inline math works:
  `{{< define term="$O(1)$" >}}Constant time.{{< /define >}}`

  - `term` (or the first positional argument) — the visible term. Defaults to
    the plain-text form of the argument.
  - `mode` — `auto` (default), `inline`, or `modal`. In `auto` mode the theme
    uses a modal for multi-paragraph content, lists, code blocks, or text
    longer than 140 characters; otherwise the explanation is revealed inline.
  - `title` — modal heading. Markdown and KaTeX are rendered, so inline code
    and math work: ``title="`RFLAGS` and $O(1)$"``. Defaults to the rendered term.
  - `kind` — optional semantic label (defaults to `term`).

  Inline definitions toggle on click, `Enter`, or `Space`. Modal definitions
  open a focus-trapped dialog with `Escape` to close. Math inside both forms is
  pre-rendered at build time when `scripts/render-math.js` is used.

- **Dividers (`divider.html`)**:  
  `{{< divider type="dots" >}}` *(Types: `dots`, `decorated`, `section`, `thin`)*

- **Images (`img.html`)**:  
  `{{< img src="/image.png" alt="Alt text" caption="Caption" loading="lazy" >}}`

- **RSS Feeds Grid (`rss-feeds.html`)**:  
  `{{< rss-feeds >}}` — renders an interactive grid of RSS links for all site sections.

---

## Further Documentation

The `docs/` directory documents the template behaviour in detail:

- [`docs/theme-modes.md`](docs/theme-modes.md) — mode resolution, mixed
  docs/blog sections, `menus.header`, and the automatic mobile drawer;
- [`docs/shell-options.md`](docs/shell-options.md) — `params.sidebar`,
  `sidebarDrawerOnly`, `sidebar: false`, and the 404 page;
- [`docs/landing-layout.md`](docs/landing-layout.md) — landing sources and every
  supported section;
- [`docs/listing-layout.md`](docs/listing-layout.md) — listing sources,
  `__root__`, multilingual links, and indexing flags;
- [`docs/assets-analytics-sitemap.md`](docs/assets-analytics-sitemap.md) — CSS/JS
  modules, esbuild tree-shaking, Google Tag Manager, and the unified sitemap.

---

## Known Limitations

- **Image dimensions** are detected for page resources, site `static/` files and
  `content/` files. Page-bundle resources are also rewritten to their published
  `RelPermalink`, so `/cover.png` inside a bundle resolves correctly. Files
  inside the theme's `static/` directory are not visible to Hugo's
  `fileExists`, so put theme-shipped images in `assets/` and use
  `resources.Get` if you need automatic dimensions.
- **Responsive images**: the theme does not generate `srcset`/AVIF/WebP
  variants automatically; provide appropriately sized files in content.
- **Mermaid SSR** is performed by `scripts/render-mermaid.js`, not by Hugo. If
  the script is skipped, the client fallback loads the Mermaid runtime on
  demand via `IntersectionObserver`.
- **KaTeX SSR** is performed by `scripts/render-math.js`. Without it, math pages
  load `katex.min.js` and `auto-render.min.js` and render on the client.
- **TOC depth**: Hugo does not expose `markup.tableOfContents.endLevel` to
  templates. Keep `params.tocMaxLevel` in sync manually.
- **Offline page** is a static file. It localizes its text from the URL prefix
  (`/ru/`, `/en/`) or `navigator.language`, and the site should override
  `static/manifest.json` with a localized `name`, `lang`, `start_url` and
  `theme_color`.

---

## License

Distributed under the **GNU General Public License v3.0**.

The GPL applies strictly to the source code, templates, and styling of this theme. Site content created using Biforma remains the exclusive property of its respective author under their chosen license.

Full text of the license: [LICENSE](./LICENSE).
