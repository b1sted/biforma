# Shell options: sidebar and drawer

`layouts/partials/page-features.html` is the single source of truth for the
shell. It returns `showSidebar`, `drawerOnly`, and `hasDrawer`, and
`baseof.html` turns them into classes and partial calls.

## Site configuration

```toml
[params]
  # Mobile-only drawer on every page (same effect as params.sidebar.drawerOnly).
  # sidebarDrawerOnly = true

  # Hide the desktop/sidebar column on the home page only.
  # hideOnHome = true

  [params.sidebar]
    generalTitle = "Start Here"
    hideGeneralTitle = false

    # Both are optional:
    # show = false        # remove the sidebar completely
    # hideOnHome = true   # drawer-only on the home page
    # drawerOnly = true   # drawer-only everywhere
```

Recognised keys:

| Key | Effect |
|:----|:-------|
| `params.sidebar.show = false` | Hide the sidebar. |
| `params.sidebar.hideOnHome = true` | Drawer-only on the home page. |
| `params.sidebar.drawerOnly = true` | Drawer-only on every page. |
| `params.sidebarDrawerOnly = true` | Top-level alias for `drawerOnly`. |
| `params.sidebar.generalTitle` | Title of the root notes group. |
| `params.sidebar.hideGeneralTitle = true` | Hide that title. |

## Page front matter

```yaml
---
# Remove both the sidebar and the menu toggle on this page.
sidebar: false
---
```

```yaml
---
# Keep the sidebar in the DOM but show it only as a mobile drawer.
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

- `sidebarDrawerOnly` in front matter;
- `params.sidebarDrawerOnly`;
- `params.sidebar.drawerOnly`;
- `params.sidebar.hideOnHome` on the home page;
- the page kind is `404`;
- the page kind is `landing` or `listing` and `sidebar` is not set in front
  matter.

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

`layouts/404.html` is always classified as kind `404`. `page-features.html`
requests a drawer for it, so the 404 page keeps the mobile navigation when the
site has a header menu or legacy links, but does not reserve a desktop sidebar
column. If there is no drawer content, the 404 page renders without a sidebar
and without a toggle.
