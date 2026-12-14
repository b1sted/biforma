---
title: "AI Output & Print"
subtitle: "Markdown mirror pages, a per-language llms.txt index, and a clean Print-to-PDF mode."
description: "Publish machine-readable Markdown beside every page and print documentation, code, and math without the site chrome."
icon: "🤖"
date: 2026-12-14
lastmod: 2026-12-14
weight: 40
group: "Extending the theme"
group_description: "Make the theme match your project"
tags: ["ai", "llms", "markdown", "print", "pdf"]
difficulty: "Easy"
---

The demo site is configured with the AI-ready outputs enabled. A human-readable
page and a machine-readable Markdown file now share the same content source.

## Markdown mirror pages

Every regular page and section has a Markdown sibling. For this page, the
generated files are:

- `/guides/advanced/ai-ready-and-print/index.html` — the page you are reading;
- `/guides/advanced/ai-ready-and-print/index.md` — the same body without the
  HTML shell;
- `/llms.txt` — a grouped index of every published Markdown page.

The `<head>` contains a discoverable alternate link:

```html
<link rel="alternate" type="text/markdown"
      href="/guides/advanced/ai-ready-and-print/index.md"
      title="AI Output & Print (Markdown)">
```

The Markdown body is the original author Markdown (`.RawContent`), so fenced
code, math delimiters, tables, and shortcodes stay in their source form. That
makes the output stable and easy to paste into an editor or an LLM prompt, but
means shortcode syntax is not expanded in `.md` files.

Visible sections that have a Markdown output are also listed as overview
entries in `/llms.txt`. Pages without a Markdown output are omitted instead of
silently linking to their HTML page.

> [!TIP]
> Open `/llms.txt` to see the current index exactly as an LLM would discover
> it. Pages with `searchHidden: true`, `noindex: true`, `llmsHidden: true`, or
> `type: about` are omitted, together with all descendants of a hidden section.

## Configuration

```toml
[outputs]
  home = ["HTML", "RSS", "LLMS"]
  section = ["HTML", "RSS", "Markdown"]
  page = ["HTML", "Markdown"]

[params]
  enableLlmsTxt = true
```

Set `enableLlmsTxt = false` to stop advertising `llms.txt`, or remove `"LLMS"`
and `"Markdown"` from `[outputs]` to stop generating them. The theme defines the
`text/markdown` media type and both output formats; add the `[outputs]` block
above to your project to enable the feature (Hugo does not merge `[outputs]`
from themes).

## Print to PDF

Use **Ctrl+P** and choose “Save as PDF”. The print stylesheet:

- switches to a high-contrast light palette even if the site is dark;
- hides the header, sidebar, TOC, search, theme controls, code-copy buttons,
  heading anchors, page navigation, modals, and footer links;
- keeps the article title, body, tables, code, math, Mermaid diagrams, and a
  clean copyright line;
- avoids page breaks inside code blocks, callouts, figures, diagrams, landing
  terminals, and table rows;
- opens every tab panel and collapsed section group, then restores the screen
  state after printing. Unnamed tabs get fallback `Tab 1`/`Tab 2` labels in PDF,
  and lazy images are only forced eager while printing.

Both the print stylesheet and the `<details>` expansion script ship through the
theme's regular CSS/JS bundles. No inline styles or inline scripts are added, so
the strict CSP remains valid. If a diagram has not rendered before printing,
its source is shown in a bordered `Mermaid diagram source` block instead of
leaving an empty gap; rendered diagrams print as scalable SVG.
