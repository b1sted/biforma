---
title: "Hello, Biforma"
description: "Why a dual-mode Hugo theme is a practical choice when docs, release notes, and a blog share one repository."
date: 2026-10-12
lastmod: 2026-11-20
tags: ["hugo", "theme", "documentation"]
categories: ["Announcements"]
image: "/images/cover-blog-1.png"
featured: true
difficulty: "Easy"
---

{{< img src="/images/cover-blog-1.png" alt="The Biforma example site cover" caption="One content tree, two reading experiences: the guides and the blog share the same Hugo site." loading="eager" fetchpriority="high" />}}

**Biforma** is a dual-mode Hugo theme for documentation, knowledge bases, and
personal blogs. It keeps the same content model in both modes: sections become
navigation, pages become articles, and front matter controls the presentation.

## Why not pick one mode?

Documentation and blogging have different reading rhythms. A documentation site
benefits from a persistent tree, a table of contents, and grouped article lists.
A blog benefits from a feed, dates, reading times, and tags. Biforma lets you
choose the home-page experience without maintaining two content trees or two
sets of templates.

Most teams end up needing both. Installation notes live next to the changelog,
release announcements link to the guide that explains the change, and a tutorial
series eventually grows into a reference section. Keeping those pages in one
repository means one build, one search index, and one deployment.

## What the demo covers

- A multi-level **Guides** section with nested sections and collapsible groups.
- A **Blog** section with a bento feed, a three-part series, categories, and
  featured posts.
- A **Feature Showcase** page that exercises every shortcode in the theme.
- An **About** page, a file listing, RSS feeds, a PWA manifest, and an offline
  fallback.

## Try it locally

```bash
hugo server --source exampleSite
```

Open <http://localhost:1313/> and use the search trigger or
<kbd>Ctrl</kbd> + <kbd>K</kbd> to open the search modal. Pagefind indexes the
built site, so generate the index before testing search results:

```bash
npx pagefind --site exampleSite/public
```

The theme is designed to stay out of the way: write Markdown, choose a mode, and
publish static files.
