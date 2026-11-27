---
title: "Biforma Demo"
description: "A self-contained example site that demonstrates the Biforma theme's documentation and blog layouts, rich content components, and configuration options."
---

Welcome to the **Biforma** example site. This site is intentionally small, but it
covers the theme's two layout modes and most of its content components.

Start with the [Introduction](/introduction/) for a quick tour, browse the
[Guides](/guides/) section to see the tree-view navigation in action, or open the
[Feature Showcase](/guides/advanced/feature-showcase/) for a full styling
reference.

The demo also mixes layout modes on one site: **Guides** uses `docs` and
**Blog** uses `blog` (both set in their `_index.md`). Two standalone layouts are
available as live examples:

- [Landing layout](/landing/) — hero, stats, showcase with a lightbox
  screenshot, highlights, copyable install channels, FAQ, and a call to action.
- [Files listing](/files/) — a table-based directory index driven by
  `data/listings.json`, with a responsive layout for narrow screens.

{{< admonition type="tip" title="Try both modes" >}}
The site ships with `themeMode = "docs"`. Change it to `"blog"` in
`exampleSite/hugo.toml` to preview the bento post feed and profile sidebar on the
home page. Section-level overrides keep `/blog/` in blog mode either way.
{{< /admonition >}}
