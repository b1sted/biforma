# Shortcodes

All Markdown-bearing shortcodes — including admonitions, tables, tabs,
details, quotes, definitions, and captions — support the full page Markdown
feature set: Markdown footnotes (`[^label]` with definitions anywhere on the
page), `cite` citations, math, links, and nested shortcodes. Footnote
references are renumbered in document order and merged with the article's
footnote block.

- **Admonitions (`admonition.html`)**:
  `{{< admonition type="note" title="Note" >}}Content{{< /admonition >}}`
  *(Types: `note`, `tip`, `important`, `warning`, `caution`; `danger` and
  `error` remain accepted for backwards compatibility.)*

  Native GitHub-style blockquote alerts work without the shortcode:

  ```markdown
  > [!NOTE]
  > The title is localized and can be overridden with `> [!NOTE] Custom title`.
  ```

  Supported alert types: `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`.

- **Quotes (`quote.html`)**:  
  `{{< quote translation="Перевод цитаты" source="Автор, «Источник»" >}}Original quote{{< /quote >}}`  
  *(Both `translation` and `source` are optional. `source` supports Markdown links; it is always separated by a horizontal rule.)*

- **Numbered Equations (`equation.html`, `eqref.html`, `where.html`)**:  
  ```markdown
  {{< equation label="mass-energy" >}}
  E = mc^2
  {{< /equation >}}

  {{< where >}}
  $E$ :: total energy
  $m$ :: rest mass
  {{< /where >}}

  Формула {{< eqref "mass-energy" >}} ...
  ```
  *(Equations are numbered automatically in document order. The label is used for the anchor and for `eqref` links. `where` renders a definition list of equation symbols with a localized default label — `where` in English and `где` in Russian — which can be overridden with `label`; use `term :: description` or `term — description` lines.)*

- **Citations & Sources (`cite.html`, `sources.html`)**:  
  Define sources in the page front matter:
  ```yaml
  sources:
    - id: knuth-taocp
      author: "Donald E. Knuth"
      title: "The Art of Computer Programming"
      publisher: "Addison-Wesley"
      year: 1997
      url: "https://example.com"
  ```
  Then cite them in the text: `{{< cite "knuth-taocp" >}}`. The sources block is rendered automatically at the end of the article; inline citations link to the matching entry. A source entry may also use a free-form `text` field instead of structured fields.

- **Custom Code Block (`code.html`)**:  
  `{{< code lang="c" title="main.c" >}}code{{< /code >}}`  
  *(Options: `noheader="true"`, `center="true"`, `linenos="true"`)*

