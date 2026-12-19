---
title: "RSS feeds"
description: "What RSS is, why follow Kestrel with a feed reader, and how to subscribe to the documentation, blog, and series feeds."
icon: "rss"
date: 2026-12-18
lastmod: 2026-12-18
weight: 95
translationKey: "rss"
outputs: ["HTML", "Markdown"]
---

RSS (Really Simple Syndication) is an open format for publishing site updates.
A feed is a small XML document that lists recent items with titles, links,
dates, and descriptions. Instead of reloading pages or waiting for an
algorithmic feed to surface a release note, you subscribe to its URL once in a
feed reader and new items arrive there.

## Why use RSS

- **No algorithm or account.** The reader fetches the public XML directly from
  the site; there is no sign-up, email address, or recommendation feed in the
  middle.
- **Everything in one place.** Follow the Kestrel documentation and blog
  alongside other projects in the same reader.
- **Choose only what you need.** Subscribe to everything, just the
  [blog](/blog/) for release notes, the documentation for architecture updates,
  or a specific series such as [the monorepo migration](/blog/migrating-a-monorepo/).
- **Read when it suits you.** Items wait until you open the reader, and most
  clients support offline reading and keyboard navigation.
- **Language-specific feeds.** English and Russian are published separately, so
  a reader never mixes both languages in one list.

## Available feeds

{{< rss-feeds >}}

The directory above is generated from the site's current language and sections.
The home feed collects articles from the blog, docs, and guides. The
Documentation card points to `/docs/index.xml`: with `rssCombineDocs = true`
(the default), that feed merges every documentation root from `docsSections`
(`/docs/` and `/guides/`), while `/guides/index.xml` stays available as a
separate feed. Set `rssCombineDocs = false` to list each documentation root
separately. Blog categories and series also publish individual feeds (for
example `/blog/migrating-a-monorepo/index.xml`), listed in a separate group
under the main cards; `rssShowBlogSections = false` hides them from this
directory. For the
Russian edition, the same feeds live under `/ru/` (for example
`/ru/blog/index.xml`); the language switcher takes this page to
[the Russian version](/ru/rss/), where the cards point to those URLs.

Each root or category feed contains only its own pages, including nested pages
in docs and blog series.

In every feed:

- the document is RSS 2.0 XML with an Atom self link (`atom:link`) and RFC 822
  publication dates;
- each feed lists up to 20 newest items;
- `<description>` carries the full rendered article HTML (`rssFullContent = true`),
  so readers can display the whole article without opening the site;
- section feeds live at `<section>/index.xml` (including nested blog sections
  and series), and the site home feed is `/index.xml`.

## How to subscribe

1. Copy a feed URL from the directory above — use the copy button on a card, or
   open the card in a new tab to inspect the XML in the browser.
2. In your feed reader, choose “Add subscription”, “Add feed”, or “New feed” and
   paste the URL.
3. Confirm the title and folder. The reader will check the URL regularly and
   show new items as they are published.

The RSS button in the site footer opens this feed directory for the current
language. Section pages also publish their feed link in
`<link rel="alternate" type="application/rss+xml">` metadata, so some readers
and browser extensions can discover a section feed from its URL.

Any RSS 2.0-compatible reader will work. Common choices include:

- **Desktop and mobile apps:** Thunderbird, NetNewsWire (Apple platforms).
- **Web services:** Feedly, Inoreader.
- **Self-hosted:** FreshRSS, Miniflux.
- **Terminal:** Newsboat.

You can inspect a feed from the terminal before adding it to a reader:

```bash
curl -s https://kestrel.dev/blog/index.xml | head -n 20
```

If the response starts with `<rss version="2.0"` and contains `<item>` elements,
the feed is reachable and ready to subscribe to.
