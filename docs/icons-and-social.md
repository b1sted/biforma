# Icons and social links

Biforma renders monochrome interface icons from a single SVG sprite,
`static/icons.svg`. Social and contact links are driven by `params.social` and
can be reordered, renamed, or extended without editing templates.

## Icon sprite

Every symbol in `static/icons.svg` has an id of the form `icon-<name>` and is
referenced with:

```html
<svg width="18" height="18" aria-hidden="true">
    <use href="/icons.svg#icon-github"></use>
</svg>
```

Templates resolve icon ids through `layouts/partials/icon-exists.html`; unknown
ids fall back to `link` (or to the `fallback` argument of `ui-icon.html`).

Built-in social and contact ids:

| Id | Used for |
|:---|:---------|
| `github` | GitHub profiles and repositories |
| `gitlab` | GitLab profiles and projects |
| `codeberg` | Codeberg profiles and repositories |
| `telegram` | Telegram |
| `mastodon` | Mastodon profiles (adds `rel="me"` for verification) |
| `x` | X / Twitter |
| `youtube` | YouTube channels |
| `bluesky` | Bluesky |
| `linkedin` | LinkedIn |
| `discord` | Discord |
| `matrix` | Matrix |
| `mail` | Email (`email` key maps to this icon) |
| `packages` | Package repositories |
| `obtainium` | Obtainium |
| `heart` | Donations (`donate` key maps to this icon) |
| `link` | Generic link fallback |
| `external` | External link buttons |
| `globe` | Language / website |
| `rss` | RSS feeds |

Other built-in ids cover navigation and content UI (`menu`, `search`, `home`,
`user`, `sun`, `moon`, `file`, `folder`, `tag`, `clock`, `book`, `list`,
`arrow-up`, `arrow-left`, `copy`, `check`, `note`, `tip`, `important`,
`warning`, `caution`, `wallet`, `credit-card`, `markdown`, `edit`, `llms`,
`rocket`, `layers`, `code`, `terminal`, `cpu`, `network`, `keyboard`,
`database`, `test`, `api`, `workflow`, `gamepad`, `activity`, `shield`,
`shield-check`, `shield-alert`, `bug`, `chevron-right`, `chevron-left`,
`chevron-up`, `chevron-down`, `plus`, `minus`). The shield ids and `bug` are
intended for About vulnerability tabs and security advisories; the chevrons
and plus/minus glyphs drive disclosures, section groups and nav toggles.

### Using icons in menus and content

- Header menu entries accept `icon` or `iconName` with a sprite id such as
  `"file"`, `"book"`, or `"icon-book"`.
- Section and front-matter icons can use a sprite id or an emoji mapped by
  `ui-icon.html` (for example `📚` → `book`, `📦` → `package`).
- The `about` layout accepts any sprite id in `social[].icon`; `email` is
  treated as an alias for `mail`, and an unknown id falls back to `link`.

## Social links in the sidebar and footer

Configure links under `[params.social]`. Known keys get built-in icons, labels
and translations; any additional lowercase key is treated as a custom network:

```toml
[params]
  # Order applies to the blog sidebar and footer. Any configured key is
  # accepted; unlisted built-in keys keep their default relative order and
  # custom keys are appended alphabetically.
  socialOrder = ["github", "mastodon", "youtube", "email", "donate", "packages", "obtainium"]

  [params.social]
    github = "https://github.com/you"
    mastodon = "https://mastodon.example/@you"
    youtube = "https://www.youtube.com/@you"
    email = "you@example.com"
    packages = "https://packages.example.org"
    # obtainium = "https://obtainium.example.org"
```

How keys resolve:

- **Icon**: `icon-<key>`, for example `mastodon` → `icon-mastodon`. If that
  symbol is missing from `icons.svg`, the theme uses `icon-link`.
- **Label**: the i18n string `aria_<key>` when available (built-in labels are
  translated in `i18n/en.toml` and `i18n/ru.toml`); otherwise the key is
  humanized.
- **Email**: `email` renders `icon-mail`, encodes the address in `data-email`,
  and never opens in a new tab.
- **Donate**: the `donate` entry appears when donations are enabled. It uses
  `icon-heart`, opens the donation dialog or `externalLinks.donateUrl`, and
  follows `socialOrder`.
- **Custom keys**: a key such as `mastodon`, `youtube`, `bluesky`, or your own
  `mypage` works without template changes as long as the URL is set and an
  `icon-mypage` symbol exists (otherwise it falls back to `icon-link`).
- **Accessibility / SEO**: external social profile links include
  `rel="me noopener noreferrer"`; all HTTP(S) values from `params.social`
  (except email) are emitted in the home page's JSON-LD `sameAs`.

Legacy top-level aliases `params.github`, `params.telegram`, `params.email`,
`params.packages`, and `params.obtainium` remain supported. Package and
Obtainium URLs also fall back to `externalLinks.packagesUrl` and
`externalLinks.obtainiumUrl`.

## About page social list

The `about` layout uses its own front-matter list instead of `params.social`:

```yaml
social:
  - name: "Mastodon"
    icon: "mastodon"
    url: "https://mastodon.example/@you"
    weight: 10
  - name: "Email"
    icon: "mail"
    url: "#"
    label: "you@example.com"
    data_email: "eW91QGV4YW1wbGUuY29t" # base64-encoded
    weight: 20
```

`icon` must match an id in `static/icons.svg` (`github`, `mastodon`, `mail`,
`packages`, and so on). Unknown ids render `link`.

## Adding or overriding icons

1. Create `static/icons.svg` in your site to replace the theme sprite, or add
   a symbol with a new id to a copy of the theme's `static/icons.svg`.
2. Keep the `icon-<name>` id convention, use `viewBox="0 0 24 24"`, and draw
   with `currentColor` so light and dark themes work:

```xml
<symbol id="icon-mypage" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
</symbol>
```

The site's `static/icons.svg` takes precedence over the theme file. The
sprite is read with `theme-asset-read.html`, which checks the site first.

PWA/favicon files (`static/icons/icon-192.png`, `static/icons/icon-512.png`,
`apple-touch-icon.png`, `favicon.svg`, `favicon.ico`) are separate from the SVG
symbol sprite; put replacements in your site's `static/` directory.
