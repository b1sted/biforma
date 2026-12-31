# Landing layout (`layout: "landing"`)

Enable the built-in landing page on any regular page:

```yaml
---
title: "Landing Layout"
layout: "landing"
---
```

`layouts/_default/landing.html` delegates to
`layouts/partials/landing-main.html`. The same partial also renders the home page
when `params.themeMode = "landing"`. The `.landing` wrapper carries
`data-pagefind-body` so Pagefind indexes the landing copy without the shell.

## Where the content comes from

`layouts/partials/landing-data.html` resolves the configuration in this order:

1. **`landing` as a complete map in the page front matter.**
2. **Individual section keys in the front matter** — `hero`, `stats`,
   `showcase`, `highlights`, `channels`, `split`, `faq`, `cta`. These are merged
   into one map.
3. **A data file** named by `landing_data` (front matter),
   `params.landingData`, or the default `landing`. The theme first looks for
   `data/landing_<lang>.yaml` (for example `landing_ru`) and then falls back to
   the shared `data/landing.yaml`.
4. **`partials/landing-fallback.html`** owned by the site. The partial may
   return a map; rendered HTML is ignored.

A source with a non-empty result stops the chain. If nothing matches, the page
renders an empty landing shell plus any Markdown body.

### Language-keyed values

Every text value may be a plain value or a map keyed by language:

```yaml
hero:
  title:
    lead:
      en: "Ship a landing page"
      ru: "Соберите лендинг"
```

`layouts/partials/landing-text.html` resolves a map in this order:

1. an explicit `lang` argument (the templates pass the current site language);
2. `site.Language.Lang`;
3. `en`;
4. `hugo.Sites.Default.Language.Lang`;
5. the first non-empty value in the map.

This lets one data file serve several languages. The bilingual example site
ships separate `data/landing_en.yaml` and `data/landing_ru.yaml` files, so each
language gets its own complete copy; language-keyed maps remain available when
a single shared file is preferable.

## Sections

All sections are optional; an empty or missing section renders nothing.

Every section map accepts an optional `id` field. When it is set, the section
`<section>` gets that value as its `id`, so other pages can link to it directly
— for example `#projects` for `showcase` or `#repositories` for `channels`.
`stats` and `faq` support `id` only in their map form, because the slice form
has no place for extra fields. Anchor jumps are offset below the fixed header
by the `scroll-margin-top` rule in `landing.css`.

### `hero`

| Field | Notes |
|:------|:------|
| `eyebrow`, `eyebrow_dot` (`dot`) | Small label above the title and an optional dot. |
| `title` | A string, or a map with `lead` and `accent` for the two-tone heading. |
| `tagline` | Markdown, rendered through `markdownify`. |
| `badges` | String, or a map with `text` and `dot`. |
| `actions` / `cta` | A map keyed by `primary`, `secondary`, `link`, or a slice. |
| `note` | Markdown footnote below the actions. |
| `terminal` | Terminal mockup; takes precedence over `image`. |
| `image` | String, or a map with `src`, `alt`, `caption`, `lightbox`. |

Actions accept `label` (or `text`), `url`, `style`, `external`, and `arrow`.
Internal URLs are passed through `relLangURL`; `#`, `http(s)://`, `mailto:`,
`tel:`, and `//` URLs are left untouched.

Terminal fields: `host`, `directory`, `title`, `caption`, `aria_label`,
`sessions[].command`, `sessions[].output`, and `cursor`.

The hero image is loaded eagerly with `fetchpriority="high"`. Its dimensions are
read from the page resource or `static/` file so the browser can reserve space.
When `lightbox` is not `false`, the image opens in the shared image viewer.

### `stats`

Either a slice of `{ value, label }` items or a map with `label` and `items`.
The number of columns follows the item count.

### `showcase`

`kicker`, `title`, `description`, and `items[]`. Each item supports:

- `id`, `name`, `icon`, `version`, `tagline`;
- `description` (`desc` is an alias);
- `screenshot` as a string or `{ src, alt, caption }`;
- `screenshot_lightbox` (default `true`);
- `features`, `chips`;
- `links[]` with `label`/`text`, `url`, `external`;
- `accent` for a per-card CSS variable.

Screenshots are lazy-loaded, measured, and clickable.

### `highlights`

`kicker`, `title`, `description`, and `items[]` with `icon`, `title`, and
Markdown `text`.

### `channels`

`kicker`, `title`, `description`, plus:

- `endpoints[]` with `path`, `title`, `meta`, optional `url`/`external`;
- `endpoints_note` and `endpoints_link` (`label`, `url`, `external`);
- `items[]` install cards: `tag`, `title`, `subtitle`, `note`, `links`, and
  either `steps[]` (`label`, `code`, `lang`, `title`, `highlight`) or a single
  `code` with `lang`, `code_title`, `highlight`;
- `callout` with `icon` and Markdown `text`.

Code is rendered by `partials/code-block.html`, so it receives Chroma
highlighting and the copy button.

### `split`

`kicker`, `title`, `description`, `note`, `link` (`label`, `url`, `icon`,
`external`), and `blocks[]` with `code`, `lang`, `title`. The copy and code
columns sit side by side on desktop and stack on small screens.

### `faq`

A map with `kicker`, `title`, and `items[]` (`q`/`question`, `a`/`answer`), or a
plain slice of items. Answers are rendered as Markdown inside a native
`<details>` element.

### `cta`

`title`, Markdown `text`, and `actions` in the same format as the hero.

### Markdown body

After the configured sections, `landing-main.html` renders the page `.Content`
through `render-content.html` when the body is not empty.

## Automatic assets and shell

`page-features.html` inspects the resolved landing configuration:

- a hero `terminal` enables the JetBrains Mono font preload;
- a hero image (with lightbox) or any showcase screenshot enables the
  lightbox bundle.

Landing pages link the dedicated `landing.css` in addition to the shared
`main.css` bundle (which contains the code/highlight styles and the light UI
`app.bundle.js`). See [Assets, analytics, sitemap](assets-analytics-sitemap.md).

Landing pages default to a **drawer-only** sidebar unless the page sets
`sidebar` explicitly. See [Shell options](shell-options.md).

The page keeps the regular header, search modal, license modal, footer, theme
toggle, and language switcher.
