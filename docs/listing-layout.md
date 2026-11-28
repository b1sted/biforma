# Listing layout (`layout: "listing"`)

`layouts/_default/listing.html` renders a table-based directory index. Enable it
on a regular page or a section `_index.md`:

```yaml
---
title: "Files"
layout: "listing"
listing_key: "/files/"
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

Entry fields: `name`, `href` (`url` is an alias), `is_dir`, `size`, `date`, and
`datetime`. A date cell becomes `<time datetime="…">` when `datetime` is set.

## `data/listings.json` and `__root__`

```json
{
  "__root__": {
    "path": "/",
    "entries": [
      { "name": "guides", "href": "/guides/", "is_dir": true },
      { "name": "files", "href": "/files/", "is_dir": true }
    ]
  },
  "/files/": {
    "path": "/files/",
    "parent_href": "/",
    "entries": [
      { "name": "images", "href": "/files/images/", "is_dir": true },
      { "name": "manual.pdf", "href": "/files/manual.pdf", "size": "2.1 MB" }
    ]
  },
  "/files/images/": {
    "path": "/files/images/",
    "parent_href": "/files/",
    "entries": [
      { "name": "cover.png", "href": "/images/cover.png", "size": "28 KB" }
    ]
  }
}
```

A directory entry renders as `📁 images/` even when `name` omits the trailing
slash: the layout appends `/` only when it is missing, so data files may keep
either spelling. Nested indexes are ordinary pages with a `url` and a matching
`listing_key`; they do not have to live inside a `files` section.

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

When no entries are found, the layout renders the localized
`listing_empty` string.

## Full-width shell by default

`layout: "listing"` is treated like `landing` and `404`: `page-features.html`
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
- `page-kind.html` classifies the page as `listing`, so `head.html` uses
  `CollectionPage` structured data, and `data/css_modules.yaml` loads only
  `listing.css` plus content modules requested by the intro.
- If the page has no `description`, `head.html` builds one from
  `listing_path`/`listing_key` and the localized “Index of” label.
- The table wrapper scrolls horizontally on narrow screens instead of forcing
  the whole layout to overflow.

## Indexing flags

`layouts/partials/sitemap-urlset.html` skips a page when any of these is true:

- `noindex: true` in front matter;
- `searchHidden: true`;
- the page kind is `404`;
- Hugo's own `sitemap.disable` flag is set (`sitemap: { disable: true }`).

`noindex` and `searchHidden` also make `head.html` emit
`<meta name="robots" content="noindex, nofollow">`; `searchHidden` additionally
adds `data-pagefind-ignore="all"` so Pagefind leaves the page out of the index.

The example site ships a noindex/searchHidden utility page at `/utility/`, and
the sitemap check excludes both it and `/rss/` while including the landing home
page `/`, `/guides/`, `/blog/`, and `/files/`. The nested listing examples
`/files/images/` and `/files/icons/` also set `noindex` and `searchHidden`, so
they stay out of the sitemap and Pagefind while remaining reachable from
`/files/`.
