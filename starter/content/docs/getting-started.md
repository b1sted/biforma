---
title: "Getting Started"
description: "Install the theme, configure the site, and publish a first build."
icon: "🚀"
date: 2026-12-14
weight: 10
group: "Fundamentals"
---

Edit this page in `content/docs/getting-started.md`.

## Build

```bash
hugo --gc --minify
npx pagefind --site public
```

Optional build-time KaTeX and Mermaid rendering is available through the
theme's `scripts/` directory.

## Next steps

- Set your `baseURL`, title, and author in `hugo.toml`.
- Add pages under `content/docs/` or `content/blog/`.
- Opt in to landing pages, directory listings, donations, and licenses only
  when you need them.
