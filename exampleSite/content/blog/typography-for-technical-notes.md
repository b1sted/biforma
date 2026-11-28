---
title: "Typography for Technical Notes"
description: "Small type choices that make code-heavy articles easier to scan and easier to trust."
date: 2026-11-14
lastmod: 2026-11-14
tags: ["typography", "design", "writing"]
categories: ["Design"]
image: "/images/cover-blog-2.png"
difficulty: "Easy"
---

Technical writing carries more than prose. It has identifiers, file paths,
commands, numbers, and code. Typography is the set of decisions that keeps those
pieces distinguishable without making the page look like a terminal.

## Give each voice a job

A useful split for documentation:

| Style | Use it for | Avoid |
|:------|:-----------|:------|
| Regular text | Explanations | Identifiers that should be copied |
| Inline code | Commands, paths, API names | Ordinary emphasis |
| Bold | Interface labels, key terms | Whole sentences |
| Italics | New terms, titles | Code or file names |

The rule is consistency, not decoration. If `hugo server` is always inline code,
readers learn to recognize it as something they can type.

## Measure the line length

A comfortable line is roughly 60–75 characters. Long lines make the eye lose its
place when it returns to the left margin; short lines break the rhythm of a
sentence.

The theme limits the article width and lets code blocks scroll instead of
forcing the whole page wider. On a large monitor, the result is a readable
column with room for wide examples.

## Use space before rules

Whitespace does most of the work. A heading with a little space above it and a
little less below it reads as a section boundary. A code block with generous
padding is easier to copy than one pressed against the text.

Horizontal rules are the last resort. If two sections need a line between them,
the headings are probably too weak.

## Let numbers stay numbers

Dates, versions, and measurements are easier to compare when they use the same
format. Write `2026-11-14` rather than “November 14th, 2026” in a table, and keep
units consistent within a section.

None of this is exotic. It is the difference between a page that looks
professionally maintained and one that looks assembled.
