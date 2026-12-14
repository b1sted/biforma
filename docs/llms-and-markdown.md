# AI-ready outputs: Markdown and `llms.txt`

Biforma can publish every content page twice: as HTML for people and as plain
Markdown for LLMs, editors, and copy/paste workflows. A per-language `llms.txt`
indexes those files. The `.md` outputs contain the original author Markdown
(`.RawContent`), including Hugo shortcodes in their source form when a page
uses them.

## Output tree

For a page at `/guides/overview/`:

```text
/guides/overview/index.html   # normal page
/guides/overview/index.md     # raw author Markdown body + compact metadata
/llms.txt                     # grouped index of published Markdown files
```

With multiple languages, each home page gets its own file:

```text
/llms.txt
/ru/llms.txt
```

The Markdown response is advertised in `<head>`:

```html
<link rel="alternate" type="text/markdown" href="/guides/overview/index.md" title="Guides Overview (Markdown)">
```

## Configuration

The theme ships the output format definitions in its `hugo.toml`, and the
example and starter sites enable them. Hugo merges theme
`outputFormats`/`mediaTypes` and `params`, but it does not merge `[outputs]`
from a theme, so add the `[outputs]` block to your project configuration (copy
it from `exampleSite/hugo.toml` or `starter/hugo.toml`) to turn the feature on.
Project values always win.

```toml
[mediaTypes."text/markdown"]
  suffixes = ["md"]

[outputFormats.Markdown]
  mediaType = "text/markdown"
  baseName = "index"
  isPlainText = true
  rel = "alternate"

[outputFormats.LLMS]
  mediaType = "text/plain"
  baseName = "llms"
  isPlainText = true
  notAlternative = true

[outputs]
  home = ["HTML", "RSS", "LLMS"]
  section = ["HTML", "RSS", "Markdown"]
  page = ["HTML", "Markdown"]

[params]
  enableLlmsTxt = true
```

`section` is optional. Include `"Markdown"` there only if you also want a
Markdown index for section landing pages (`layouts/_default/list.md`); visible
sections with a Markdown output are then listed as overview entries in
`llms.txt` as well.

## Disable or opt out

There are two levels:

| Goal | Setting |
|:-----|:--------|
| Keep the files but stop advertising/rendering `llms.txt` | `params.enableLlmsTxt = false` |
| Stop generating Markdown/LLMS files entirely | remove `"LLMS"` and/or `"Markdown"` from `[outputs]` |
| Exclude one page (and its descendants) from `llms.txt` and Markdown listings | front matter `llmsHidden: true` |

The theme intentionally defines no `[outputs]` table (Hugo would ignore it
anyway). The project owns that table, so enabling or disabling these outputs is
always explicit in the site configuration (`exampleSite/hugo.toml` and
`starter/hugo.toml` include a working example).

## What is excluded

`layouts/home.llms.txt` and `layouts/_default/list.md` use the shared
`layouts/partials/is-llms-hidden.html` helper. It skips a page when the page
itself or **any ancestor** in `.Ancestors` is:

- `searchHidden: true`;
- `noindex: true`;
- `llmsHidden: true`;
- `type: "about"` (service pages).

`llms.txt` also skips kind `404`, and both templates list only pages and
sections that actually have an `OutputFormats.Get "Markdown"` output. A page
without a Markdown output is omitted rather than silently linked to its HTML
permalink with a `.md` URL. Because ancestors are checked, a hidden nested
section keeps its whole subtree out of `llms.txt` and out of parent section
`index.md` child lists.

The Markdown body in `single.md` and `list.md` comes from `.RawContent`, so it
is the original author Markdown, including shortcodes in their source form
(they are not expanded into HTML). This keeps the output deterministic and
independent of the HTML renderer, but LLM consumers should expect shortcode
syntax when a page uses shortcodes.

The sitemap only emits the HTML output permalink, so `index.md` files and
`llms.txt` never create duplicate `<loc>` entries. The service worker bypasses
`.md` and `llms.txt` requests, so they do not consume the offline navigation
cache. Pagefind only indexes HTML pages.

## Template overrides

| Template | Purpose |
|:---------|:--------|
| `layouts/home.llms.txt` | grouped `/llms.txt` index |
| `layouts/_default/single.md` | regular page Markdown |
| `layouts/_default/list.md` | section Markdown index |
| `layouts/partials/is-llms-hidden.html` | hidden-page/ancestor check shared by both indexes |

Copy any file into your project's `layouts/` directory to change the format.
