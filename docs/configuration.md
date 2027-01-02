# Configuration, assets, and donations

## Theme assets and Hugo modules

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
    contentDir = "content/ru"
    locale = "ru-RU"
    label = "Русский"
    weight = 1

  [languages.en]
    contentDir = "content/en"
    locale = "en-US"
    label = "English"
    weight = 2

[params]
  # Select the default theme mode: "docs", "blog", "landing" or "listing".
  # Sections and pages may override it with `themeMode` in front matter.
  # Any value is a first-class site-wide mode, including listing (directory
  # indexes on the home page and nested sections) and blog (bento feed on the
  # home page, no /blog/ prefix required).
  themeMode = "docs"

  logo = "📝"          # Emoji or a path/URL to an SVG/PNG image
  description = "Notes & Technical Documentation"
  author = "Your Name"
  keywords = ["hugo", "documentation", "blog"]  # Default <meta name="keywords"> fallback

  # Content-Security-Policy. By default the theme builds a policy that allows
  # local assets, Pagefind WASM, the inline theme bootstrap hash, and only the
  # Google/Yandex analytics origins matching the analytics IDs configured above.
  # All other scripts are external files; inline styles (critical CSS) still
  # require style-src 'unsafe-inline'. Set to false to disable the meta tag, or
  # replace it with your own policy. When a custom policy has a script-src
  # directive, the theme adds the bootstrap hash to it automatically; without
  # script-src, it keeps loading theme-init.js as an external file.
  csp = "default-src 'self'; ..."

  # Navigation & Links
  # Optional header action; on mixed docs+blog sites prefer [[menus.header]].
  # mainSite = "https://example.com"
  github = "https://github.com/b1sted"
  donate = "https://provider.example/pay"  # Legacy single-link fallback; see data/donations.yaml
  searchPlaceholder = "Search..."

  # About link in the header/sidebar (default: true)
  showAbout = true
  # Show About as a top-bar action on docs/single-mode sites
  # (default: true in docs mode, false in blog mode)
  # showHeaderAbout = true

  # Taxonomies / terms: when true (default), a term page inherits a blog or
  # docs shell from its pages. Mixed taxonomies and standalone root-level About
  # pages on mixed-mode sites default to no sidebar; set false to hide taxonomy
  # sidebars entirely.
  taxonomySidebar = true

  # AI-ready controls (default: true whenever the matching Hugo output exists).
  showMarkdownLink = true   # "View Markdown" button on articles/sections
  showLlmsLink = true       # llms.txt link in the footer when home has LLMS
  # Aliases: params.showMarkdownButton and params.ai.showMarkdownButton
  # are also honoured for the Markdown button.

  # Opt-in "Edit on GitHub" link. Keep enable = false in the theme; set it to
  # true and supply your repository edit base URL in each site.
  [params.editPage]
    enable = false
    baseURL = ""                 # https://github.com/user/repo/edit/main
    contentDir = "content"       # prefix inside the repository

  # Contact links can also come from params.social / params.externalLinks:
  #   [params.social]
  #     github = "https://github.com/..."
  #     telegram = "https://t.me/..."
  #     email = "you@example.com"
  #     packages = "https://github.com/.../packages"  # optional package repository
  #     obtainium = "https://..."                      # optional Obtainium instance
  #     # Any other lowercase key works too: mastodon, youtube, bluesky, etc.
  #     # The icon id is icon-<key> (see docs/icons-and-social.md).
  #   [params.externalLinks]
  #     donateUrl = "https://..."                      # optional legacy donate link
  #     packagesUrl = "https://..."  # fallback for params.social.packages
  #     obtainiumUrl = "https://..."  # fallback for params.social.obtainium
  # Header, footer, sidebar and donation blocks share the same fallback chain.
  #
  # Manual icon order (blog sidebar and footer). Unlisted icons keep their
  # default relative order; keys not supported by a given area are ignored.
  # socialOrder = ["packages", "obtainium", "github", "telegram", "email", "donate"]

  # Open Graph / Twitter images. `defaultImage` is the fallback when a page
  # has no generated card and no `image`/`ogImage` front matter.
  defaultImage = "/images/og-default.png"

  # Optional generated social cards (1200x630 PNG). Enable the home output
  # format below, then run `node scripts/render-og.ts public`. Generated cards
  # are only used for regular pages in `ogSections` unless a page sets
  # `ogGenerate: false`, `searchHidden: true`, or a custom `ogImage`.
  ogSections = ["blog", "assembly"]
  [params.ogDefault]
    eyebrow = "Notes & engineering"
    section = "Blog"
    tags = ["hugo", "notes"]

  # Optional: override the site-level default card path/author/description
  # through `params.author`, `params.description` and `<home>.og-manifest.json`.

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
  breadcrumbs = true  # Global breadcrumbs default (about pages default to false)

  # Blog pagination (only used when themeMode = "blog")
  blogPageSize = 14  # Posts per page on the blog home (default: 14). The bento grid
                     # rebalances every page, including short pages with a few posts.
  blogSections = ["blog", "notes"]  # Optional: limit the blog feed to these sections.
                                    # When omitted, all regular pages except `rss`,
                                    # `searchHidden` and `type: about` are included,
                                    # including pages stored in the content root.
  docsSections = ["docs", "guides"] # Optional: select and order root documentation
                                    # sections. When omitted, every top-level section
                                    # resolved to docs mode is auto-discovered by weight.

  # Blog sidebar navigation.
  # Category order: "hybrid" (default: explicit order first, then alphabetical
  # by the site language), "alphabetical", or "manual" (explicit order/weight).
  categoriesSort = "hybrid"
  # Sidebar category rows: strict maximum of 3 categories (the block always
  # stays within 5 rows: All posts + up to 3 categories + All categories).
  sidebarCategoriesLimit = 3
  # Courses / article series (`series: true`) render in a separate compact
  # block. 0 shows every series; a positive number caps the block and adds an
  # "All courses →" link to the courses/sections catalog when it exists.
  # Default: 3.
  sidebarSeriesLimit = 3
  # Optional custom title for the courses/series block ("Courses"/"Курсы" by default).
  # seriesTitle = "Courses"
  # Optional explicit order for categories. Keys may be section slugs, paths,
  # or titles; values are integers (lower comes first). Front matter `order`
  # on a category `_index.md` is supported too and takes precedence.
  # categoriesOrder = { guides = 1, notes = 2 }
  # Render non-root blog category sections as bento streams instead of the
  # generic section layout. Can also be set per section with
  # `sectionStyle: "bento"` or `layout: "blog-section"` in front matter.
  # `series: true` courses always keep section.html.
  # categoryLayout = "bento"

  # Footer Theme Credit
  showThemeCredit = true                            # Set false to hide the "Theme: Biforma" footer line
  themeName = "Biforma"                             # Override the displayed theme name
  themeURL = "https://github.com/b1sted/biforma"    # Override the link target

  # Content licenses (disabled by default).
  # Keys must match the site-owned data/licenses.yaml. The theme ships no
  # license catalogue, so enabling this without data/licenses.yaml emits a
  # build warning and keeps the license footer/modal off. Copy
  # exampleSite/data/licenses.yaml (it includes mit, apache_2_0 and cc_by_sa)
  # and adjust it for your own content before enabling:
  # [params.license]
  #   enable = true
  #   code = "apache_2_0"
  #   codeName = "Apache-2.0"
  #   content = "cc_by_sa"
  #   contentName = "CC BY-SA 4.0"
  #   # Opt-in: use trusted `html_<lang>` bodies verbatim instead of parsing
  #   # `text_<lang>` Markdown. Defaults to false. See "Licenses" below.
  #   allowRawHTML = false
  #
  # Optional Markdown prepended/appended to a license body in the modal.
  # Keys are license IDs; values can be plain strings (both languages) or
  # tables with `ru`/`en`. Useful for PolyForm's "Required Notice:" line.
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
  rssCombineDocs = true               # Default: multiple docsSections share the primary
                                      # root's feed (for example /docs/index.xml contains
                                      # /docs/ and /guides/ pages). Set false to publish and
                                      # list each documentation root's feed separately.
  rssShowBlogSections = true          # Default: list nested blog sections and article
                                      # series in a grouped section below the main cards
                                      # in `/rss/` (for example
                                      # /blog/migrating-a-monorepo/index.xml). Set false to
                                      # show only top-level section cards.
  # The footer RSS icon links to the feeds overview page (located by the
  # `feeds` kind / `rss-feeds` shortcode, usually `/rss/`, but any path works)
  # and falls back to the current language's home feed XML otherwise.

  # Sidebar customization. `hideOnHome` hides the desktop column on the home
  # page only; `drawerOnly` keeps a mobile drawer everywhere. The top-level
  # `params.sidebarDrawerOnly` and per-page `sidebarDrawerOnly: true` are
  # aliases for drawer-only. A page may also set `sidebar: false` or
  # `sidebar: true`; landing pages and the 404 page are drawer-only by default,
  # and mixed-mode sites also render the RSS feeds overview and standalone
  # About pages as drawer-only.
  [params.sidebar]
    generalTitle = "General"           # Rename root section (default: "Общее")
    hideGeneralTitle = false           # Set true to hide root section title
    # hideOnHome = true
    # drawerOnly = true

  # Table of Contents placement.
  # "auto" (default): sidebar column >=1320px, collapsible inline block below.
  # "inline": collapsible block inside main content on every screen.
  # "sidebar": third desktop column only.
  # "off" (or false): disable the TOC.
  [params.toc]
    position = "auto"

  # Docs section presentation.
  # "grid" (default): even two-column docs card grid (one column <768px).
  # "list": compact row-by-row chapter list.
  [params.docs]
    sectionLayout = "grid"

