# Shell options: sidebar and drawer

`layouts/partials/page-context.html` is the single source of truth for the
shell. It returns `mode`, `themeMode`, `showSidebar`, `drawerOnly`, and
`hasDrawer`; `page-features.html` adds per-page feature flags and
`baseof.html` turns them into classes and partial calls.

## Site configuration

```toml
[params]
  [params.sidebar]
    generalTitle = "Start Here"
    hideGeneralTitle = false

    # Canonical shell switch: mobile-only drawer everywhere.
    # drawerOnly = true

    # Legacy aliases (supported with a deprecation warning):
    # sidebarDrawerOnly = true
    # show = false
    # hideOnHome = true
```

Recognised keys:

| Key | Effect |
|:----|:-------|
| `params.sidebar.drawerOnly = true` | Canonical: drawer-only on every page. |
| `params.sidebar.generalTitle` | Title of the root notes group. |
| `params.sidebar.hideGeneralTitle = true` | Hide that title. |
| `params.sidebarDrawerOnly = true` | Deprecated alias for `drawerOnly` (warns). |
| `params.sidebar.show = false` | Deprecated way to hide the sidebar (warns). |
| `params.sidebar.hideOnHome = true` | Deprecated drawer-only home option (warns). |

## Page front matter

```yaml
---
# Remove both the sidebar and the menu toggle on this page.
sidebar: false
---
```

```yaml
---
# Legacy alias (warns); prefer params.sidebar.drawerOnly globally.
sidebarDrawerOnly: true
---
```

```yaml
---
# Force the full sidebar even when a site default would hide it.
sidebar: true
---
```

An explicit front-matter `sidebar` value outranks every configuration default:

- `sidebar: false` sets `showSidebar = false` and cancels a drawer request.
- `sidebar: true` keeps the sidebar and cancels a drawer request.

Otherwise, a drawer is requested when any of these is true:

- `params.sidebar.drawerOnly`;
- legacy `sidebarDrawerOnly` (front matter or params) and
  `params.sidebar.hideOnHome`, which still work with a deprecation warning;
- the page kind is `404`;
- the page kind is `landing` or `listing` and `sidebar` is not set in front
  matter;
- on mixed-mode sites, a standalone root-level About page or the RSS feeds
  overview page when `sidebar` is not set in front matter. Single-mode sites
  keep the full desktop sidebar on those pages because their header has no
  top-bar menu, so the sidebar remains the primary navigation.

If a drawer is requested but `has-mobile-drawer.html` finds no navigation, the
theme hides the sidebar entirely instead of rendering an empty drawer or an
unusable menu toggle.

## Classes and behaviour

| Condition | Markup |
|:----------|:-------|
| `showSidebar = false` | `<body class="no-sidebar">`, no `#sidebar`, no `.menu-toggle`, no overlay. |
| `drawerOnly = true` | `.docs-container.sidebar-drawer-only` and `<aside class="sidebar sidebar--drawer-only">`. |
| Normal sidebar | `#sidebar` plus the overlay and the toggle. |

The same button toggles the drawer on mobile and the sidebar on desktop, so the
JavaScript does not need a second mode switch.

## The 404 page

`layouts/404.html` is always classified as mode `404`. `page-context.html`
requests a drawer for it, so the 404 page keeps the mobile navigation when the
site has a header menu or legacy links, but does not reserve a desktop sidebar
column. If there is no drawer content, the 404 page renders without a sidebar
and without a toggle.
