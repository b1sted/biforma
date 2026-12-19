# Theme modes and mixed layouts

## `themeMode` values

`params.themeMode` selects the default experience for the site:

| Value | Result |
|:------|:-------|
| `"docs"` (default) | Tree sidebar, docs home with section cards and recent updates, grouped article lists. |
| `"blog"` | Bento post feed on the home page and a profile/sections sidebar. |
| `"landing"` | The home page renders the configurable landing layout from `landing-main.html`. |

Values are lowercased before comparison. For pages and sections the resolved
mode is one of `docs` or `blog`; `landing` is selected by the home page or by
`layout: "landing"` (see [Landing layout](landing-layout.md)).

```toml
[params]
  themeMode = "docs"
```

## Resolution order

`layouts/partials/page-context.html` (cached by path + language) resolves the mode, kind, and shell state for every page and section:

1. the page's own `.Params.themeMode`;
2. the nearest parent section (`CurrentSection`) when it is not the home page;
3. the remaining ancestors, skipping the home page;
4. backward compatibility with `params.blogSections` (non-home pages only):
   a page whose `.Section` is listed becomes `blog`; pages outside the list are
   not forced to `docs` and continue to step 5;
5. `params.themeMode`, normalized to `docs` or `blog` and defaulting to `docs`.

The home page follows the site mode, except that `blogSections` does not change
it in step 4. Likewise, `blogSections` no longer overrides a site-wide
`themeMode = "blog"` for pages such as `/packages/` or `/about/`: they follow
the site mode unless their own section or front matter says otherwise.

### Taxonomy terms and About on hybrid sites

Taxonomy and term pages resolve their context from the pages they group instead
of blindly falling back to the docs mode:

- a term whose pages are all blog posts uses the blog shell (profile/sections
  sidebar and blog feed);
- a term whose pages are all docs uses the docs shell;
- mixed terms and empty taxonomies get no forced sidebar, and
  `params.taxonomySidebar = false` opts every taxonomy page out of sidebars.

On mixed sites, a standalone root-level About page keeps a clean, centered
layout without a desktop sidebar, but keeps a drawer-only mobile navigation so
the header menu remains reachable at ≤1024px. The RSS feeds overview page uses
the same drawer-only shell on mixed sites. On single-mode sites both pages keep
the full desktop sidebar, since the header does not render `menus.header` there.
Put About inside a section or set `sidebar: true` in its front matter to keep
the section sidebar on mixed sites; an explicit `sidebar: false` removes both
the sidebar and the mobile drawer toggle.

## A mixed site in one content tree

Set the mode on a section `_index.md` to override the site default:

```yaml
# content/blog/_index.md
---
title: "Blog"
themeMode: "blog"
---
```

```yaml
# content/en/docs/_index.md
---
title: "Documentation"
themeMode: "docs"
---
```

The blog section and its articles now use the blog presentation while the docs
keep the documentation sidebar. The home page still follows
`params.themeMode`. A page-level `themeMode` wins over both the section and the
site value.

The bilingual example site uses exactly this configuration in `content/en/` and
`content/ru/` (with `contentDir` per language and matching `translationKey`
values). Because the docs home filters sections through `page-context.html`,
`/blog/` and `/packages/` are not listed as documentation section cards, but
they remain reachable from the header menu (`Docs`, `Packages`, `Blog`,
`About`; localized in Russian) and the drawer.


## Multiple documentation root sections

Documentation can span several top-level sections, for example `/docs/` and
`/guides/`. Give each root its own `_index.md` with `themeMode: "docs"`:

```yaml
# content/en/guides/_index.md
---
title: "Guides"
description: "Publishing and operations guides."
icon: "🛠️"
weight: 20
themeMode: "docs"
---
```

`layouts/partials/docs-sections.html` resolves these roots for the current
language. By default it auto-discovers every top-level section whose resolved
mode is `docs`, sorted by `weight`. Set `params.docsSections` to select a subset
and/or fix their order:

```toml
[params]
  docsSections = ["docs", "guides"]
```

What changes when there are two or more docs roots:

- **Sidebar**: each root renders as a flat, clickable heading linking to its
  index page (`/docs/`, `/guides/`), followed by its pages and nested groups in
  the same compact tree used by the single-root docs sidebar. Roots are
  separated by vertical spacing only, with no card frames or divider rules.
