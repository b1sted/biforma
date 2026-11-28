---
title: "Search That Ships as Files"
description: "Pagefind indexes the finished HTML, so search works from a static directory with no server and no API keys."
date: 2026-11-25
lastmod: 2026-11-27
tags: ["search", "pagefind", "static-site"]
categories: ["Engineering"]
image: "/images/cover-blog-2.png"
difficulty: "Medium"
rank: 1
featured: true
---

The search box is usually the first thing that forces a static site to grow a
server. A hosted search API, an indexing job, and a key in the front end — all
for a feature that should be a few files in `public/`.

Pagefind takes a different route. It reads the generated HTML, builds an index,
and writes that index next to the pages. The browser downloads only the pieces
it needs when the search modal opens.

## Build after Hugo, not before

The order matters:

```bash
HUGO_ENV=production hugo --source exampleSite --gc --minify
npx pagefind --site exampleSite/public
```

Hugo writes the pages; Pagefind reads them. Run Pagefind first and it indexes
yesterday's output. The theme includes the index in the deploy because it lives
inside `public/pagefind/`, right beside the HTML.

## Scope the index deliberately

Not every page belongs in search. A 404 page, a utility page, or a redirect
stub adds noise without helping anyone. The theme reads two front matter flags:

- `noindex: true` removes the page from the sitemap.
- `searchHidden: true` marks the content with `data-pagefind-ignore` and adds a
  noindex meta tag.

For a page that should stay published but out of the index, use `searchHidden`.
For a page that should disappear from crawlers as well, set both.

## Filter by language

A multilingual site needs more than one index or a way to filter results. The
theme passes the current language to Pagefind and filters on the metadata that
Hugo writes into each page. The result is a search modal that does not mix
English and Russian results in the same list.

## What the reader gets

The search trigger is a button in the header, and <kbd>Ctrl</kbd> +
<kbd>K</kbd> opens the same modal. Results appear as you type, with a title, an
excerpt, and a link. Because the index is static, there is nothing to wake up,
nothing to authenticate, and nothing to pay for per query.

The index is also easy to inspect. It is a directory of files, not a remote
service, so a broken deploy is visible in the same place as every other broken
asset.
