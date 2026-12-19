# Page components

Landing pages and directory listings have dedicated references:
[Landing layout](landing-layout.md) and [Listing layout](listing-layout.md).
The sections below cover the remaining built-in page components.

## Section components

Section pages group articles by the `group` front matter value. Groups are
collapsible, have an expand/collapse-all control, and remember their state in
`localStorage`. When a section has more than one article, article pages also
show a collapsible navigation box for the current section.

Group metadata is resolved in this order:

1. `data/section_categories.yaml` in the site:
   ```yaml
   - key: "Getting Started"
     icon: "🚀"
     description: "Installation, configuration and first steps"
   ```
   The `key` is the stable group ID and must match the `group` value exactly.
   `description` may be a plain string or a language-keyed map (`en`/`ru`).
   The optional `group_title` front matter key supplies the displayed title
   for a group, so the ID can stay language-neutral while the label is
   translated per page:
   ```yaml
   - key: "getting-started"
     icon: "🚀"
     description:
       en: "Install the CLI and pin a toolchain."
       ru: "Установите CLI и закрепите тулчейн."
   ```
   ```yaml
   ---
   title: "Installation"
   group: "getting-started"
   group_title: "Начало работы"
   ---
   ```
   When `group_title` is absent the theme falls back to `group`.
2. `group_icon` / `group_description` params on the first page in the group.
3. Neutral defaults (`📁`, no description).

```yaml
---
title: "Installation"
group: "getting-started"
group_title: "Getting Started"
group_icon: "🚀"
group_description: "Installation, configuration and first steps"
---
```

The section filter bar and collapsible groups are rendered for every section
regardless of `themeMode`. The section navbox is **opt-in**: it is disabled by
default so article pages stay free of duplicated navigation.

Enable it for a single page:

```yaml
---
title: "Installation"
sectionNav: true
---
```

Or globally in the site configuration:

```yaml
params:
  sectionNav: true
```

