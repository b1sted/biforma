---
title: "Images"
description: "Nested listing example for image assets under /files/images/."
layout: "listing"
listing_key: "/files/images/"
url: "/files/images/"
noindex: true
searchHidden: true
---

This nested index is a regular page with `url: "/files/images/"` and
`listing_key: "/files/images/"`. It lives outside the `files` section, so it
does not add a sidebar section, and `noindex` keeps it out of the sitemap.

The `..` row returns to the parent listing at `/files/`. File links point at the
real assets published from `static/images/`.
