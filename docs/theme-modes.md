# Theme modes and mixed layouts

## `themeMode` values

`params.themeMode` selects the default experience for the site:

| Value | Result |
|:------|:-------|
| `"docs"` (default) | Tree sidebar, docs home with section cards and recent updates, grouped article lists. |
| `"blog"` | Bento post feed on the home page and a profile/category sidebar. |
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

- a term whose pages are all blog posts uses the blog shell (profile/category
  sidebar and blog stream list);
- a term whose pages are all docs uses the docs shell;
- mixed terms and empty taxonomies get no forced sidebar, and
  `params.taxonomySidebar = false` opts every taxonomy page out of sidebars.

A standalone root-level About page defaults to `sidebar: false` so it stays a
clean, centered layout even when reached from `/blog/` on a hybrid site. Put it
inside a section or set `sidebar: true` in its front matter to keep the section
sidebar.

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

## Header menu and mobile drawer

The theme renders `site.Menus.header` in the top bar on desktop. At
`max-width: 1024px` header links are hidden and the same entries are rendered in
the mobile drawer, so no separate mobile menu is required.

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
- Duplicate URLs are skipped: the legacy `params.mainSite`, About link
  (`params.showAbout`, `params.showHeaderAbout`), and donate link are not added
  when the header menu already points at the same destination.

`params.mainSite`, `params.showAbout`, and `params.donate` still work for sites
that do not define `menus.header`.

`layouts/partials/has-mobile-drawer.html` decides whether there is drawer
content at all. It returns true when `menus.header` is non-empty or a legacy link
is available. `page-context.html` uses that result to keep the `menu-toggle`
button and the drawer in sync; a one-page site with no navigation can therefore
drop both.

The bilingual example defines navigation per language under
`languages.en.menus.header` and `languages.ru.menus.header`. `menus.main` is not
used by the built-in templates and is omitted from `exampleSite/hugo.toml`.
