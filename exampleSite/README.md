# Biforma Example Site

This directory is the canonical example site for the **Biforma** Hugo theme. It
is self-contained: `hugo.toml` points at the parent theme directory through
`themesDir`, so you can build it without installing the theme anywhere else.

## Requirements

- Hugo Extended **0.156.0** or newer
- Node.js and `npx` for Pagefind and the optional `scripts/render-*.js` steps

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

Generate the search index after Hugo:

```bash
npx pagefind --site exampleSite/public
```

The theme lazy-loads `/pagefind/pagefind.js` when the search modal opens. Without
the index, the modal shows a short instruction instead of results.

### Optional build-time rendering

KaTeX and Mermaid are client-side and lazy-loaded by default. To pre-render
them to static HTML/SVG after the Hugo build:

```bash
npm --prefix scripts install
node scripts/render-math.js exampleSite/public
node scripts/render-mermaid.js exampleSite/public
```

Dependencies (`jsdom`, `puppeteer-core`) and npm scripts are declared in
`scripts/package.json`; `render-mermaid.js` also needs a local Chromium/Chrome
binary (set `PUPPETEER_EXECUTABLE_PATH` if it is not in a standard path).

## Mixed modes and navigation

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

`menus.header` links to the key demo sections (`Guides`, `Blog`, `Files`,
`About`) in the desktop header; at 1024px and below the same entries move into
the mobile drawer. `menus.main` and `params.mainSite` are legacy/optional and
are not used by the built-in demo templates.

## Blog, tags and categories

The blog bento feed works with any number of posts, including pagination pages
with fewer than eight cards. Tags and categories on cards, term pages and
article footers are clickable links to their taxonomy pages, and the blog
sidebar lists the `categories` taxonomy terms used by blog posts. The example
site sets `taxonomy = ["HTML"]` and `term = ["HTML"]` in `[outputs]` so it keeps
the linked taxonomy pages without generating dozens of duplicate RSS feeds.

## Donations

`data/donations.yaml` enables the shared card + crypto donation block on every
single page in the demo. The article block shows both methods, while the header,
sidebar, and footer donate icons open the same modal. Donations are disabled by
default in the theme; without `data/donations.yaml` (or a legacy donate URL)
nothing is rendered. The guide at `/guides/advanced/donations/` documents the
full schema and the card-only and crypto-only variants. Replace the demo EVM,
TON, and Solana addresses before using the configuration outside the demo.

## Licenses

The theme ships no license catalogue and keeps the license footer/modal
disabled by default. This demo opts in with `[params.license] enable = true`
and uses the site-owned `data/licenses.yaml`, which includes `mit`, `polyform`
and `cc_by_nc` entries with full permission lists and license texts.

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
| `data/licenses.yaml` | Site-owned license catalogue (`mit`, `polyform`, `cc_by_nc`) |
| `data/landing.yaml` | Landing sections with real static images and internal links on `/` |
| `data/listings.json` | Directory entries keyed by `listing_key` |

## Performance notes

The demo uses the theme's own fonts.css (Inter and JetBrains Mono local subsets)
and theme-owned PWA assets; there are no shadow copies under
`exampleSite/static/` or `exampleSite/assets/`. `layouts/partials/head.html`
preloads the landing hero image, and `assets/css/critical.css` reserves space
before the deferred page bundle arrives so the LCP image does not render at its
intrinsic width during first paint.

## Placeholder assets

All names, links, social handles, and images are generic placeholders:

- Author: **Demo Author**
- Email: `hello@example.org`
- GitHub: `https://github.com/example`
- Telegram: `https://t.me/example`
- Base URL: `https://example.org/`

Replace the remaining files in `static/` (images, logo, pipeline diagrams) with
your own brand assets before publishing.
