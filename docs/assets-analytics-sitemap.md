# Assets, analytics, and sitemap

## CSS and JS bundles

The theme ships a small, predictable asset set with no per-page module maps:

- **CSS (4 files total)**: one cacheable `main.css` bundle (fonts, tokens,
  typography, layout, docs, blog, code/chroma, tables, admonitions, tabs,
  compare, define, modals/drawer, vertical `rhythm`, and `print.css` last);
  `landing.css` and `listing.css` linked only on those layouts; and
  `katex.min.css` only on pages with math. `critical.html` inlines
  `variables.css` plus the tiny skeleton from `critical.css`, so design tokens
  have a single source.
- **JS**: one cacheable `app.bundle.js` for light UI modules. Every module exits
  early when its selectors are absent, so the same file is cached once across
  the site. Rare/heavy features are emitted as fixed conditionally-linked
  bundles (`define.bundle.js`, `lightbox.bundle.js`, `license.bundle.js`,
  `donation.bundle.js`) instead of per-page feature-hash combinations. The tiny
  `theme-init.js` bootstrap is inlined in `<head>` with its SHA-256 hash added
  to the default CSP `script-src`, so theme initialization needs no blocking
  request.

`layouts/partials/page-features.html` evaluates the page content once before
`<head>` and returns the feature flags (`hasMath`, `hasMermaid`, `hasLightbox`,
`hasDefine`, `hasDonation`, `hasLicense`) together with the cached shell
context from `page-context.html`. Both partials are called through
`partialCached`. Render hooks and shortcodes set `.Store` flags; math
additionally supports `math: true` and a RawContent fallback.

- **Math**: `katex.min.css`, `katex.min.js`, `auto-render.min.js`, and
  `math-fallback.js` load only on math pages.
- **Mermaid**: the runtime (`mermaid.min.js`) is injected lazily only when a
  `.mermaid` element is present.
- **Search**: Pagefind is dynamically imported only when the search modal
  opens.

## Open Graph cards

The theme ships an optional, template-native OG card pipeline (no HTML
post-injection and no custom YAML parser):

- `layouts/partials/og-image-path.html` returns the public-root-relative
  `og/<rel>.png` path for a page (for example `/internals/git-guide/` becomes
  `og/internals/git-guide.png`). `head.html` resolves it through
  `image-url.html` + `absURL`, so `baseURL` subdirectories work correctly.
- `layouts/index.ogmanifest.json` renders the opt-in `OGManifest` home output
  (`baseName: "og-manifest"`, JSON, `notAlternative: true`) with `site`,
  `default` and article `items`. Each article item includes `kind`, `output`,
  `url`, `title`, `description` (`ogDescription` → `description` → `summary`),
  `eyebrow` (first two categories or section fallback), `section`, `author`,
  first three `tags`, localized `date`, `readingTime` and `difficulty`.
  Pages with a custom `ogImage`, `ogGenerate: false` or `searchHidden: true`
  are excluded.
- `scripts/render-og.ts` reads `<public>/og-manifest.json` and renders
  1200x630 PNG cards through `puppeteer-core`: `#0b0c0e` background with two
  soft `rgba(92, 161, 241, ...)` glows, a masked radial dot field, a 3px
  gradient top accent, embedded `InterVariable.woff2` (when present in
  `assets/fonts/` or `static/fonts/`, otherwise a system sans-serif), and
  `assets/icons/logo.svg` with an initials fallback. The brand and footer
  domain come from the manifest `baseURL` hostname; the header shows a section
  pill, the body keeps a constrained 780px column with eyebrow, title,
  description and tags, and the footer sits below a divider with the author,
  site avatar (from `site.Params.avatar`, with an initials fallback), date,
  reading time and difficulty. Long titles shrink from
  76px (default card) or 60px (article card) down to 42px; descriptions are
  limited to 112 characters and hidden if they still overflow. Outputs are
  cached in `.cache/og` by card data plus template/font/logo/site hashes. The
  script never rewrites HTML. If no manifest exists it exits successfully with
  a skip message (`--strict` makes that an error).