# Cross-domain language pair for single-language builds (not hugo.IsMultilingual).
# See docs/i18n.md for the full contract, hreflang/x-default output, and
# per-page noTranslation / alternatePath / alternateURL overrides.
# [params.alternateLanguage]
#   lang = "ru"
#   locale = "ru-RU"
#   label = "Русский"
#   baseURL = "https://example.ru/"
# [params.defaultLanguage]
#   lang = "en"
#   locale = "en-US"
#   label = "English"
#   baseURL = "https://example.com/"

# Optional header navigation. Entries are sorted by weight and shown in the
# top bar on desktop on mixed docs+blog sites (text links), and in the mobile
# drawer at <= 1024px on every site. Single-themeMode sites keep the original
# top bar with configurable actions (about/donate/mainSite) and no top-bar menu.
# `icon` is a monochrome sprite id from icons.svg ("file", "user", "icon-list")
# used in the drawer; `iconName` is an alias for sites that keep the sprite id
# separately. Unknown/emoji values are ignored rather than rendered in colour.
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
# donations/params.donate links keep working. On mixed sites, entries that
# duplicate a top-bar menu URL are skipped; on single-mode sites they configure
# the header actions independently of menus.header.

# Bilingual sites: Hugo strips the language contentDir from .File.Path, so
# tell editPage which directory prefix to prepend per language.
[languages.en.params.editPage]
  contentDir = "content/en"

