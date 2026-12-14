---
title: "Math and Diagrams During the Build"
description: "Render KaTeX and Mermaid once, then ship plain HTML and SVG to the browser."
date: 2026-10-24
lastmod: 2026-11-14
weight: 20
tags: ["math", "mermaid", "performance"]
categories: ["Deep Dive"]
difficulty: "Medium"
series: true
math: true
mermaid: true
---

By default, Biforma lazy-loads KaTeX and Mermaid in the browser when a page
contains math or diagrams. Client-side math can still cause a layout shift:
the page paints, the formula library loads, and every equation reflows a moment
later. Diagrams have the same problem, only larger.

The optional fix is to render at build time with the scripts in `scripts/`.
KaTeX can convert a formula to HTML, and Mermaid can convert a diagram to SVG
before the site is uploaded.

## Formulas become HTML

With passthrough delimiters configured, Goldmark leaves `$...$` and `$$...$$`
untouched and a post-build script walks the generated pages:

```bash
hugo --source exampleSite --gc --minify
node scripts/render-math.js exampleSite/public
```

The output is ordinary HTML with KaTeX markup. There is no math runtime to
download, and the first paint already contains the formula. The same script can
pre-render formulas inside `define` modals and in image captions.

## Diagrams become SVG

Mermaid follows the same pattern. The shortcode emits a container during the
Hugo build, and `render-mermaid.js` replaces it with inline SVG for both color
schemes. A reader who switches to dark mode gets a diagram that was designed for
that background rather than a filtered copy of the light one.

{{< mermaid caption="The build produces static HTML, SVG, and a search index; the browser only loads them." >}}
graph LR
    A[Markdown] --> B[Hugo]
    B --> C[KaTeX HTML]
    B --> D[Mermaid SVG]
    B --> E[Pagefind index]
    C --> F[Static output]
    D --> F
    E --> F
{{< /mermaid >}}

## Keep the fallback

Build-time rendering is optional, and it should stay optional. If the scripts
are missing, the theme loads KaTeX or Mermaid in the browser and renders the
same content. The difference is timing, not correctness.

That gives you a useful rule: use the post-build step for production, and keep
the runtime fallback for local previews and for the day a script fails in CI.

The next article picks up after the files are written: how to cache them so the
site still works offline.
