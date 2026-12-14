# Biforma starter

A small, clean starting point for a new Biforma site. It contains only the
files a new project needs:

- `hugo.toml` — minimal configuration with header navigation and docs/blog
  sections;
- `content/_index.md` — docs home page;
- `content/docs/` — one nested documentation section and sample page;
- `content/blog/` — one blog section and `hello.md` sample post.

It deliberately does **not** ship `data/landing.yaml`, `data/donations.yaml`,
`data/licenses.yaml`, or `data/listings.json`; those features stay off until
you opt in.

## Use it

From the theme repository:

```bash
hugo server --source starter
hugo --source starter --gc --minify --panicOnWarning
```

To use it as your own site, copy this directory, then install the theme into
`themes/biforma` and remove the `themesDir` line from `hugo.toml`:

```bash
git submodule add https://github.com/b1sted/biforma.git themes/biforma
npx pagefind --site public
```

See the repository [README](../README.md) and [docs](../docs/README.md) for
configuration and optional build-time rendering.