[languages.ru.params.editPage]
  contentDir = "content/ru"

# Optional: customize how deep headings are collected into the sidebar TOC.
# If you change this, update params.tocMaxLevel above to match — Hugo doesn't
# expose this section to templates, so the theme can't read it directly.
[markup.tableOfContents]
  startLevel = 2
  endLevel = 3
```

Optional Open Graph cards use the theme's `OGManifest` home output format
(defined in the theme's `hugo.toml` under `outputFormats.OGManifest`). Enable it
only on sites that run the card renderer; leaving it out keeps the standard
`defaultImage` / page `image` behavior:

```toml
[outputs]
  home = ["HTML", "RSS", "LLMS", "OGManifest"]
```

`layouts/index.ogmanifest.json` writes `<public>/og-manifest.json` with
`site` (`title`, `baseURL`, `lang` and an optional image `avatar` from
`site.Params.avatar`), `default` card data and article cards (including
`difficulty`, `date`, `readingTime`, `eyebrow` and first tags).
`scripts/render-og.ts` reads that file and writes 1200x630 PNGs under
`og/<page-path>.png`, caching results in `.cache/og`. The card footer uses the
site avatar when available and falls back to the author's initials. `head.html` appends `?v=<md5-8>` to generated card URLs so
cache-busting matches title/description/lastmod changes. The manifest itself is
not an alternate output link, never appears in `sitemap.xml` or `llms.txt`, and
is never indexed by Pagefind.

The theme ships a fallback `static/robots.txt`. For an absolute sitemap URL,
enable Hugo's robots template so the theme's `layouts/robots.txt` is used:

```toml
enableRobotsTXT = true
```

Sections are not paginated: only the blog home uses `blogPageSize`. This avoids
duplicate `/section/page/N/` pages with identical content. Use
`params.blogSections` to control which sections appear in the blog feed, and
`params.docsSections` to select/order root documentation sections (see
[Theme modes and mixed layouts](theme-modes.md#multiple-documentation-root-sections)).

Every content section emits a feed at `<section>/index.xml`, including nested
blog sections and article series. `params.rssCombineDocs` (default `true`) folds
all resolved documentation roots into the primary root's feed and shows one
Documentation card in `/rss/`; set it to `false` to keep and list each root
separately. `params.rssShowBlogSections` (default `true`) exposes nested blog
sections/series in a grouped section under their parent feed in the RSS
directory; the site home feed stays controlled by `params.rssSections`.

---

## Donations

Donations are disabled by default. The theme never ships a payment provider
URL or wallet addresses; donation methods live in the site's
`data/donations.yaml` (set `enabled: false` to turn a configured file off), so
moving from one payment provider to another (or adding a wallet) is a
data-only change. QR codes are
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

The example site ships a complete `exampleSite/data/donations.yaml` with two
card providers and EVM/TON/Solana wallets. Its wallet addresses are test
placeholders; replace them before accepting real transfers. Omit optional
`title`/`description`/`button`/`note` fields to use the localized i18n labels
shipped for English and Russian.

---

## Licenses

The license modal is disabled by default. Enable it with
`params.license.enable = true` and supply site-owned `data/licenses.yaml`
entries (see `exampleSite/data/licenses.yaml`). Language tabs are derived from
the `text_<lang>`, `html_<lang>`, and `title_<lang>` keys actually present in
the file, and each field falls back independently to the active/default
language.

License bodies support two rendering modes:

- **Parsed Markdown (default).** `text_<lang>` is rendered at build time with
  Hugo's Goldmark (`markdownify`) into the modal's `html_<lang>` output. Raw
  HTML embedded in Markdown still follows the site's
  `markup.goldmark.renderer.unsafe` setting.
- **Raw HTML (opt-in).** Set `params.license.allowRawHTML = true` and provide
  `html_<lang>` in `data/licenses.yaml`; the value is inserted into the modal
  verbatim. Only enable this for trusted, site-owned data. When both
  `text_<lang>` and `html_<lang>` exist, raw HTML takes precedence. Without the
  opt-in, `html_<lang>` is ignored with a build warning and is not shipped to
  the browser.

```yaml
# data/licenses.yaml
mit:
  title: "MIT License"
  text_en: |
    **Markdown** body, rendered by Hugo at build time.
  text_ru: |
    **Markdown**-текст, который Hugo преобразует при сборке.