- **Docs home**: section cards follow the resolved roots (configured order or
  `weight`), and recent updates only include pages from those roots.
- **Article navigation**: `page-nav` walks pages inside the current docs root
  (including nested subsections) without crossing into another root.
  `section-navbox` uses the same docs root when a page opts in with
  `sectionNav: true`.
- **Links and breadcrumbs**: every root has normal section URLs, translations
  by `translationKey`, and appears in menus/breadcrumbs like any other section.
- **Header navigation**: a header menu entry that points at one documentation
  root is active on pages of the other documentation roots too, so a single
  "Docs" link covers `/docs/` and `/guides/`. A root with its own dedicated
  header menu entry stays scoped to that entry instead.
- **RSS**: by default all roots share the primary root's feed (the first root
  from `docsSections` or weight order, for example `/docs/index.xml`), and the
  `/rss/` directory shows one card for the whole documentation set. Each root's
  own `<root>/index.xml` is still generated and remains available for readers
  that want only that root. Set `params.rssCombineDocs = false` to list each
  root's feed separately in the RSS directory.

The bilingual example site uses `/docs/` and `/guides/` with matching EN/RU
`translationKey` values and `docsSections = ["docs", "guides"]`.

## Header menu and mobile drawer

Where navigation lives in the top bar depends on whether the site mixes content
modes (`layouts/partials/site-modes.html` resolves every page through
`page-context.html`):

- **Mixed docs + blog sites** (section/page `themeMode` overrides, mixed
  content trees, or legacy `blogSections`/`docsSections`) render
  `site.Menus.header` in the desktop top bar.
- **Single-`themeMode` sites** (docs only or blog only; `landing` and `listing`
  pages alone do not make a site mixed) keep the original theme header without
  top-bar navigation. Navigation stays in the sidebar and mobile drawer, while
  the top bar renders only the configurable actions: `params.mainSite` outside
  blog mode, the About link (`params.showAbout`, `params.showHeaderAbout`), the
  donate button (donations data or legacy `params.donate`), search, the
  language switcher, and the theme toggle.

At `max-width: 1024px` header menu links are hidden and the same
`site.Menus.header` entries are rendered in the mobile drawer on every site, so
no separate mobile menu is required.

```toml
[menus]
  [[menus.header]]
    name = "Docs"
    pageRef = "/docs"
    weight = 10
    [menus.header.params]
      icon = "file"          # sprite id from icons.svg

  [[menus.header]]
    name = "Packages"
    pageRef = "/packages"
    weight = 20
    [menus.header.params]
      icon = "list"

  [[menus.header]]
    name = "Blog"
    pageRef = "/blog"
    weight = 30
    [menus.header.params]
      icon = "file"          # monochrome sprite id for the drawer

  [[menus.header]]
    name = "About"
    pageRef = "/about"
    weight = 40
    [menus.header.params]
      iconName = "user"      # alias for a sprite id
```

- Entries are sorted by `weight`.
- Desktop header links render as clean text; the drawer uses monochrome
  `icon`/`iconName` sprite ids from `icons.svg` (`file`, `list`, `user`).
- The active section gets an accent highlight and `aria-current="page"` on
  desktop and in the drawer.
- `pageRef`, `url`, and Hugo's regular menu fields are supported.
- On mixed sites, duplicate URLs are skipped: the legacy `params.mainSite`,
  About link (`params.showAbout`, `params.showHeaderAbout`), and donate link are
  not added to the top bar when the desktop header menu already points at the
  same destination. On single-mode sites the header menu is not rendered in the
  top bar, so those configurable actions stay independent of `menus.header`.

`params.mainSite`, `params.showAbout`, `params.showHeaderAbout`, and donations
(`data/donations.yaml` or legacy `params.donate`) configure the desktop header
actions on single-mode sites and still work on mixed sites that do not define
`menus.header`.

`layouts/partials/has-mobile-drawer.html` decides whether there is drawer
content at all. It returns true when `menus.header` is non-empty or a legacy link
is available. `page-context.html` uses that result to keep the `menu-toggle`
button and the drawer in sync; a one-page site with no navigation can therefore
drop both.

The bilingual example defines navigation per language under
`languages.en.menus.header` and `languages.ru.menus.header`. `menus.main` is not
used by the built-in templates and is omitted from `exampleSite/hugo.toml`.
