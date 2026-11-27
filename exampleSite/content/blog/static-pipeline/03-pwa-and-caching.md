---
title: "Offline Caching and the PWA"
description: "A service worker that keeps visited pages available without hiding fresh content."
date: 2026-10-30
lastmod: 2026-11-18
weight: 30
tags: ["pwa", "offline", "caching"]
categories: ["Deep Dive"]
difficulty: "Hard"
series: true
---

A static site is already fast. Offline support is the next step: keep the shell
and the pages a reader has visited available when the network disappears. The
hard part is not caching; it is deciding what *not* to cache.

## Cache the shell, not the world

The service worker in the example site precaches the offline page, the manifest,
and the core stylesheet. Navigation requests use a network-first strategy with
a cached fallback. Old entries are cleaned up by version, so a new deploy does
not leave stale files behind forever.

```js
const CACHE = "biforma-v1";
const PRECACHE = ["/offline.html", "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});
```

The full worker is intentionally small. It does not try to mirror the entire
site, and it deliberately skips the Pagefind index: search results are more
useful when they come from the current index than from a cached copy.

## Treat HTML differently from assets

Fingerprinted CSS and JavaScript can be cached for a long time because their
names change when their contents change. HTML and the search index should be
checked against the network first, with the cache used only as a fallback.

| Resource | Strategy | Reason |
|:---------|:---------|:-------|
| CSS/JS bundles | Cache first | Fingerprinted filenames |
| HTML pages | Network first | Content changes often |
| Pagefind index | Skip | Search needs the latest index |
| Offline page | Precache | Shown when navigation fails |

## Make offline visible

An offline page should say what happened and offer a way back. The example uses
a short message, a link home, and a reminder that previously visited pages may
still work. No blank screen, no infinite spinner.

## Ship it with the rest of the build

The worker is just another file in `static/`. There is no server component and
no build plugin. If the site works from `public/`, the offline experience works
from the same directory.

That closes the pipeline: content in, static files out, a search index beside
them, and a cache that makes the result resilient.
