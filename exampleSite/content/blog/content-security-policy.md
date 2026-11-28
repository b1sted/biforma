---
title: "A Content Security Policy That Still Works"
description: "A strict CSP for a static site, including the exceptions KaTeX, Mermaid, and Pagefind actually need."
date: 2026-11-27
lastmod: 2026-11-27
tags: ["security", "csp", "privacy"]
categories: ["Engineering"]
image: "/images/cover-blog-3.png"
difficulty: "Hard"
featured: true
---

A Content Security Policy is a list of things the browser is allowed to load. On
a static site it should be short: styles, scripts, images, and fonts from your
own origin. In practice, math, diagrams, search, and analytics each add an
exception, and the policy grows until it protects nothing.

The useful approach is to start strict and document every hole.

## Start from the page

The theme's default policy allows self-hosted assets and nothing else:

```text
default-src 'self';
img-src 'self' data:;
style-src 'self' 'unsafe-inline';
script-src 'self';
font-src 'self';
connect-src 'self';
```

The `data:` entry for images covers inline SVG icons and small placeholders.
`'unsafe-inline'` for styles is the one concession most Hugo themes need,
because critical CSS and theme variables are written into the document.

## Add only what a feature needs

- **Pagefind** loads its worker and index from `/pagefind/`. A strict
  `script-src 'self'` and `worker-src 'self'` are enough.
- **KaTeX and Mermaid** are bundled by the theme, so they do not need a CDN.
  If you use an external font or a diagram service, add that origin explicitly.
- **Analytics** is the usual exception. Prefer a self-hosted endpoint or a
  service with a documented CSP origin over `script-src *`.

The theme only emits analytics tags in production builds with real IDs, which
keeps preview builds clean and makes the policy easier to test.

## Test the policy, do not assume it

Open the browser console and look for CSP violations while using the site:

1. Load the home page and a documentation article.
2. Open the search modal and type a query.
3. Open a page with math and a Mermaid diagram.
4. Switch between light and dark mode.
5. Open the image lightbox and the license modal.

Every blocked request is either a missing directive or a feature you decided not
to allow. Both are useful answers.

## Privacy is part of the same decision

A short policy is easier to audit. If the site loads no third-party scripts, the
privacy story is simple: no cross-site cookies, no fingerprinting script, no
request to a domain you do not control. Search runs locally, fonts are served
from your own directory, and the service worker caches only your pages.

That is a reasonable default for documentation. Add an exception when a feature
earns it, and write down why.
