---
title: "Landing Layout"
description: "A standalone product page built from data/landing.yaml with the theme's hero, stats, showcase, highlights, channels, FAQ, and CTA sections."
icon: "🛬"
date: 2026-11-10
lastmod: 2026-11-27
weight: 35
layout: "landing"
landing_data: "landing"
---

This page uses `layout: "landing"` and reads its sections from
`data/landing.yaml`. The Markdown body is optional: it is rendered at the bottom
of the page, after the configured sections.

## How the page finds its content

The landing layout checks four sources in order:

1. a complete `landing` map in the page front matter;
2. individual section keys (`hero`, `stats`, `showcase`, …) in the front matter;
3. the `landing_data` file (here: `data/landing.yaml`);
4. a site-owned `partials/landing-fallback.html`.

Because the page sets `landing_data`, the same YAML file could power a second
landing page or a home page with `params.themeMode = "landing"`.

{{< admonition type="tip" title="Real assets only" >}}
Every image and link on this page points at files and pages that exist in the
example site. The screenshot opens in the theme lightbox, and the code cards get
copy buttons from the same modules that single pages use.
{{< /admonition >}}
