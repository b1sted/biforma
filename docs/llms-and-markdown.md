# AI-ready outputs: Markdown and `llms.txt`

Biforma can publish every content page twice: as HTML for people and as plain
Markdown for LLMs, editors, and copy/paste workflows. A per-language `llms.txt`
indexes those files. The `.md` outputs contain the original author Markdown
(`.RawContent`), including Hugo shortcodes in their source form when a page
uses them.

## Output tree

For a page at `/docs/getting-started/install/`:

```text
/docs/getting-started/install/index.html   # normal page
/docs/getting-started/install/index.md     # raw author Markdown body + compact metadata
/llms.txt                                  # grouped index of published Markdown files
```

With multiple languages, each home page gets its own file; the bilingual
example site publishes an English index at `/llms.txt` and a Russian index at
`/ru/llms.txt`, with Russian page mirrors under `/ru/`:

```text
/llms.txt
/ru/llms.txt
```

The Markdown response is advertised in `<head>`:

```html
<link rel="alternate" type="text/markdown" href="/docs/getting-started/install/index.md" title="Install Kestrel (Markdown)">
```

Article and section headers also expose a compact action bar:

- **View Markdown** (`single.html`, `section.html`) links directly to the
  Markdown output's `.Permalink` (`index.md`) when the page has the `Markdown`
  output format. Hide it with `params.showMarkdownLink = false` (alias
  `params.ai.showMarkdownButton` / `params.showMarkdownButton`) or per page
  with `markdownLink: false` in front matter.
- **Edit on GitHub** appears in the same bar when `[params.editPage]` is
  enabled: `enable = true`, `baseURL = "https://github.com/user/repo/edit/main"`,
  and `contentDir = "content"`. For multilingual sites set
  `languages.<lang>.params.editPage.contentDir = "content/<lang>"` so Hugo's
  language-relative `.File.Path` resolves to the real repository path. Pages can
  override with `editPage: false` or `editURL: "https://..."`.
- **Last updated** is shown when `.Lastmod` differs from `.Date`.

When the home output format includes `LLMS`, the footer renders a monochrome
`llms.txt` link next to RSS using the current language's permalink
(`/llms.txt` or `/ru/llms.txt`). Set `params.showLlmsLink = false` to hide only
the footer link while keeping the file; `params.enableLlmsTxt = false` disables
the file's content as well. Minimal sites without `LLMS` in `[outputs]` (such as
`starter/`) show no footer link.

## Configuration

The theme ships the output format definitions in its `hugo.toml`, and the
example site enables them while the minimal `starter/` keeps Hugo's default
HTML/RSS outputs. Hugo merges theme `outputFormats`/`mediaTypes` and `params`,
but it does not merge `[outputs]` from a theme, so add the `[outputs]` block to
your project configuration (copy it from `exampleSite/hugo.toml`) to turn the
feature on. Project values always win.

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
  showMarkdownLink = true
  showLlmsLink = true

[params.editPage]
  enable = false
  baseURL = ""
  contentDir = "content"
```

`section` is optional. Include `"Markdown"` there only if you also want a
Markdown index for section landing pages (`layouts/_default/list.md`); visible
sections with a Markdown output are then listed as overview entries in
`llms.txt` as well.

## Disable or opt out

There are two levels:

| Goal | Setting |
|:-----|:--------|
| Hide the footer `llms.txt` link only | `params.showLlmsLink = false` |
| Keep the files but stop advertising/rendering `llms.txt` | `params.enableLlmsTxt = false` |
| Hide the "View Markdown" button | `params.showMarkdownLink = false` or front matter `markdownLink: false` |
| Hide the "Edit on GitHub" button | `params.editPage.enable = false` or front matter `editPage: false` |
| Stop generating Markdown/LLMS files entirely | remove `"LLMS"` and/or `"Markdown"` from `[outputs]` |
| Exclude one page (and its descendants) from `llms.txt` and Markdown listings | front matter `llmsHidden: true` |

The theme intentionally defines no `[outputs]` table (Hugo would ignore it
anyway). The project owns that table, so enabling or disabling these outputs is
always explicit in the site configuration (`exampleSite/hugo.toml` includes a
working example; `starter/hugo.toml` leaves them off).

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
