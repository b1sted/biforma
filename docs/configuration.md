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
  # Legacy optional link; prefer [[menus.header]] for top navigation.
  # mainSite = "https://example.com"
  github = "https://github.com/b1sted"
  donate = "https://provider.example/pay"  # Legacy single-link fallback; see data/donations.yaml
  searchPlaceholder = "Search..."

  # About link in the header/sidebar (default: true)
  showAbout = true

  # Taxonomies / terms: when true (default), a term page inherits a blog or
  # docs shell from its pages. Mixed taxonomies and standalone root-level About
  # pages default to no sidebar; set false to hide taxonomy sidebars entirely.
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
                     # rebalances every page, including short pages with a few posts.
  blogSections = ["blog", "notes"]  # Optional: limit the blog feed to these sections.
                                    # When omitted, all regular pages except `rss`,
                                    # `searchHidden` and `type: about` are included,
                                    # including pages stored in the content root.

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
# top bar on desktop (text links) and in the mobile drawer at <= 1024px.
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
# params.donate links keep working; entries that duplicate a menu URL are
# skipped so the header and drawer stay free of repeated links.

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

## Asset Loading

Assets are bundled automatically without per-page data files:

- `main.css` is built once from the theme token/base/layout/component modules
  (with `print.css` last); `landing.css` and `listing.css` are linked only on
  those layouts; `katex.min.css` only on math pages. That is four CSS files in
  total: `main.css`, `landing.css`, `listing.css`, and `katex.min.css`.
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
