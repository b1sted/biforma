---
title: "Nested Sections Without the Sprawl"
description: "How to add depth to a documentation tree without turning the sidebar into a file browser."
date: 2026-11-19
lastmod: 2026-11-19
tags: ["structure", "navigation", "hugo"]
categories: ["Guides"]
image: "/images/cover-blog-1.png"
difficulty: "Medium"
---

A documentation tree grows in one direction: deeper. Installation becomes
installation for Docker, then for Kubernetes, then for a specific cloud. Left
alone, the sidebar turns into a file browser with twenty open folders.

The goal is not to avoid depth. It is to make each level earn its place.

## A section needs more than one page

The simplest rule: a subsection should contain at least two pages that a reader
would want to read together. A folder with a single article is usually a page
with an unnecessary parent.

```text
guides/
├── getting-started/
│   ├── installation.md
│   └── configuration.md
└── advanced/
    ├── customization.md
    └── deployment.md
```

Both nested sections here contain two related articles. The sidebar can collapse
either one, and the parent page has something to introduce.

## Use groups before you add a level

If a section has six articles that fall into three themes, `group` may be
enough. Groups render as collapsible categories inside the existing section,
which keeps the navigation shallow while still separating the material.

```yaml
group: "Fundamentals"
group_description: "The minimum steps to get a working site"
```

Reserve a nested section for material that deserves its own landing page,
breadcrumb, and RSS entry. Use a group for a cluster inside one section.

## Keep titles short and parallel

Navigation labels are not article titles. A sidebar entry should be scannable:
*Installation*, *Configuration*, *Deployment*. Save the full sentence for the
page title and the description.

Parallel grammar helps too. If one entry is a noun (*Configuration*) and the
next is a task (*Deploy the site*), the list feels inconsistent even when the
content is good.

## Check the mobile drawer

The tree that looks fine on a wide screen can become a long scroll in the mobile
drawer. Open it at a narrow width and count the rows. If the answer is "too
many", collapse a group or move a page up a level.

Depth is a tool, not a score. Two clear levels beat four clever ones.