polyform:
  title: "PolyForm Noncommercial 1.0.0"
  html_en: |
    <p>Trusted, pre-rendered <strong>HTML</strong> body.</p>
  html_ru: |
    <p>Доверенный HTML-текст.</p>
```

```toml
[params.license]
  enable = true
  allowRawHTML = true   # opt-in for html_<lang> bodies
  code = "mit"
  codeName = "MIT"
  content = "polyform"
  contentName = "PolyForm NC 1.0"
```

`params.license.prepend` and `.append` always accept Markdown and are wrapped
in `license-notice` blocks around either body mode. Permission lists (`can_*`,
`cannot_*`, `must_*`) are plain strings rendered as list items; they are not
parsed as Markdown.

When `code` or `content` is omitted, the footer falls back to the first keys in
`data/licenses.yaml` (alphabetical order) and uses each entry's `title` for the
link label. Setting a key that does not exist in the data file emits a build
warning.

---

## Asset Loading

Assets are bundled automatically without per-page data files:

- `main.css` is built once from the theme modules grouped into cascade layers
  (`tokens`, `base`, `prose`, `components`, `rhythm`, `utilities`) with
  `print.css` unlayered last; `rhythm` sits above `components` so component
  `margin: 0` resets never cancel page-level vertical spacing. `landing.css`
  and `listing.css` are linked only on those layouts; `katex.min.css` only on
  math pages. That is four CSS files in total: `main.css`, `landing.css`,
  `listing.css`, and `katex.min.css`.
- If the site provides `assets/css/custom.css`, the theme appends it to
  `main.css` after the theme layers and `print.css`, so brand colors, logo
  effects and other site-specific rules apply without overriding `head.html`
  or `header.html`.
- Header logo sizing is controlled by CSS tokens in `variables.css`:
  `--header-logo-height` (36px), `--header-logo-height-mobile` (30px) and
  `--header-logo-max-width` (`min(220px, 100%)`). Override them in
  `assets/css/custom.css`.
- `app.bundle.js` contains all light UI modules with early returns when their
  selectors are absent. Lazy feature bundles for define, lightbox/Mermaid,
  license, and donation modal are linked conditionally using flags in
  `layouts/partials/page-features.html` (called through `partialCached`).
- There are no per-page or site-level module maps to maintain; templates detect
  what each page needs from its content and shortcode/store flags.

---

## Known limitations

- **Image dimensions** are detected for page resources, site `static/` files and
  `content/` files. Page-bundle resources are also rewritten to their published
  `RelPermalink`, so `/cover.png` inside a bundle resolves correctly. Files
  inside the theme's `static/` directory are not visible to Hugo's
  `fileExists`, so put theme-shipped images in `assets/` and use
  `resources.Get` if you need automatic dimensions.
- **Responsive images**: page-bundle raster resources (PNG/JPEG/WebP/AVIF)
  are converted to WebP and rendered with a responsive `srcset` (widths up to
  the original, capped at 3840px). Remote URLs, SVGs and other content images
  render as a plain `<img>` (static raster files still get detected
  `width`/`height` attributes). Static files get the responsive treatment too
  when the site mounts its `static/` directory into Hugo's `assets` (see
  `exampleSite/hugo.toml`); the source file is still published at its original
  URL, while `data-full` keeps the full-size image for the lightbox. AVIF
  output is not generated.
- **Mermaid SSR** is performed by `scripts/render-mermaid.ts`, not by Hugo.
  Production builds should run it (CI does): without it, diagrams near the
  viewport make the client fallback load the multi-megabyte Mermaid runtime on
  demand via `IntersectionObserver`.
- **KaTeX SSR** is performed by `scripts/render-math.ts`. Without it, math pages
  load `katex.min.js` and `auto-render.min.js` and render on the client.
- **Open Graph cards** are rendered by `scripts/render-og.ts` from an optional
  `og-manifest.json` generated by the `OGManifest` home output format. The
  script requires `puppeteer-core` and a local Chromium/Chrome (it shares the
  lookup in `scripts/lib/asset-locator.ts` with Mermaid SSR). Missing manifest
  files are skipped unless `--strict` is passed.
- **TOC depth**: Hugo does not expose `markup.tableOfContents.endLevel` to
  templates. Keep `params.tocMaxLevel` in sync manually.
- **Offline page** is a static file. It localizes its text from the URL prefix
  (`/ru/`, `/en/`) or `navigator.language`, and the site should override
  `static/manifest.json` with a localized `name`, `lang`, `start_url` and
  `theme_color`.

---