Enable it only when you want generated cards:

```toml
[outputs]
  home = ["HTML", "RSS", "LLMS", "OGManifest"]
```

`head.html` uses `.Params.ogImage` first, then generated cards for regular
pages in `params.ogSections` when `OGManifest` is enabled (unless
`ogGenerate: false` or `searchHidden`), and finally the page
`image` / `defaultImage` / `ogImage` fallback. Generated cards and the site
`defaultImage` get `og:image:type` (`image/png`), `og:image:width` (`1200`),
`og:image:height` (`630`), `og:image:alt` and `twitter:image:alt`. Because
`OGManifest` is `notAlternative`, its JSON never appears in `sitemap.xml`,
`llms.txt`, or Pagefind's HTML index.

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

The default Content-Security-Policy is assembled per site:

- Google Analytics adds the Google Tag Manager/Analytics script, image, and
  connect origins;
- Google Tag Manager adds the Google Tag Manager origins and frame-src entry;
- Yandex Metrika adds `https://mc.yandex.ru`, `https://yastatic.net`, and the
  Yandex WebSocket origins.

No third-party analytics origins are emitted when the matching IDs are not
configured. Override `params.csp` if you add other vendors; a custom policy with
`script-src` receives the inline bootstrap hash automatically, while a custom
policy without `script-src` keeps the external `theme-init.js` fallback.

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
- uses the page's **HTML** output permalink only, so Markdown (`index.md`),
  `/llms.txt` and optional non-alternate JSON outputs such as
  `/og-manifest.json` never create duplicate or non-HTML sitemap entries;
- adds `<xhtml:link rel="alternate" hreflang="…">` for every translation and an
  `x-default` entry when `hugo.IsMultilingual`; for a single-language
  cross-domain pair the alternate entries come from
  `params.alternateLanguage`/`params.defaultLanguage` (see
  [Languages and cross-domain pairs](i18n.md));
- skips pages with `noindex: true`, `searchHidden: true`, kind `404`, or
  `sitemap.disable`.

Tags are linked as clickable term chips from cards and article footers. Blog
categories are real content sections (not a Hugo taxonomy): the bilingual
example keeps four shared tags, sets `taxonomy = ["HTML"]` and `term = ["HTML"]`
so no per-term RSS feeds are published, and adds `disableKinds = ["taxonomy"]`
to omit the empty `/tags/` index page. Tag term pages remain generated and
reachable from the linked chips; remove `disableKinds` if you want taxonomy
index pages as well.

`head.html` mirrors the same rules: `noindex`/`searchHidden` pages get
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

The unified sitemap should contain the English pages at `/` and the Russian
mirrors under `/ru/`: `/packages/`, `/packages/plugins/`, `/docs/` and
`/guides/` documentation roots, `/blog/` with three standalone posts and the two-part series,
`/about/`, the all-categories catalog at `/categories/` with its `/ru/categories/`
mirror, and the shared tag term pages (`/tags/…/` and their `/ru/` equivalents).
It should exclude `/404.html`, Markdown outputs, and `/llms.txt`; no empty
`/tags/` index page and no nested `/categories/categories/` route are generated.

Run the built-output and JavaScript checks from the repository root:

```bash
node --test scripts/test/*.test.ts
node scripts/validate-build.ts /tmp/biforma-check
npm --prefix scripts run audit:ui
```

`validate-build.ts` verifies the CSP meta tag, the inline theme bootstrap
hash, analytics origin scoping, and local asset references on every built HTML
page. It accepts `--analytics=ga`, `--analytics=gtm`, `--analytics=ym` (or a
comma-separated combination) for analytics-enabled builds and
`--allow-external-theme-init` for custom CSP policies without `script-src`.
