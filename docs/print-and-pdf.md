# Print and PDF

Biforma ships a print stylesheet in `assets/css/modules/print.css` and a small,
CSP-safe JavaScript module (`assets/js/modules/print.js`). Pressing `Ctrl+P`
(or using “Save as PDF” in the browser) turns an article into a clean document
without changing the screen layout.

`print.css` is always appended last in the shared `main.css` bundle by
`layouts/partials/head.html`, so its `@media print` rules load on every page
kind (`docs`, `blog`, `landing`, `listing`, `about`, `404`) and override
component modules such as `chroma.css` and `landing.css`.

## What the print stylesheet does

- Forces a light, high-contrast palette even when the dark theme is active,
  including adaptive images (the light variant is always used), Chroma code
  tokens (the same light palette as the on-screen light theme, controlled by
  CSS custom properties in `chroma.css`) and Mermaid diagrams.
- Prints the landing terminal and cards on white paper with dark, high-contrast
  text; landing terminal, hero image, project cards and stats drop their
  `overflow: hidden` clipping, and hero figures/terminals avoid page breaks.
  Landing buttons and the 404 page action link are flattened to readable
  white-paper controls instead of dark filled buttons.
- Removes navigation, sidebars, TOC, breadcrumbs, mobile drawer, search,
  theme/language toggles, modals, code copy buttons, heading anchors, page
  navigation, pagination, screenshot zoom hints, the About project filter
  toggle and the section navbox.
- Removes interactive action buttons from project cards and RSS cards, and the
  history-dependent "Go Back" button on the 404 page, while keeping the useful
  content (specs, URLs, screenshots, suggestions and the Go Home link).
- Resets screen clipping and containment on print containers (`.article`,
  `.main-content`, `details`, `.section-group-items`) and drops the expanded
  section groups' negative margins so cards stay inside the page box.
- Disables animations and transitions inside `@media print` so the print
  snapshot always captures the final, settled layout.
- Hides the screen footer and prints a compact copyright/URL line at the end of
  the content flow, so it cannot create a blank trailing page.
- Sets `@page { margin: 16mm 14mm; }`.
- Uses `break-inside: avoid` for code blocks, quotes, callouts, figures, math,
  Mermaid diagrams, cards, landing terminals/hero figures and table rows, and
  `break-after: avoid` for headings, code headers and section intros.
- Lets long code lines wrap instead of clipping, repeats table headers across
  pages, and scales Mermaid diagrams to the page width.
- Opens every `.tab-panel` and `.section-group-content`; named tab panels keep
  their label, unnamed panels get a fallback `Tab 1`/`Tab 2` label from the
  shortcode, and panels are separated visually.
- Reveals inline `define` definitions and prints modal definitions as compact
  asides, and tightens card padding so feeds do not strand a single card on an
  otherwise empty trailing page.
- Appends external URLs after links inside `.article`, while skipping anchors,
  icon-only links, image links and card/button/source-URL links.

## Mermaid and lazy images

- If a client-side Mermaid diagram has already rendered, it is printed as SVG.
  On a dark theme it is converted to a light, high-contrast rendering, keeping
  edge labels, notes and message text readable after inversion; SSR builds
  force the pre-rendered light SVG variant.
- `beforeprint` also asks Mermaid to render any remaining lazy diagrams. If a
  diagram still has not rendered when the print snapshot happens, the
  `mermaid` shortcode/render hook ships a hidden source fallback that becomes
  visible only in print, so the section is never blank.
- Lazy images are never prefetched or switched to eager during normal page
  loads; their native lazy loading stays intact. Only inside `beforeprint`
  (and the matching `matchMedia('print')` fallback) does the script switch
  `loading="lazy"` to `eager` and expand `data-src` / `data-srcset` /
  `data-lazy`. Because print snapshots are taken synchronously after
  `beforeprint`, same-origin images that are not loaded yet are fetched
  synchronously and inlined as data URLs for the duration of printing;
  `afterprint` removes those temporary sources and restores the exact
  pre-print `loading`, `src`, `srcset`, `sizes` and `data-*` attributes, so
  below-the-fold images are present in the PDF without hurting normal page
  performance.

## `<details>` and glossary handling

CSS cannot open a closed `<details>` element. `initPrintLayout()` listens for
`beforeprint`/`afterprint` (plus the older WebKit `matchMedia('print')` path),
temporarily opens every closed `<details>` inside `.main-content`, and restores
the exact previous state after printing. Inline `define` terms reveal their
definition in print; modal definitions are materialized as compact asides from
their `<template>` data during printing and removed afterwards. Lazy image
attributes are restored in the same `afterprint` pass. No inline `<script>` or
inline event handler is used, so a strict CSP remains valid.

## Customizing

Override the print block in your site CSS after the theme bundle, or copy
`assets/css/modules/print.css` into your project. Keep the `@media print`
wrapper and the `!important` palette overrides; the screen shell relies on
fixed heights and `overflow: hidden`.
