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
`themeMode = "blog"` for pages such as `/rss/`, `/about/`, or taxonomy pages:
they follow the site mode unless their own section or front matter says
otherwise.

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
# content/guides/_index.md
---
title: "Guides"
themeMode: "docs"
---
```

The blog section and its articles now use the blog presentation while the guides
keep the documentation sidebar. The home page still follows
`params.themeMode`. A page-level `themeMode` wins over both the section and the
site value.

The example site uses exactly this configuration. Because the docs home filters
sections through `page-context.html`, `/blog/` is not listed as a documentation
section card, but it remains reachable from the header menu (`Guides`, `Blog`,
`Files`, `About`) and the drawer.

## Header menu and mobile drawer

The theme renders `site.Menus.header` in the top bar on desktop. At
`max-width: 1024px` header links are hidden and the same entries are rendered in
the mobile drawer, so no separate mobile menu is required.

```toml
[menus]
  [[menus.header]]
    name = "Guides"
    pageRef = "/guides"
    weight = 10
    [menus.header.params]
      icon = "file"          # sprite id from icons.svg

  [[menus.header]]
    name = "Blog"
    pageRef = "/blog"
    weight = 20
    [menus.header.params]
      icon = "📝"            # emoji fallback

  [[menus.header]]
    name = "Landing"
    pageRef = "/landing"
    weight = 30
    [menus.header.params]
      iconName = "eye"       # alias for a sprite id
```

- Entries are sorted by `weight`.
- `icon` may be a sprite id (`file`, `list`, `eye`) or an emoji/text value.
- `iconName` is an alias for sites that keep the sprite id separately.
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

The demo defines its navigation only in `menus.header`. `menus.main` is not
used by the built-in templates and is omitted from `exampleSite/hugo.toml`.