A page-level `sectionNav: false` overrides a global `true`. The navbox still
requires the section to contain more than one regular page; otherwise there is
nothing to navigate to. The current page is listed in its group as plain text
(marked with `aria-current="page"`) rather than a link. On a site with multiple documentation root sections,
the navbox covers the current root (see
[Multiple documentation root sections](theme-modes.md#multiple-documentation-root-sections)).

Article pages keep one closing order: article content and sources, the
donation block (when enabled), previous/next navigation, article tags (when
present), and finally the opt-in section navbox. Keeping the donation
directly after the article makes the prompt visible without scrolling past
navigation; tags close the article itself, and the last closing block drops
its bottom margin so it does not add extra space before the footer.

---

## Blog series

When `themeMode = "blog"`, a section can be presented as a single card in the
home feed instead of showing every article from that section. This is useful for
multi-part guides and courses such as a "C Language" series.

Enable it with `series: true` in the section's `_index.md`:

```yaml
---
title: "C Language"
description: "A hands-on guide to the C programming language."
icon: "🅲"
series: true
---
```

The blog home then renders one card for the whole section. The card uses the
section title, description and optional icon, shows the number of articles and
links to the section page. Articles remain available on the section page and in
search. The card is placed in the feed according to the newest article in the
series. `page-nav` inside the series walks only its own articles, and series
parts are excluded from article navigation on the surrounding blog section.

---

## About page

The `/about/` page is rendered by `layouts/_default/about.html` when the page
uses `type: about` or `layout: about`. It supports both structured front matter
and regular Markdown body content (rendered below the bio):

```yaml
---
title: "About"
type: "about"
layout: "about"
searchHidden: true
profile:
  name: "Your Name"
  avatar: "👨‍💻"          # Emoji, or a path/URL to an image
  role: "Software Engineer"
social:
  - name: "GitHub"
    icon: "github"          # Must match an id in icons.svg (icon-github)
    url: "https://github.com/you"
    weight: 10              # Optional order; lower values come first
  - name: "Email"
    icon: "mail"
    url: "#"
    label: "you@example.com"
    data_email: "eW91QGV4YW1wbGUuY29t"  # Already base64-encoded
    weight: 20
bio:
  title: "About me"
  text: "Markdown is supported **here**."
tech_stack: ["Hugo", "Go", "JavaScript"]
projects:
  title: "Projects"
  filter:                    # Optional project filter toggle
    enabled: true            # Set false to hide the toggle
    field: "academic"        # Item flag to filter (default: academic)
    icon: "book"             # Icon id from icons.svg, or false to omit it
    badge: "Academic"        # Badge text on matching cards, or false to omit it
    show: "Show academic"    # Toggle text while matching projects are hidden
    hide: "Hide academic"    # Toggle text while matching projects are shown
    showTitle: "Show academic projects"
    hideTitle: "Hide academic projects"
  items:
    - name: "Project"
      icon: "🚀"
      description: "Short **description** with *emphasis* and a [link](https://example.org/)."
      tech: "Hugo • Go"
      academic: false
      links:
        - text: "GitHub"
          url: "https://github.com/you/project"
        - text: "Packages"
          icon: "packages"     # Any id from icons.svg: github, mail, packages, obtainium, external
          url: "https://packages.example.org"
tabs:
  title: "Open source contributions"
  description: "Repositories, issues, and pull requests."
  id: "contributions"        # Optional anchor for the whole tab section
  items:
    - id: "repositories"     # Optional deep-link id (#about-tab-repositories)
      title: "Repositories"
      icon: "github"
      description: "Repositories I maintain or contribute to."
      filter:                # Optional per-tab filter, same keys as projects.filter
        field: "research"
        badge: "Research"
        icon: "search"
        show: "Show research"
        hide: "Hide research"
      items:
        - name: "owner/repo"
          icon: "github"
          description: "What I built or maintain."
          meta: "TypeScript • 120 commits"
          badge: "Maintainer"
          badge_icon: "check"
          links:
            - text: "Repository"
              icon: "github"
              url: "https://github.com/owner/repo"
        - name: "owner/research-notes"
          icon: "file"
          description: "Benchmarks and design notes."
          meta: "Rust • Property testing"
          research: true
          links:
            - text: "Repository"
              icon: "github"
              url: "https://github.com/owner/research-notes"
    - id: "pull-requests"
      title: "Pull requests"
      icon: "list"
      sort: "status"        # completed -> open -> closed with reason, then alphabetically by name
      items:
        - name: "Add schema validation"
          icon: "file"
          state: "merged"    # merged, open or closed
          description: "Strict validation before writes, with fixtures."
          meta: "owner/repo #421 • +312 −48"
          badge: "Merged"
          badge_icon: "check"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/owner/repo/pull/421"
        - name: "Replace storage backend"
          icon: "file"
          state: "closed"
          reason: "Superseded by the content-addressed store"  # shown for closed, unmerged items
          description: "Alternative backend proposal."
          meta: "owner/repo #287 • +940 −120"
          badge: "Closed"
          badge_icon: "caution"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/owner/repo/pull/287"
---
Regular Markdown body content is rendered here.
```

Notes:

- `social[].icon` must match an id from `static/icons.svg`; unknown icons fall
  back to `link`. The theme ships `github`, `gitlab`, `codeberg`, `telegram`,
  `mastodon`, `x`, `youtube`, `bluesky`, `linkedin`, `discord`, `matrix`,
  `mail`, `packages`, `obtainium`, `heart`, `link`, and other ids; see
  [Icons and social links](icons-and-social.md).
- `projects.items[].links[].icon` optionally selects an icon from the same
  sprite. Without it, the theme falls back to `github` for "GitHub" links and
  `external` for everything else.
- `social`, `projects.items` and project `links` accept an optional numeric
  `weight`. Lower values come first; items without a weight keep their list
  order after the weighted ones.
- `social[].data_email` is expected to be base64-encoded already. In contrast,
  `params.email` used by the sidebar/footer is encoded automatically.
- `projects.items[].description` is rendered as Markdown, so emphasis, inline
  code, links and lists work there. The generated HTML is plain crawlable text
  for search engines.
- The `projects.filter` block controls the filter toggle and the badge on
  filtered cards. All keys are optional. By default it filters items with
  `academic: true` and uses the localized "Academic" labels; if no item matches,
  the toggle is not rendered. Set `filter: false` (or `filter.enabled: false`)
  to hide the toggle while keeping all projects visible.
- To filter another group, pick any custom boolean item flag and point
  `filter.field` at it. For example:
  ```yaml
  projects:
    filter:
      field: "featured"
      badge: "Featured"
      icon: "tag"
      show: "Show featured"
      hide: "Hide featured"
    items:
      - name: "Project"
        featured: true
  ```
- Matching projects are hidden until the toggle is checked; the toggle text
  switches between the configured `show` and `hide` labels.
- `tabs` adds a configurable tabbed showcase to the About page, for example
  Repositories, Issues, and Pull requests. The section accepts optional
  `title`, `description`, `id`, and an `items` list of tabs (or a bare list of
  tab maps). When `projects` is also defined, it becomes the first tab of the
  same showcase (its `title` is the tab label; optional `projects.tab_title`
  overrides it) instead of rendering a second stacked section. Without `tabs`,
  the projects section keeps its original header and layout unchanged. Tabs
  and their cards support `weight` ordering and reuse the project card fields:
  `name` (or `title`), `icon`, Markdown `description`, `tech` (or generic
  `meta`), and `links`. Each tab can also define an `id`, `title`, `icon`,
  `description`, and `items`; each card can add `badge` (or `status`) and
  `badge_icon` (or `badgeIcon`). On an organization or project About page use
  bare repository names (`kestrel`); reserve `owner/repo` for third-party
  contributions. Any tab may define its own `filter` block with the same keys
  as `projects.filter`; matching items start hidden behind the tab's toggle
  and show the configured badge. Set `sort: "status"` on a tab (typically
  Issues or Pull requests) with item `state: merged|open|closed` to group
  completed items first (merged, or closed without a reason), then open, then
  closed with a reason (not planned/duplicated), and finally unknown states,
  alphabetically by `name`/`title` inside each group. A `reason` on a closed
  item is rendered as its own note under the description. Tab panels keep accessible
  `role="tab"`/`role="tabpanel"` markup, keyboard navigation, deep links such
  as `#about-tab-repositories` (projects default to `#about-tab-projects`),
  and print as labeled sections. Tab icons and card icons use the same sprite
  ids as `social[].icon`; unknown ids fall back to `file` for tabs and
  `package` for cards.
- Page `icon` front matter is used in sidebar/cards where applicable; the blog
  bento cards do not render per-card icons.

---

## Project pages

Set `projectMeta: true` in front matter to render a metadata block above the
article content. All fields are optional:

```yaml
---
title: "CorporateDirectory"
projectMeta: true
screenshot: "/images/projects/corporate-directory.webp"
projectType: "REST API"
language: "Java 21"
year: 2026
linesOfCode: "~4k"
modules: 12
duration: "3 weeks"
status: "Active"
github: "https://github.com/example/project"
demo: "https://example.com"
documentation: "https://docs.example.com"
---
```

The screenshot opens in the theme lightbox. The block renders type, language,
year, lines of code, modules, duration, status and GitHub/Demo/Documentation
links.

For an in-article summary card, use the shortcode:

```markdown
{{< project-infobox
    title="CorporateDirectory"
    type="REST API"
    status="Active"
    year="2026"
    language="Java 21"
    framework="Spring Boot"
    database="PostgreSQL"
    lines="~4k"
    modules="12"
    tags="Java, Spring Boot, REST"
    github="https://github.com/example/project"
    demo="https://example.com"
>}}
```

Supported shortcode fields: `title`, `image`, `type`, `status`, `year`,
`language`, `framework`, `platform`, `architecture`, `lines`, `files`,
`modules`, `dependencies`, `database`, `api`, `performance`, `accuracy`,
`coverage`, `grade`, `team`, `duration`, `license`, `tags` (comma-separated),
`github`, `demo`, `documentation`.

Create a new project page with:

```bash
hugo new content projects/my-project.md --kind project
```

---

## Blog feed behaviour

The blog bento feed is shared by the blog home and the `/blog/` section root.
Its card variants are derived from the item count and position rather than a
minimum post count: with one or two items each card is full width; with three
the first is full and the rest are halves; with four the first and last are
full with two halves between; with five the first is full and the rest are
halves; six or more cycle through full / half / half with orphan-aware final
rows, including pagination pages. Series sections (`series: true`) occupy one
card in the feed, ordered by their newest article date, while their parts stay
on the series page and in search. Regular sections (`series: false` or omitted)
expand their articles into the feed as individual cards. Tags link to their
taxonomy pages; blog categories/sections are always real content sections with
normal URLs and breadcrumbs, never Hugo `categories` taxonomy terms. The blog
sidebar lists real blog sections/series (root sections from `params.blogSections`
or child sections of a single blog root) after `All posts`.

### Sidebar limit and section catalog

`params.blog.sidebarCategoriesLimit` caps how many sections appear in the blog
sidebar (default `4`; `0` shows all). When more sections exist, the sidebar
shows the first `N` by `weight`/`rank` (keeping the active section visible) and
adds a localized link to the full catalog page. Add a section page using the
`blog-sections` layout, for example `/blog/sections/_index.md`:

```yaml
---
title: "All sections"
layout: "blog-sections"
---
```

The catalog renders inside the blog shell and shows a card for every section
and series with its icon, title, description, article count, series marker and
latest update date.
