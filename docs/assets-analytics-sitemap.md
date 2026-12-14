# Assets, analytics, and sitemap

## CSS and JS bundles

The theme ships a small, predictable asset set with no per-page module maps:

- **CSS**: one cacheable `main.css` bundle (tokens, typography, layout, docs,
  blog, code/chroma, tables, admonitions, tabs, compare, define, citations,
  modals/drawer, and `print.css` last). `landing.css` and `listing.css` are
  emitted and linked only on those layouts, and `katex.min.css` only on pages
  with math. `critical.html` inlines `variables.css` plus the tiny skeleton
  from `critical.css`, so design tokens have a single source.
- **JS**: one cacheable `app.bundle.js` for light UI modules. Every module
  exits early when its selectors are absent, so the same file is cached once
  across the site. Rare/heavy features (`hasDefine`, `hasLightbox`/Mermaid,
  `hasLicense`, `hasDonation`/modal) are emitted as fixed conditionally-linked
  bundles (`define.bundle.js`, `lightbox.bundle.js`, `license.bundle.js`,
  `donation.bundle.js`) instead of per-page feature-hash combinations.

`layouts/partials/page-features.html` evaluates the page content once before
`<head>` and returns the feature flags (`hasMath`, `hasMermaid`, `hasLightbox`,
`hasDefine`, `hasDonation`, `hasLicense`) together with the cached shell
context from `page-context.html`. Render hooks and shortcodes set `.Store`
flags; math additionally supports `math: true` and a RawContent fallback.

- **Math**: `katex.min.css`, `katex.min.js`, `auto-render.min.js`, and
  `math-fallback.js` load only on math pages.
- **Mermaid**: the runtime (`mermaid.min.js`) is injected lazily only when a
  `.mermaid` element is present.
- **Search**: Pagefind is dynamically imported only when the search modal
  opens.
- **Deprecated keys**: `params.cssModules`, `params.jsModules`, and
  `cssModules`/`jsModules` front matter are ignored with a build warning.

## Analytics: GA, GTM, and Yandex Metrika

```toml
[params]
  googleAnalytics = "G-XXXXXXXXXX"
  googleTagManager = "GTM-XXXXXXX"
  yandexMetrika = 12345678
  yandexWebvisor = false
```

`layouts/partials/analytics.html` emits analytics only when
`hugo.IsProduction` is true and at least one real ID is configured. It also
accepts Hugo's built-in `services.googleAnalytics.ID` as the Google Analytics
fallback.

- `googleTagManager` adds the GTM script through the shared analytics bundle and
  a `<noscript>` iframe immediately after `<body>`;
- `googleAnalytics` uses the same bundle;
- `yandexMetrika` adds the Metrika loader and its `<noscript>` pixel;
- `yandexWebvisor` controls the Webvisor option.

The default Content-Security-Policy already allows
`https://www.googletagmanager.com`, `https://www.google-analytics.com`,
`https://mc.yandex.ru`, and the Yandex WebSocket origins. Override
`params.csp` if you add other vendors.

## Sitemap and robots.txt

The theme ships two sitemap templates:

- `layouts/sitemap.xml` — a per-language `<urlset>`; also used by
  single-language sites;
- `layouts/sitemapindex.xml` — used when Hugo renders the multilingual sitemap
  index. Instead of referencing per-language files, it emits **one unified
  `<urlset>`** for every language, so a single `/sitemap.xml` contains all
  pages.

Both delegate to `layouts/partials/sitemap-urlset.html`, which:

- writes `<loc>` and `<lastmod>` for every page;
- uses the page's **HTML** output permalink only, so Markdown (`index.md`) and
  `/llms.txt` outputs never create duplicate or non-HTML sitemap entries;
- adds `<xhtml:link rel="alternate" hreflang="…">` for every translation and an
  `x-default` entry when `hugo.IsMultilingual`;
- skips pages with `noindex: true`, `searchHidden: true`, kind `404`, or
  `sitemap.disable`.

Taxonomy and term HTML pages are kept because tags and categories are linked
throughout the UI; the example site sets `taxonomy = ["HTML"]` and
`term = ["HTML"]` in `[outputs]` so it does not publish dozens of duplicate
per-tag/per-category RSS feeds.

`head.html` mirrors the same rules: those pages get
`<meta name="robots" content="noindex, nofollow">`, and production pages that
are indexable get `index, follow, max-image-preview:large`.

Enable Hugo's robots template so the theme's `layouts/robots.txt` can emit an
absolute sitemap URL:

```toml
enableRobotsTXT = true
```

## Validate the example site

```bash
HUGO_ENV=production hugo --source exampleSite --themesDir ../.. \
  --gc --minify --panicOnWarning \
  --baseURL http://127.0.0.1:4173/ -d /tmp/biforma-check

grep -E "<loc>|<xhtml:link" /tmp/biforma-check/sitemap.xml
```

The sitemap should include `/` (the landing home page), `/guides/`, `/blog/`,
and `/files/`, and exclude `/rss/`, `/utility/`, and `/404.html`.