- **Disassembly (`x86asm`, `armasm`, `aarch64`, `disasm`, `objdump`)**:  
  Use a fenced code block with a disassembly language (for example
  ```` ```x86asm ````) or the `code` shortcode with `lang="x86asm"`. The theme
  routes these blocks to `layouts/partials/highlight-disasm.html`, which colors
  addresses, byte columns, opcodes, registers, numeric literals, symbols, and
  comments. Plain `asm`/`nasm` blocks are auto-detected as disassembly when
  lines start with an address followed by a colon.

- **Diagrams (Mermaid.js)**: use a fenced code block with the `mermaid` language:
  ````markdown
  ```mermaid
  graph TD
    A[Start] --> B[End]
  ```
  ````
  *(Optional attributes: `scale="1.5"` to resize, `caption="..."` / `title="..."` for a figure caption. By default the Mermaid runtime is lazy-loaded when a diagram approaches the viewport, re-renders on theme switch, and has a zoom & pan lightbox. When the optional `scripts/render-mermaid.ts` build step runs, both themes are pre-rendered to static SVG and no client Mermaid runtime is needed.)*

  The shortcode form is equivalent and is useful when attributes are easier to
  pass explicitly:
  ```markdown
  {{< mermaid scale="1.5" caption="Request flow" >}}
  graph TD
    A[Start] --> B[End]
  {{< /mermaid >}}
  ```

  ELK is available as an opt-in layout engine (usually better for large
  flowcharts and orthogonal edge routing). Select it per diagram with front
  matter:
  ````markdown
  ```mermaid
  ---
  config:
    layout: elk
  ---
  flowchart TD
    A[Start] --> B[End]
  ```
  ````
  or with an init directive: `%%{init: {"layout": "elk"}}%%`. The older
  `%%{init: {'flowchart': {'defaultRenderer': 'elk'}}}%%` form is supported as
  well. The available layouts are `elk` (default layered), `elk.stress`,
  `elk.force`, `elk.mrtree` and `elk.sporeOverlap`. They are registered
  automatically; the vendored `@mermaid-js/layout-elk` 0.2.2 bundle is loaded
  only when a diagram requests one.

- **Code Compare (`compare.html`, `compare-left.html`, `compare-right.html`)**:  
  ```markdown
  {{< compare copy="true" >}}
    {{< compare-left title="Old Way" lang="c" >}}old code{{< /compare-left >}}
    {{< compare-right title="New Way" lang="c" >}}new code{{< /compare-right >}}
  {{< /compare >}}
  ```
  Panels without `lang` render Markdown through the shared fragment pipeline, so
  footnotes, `cite` references, `eqref`, nested shortcodes and math work there
  exactly as in the article body.

- **Tabs (`tabs.html`)**:  
  ```markdown
  {{< tabs tabs="C++, Rust" >}}
  // C++ code
  <!-- tab -->
  // Rust code
  {{< /tabs >}}
  ```  
  *(Use `style="content"` for Markdown content tabs)*

- **Definitions (`define.html`)**: inline or modal explanations for terms,
  with KaTeX support and keyboard-accessible triggers.

  ```markdown
  {{< define term="RAII" >}}Resource Acquisition Is Initialization — a C++
  idiom that ties resource lifetime to object scope.{{< /define >}}
  ```

  The term itself is rendered as Markdown, so inline math works:
  `{{< define term="$O(1)$" >}}Constant time.{{< /define >}}`

  - `term` (or the first positional argument) — the visible term. Defaults to
    the plain-text form of the argument.
  - `mode` — `auto` (default), `inline`, or `modal`. In `auto` mode the theme
    uses a modal for multi-paragraph content, lists, code blocks, or text
    longer than 140 characters; otherwise the explanation is revealed inline.
  - `title` — modal heading. Markdown and KaTeX are rendered, so inline code
    and math work: ``title="`RFLAGS` and $O(1)$"``. Defaults to the rendered term.
  - `kind` — optional semantic label (defaults to `term`).

  Inline definitions toggle on click, `Enter`, or `Space`. Modal definitions
  open a focus-trapped dialog with `Escape` to close. Modal definitions are
  self-contained: footnotes and `{{< cite >}}` references inside a modal render
  a compact local **Notes** / **References** block at the bottom of the dialog,
  without polluting or creating backlinks on the main page. Math and Mermaid
  diagrams inside both forms are pre-rendered at build time when
  `scripts/render-math.ts` and `scripts/render-mermaid.ts` are used.

- **Text alignment (`align.html`)**:
  ```markdown
  {{< align "center" >}}
  Centered paragraph with a [link](https://example.com) and footnote[^note].
  {{< /align >}}

  {{< align justify >}}Justified paragraph.{{< /align >}}
  ```
  Accepts a positional or named (`align="..."`) value: `left`, `center`,
  `right`, or `justify`. Aliases `full` and `justified` map to `justify`;
  values are case-insensitive (`CENTER` works). Invalid values log a build
  warning and fall back to `left`. The body is rendered through
  `render-fragment.html`, so Markdown links, math, citations, footnotes and
  nested shortcodes work inside. Empty bodies render nothing. The matching
  `.text-left`, `.text-center`, `.text-right`, and `.text-justify` utilities
  live in the `utilities` CSS layer; code blocks inside aligned wrappers stay
  left-aligned, and `.text-justify` falls back to left alignment below 640px.
  Plain fenced `text` code blocks use a tighter line height (1.4) so ASCII
  diagrams keep their box-drawing rows connected.

- **Dividers (`divider.html`)**:  
  `{{< divider type="dots" >}}` *(Types: `dots`, `decorated`, `section`, `thin`)*

- **Images (`img.html`)**:  
  `{{< img src="/image.png" alt="Alt text" caption="Caption" loading="lazy" />}}`  
  Supports `src-light` / `src-dark` for adaptive figures; images open in the
  shared lightbox. The shortcode must be self-closed with `/>}}`.

- **Details (`details.html`)**:  
  `{{< details summary="More details" >}}Hidden Markdown content{{< /details >}}`  
  *(Optional `open="true"` renders the block expanded; the print stylesheet
  opens closed blocks automatically when printing.)*

- **RSS Feeds Grid (`rss-feeds.html`)**:  
  `{{< rss-feeds >}}` — renders an interactive grid of RSS links for the home feed,
  documentation roots (combined by default via `params.rssCombineDocs`), top-level
  sections, and nested blog sections/series grouped under their parent section
  (`params.rssShowBlogSections`).

---
