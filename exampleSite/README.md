# Biforma Example Site

This directory is the canonical example site for the **Biforma** Hugo theme. It
is self-contained: `hugo.toml` points at the parent theme directory through
`themesDir`, so you can build it without installing the theme anywhere else.

## Requirements

- Hugo Extended **0.156.0** or newer
- Node.js and `npx` only if you want to generate the Pagefind search index

## Run locally

From the theme repository root:

```bash
hugo server --source exampleSite
```

Open <http://localhost:1313/>.

## Build and validate

```bash
HUGO_ENV=production hugo --source exampleSite --gc --minify --panicOnWarning
```

The output is written to `exampleSite/public/`. Warnings are promoted to build
errors, so the demo stays clean as templates and content change.

## Enable search

Pagefind indexes the generated HTML after Hugo finishes:

```bash
hugo --source exampleSite --gc --minify
npx pagefind --site exampleSite/public
```

The theme lazy-loads `/pagefind/pagefind.js` when the search modal opens. Without
the index, the modal shows a short instruction instead of results.

## Mixed modes

The site ships with `themeMode = "landing"`, so `/` is the product landing page,
then overrides individual sections:

- `content/guides/_index.md` sets `themeMode: "docs"`;
- `content/blog/_index.md` sets `themeMode: "blog"`.

All three modes are therefore visible on one site at the same time. To preview
the blog home page or the docs home instead, change the site default:

```toml
[params]
  themeMode = "blog" # or "docs"
```

The section overrides still keep `/guides/` in docs mode and `/blog/` in blog
mode. A standalone landing page remains possible with `layout: "landing"` in
front matter.

`exampleSite/hugo.toml` intentionally leaves `menus.header` empty: the header
stays a clean `[logo] [search] ... [About] [Donate] [theme]` bar, and the
landing page routes to every section. Adding `[[menus.header]]` entries brings
the optional top navigation back; at 1024px and below those entries move into
the mobile drawer.

## Donations

`data/donations.yaml` enables the shared card + crypto donation block on every
single page. The article block shows both methods, while the header, sidebar,
and footer donate icons open the same modal. The guide at
`/guides/advanced/donations/` documents the full schema and the card-only and
crypto-only variants. Replace the demo EVM, TON, and Solana addresses before
using the configuration outside the demo.

## Standalone layouts

| Path | Demonstrates |
|:-----|:-------------|
| `content/_index.md` + `data/landing.yaml` | The home page in landing mode (`themeMode = "landing"`): hero terminal, stats, showcase, highlights, copyable install channels, split block, FAQ, and CTA |
| `content/files.md` + `data/listings.json` | `layout: "listing"`: responsive table index, `__root__`, parent row, trailing-slash directories, and nested `images/`/`icons/` indexes |
| `content/utility.md` | `noindex` + `searchHidden`: excluded from the sitemap and Pagefind |

`layout: "landing"` still works on any regular page with an optional
`landing_data` file; the home page simply uses the same renderer without an
extra route.

## Content map

| Path | Demonstrates |
|:-----|:-------------|
| `content/_index.md` | Landing home page driven by `data/landing.yaml` (`themeMode = "landing"`) |
| `content/introduction.md`, `content/changelog.md` | Root-level pages in the docs sidebar |
| `content/guides/` | Multi-level documentation section (`themeMode: "docs"`) |
| `content/guides/getting-started/` | Nested section and collapsible groups |
| `content/guides/advanced/` | Nested section with multiple groups |
| `content/guides/advanced/donations.md` | Card + crypto donation setup, card-only and crypto-only variants |
| `content/guides/advanced/feature-showcase.md` | Rich Markdown, math, footnotes, tables, and shortcodes |
| `content/blog/` | Blog section (`themeMode: "blog"`) with tags, categories, and cover images |
| `content/files.md` | Directory listing driven by `data/listings.json` |
| `content/files-images.md`, `content/files-icons.md` | Nested listing pages for `/files/images/` and `/files/icons/` (`noindex`, `searchHidden`) |
| `content/utility.md` | Search and sitemap exclusion flags |
| `content/about.md` | About layout with profile, social links, and projects |
| `content/rss/` | RSS directory built with the `rss-feeds` shortcode |
| `data/section_categories.yaml` | Shared group icons and descriptions |
| `data/donations.yaml` | Card providers, EVM/TON/Solana wallets, networks and QR settings |
| `data/landing.yaml` | Landing sections with real static images and internal links on `/` |
| `data/listings.json` | Directory entries keyed by `listing_key` |

## Performance notes

The demo keeps the theme's JetBrains Mono face for code and terminal blocks, but
overrides `assets/css/fonts.css` to use the system UI sans stack instead of
loading the 64 KB Inter subset. The override is local to `exampleSite/`; the
theme still ships both variable fonts. Removing the body webfont keeps every
page inside the Lighthouse 100 performance budget without a third-party font
host.

`layouts/partials/head.html` preloads the first content or hero image, and
`assets/css/critical.css` reserves image width before the deferred page bundle
arrives. Both changes keep the LCP image from rendering at its intrinsic width
during the first paint.

## Placeholder assets

All names, links, social handles, and images are generic placeholders:

- Author: **Demo Author**
- Email: `hello@example.org`
- GitHub: `https://github.com/example`
- Telegram: `https://t.me/example`
- Base URL: `https://example.org/`

Replace the files in `static/` with your own brand assets before publishing.
