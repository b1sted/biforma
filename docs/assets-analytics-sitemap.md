# Assets, analytics, and sitemap

## CSS and JS modules

The theme selects assets per page kind from two data files:

- `data/css_modules.yaml` — `core` (always loaded) and `by_kind`;
- `data/js_modules.yaml` — `entries` (the esbuild entry for each page kind).
  JS feature gates are derived by `page-features.html`; the additive
  `params.jsModules.core` / `params.jsModules.by_kind` extension points are
  handled separately and are not stored in the theme data file.

`layouts/partials/page-features.html` merges three sources:

1. the theme defaults from `hugo.Data`;
2. site-level `params.cssModules` / `params.jsModules`;
3. page-level `cssModules` / `jsModules` front matter.

```toml
[params.cssModules]
  core = ["lightbox"]
  [params.cssModules.by_kind]
    single = ["section-navbox"]

[params.jsModules]
  core = ["tables"]
  [params.jsModules.by_kind]
    listing = ["toc"]
```

```yaml
---
cssModules: ["code", "lightbox"]
jsModules: ["toc", "tables"]
---
```

`core` is additive everywhere. `by_kind` keys are the page kinds: `home`,
`list`, `single`, `about`, `feeds`, `listing`, `landing`, `404`, and
`fallback`. A site can also replace the theme maps by placing its own
`data/css_modules.yaml` or `data/js_modules.yaml` in the project root; for CSS
keep `core` and `by_kind`, and for JS keep `entries`. `params.jsModules.core`
and `params.jsModules.by_kind` remain available as additive overrides for JS
feature gates.

Content-driven modules are appended after the configured lists: `code` and
`chroma` for code blocks, `lightbox` for images/project screenshots, `tables`,
`tabs`, `compare`, `mermaid`, `math`, `admonition`, `project-meta`,
`project-infobox`, and `section-navbox`. The `donation` module is loaded on
every page while donations are enabled, because the shared modal is opened from
the header, sidebar and footer. Requesting `code` or `chroma` also preloads the
JetBrains Mono subset. `search-modal` and `license-modal` are removed from
`core` when search or the license modal is disabled. `print` is also in
`core`, and `head.html` moves it to the very end of the bundle so `@media
print` rules override every component module on every page kind.

## Tree-shaking with esbuild defines

`layouts/partials/scripts.html` turns the feature gates into esbuild `defines`:

```text
__FEAT_SIDEBAR__  __FEAT_SEARCH__   __FEAT_LICENSE__  __FEAT_DEFINE__
__FEAT_SW__       __FEAT_TOC__      __FEAT_TABS__     __FEAT_COMPARE__
__FEAT_TABLES__   __FEAT_COPY__     __FEAT_LIGHTBOX__ __FEAT_MERMAID__
__FEAT_NAVBOX__   __FEAT_EMAIL__    __FEAT_ERROR_PAGE__ …
```

Each page kind loads an entry from `assets/js/entries/`. The entry imports the
shared boot module and `initContent`; the defines let esbuild remove the
imports and branches a page cannot use. The defines are serialized, hashed, and
included in `targetPath`:

```text
js/<entry>.<hash-of-defines>.bundle.js
```

Pages with the same entry but different features therefore get separate bundles
instead of overwriting a shared file. During `hugo server` the bundle is not
minified; production builds minify and fingerprint it.

For example, `landing` uses the `home` entry and enables only the modules
detected in the landing data, while `listing` uses the `single` entry with the
`listing` CSS module.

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
