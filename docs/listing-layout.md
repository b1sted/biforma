# Listing layout (`layout: "listing"`)

`layouts/partials/listing-main.html` (used by `layouts/_default/listing.html`,
`home.html` in `themeMode = "listing"`, and `section.html` for nested listing
sections) renders a table-based directory or catalog index. Enable it on a
regular page or a section `_index.md`:

```yaml
---
title: "Packages"
layout: "listing"
listing_data: "listings_en"
listing_key: "/packages/"
---
```

## Where the entries come from

The layout resolves one listing map in this order:

1. **`listing` as a complete map in front matter** — `path`, `parent_href`,
   `entries`.
2. **`entries` in front matter** (plus optional `parent_href`). The path defaults
   to `.Params.listing_path` or the page `.RelPermalink`.
3. **A data file** named by `listing_data` (front matter),
   `params.listingData`, or the default `listings`. The key is `listing_key`
   (front matter) or the page `.RelPermalink`.
4. **`partials/listing-fallback.html`** owned by the site. It may return a
   complete map or a plain entries slice; rendered HTML is ignored.

Entry fields:

- `name`, `href` (`url` is an alias), `is_dir` — the link and folder/file icon;
- `size`, `date`, `datetime` — the right-hand columns (`datetime` renders
  `<time datetime="…">`);
- optional `description`, `version`, `platform`, `sha256` — rendered under the
  entry name as a description and a metadata row (version badge, platform, and
  abbreviated SHA-256 with the full digest in `title`/`data-sha256`). These
  fields are used by the package catalog but remain optional for plain
  directory listings.

## `data/listings.json` and `__root__`

The default data file is `data/listings.json`; sites with multiple languages
can point individual pages at language-specific files such as
`listings_en.json` and `listings_ru.json` through `listing_data`.

```json
{
  "__root__": {
    "path": "/",
    "entries": [
      { "name": "packages", "href": "/packages/", "is_dir": true }
    ]
  },
  "/packages/": {
    "path": "/packages/",
    "parent_href": "/",
    "entries": [
      { "name": "plugins", "href": "/packages/plugins/", "is_dir": true },
      {
        "name": "kestrel-v2.4.1-linux-x86_64.tar.gz",
        "href": "https://github.com/kestrel-pm/kestrel/releases/download/v2.4.1/kestrel-v2.4.1-linux-x86_64.tar.gz",
        "version": "2.4.1",
        "platform": "linux-x86_64",
        "size": "14.2 MB",
        "sha256": "4376e8b995ff6df30f825972dd057b67ff83db3d42d0fcfa09b1affa28f30f59",
        "description": "Static CLI binary."
      }
    ]
  },
  "/packages/plugins/": {
    "path": "/packages/plugins/",
    "parent_href": "/packages/",
    "entries": [
      { "name": "kestrel-plugin-oci-0.9.2.kpkg", "href": "https://example.com/kpkg" }
    ]
  }
}
```

A directory entry renders as `📁 plugins/` even when `name` omits the trailing
slash: the layout appends `/` only when it is missing, so data files may keep
either spelling. Nested indexes are ordinary pages with a matching
`listing_key` (and usually a `url` or section path); they do not have to be
extra leaf files.

`__root__` is treated as an alias for `/`. If the root key is missing, the
template merges it in so root-level listings and `parent_href: "/"` resolve
consistently.

## Multilingual behaviour

`$langPrefix` comes from `site.LanguagePrefix`:

- a **directory** link (`is_dir: true`) receives the language prefix only when
  its `href` exists as a listing key;
- a **parent** link keeps the prefix when the target exists as a listing key;
  otherwise the template tries `site.GetPage` so a translated page can supply its
  own `RelPermalink`;
- **file** links are never prefixed, so direct downloads and package-manager
  URLs keep working.

The example site keeps identical keys (`/packages/`, `/packages/plugins/`) in
both `listings_en.json` and `listings_ru.json`; the Russian pages select the
Russian file through `listing_data` and Hugo adds `/ru` to directory links.
When no entries are found, the layout renders the localized `listing_empty`
string.

## Full-width shell by default

`layout: "listing"` is treated like `landing` and `404`: `page-context.html`
requests a drawer-only sidebar when the front matter does not set `sidebar`
explicitly. On desktop the listing uses the full container width (no docs
sidebar column and no `border-left`), while at `<= 1024px` the mobile drawer
still exposes `menus.header`. An explicit `sidebar: true` restores the desktop
column and `sidebar: false` removes the shell entirely.

The name links in the table keep a compact focus box (`min-height: 36px` with a
small horizontal padding on desktop, `44px` on touch-sized viewports), so the
`:focus-visible` ring wraps the row instead of clipping against the icon.

## Presentation and SEO

- `layouts/partials/toc-enabled.html` disables the table of contents for
  `layout: "listing"`; the page navigation is not rendered either.
- `page-context.html` classifies the page as `listing`, so `head.html` uses
  `CollectionPage` structured data and links the dedicated `listing.css`
  alongside the shared `main.css`. The `.listing-index` wrapper carries
  `data-pagefind-body` so Pagefind indexes the directory table without the
  surrounding header/footer.
- If the page has no `description`, `head.html` builds one from
  `listing_path`/`listing_key` and the localized “Index of” label.
- The table wrapper scrolls horizontally on narrow screens instead of forcing
  the whole layout to overflow; at small widths size and date columns collapse
  before the name column becomes cramped.

## Indexing flags

`layouts/partials/sitemap-urlset.html` skips a page when any of these is true:

- `noindex: true` in front matter;
- `searchHidden: true`;
- the page kind is `404`;
- Hugo's own `sitemap.disable` flag is set (`sitemap: { disable: true }`).

`noindex` and `searchHidden` also make `head.html` emit
`<meta name="robots" content="noindex, nofollow">`; `searchHidden` additionally
adds `data-pagefind-ignore="all"` so Pagefind leaves the page out of the index.

The example site keeps both `/packages/` and its nested `/packages/plugins/`
indexable and reachable; the sitemap contains those pages and linked taxonomy
term pages (with `disableKinds = ["taxonomy"]` removing empty taxonomy index
pages).
