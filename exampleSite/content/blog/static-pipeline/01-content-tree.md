---
title: "Start With the Content Tree"
description: "Why directory layout, front matter, and stable URLs matter more than the theme you pick."
date: 2026-10-18
lastmod: 2026-11-10
weight: 10
tags: ["content", "structure", "hugo"]
categories: ["Deep Dive"]
difficulty: "Easy"
series: true
---

Every static build starts with a directory. Before templates, shortcodes, or
search enter the picture, the content tree decides what the site *is*.

## Directories are routes

In Hugo, a file at `content/blog/static-pipeline/01-content-tree.md` becomes a
page under `/blog/static-pipeline/01-content-tree/`. Move the file and the URL
changes. That is convenient while drafting and inconvenient after publishing,
so it is worth deciding on a stable layout early.

A small tree with clear responsibilities is easier to reason about than a deep
one:

```text
content/
├── _index.md               # home page
├── guides/                 # documentation tree
│   ├── _index.md
│   └── getting-started/
└── blog/                   # dated articles
    ├── _index.md
    └── static-pipeline/    # a series is a section
        ├── _index.md
        └── 01-content-tree.md
```

The `_index.md` files are not decoration. They carry the section title, the
description used in cards, the icon, and the `themeMode` or `series` flags that
change how the section is rendered.

## Front matter is the interface

The same Markdown file can feed a card, a search result, an RSS entry, and an
Open Graph preview. Front matter keeps those views consistent:

```yaml
title: "Start With the Content Tree"
description: "Why directory layout, front matter, and stable URLs matter."
date: 2026-10-18
weight: 10
tags: ["content", "structure", "hugo"]
difficulty: "Easy"
```

`weight` orders pages inside a section; `date` orders a feed. A page can have
both, and the template decides which one matters. That is why the series uses
`weight` while the standalone posts use `date`.

## Keep the input boring

The build is easier to trust when the input is predictable: one page per file,
one section per directory, and no generated content checked into `content/`.
Everything else — navigation, cards, feeds, the search index — is derived.

That is the whole trick. The rest of the pipeline is just turning this tree into
files.
