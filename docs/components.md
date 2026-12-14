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
nothing to navigate to.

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
series.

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
---
Regular Markdown body content is rendered here.
```

Notes:

- `social[].icon` must match an id from `static/icons.svg`; unknown icons render
  empty. The theme ships `packages` (package repositories) and `obtainium`
  (gem) icons alongside `github`, `telegram`, `mail`, `link` and others.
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
- Academic projects are visible without JavaScript. The toggle hides them on
  initialization when it is unchecked.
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
on the series page and in search. Tags and categories in cards, term pages,
and article footers link to their taxonomy pages. The blog sidebar lists the
site's `categories` taxonomy terms used by blog pages, falling back to
section-based categories only when no blog post sets `categories`.
