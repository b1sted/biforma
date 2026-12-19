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
- `/guides/` — second documentation root showing collapsible multi-root docs
  navigation, with the publishing/search/AI-outputs guide;
- `/blog/` — bento feed with standalone posts and a two-part `series: true`
  section;
- `/rss/` — RSS overview with the `rss-feeds` directory (combined docs feed and
  blog series feed), subscription steps, and language-specific feed URLs;
- `/about/` — team profile, related subprojects, donation dialog
  (`data/donations.yaml`), and license modal (`data/licenses.yaml`).

Donation wallet addresses in `data/donations.yaml` are test placeholders; replace
them before accepting real transfers.

## Build and verify

From the repository root:

```bash
HUGO_ENV=production hugo --source exampleSite --gc --minify --panicOnWarning
npm --prefix scripts install
node scripts/render-math.js exampleSite/public
node scripts/render-mermaid.js exampleSite/public
npx pagefind --site exampleSite/public
```

The render scripts need `jsdom`/`puppeteer-core` and a local Chromium/Chrome
binary. CI runs them before Pagefind, the UI audit, and Lighthouse; details are
in the repository main README and `docs/`.
