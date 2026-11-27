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

The site ships with `themeMode = "docs"` globally, then overrides individual
sections:

- `content/guides/_index.md` sets `themeMode: "docs"`;
- `content/blog/_index.md` sets `themeMode: "blog"`.

Both modes are therefore visible on one site at the same time. To preview the
blog home page instead of the docs home page, change the site default:

```toml
[params]
  themeMode = "blog"
```

The section overrides still keep `/blog/` in blog mode.

`exampleSite/hugo.toml` also defines `[[menus.header]]` entries for the guides,
blog, landing, and files pages. On desktop they render in the top bar; at
1024px and below the same entries move into the mobile drawer.

## Standalone layouts

| Path | Demonstrates |
|:-----|:-------------|
| `content/landing.md` + `data/landing.yaml` | `layout: "landing"`: hero image with lightbox, stats, showcase, highlights, copyable install channels, split block, FAQ, and CTA |
| `content/files.md` + `data/listings.json` | `layout: "listing"`: responsive table index, `__root__`, parent row, and file/directory links |
| `content/utility.md` | `noindex` + `searchHidden`: excluded from the sitemap and Pagefind |

## Content map

| Path | Demonstrates |
|:-----|:-------------|
| `content/_index.md` | Documentation home page |
| `content/introduction.md`, `content/changelog.md` | Root-level pages in the sidebar |
| `content/guides/` | Multi-level documentation section (`themeMode: "docs"`) |
| `content/guides/getting-started/` | Nested section and collapsible groups |
| `content/guides/advanced/` | Nested section with multiple groups |
| `content/guides/advanced/feature-showcase.md` | Rich Markdown, math, footnotes, tables, and shortcodes |
| `content/blog/` | Blog section (`themeMode: "blog"`) with tags, categories, and cover images |
| `content/landing.md` | Standalone landing page driven by `data/landing.yaml` |
| `content/files.md` | Standalone directory listing driven by `data/listings.json` |
| `content/utility.md` | Search and sitemap exclusion flags |
| `content/about.md` | About layout with profile, social links, and projects |
| `content/rss/` | RSS directory built with the `rss-feeds` shortcode |
| `data/section_categories.yaml` | Shared group icons and descriptions |
| `data/landing.yaml` | Landing sections with real static images and internal links |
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
