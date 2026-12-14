# Kestrel demo content

This directory is a bilingual (English + Russian) demo site for the **Kestrel**
package manager, built with the Biforma Hugo theme. It is self-contained:
`hugo.toml` uses `themesDir = "../.."` to load the theme from the repository
root.

## Content map

- `content/en/` and `content/ru/` mirror each other through matching
  `translationKey` values;
- `/` — landing page from `data/landing_en.yaml` and `data/landing_ru.yaml`;
- `/packages/` and `/packages/plugins/` — listing pages from
  `data/listings_en.json` and `data/listings_ru.json`;
- `/docs/` — grouped documentation with code tabs, math, Mermaid, definitions,
  comparisons, citations, disassembly, details, print styles, and lightbox;
- `/blog/` — bento feed with standalone posts and a two-part `series: true`
  section;
- `/about/` — team profile, related subprojects, donation dialog
  (`data/donations.yaml`), and license modal (`data/licenses.yaml`).

Donation wallet addresses in `data/donations.yaml` are test placeholders; replace
them before accepting real transfers.

## Build and verify

From the repository root:

```bash
HUGO_ENV=production hugo --source exampleSite --gc --minify --panicOnWarning
npx pagefind --site exampleSite/public
```

Optional build-time KaTeX and Mermaid rendering is described in the repository
main README and `docs/`.
