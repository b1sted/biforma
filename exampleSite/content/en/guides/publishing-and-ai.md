---
title: "Publishing docs, search, and AI outputs"
description: "How Kestrel's docs build ships static search, Markdown mirrors, llms.txt, print styles, and zoomable figures."
icon: "🛠️"
date: 2026-11-21
lastmod: 2026-12-08
weight: 10
group: "publishing"
group_title: "Publishing & AI"
group_icon: "🛠️"
group_description: "Static docs builds, search indexing, Markdown mirrors, and llms.txt."
sectionNav: true
difficulty: "Intermediate"
translationKey: "docs-publishing"
---

Kestrel's documentation is a static site. The build produces HTML for people,
Markdown mirrors for editors and language models, a Pagefind index for search,
and print styles that turn any article into a clean PDF. There is no server
runtime to operate.

## Index search after Hugo

Pagefind reads the finished HTML and writes a self-contained index into
`public/pagefind/`. Run it after the site build, never before:

```bash
hugo --gc --minify --panicOnWarning
npx pagefind --site public
```

The search dialog loads the index only when a reader opens it. Each page carries
a language marker, so English and Russian results never mix in the same query.

> [!TIP]
> Mark a draft or legal page with `searchHidden: true` to keep it reachable by
> URL while excluding it from Pagefind and from the sitemap. Use `noindex: true`
> when the page should remain in site search but stay out of search engines.

## Markdown mirrors and llms.txt

Every rendered HTML page has a plain Markdown sibling at the same path with
`index.md` appended. The file contains the author's Markdown source, including
shortcodes, plus a small header with the canonical URL and description.

The build also publishes one index per language:

- `/llms.txt` — English pages grouped by section.
- `/ru/llms.txt` — Russian pages grouped by section.

```html
<link rel="alternate" type="text/markdown" href="/guides/publishing-and-ai/index.md">
<link rel="alternate" type="text/plain" href="/llms.txt">
```

Service pages such as the About page and anything marked `noindex` or
`searchHidden` are omitted from the index and from Markdown child lists. That
keeps the machine-readable surface focused on documentation and blog content.

## Print and PDF

Press `Ctrl+P` (or choose “Save as PDF”) on any article. The print stylesheet
removes the header, sidebar, table of contents, search controls, and action
buttons, switches code and math to a high-contrast light palette, and appends
the canonical URL to the document footer.

{{< details summary="What survives printing" >}}
- Open `<details>` blocks are printed expanded, even when they were closed on screen.
- Tab panels are all printed with their labels, not only the active tab.
- Mermaid diagrams print as vector graphics with their source available as a fallback.
- Long code lines wrap instead of clipping, and table headers repeat across pages.
{{< /details >}}

## Figures and lightbox

Documentation figures are lazy-loaded and open in a zoomable lightbox. Provide
light and dark variants when an image is drawn for a specific theme; the
`img` shortcode swaps them automatically.

{{< img src-light="/pipeline-light.svg" src-dark="/pipeline-dark.svg" alt="Kestrel docs build pipeline: Markdown, docs build, static HTML and SVG, Pagefind index" caption="The docs pipeline: Markdown enters the build, static HTML/SVG and a Pagefind index come out. Click to inspect the diagram." loading="lazy" />}}

The same pipeline runs on every deployment: a Markdown edit produces updated
HTML, a fresh `index.md` mirror, updated `llms.txt` entries, and a new search
index. Nothing in the published directory needs a database or an origin server.

> [!CAUTION]
> Do not commit `public/`, `resources/`, or the generated `pagefind/` directory
> to source control. Treat them as build artifacts and regenerate them in CI
> from the same locked toolchain that builds Kestrel.
