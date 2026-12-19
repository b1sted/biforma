#!/usr/bin/env node
/*
 * Biforma UI audit: serves exampleSite/public, drives system Chromium through
 * puppeteer-core, and verifies layout, component consistency, contrast and
 * interactive states across desktop/tablet/mobile, dark/light and EN/RU routes.
 *
 * Usage:
 *   node scripts/ui-audit.mjs
 *   npm --prefix scripts run audit:ui
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const siteRoot = path.resolve(process.env.UI_AUDIT_SITE || path.join(repoRoot, 'exampleSite/public'));

const ROUTES = [
  '/',
  '/docs/',
  '/docs/architecture/resolver/',
  '/docs/architecture/binary-inspection/',
  '/docs/getting-started/install/',
  '/guides/',
  '/guides/publishing-and-ai/',
  '/packages/',
  '/blog/',
  '/blog/kestrel-2-4-released/',
  '/blog/migrating-a-monorepo/',
  '/blog/migrating-a-monorepo/01-audit-and-pin/',
  '/blog/sections/',
  '/rss/',
  '/about/',
  '/404.html',
  '/ru/',
  '/ru/docs/',
  '/ru/docs/architecture/resolver/',
  '/ru/docs/architecture/binary-inspection/',
  '/ru/docs/getting-started/install/',
  '/ru/guides/',
  '/ru/guides/publishing-and-ai/',
  '/ru/packages/',
  '/ru/blog/',
  '/ru/blog/migrating-a-monorepo/',
  '/ru/blog/sections/',
  '/ru/rss/',
  '/ru/about/',
];

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

const THEMES = ['dark', 'light'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

function findChromium() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/snap/bin/chromium',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Chromium not found. Set CHROME_PATH to a Chromium/Chrome executable.');
}

if (!fs.existsSync(path.join(siteRoot, 'index.html'))) {
  console.error(`Built site not found at ${siteRoot}.`);
  console.error('Run: HUGO_ENV=production hugo --source exampleSite --gc --minify --panicOnWarning');
  process.exit(1);
}

function startServer(root) {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(root, '.' + rel);
      if (!file.startsWith(root + path.sep) && file !== root) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
        const custom404 = path.join(root, '404.html');
        res.end(fs.existsSync(custom404) ? fs.readFileSync(custom404) : 'Not found');
        return;
      }
      res.writeHead(200, {
        'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      fs.createReadStream(file).pipe(res);
    } catch (error) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(String(error));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseURL: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function openPage(browser, viewport, theme) {
  const page = await browser.newPage();
  await page.setViewport({ width: viewport.width, height: viewport.height, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((selectedTheme) => {
    try {
      localStorage.setItem('theme', selectedTheme);
    } catch {}
  }, theme);
  page.setDefaultNavigationTimeout(20000);
  return page;
}

async function load(page, baseURL, route, settle = 0) {
  const response = await page.goto(baseURL + route, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  if (settle) await new Promise((resolve) => setTimeout(resolve, settle));
  return response;
}

async function ensureImagesLoaded(page) {
  await page.evaluate(async () => {
    const images = [...document.images];
    await Promise.all(images.map((img) => {
      if (img.complete) return Promise.resolve();
      img.loading = 'eager';
      return new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
        setTimeout(finish, 2000);
      });
    }));
  });
}

/* Runs inside the browser for every route × viewport × theme. */
function collectPageChecks() {
  const issues = [];
  const metrics = {
    searchOffset: null,
    cardTitlesUnderlined: 0,
    footerLinksOverlap: 0,
  };

  const visible = (el) => {
    if (!el) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const rectOf = (el) => {
    const rect = el.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
  };

  const parseColor = (value) => {
    const text = String(value);
    const rgb = text.match(/rgba?\(([^)]+)\)/);
    if (rgb) {
      const parts = rgb[1].split(/[,\s/]+/).map(Number);
      return [parts[0], parts[1], parts[2], parts[3] ?? 1];
    }
    const srgb = text.match(/color\(srgb\s+([^)]+)\)/);
    if (srgb) {
      const parts = srgb[1].replace(/\//g, ' ').split(/\s+/).filter(Boolean).map(Number);
      return [parts[0] * 255, parts[1] * 255, parts[2] * 255, parts[3] ?? 1];
    }
    return [0, 0, 0, 0];
  };

  const blend = (fg, bg) => {
    const alpha = fg[3];
    return [fg[0] * alpha + bg[0] * (1 - alpha), fg[1] * alpha + bg[1] * (1 - alpha), fg[2] * alpha + bg[2] * (1 - alpha), 1];
  };

  const luminance = (color) => {
    const channel = (value) => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
  };

  const contrast = (a, b) => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const effectiveBackground = (el) => {
    const layers = [];
    let node = el;
    while (node) {
      const bg = parseColor(getComputedStyle(node).backgroundColor);
      if (bg[3] > 0) layers.push(bg);
      node = node.parentElement;
    }
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    let base = parseColor(getComputedStyle(document.body).backgroundColor);
    if (base[3] < 1) base = isLight ? [248, 248, 248, 1] : [13, 13, 13, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
    return base;
  };

  // 1. Horizontal overflow.
  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth > window.innerWidth + 0.5) {
    issues.push(`horizontal overflow ${scrollWidth}px > ${window.innerWidth}px`);
  }

  // 1a. About keeps the same mobile drawer access as every other page.
  if (window.innerWidth <= 1024 && /(^|\/)about\/?$/i.test(location.pathname) && document.querySelector('.header-menu')) {
    if (!visible(document.querySelector('.menu-toggle'))) {
      issues.push('about page missing mobile menu toggle');
    }
  }

  // 1a-bis. Primary touch-size action targets must meet the 44px policy.
  if (window.innerWidth <= 1024) {
    for (const selector of ['a.article-action', '.breadcrumb', '.project-infobox-btn', '.footer-license a']) {
      for (const el of document.querySelectorAll(selector)) {
        if (!visible(el)) continue;
        if (rectOf(el).height < 43.5) {
          issues.push(`touch target too small (${selector} ${Math.round(rectOf(el).height)}px)`);
          break;
        }
      }
    }
  }

  // 1b. Every <img> must decode successfully (no broken or zero-size sources).
  for (const img of document.querySelectorAll('img')) {
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!img.complete || img.naturalWidth === 0) {
      issues.push(`broken image (${src || img.className || 'img'} naturalWidth=${img.naturalWidth})`);
      break;
    }
  }

  // 1c. Project infobox: no empty media column and no lingering zoom hint
  // without a visible, loaded preview image.
  for (const infobox of document.querySelectorAll('.project-infobox')) {
    const body = infobox.querySelector('.project-infobox-body');
    const media = infobox.querySelector('.project-infobox-media');
    const image = infobox.querySelector('.project-infobox-image');
    const hint = infobox.querySelector('.project-infobox-zoom-hint, .project-infobox-image-hint');
    const loadedVisible = !!image && image.complete && image.naturalWidth > 0 && visible(image) &&
      rectOf(image).width >= 24 && rectOf(image).height >= 24;
    if (hint && !loadedVisible) issues.push('project infobox zoom hint without visible loaded image');
    if (media && !loadedVisible) issues.push('project infobox media column rendered without visible loaded image');
    if (!media && body && !body.classList.contains('project-infobox-body--no-image')) {
      issues.push('project infobox body not single-column when image is absent');
    }
  }

  // 2. Header: centered search (desktop) and no header content overlap.
  const header = document.querySelector('.header');
  const search = document.querySelector('.header-search');
  if (header && search && visible(search)) {
    const hr = rectOf(header);
    const sr = rectOf(search);
    const offset = Math.round(((sr.left + sr.width / 2) - (hr.left + hr.width / 2)) * 10) / 10;
    metrics.searchOffset = offset;
    if (Math.abs(offset) > 2) issues.push(`search not centered (offset ${offset}px)`);

    const leftItems = ['.header-left .menu-toggle', '.header-left .header-logo', '.header-left .header-menu']
      .map((selector) => document.querySelector(selector))
      .filter((el) => el && visible(el));
    for (const item of leftItems) {
      if (rectOf(item).right > sr.left + 0.5) issues.push(`header left content overlaps search (${item.className})`);
    }
    const actions = document.querySelector('.header-actions');
    if (actions && visible(actions)) {
      if (rectOf(actions).left < sr.right - 0.5) issues.push('header actions overlap search');
      const container = document.querySelector('.header-container');
      if (container && rectOf(actions).right > rectOf(container).right + 1) issues.push('header actions overflow container');
    }
  }

  // 3. Card titles: no permanent underline / border underline.
  const cardTitleSelectors = [
    '.article-card-title a',
    '.section-card h3',
    '.blog-hero-title a',
    '.card-title a',
    '.blog-item-title a',
    '.blog-series-card .card-title a',
  ];
  for (const selector of cardTitleSelectors) {
    for (const link of document.querySelectorAll(selector)) {
      if (!visible(link)) continue;
      const style = getComputedStyle(link);
      const underlined = style.textDecorationLine.includes('underline') || parseFloat(style.borderBottomWidth) > 0;
      if (underlined) {
        metrics.cardTitlesUnderlined += 1;
        issues.push(`card title underlined (${selector})`);
        break;
      }
    }
  }

  // 3b. Article cards: compact description spacing and no empty footer hole.
  const cardDesc = document.querySelector('.article .article-card-desc');
  if (cardDesc && parseFloat(getComputedStyle(cardDesc).marginBottom) > 2) {
    issues.push('article card description has extra bottom margin');
  }
  for (const footer of document.querySelectorAll('.card-footer')) {
    if (!visible(footer)) continue;
    if (!footer.innerText.trim() && !footer.querySelector('svg')) {
      issues.push('empty card footer leaves a gap');
      break;
    }
    if (parseFloat(getComputedStyle(footer).paddingTop) > 2) {
      issues.push('card footer has excessive top padding');
      break;
    }
  }
  const articleCardSample = document.querySelector('.article .article-card');
  if (articleCardSample && visible(articleCardSample)) {
    const style = getComputedStyle(articleCardSample);
    if (parseFloat(style.paddingTop) > 20 || parseFloat(style.paddingBottom) > 20) {
      issues.push(`article card vertical padding too large (${style.paddingTop}/${style.paddingBottom})`);
    }
    if (parseFloat(style.rowGap) > 6) issues.push(`article card row-gap too large (${style.rowGap})`);
  }
  const bentoCardSample = [...document.querySelectorAll('.blog-bento-card, .blog-bento-wide, .blog-bento-hero, .blog-series-card')].find(visible);
  if (bentoCardSample) {
    const style = getComputedStyle(bentoCardSample);
    if (parseFloat(style.paddingTop) > 24 || parseFloat(style.paddingBottom) > 24) {
      issues.push(`bento card vertical padding too large (${style.paddingTop}/${style.paddingBottom})`);
    }
    if (parseFloat(style.rowGap) > 8) issues.push(`bento card row-gap too large (${style.rowGap})`);
  }
  const groupHeaderSample = document.querySelector('.section-group-header');
  const groupGridSample = document.querySelector('.section-group-block .section-articles');
  if (groupHeaderSample && parseFloat(getComputedStyle(groupHeaderSample).marginBottom) > 12) {
    issues.push('section group header leaves too much gap before cards');
  }
  if (groupGridSample && parseFloat(getComputedStyle(groupGridSample).rowGap) > 12) {
    issues.push('section group card gap too large');
  }

  // 4. Section group icons: no arrow-up icon duplicating the disclosure chevron.
  for (const icon of document.querySelectorAll('.section-group-icon use, .section-navbox-group-icon use')) {
    const href = icon.getAttribute('href') || icon.getAttribute('xlink:href') || '';
    if (href.includes('arrow-up')) issues.push(`section group uses arrow-up icon (${href})`);
  }
  for (const icon of document.querySelectorAll('.section-group-icon')) {
    if (icon.textContent.trim()) issues.push('section group icon rendered as text instead of SVG');
  }

  // 5. Single article metadata: one compact line, actions right / below on mobile.
  const singleRow = document.querySelector('.page-header .single-meta-row');
  if (document.querySelector('.single-header')) {
    if (!singleRow) {
      issues.push('single article metadata row missing');
    } else {
      const meta = singleRow.querySelector('.single-meta-info');
      const actions = singleRow.querySelector('.article-actions');
      if (!meta) issues.push('single metadata info missing');
      if (!actions) issues.push('single metadata actions missing');
      if (meta && actions) {
        const mr = rectOf(meta);
        const ar = rectOf(actions);
        if (actions.querySelector('.article-action-updated')) issues.push('updated text duplicated in action buttons');
        const metaText = meta.innerText.replace(/\s+/g, ' ').trim();
        if (!metaText) issues.push('single metadata text empty');
        if (meta.querySelectorAll('.meta-icon').length > 1) issues.push('duplicate clock icons in single metadata');
        if (metaText) {
          const stacked = ar.top >= mr.bottom - 1;
          if (stacked) {
            if (Math.abs(ar.left - mr.left) > 2) issues.push('stacked article actions not left-aligned');
          } else {
            if (Math.abs((mr.top + mr.bottom) / 2 - (ar.top + ar.bottom) / 2) > 2) {
              issues.push('inline article actions not vertically aligned with metadata');
            }
            const rowRect = rectOf(singleRow);
            if (rowRect.right - ar.right > 2) issues.push('inline article actions not right-aligned');
          }
        }
        for (const selector of ['.article-action-edit', '.article-action-markdown']) {
          const btn = actions.querySelector(selector);
          if (btn) {
            const style = getComputedStyle(btn);
            if (style.textDecorationLine.includes('underline')) issues.push(`article action underlined (${selector})`);
          }
        }
        const edit = actions.querySelector('.article-action-edit');
        const markdown = actions.querySelector('.article-action-markdown');
        if (edit && markdown) {
          const e = getComputedStyle(edit);
          const m = getComputedStyle(markdown);
          if (Math.abs(parseFloat(e.height) - parseFloat(m.height)) > 0.5) issues.push('Edit/Markdown action heights differ');
          if (e.borderTopWidth !== m.borderTopWidth || e.borderTopColor !== m.borderTopColor) {
            issues.push('Edit/Markdown action borders differ');
          }
        }
      }
    }
  }

  // 5b. Index/section headers use the same metadata row alignment as single pages.
  const indexMetaRows = document.querySelectorAll('.page-header:not(.single-header) .single-meta-row');
  for (const row of indexMetaRows) {
    const meta = row.querySelector('.single-meta-info');
    const actions = row.querySelector('.article-actions');
    if (!actions) continue;
    const mr = meta ? rectOf(meta) : null;
    const ar = rectOf(actions);
    const rowRect = rectOf(row);
    const metaText = meta ? meta.innerText.replace(/\s+/g, ' ').trim() : '';
    if (!metaText) {
      if (ar.left - rowRect.left > 2) issues.push('actions-only index article actions not left-aligned');
      continue;
    }
    const stacked = ar.top >= mr.bottom - 1;
    if (stacked) {
      if (Math.abs(ar.left - mr.left) > 2) issues.push('stacked index article actions not left-aligned');
    } else {
      if (Math.abs((mr.top + mr.bottom) / 2 - (ar.top + ar.bottom) / 2) > 2) {
        issues.push('inline index article actions not vertically aligned with metadata');
      }
      if (rowRect.right - ar.right > 2) issues.push('inline index article actions not right-aligned');
    }
  }

  // 5c. Blog hero / series cards must not use a thick broken left accent border.
  for (const card of document.querySelectorAll('.blog-bento-hero, .blog-series-card')) {
    if (!visible(card)) continue;
    const style = getComputedStyle(card);
    if (parseFloat(style.borderLeftWidth) > 1.5) {
      issues.push('blog card has thick left accent border');
      break;
    }
  }

  // 5d. Taxonomy cards match article cards (no stream-category duplicate meta).
  if (location.pathname.includes('/categories/') || location.pathname.includes('/tags/')) {
    if (document.querySelector('.article .blog-stream-item')) {
      issues.push('taxonomy page still renders blog stream cards');
    }
    const cardTitles = document.querySelectorAll('.article-card .article-card-title');
    const pageTitle = document.querySelector('.page-title');
    if (cardTitles.length && pageTitle) {
      const expected = getComputedStyle(pageTitle).color;
      for (const title of cardTitles) {
        if (getComputedStyle(title).color !== expected) {
          issues.push('taxonomy card title color differs from page title');
          break;
        }
      }
    }
    if (document.querySelector('.article .card-category')) {
      issues.push('taxonomy cards still show duplicate category link');
    }
    const taxonomyCards = document.querySelectorAll('.article .article-card');
    for (const card of taxonomyCards) {
      if (!card.querySelector('.article-card-top .card-reading-time') || !card.querySelector('.article-card-title')) {
        issues.push('taxonomy card missing article-card header/title structure');
        break;
      }
    }
    const subtitle = document.querySelector('.page-header .page-subtitle');
    const activeCount = document.querySelector('.category-link.active .category-count');
    if (subtitle && activeCount) {
      const headerCount = parseInt((subtitle.innerText.match(/\d+/) || [])[0] || '', 10);
      const sidebarCount = parseInt(activeCount.innerText.trim(), 10);
      if (!Number.isNaN(headerCount) && !Number.isNaN(sidebarCount) && headerCount !== sidebarCount) {
        issues.push(`taxonomy count mismatch (header ${headerCount} vs sidebar ${sidebarCount})`);
      }
    }
    if (activeCount && taxonomyCards.length) {
      const sidebarCount = parseInt(activeCount.innerText.trim(), 10);
      if (!Number.isNaN(sidebarCount) && sidebarCount !== taxonomyCards.length) {
        issues.push(`taxonomy card count mismatch (cards ${taxonomyCards.length} vs sidebar ${sidebarCount})`);
      }
    }
  }

  // 5e. Previous/Next cards: equal geometry and aligned text.
  const pageNav = document.querySelector('.page-nav');
  if (pageNav) {
    const cards = [...pageNav.querySelectorAll('.page-nav-card')].filter(visible);
    if (cards.length === 2) {
      const a = rectOf(cards[0]);
      const b = rectOf(cards[1]);
      if (Math.abs(a.height - b.height) > 1) issues.push('page-nav cards have different heights');
      if (Math.abs(a.width - b.width) > 1) issues.push('page-nav cards have different widths');
      const prev = pageNav.querySelector('.page-nav-card.prev');
      const next = pageNav.querySelector('.page-nav-card.next');
      if (prev && getComputedStyle(prev).textAlign !== 'left') issues.push('page-nav previous is not left-aligned');
      if (next && getComputedStyle(next).textAlign !== 'right') issues.push('page-nav next is not right-aligned');
    } else if (cards.length === 1) {
      const nr = rectOf(pageNav);
      const cr = rectOf(cards[0]);
      if (Math.abs(cr.width - nr.width) > 2) issues.push('single page-nav card does not fill width');
    }
  }

  // 6. References / sources: calm footnote-like list under a thin top divider.
  const sources = document.querySelector('.article-sources');
  if (sources) {
    const sourceStyle = getComputedStyle(sources);
    const title = sources.querySelector('.sources-title');
    if (!title || !title.innerText.trim()) issues.push('sources section title missing');
    if (parseFloat(sourceStyle.borderTopWidth) < 1) issues.push('sources section missing top divider');
    if (parseFloat(sourceStyle.borderBottomWidth) > 0 ||
        parseFloat(sourceStyle.borderLeftWidth) > 0 || parseFloat(sourceStyle.borderRightWidth) > 0) {
      issues.push('sources container has unexpected side/bottom borders');
    }
    if (parseFloat(sourceStyle.borderRadius) > 0) issues.push('sources container still has a box radius');
    if (sourceStyle.backgroundColor !== 'rgba(0, 0, 0, 0)') issues.push('sources container still has a box background');
    if (parseFloat(sourceStyle.paddingLeft) > 2 || parseFloat(sourceStyle.paddingRight) > 2) {
      issues.push('sources container still has box padding');
    }
    if (title) {
      const ts = getComputedStyle(title);
      if (parseFloat(ts.borderBottomWidth) > 0) issues.push('sources title has a heavy rule');
      if (parseFloat(ts.marginBottom) > 16) issues.push('sources title has excessive bottom margin');
      if (parseInt(ts.fontWeight, 10) >= 700) issues.push('sources title still uses heavy heading weight');
    }
    const items = sources.querySelectorAll('.source-item');
    if (!items.length) issues.push('sources list empty');
    let badgeLeft = null;
    let badgeWidth = null;
    for (const item of items) {
      const itemStyle = getComputedStyle(item);
      if (parseFloat(itemStyle.marginTop) !== 0 || parseFloat(itemStyle.marginBottom) !== 0) {
        issues.push('source item has inherited article list margins');
        break;
      }
      const number = item.querySelector('.source-number');
      if (!number) {
        issues.push('source number missing');
        break;
      }
      if (/[\[\]]/.test(number.innerText || '')) issues.push('source number still uses square brackets');
      const ns = getComputedStyle(number);
      if (parseFloat(ns.borderTopWidth) < 1 ||
          parseFloat(ns.borderRadius) > 6 || parseFloat(ns.borderRadius) < 1 ||
          ns.backgroundColor === 'rgba(0, 0, 0, 0)') {
        issues.push('source number is not a rounded square outline badge');
        break;
      }
      const nr = rectOf(number);
      if (badgeLeft === null) {
        badgeLeft = nr.left;
        badgeWidth = nr.width;
      } else if (Math.abs(nr.left - badgeLeft) > 1 || Math.abs(nr.width - badgeWidth) > 1) {
        issues.push('source numbers are not evenly aligned');
        break;
      }
      const link = item.querySelector('.source-title[href]');
      if (link) {
        const ls = getComputedStyle(link);
        if (ls.textDecorationLine.includes('underline')) {
          issues.push('source link has default underline');
          break;
        }
      }
    }
    if (document.querySelector('.citation-ref') && !sources.querySelector('.source-backlink')) {
      issues.push('sources missing backlink to citation');
    }
  }

  // 6b. Citation markers use a rounded square outline badge, not the round
  // filled footnote marker.
  const footnoteRefs = [...document.querySelectorAll('.footnote-ref')];
  const citeRefs = [...document.querySelectorAll('.citation-ref')].filter((ref) => !ref.classList.contains('citation-ref--missing'));
  let footnoteBg = null;
  if (footnoteRefs.length) {
    const ref = footnoteRefs[0];
    const style = getComputedStyle(ref);
    footnoteBg = style.backgroundColor;
    if (style.display !== 'inline-flex') issues.push('footnote marker is not a compact badge');
    if (style.textDecorationLine.includes('underline') ||
        parseFloat(style.borderBottomWidth) > parseFloat(style.borderTopWidth) + 0.5) {
      issues.push('footnote marker is underlined');
    }
    if (parseFloat(style.borderRadius) < 8) issues.push('footnote marker is not round');
    if (style.backgroundColor === 'rgba(0, 0, 0, 0)') issues.push('footnote marker is not filled');
    if (style.verticalAlign === 'baseline') issues.push('footnote marker is not superscript');
  }
  for (const ref of citeRefs) {
    const text = (ref.innerText || '').trim();
    if (!/^\d+$/.test(text)) issues.push('citation marker uses brackets or unexpected text');
    const style = getComputedStyle(ref);
    if (style.display !== 'inline-flex') issues.push('citation marker is not a compact badge');
    if (style.textDecorationLine.includes('underline') ||
        parseFloat(style.borderBottomWidth) > parseFloat(style.borderTopWidth) + 0.5) {
      issues.push('citation marker is underlined');
    }
    if (parseFloat(style.borderRadius) > 6 || parseFloat(style.borderRadius) < 1) {
      issues.push('citation marker is not a rounded square outline badge');
    }
    if (parseFloat(style.borderTopWidth) < 1) issues.push('citation marker outline missing');
    if (style.backgroundColor === 'rgba(0, 0, 0, 0)') issues.push('citation marker background missing');
    if (footnoteBg !== null && style.backgroundColor === footnoteBg) {
      issues.push('citation marker is visually identical to footnote marker');
    }
    if (style.verticalAlign === 'baseline') issues.push('citation marker is not superscript');
    break;
  }

  // 6c. Native Markdown footnotes use the calm reference styling.
  const footnotes = document.querySelector('.footnotes');
  if (location.pathname.includes('/docs/architecture/resolver/')) {
    if (!footnotes) issues.push('native Markdown footnote demo missing');
    if (!document.querySelector('.footnote-ref')) issues.push('native Markdown footnote reference missing');
  }
  if (footnotes) {
    const fs = getComputedStyle(footnotes);
    if (parseFloat(fs.borderTopWidth) < 1) issues.push('footnotes missing top divider');
    if (parseFloat(fs.marginBottom) > 0.5) issues.push('footnotes have extra bottom margin');
    const footnoteTitle = footnotes.querySelector('.footnotes-title');
    if (sources) {
      const ss = getComputedStyle(sources);
      if (fs.fontSize !== ss.fontSize || fs.color !== ss.color || fs.lineHeight !== ss.lineHeight) {
        issues.push('footnotes and sources typography differ');
      }
      if (Math.abs(parseFloat(fs.borderTopWidth) - parseFloat(ss.borderTopWidth)) > 0.5) {
        issues.push('footnotes and sources divider widths differ');
      }
      const gap = sources.getBoundingClientRect().top - footnotes.getBoundingClientRect().bottom;
      if (gap > 32) issues.push(`footnotes and sources have a large gap (${Math.round(gap)}px)`);
      const sourcesTitle = sources.querySelector('.sources-title');
      const expectedNotes = document.documentElement.lang === 'ru' ? 'Примечания' : 'Notes';
      if (!footnoteTitle) {
        issues.push('footnotes caption missing alongside sources');
      } else {
        if (footnoteTitle.innerText.trim() !== expectedNotes) {
          issues.push(`footnotes caption unexpected: ${footnoteTitle.innerText.trim()}`);
        }
        if (sourcesTitle) {
          const ft = getComputedStyle(footnoteTitle);
          const st = getComputedStyle(sourcesTitle);
          for (const key of ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'lineHeight', 'marginBottom']) {
            if (ft[key] !== st[key]) {
              issues.push(`footnotes caption style differs from sources title (${key})`);
              break;
            }
          }
        }
      }
    } else if (footnoteTitle) {
      issues.push('footnotes caption shown without sources section');
    }
    const fp = footnotes.querySelector('li p');
    if (fp && parseFloat(getComputedStyle(fp).marginBottom) > 0) {
      issues.push('footnote paragraph has extra bottom margin');
    }
  }

  // 6d. Blog uses real sections instead of Hugo categories taxonomy.
  if (/(^|\/)blog(\/|$)/.test(location.pathname)) {
    const badLink = document.querySelector('a[href*="/categories/"]');
    if (badLink && visible(badLink)) issues.push('blog still links to /categories/ taxonomy');
    const crumbs = document.querySelector('.breadcrumbs');
    if (crumbs && /(^|\s)(Categories|Категории)(\s|$|›)/.test(crumbs.innerText)) {
      issues.push('breadcrumbs use taxonomy Categories');
    }
    const sidebarLinks = [...document.querySelectorAll('.blog-sidebar-wrapper .category-list .category-link')];
    if (!sidebarLinks.length) issues.push('blog sidebar section list missing');
    for (const link of sidebarLinks) {
      if ((link.getAttribute('href') || '').includes('/categories/')) {
        issues.push('blog sidebar links to taxonomy category');
        break;
      }
    }
    if (!sidebarLinks.some((link) => /All posts|Все посты/.test(link.innerText))) {
      issues.push('blog sidebar missing All posts entry');
    }
    const moreLink = document.querySelector('.blog-sidebar-wrapper .category-link-more');
    if (moreLink) {
      const href = moreLink.getAttribute('href') || '';
      if (!href || href.includes('/categories/')) issues.push('all sections link missing or points to taxonomy');
      if (!/(All sections|Все разделы)/.test(moreLink.innerText)) issues.push('all sections link is not localized');
    }
    if (/\/blog\/$/.test(location.pathname)) {
      const feed = document.querySelector('.main-content-body .blog-bento-feed');
      if (!feed) {
        issues.push('blog root feed missing');
      } else {
        const seriesCard = feed.querySelector('.blog-series-card');
        if (!seriesCard) issues.push('blog feed missing collapsed series card');
        else if (!/(article series|серия статей)/i.test(seriesCard.innerText)) issues.push('series card missing series label');
        const regularCards = [...feed.querySelectorAll('article')].filter((card) => !card.classList.contains('blog-series-card'));
        if (!regularCards.length) issues.push('blog feed missing expanded regular article cards');
        for (const card of regularCards) {
          if (card.querySelector('.card-category')) {
            issues.push('blog root cards show redundant blog section badge');
            break;
          }
        }
      }
    }
    if (/\/blog\/[^/]+\/$/.test(location.pathname) && !/\/blog\/sections\/$/.test(location.pathname)) {
      for (const card of document.querySelectorAll('.blog-bento-feed .card-category')) {
        if (visible(card)) {
          issues.push('section cards show redundant current section badge');
          break;
        }
      }
    }
    if (/\/blog\/sections\/$/.test(location.pathname)) {
      const grid = document.querySelector('.main-content-body .blog-sections-grid');
      if (!grid) {
        issues.push('all sections catalog missing inside main-content-body');
      } else {
        const cards = [...grid.querySelectorAll('.blog-section-card')];
        if (!cards.length) issues.push('all sections catalog has no section cards');
        for (const card of cards) {
          if (!card.querySelector('h3')) issues.push('section card missing title');
          if (!card.querySelector('.blog-section-card-count')) issues.push('section card missing article count');
          if (!card.querySelector('.blog-section-card-updated time')) issues.push('section card missing last updated date');
        }
        if (!grid.querySelector('.blog-section-series-badge')) issues.push('section catalog missing series marker');
      }
    }
  }

  // 6e. Every page keeps a soft divider rule above the footer.
  const siteFooter = document.querySelector('.footer');
  if (siteFooter) {
    const footerStyle = getComputedStyle(siteFooter);
    if (parseFloat(footerStyle.borderTopWidth) < 1) issues.push('footer missing top divider');
  }

  // 7. Footer llms link: same compact geometry as RSS, no label, no overlap.
  const llms = document.querySelector('.footer-link-llms');
  if (llms) {
    const rss = document.querySelector('.footer-link-rss');
    const llmsStyle = getComputedStyle(llms);
    if (llms.querySelector('.footer-link-label') && visible(llms.querySelector('.footer-link-label'))) {
      issues.push('llms footer link still shows bulky label');
    }
    if (parseFloat(llmsStyle.borderTopWidth) > 0 && llmsStyle.borderTopStyle !== 'none') {
      issues.push('llms footer link has a visible border');
    }
    if (llmsStyle.textDecorationLine.includes('underline')) issues.push('llms footer link underlined');
    if (rss) {
      const rssStyle = getComputedStyle(rss);
      const lr = rectOf(llms);
      const rr = rectOf(rss);
      if (Math.abs(lr.width - rr.width) > 0.5 || Math.abs(lr.height - rr.height) > 0.5) {
        issues.push('llms footer link does not match RSS link size');
      }
      if (llmsStyle.backgroundColor !== rssStyle.backgroundColor) issues.push('llms footer link background differs from RSS');
      if (llmsStyle.opacity !== rssStyle.opacity) issues.push('llms footer link opacity differs from RSS');
    }
    const links = document.querySelector('.footer-links');
    const footer = document.querySelector('.footer');
    if (links && footer) {
      const children = [...links.children].filter(visible);
      const fr = rectOf(footer);
      for (const child of children) {
        const cr = rectOf(child);
        if (cr.left < fr.left - 1 || cr.right > fr.right + 1) {
          metrics.footerLinksOverlap += 1;
          issues.push('footer link overflows footer bounds');
          break;
        }
      }
      const sorted = [...children].sort((a, b) => rectOf(a).left - rectOf(b).left);
      for (let i = 1; i < sorted.length; i++) {
        const prev = rectOf(sorted[i - 1]);
        const curr = rectOf(sorted[i]);
        if (Math.abs(curr.top - prev.top) < 2 && curr.left < prev.right - 0.5) {
          metrics.footerLinksOverlap += 1;
          issues.push('footer links overlap');
          break;
        }
      }
    }
  }

  // 8. Donation card/crypto buttons: identical geometry, borders and colors.
  const donateCard = document.querySelector('.donation-button-card');
  const donateCrypto = document.querySelector('.donation-button-crypto');
  if (donateCard && donateCrypto) {
    const a = getComputedStyle(donateCard);
    const b = getComputedStyle(donateCrypto);
    const keys = [
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor',
      'borderRadius', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'backgroundColor', 'color', 'fontSize', 'fontWeight', 'lineHeight',
    ];
    for (const key of keys) {
      if (a[key] !== b[key]) {
        issues.push(`Card/Crypto button ${key} differs (${a[key]} vs ${b[key]})`);
        break;
      }
    }
    const ra = rectOf(donateCard);
    const rb = rectOf(donateCrypto);
    if (Math.abs(ra.height - rb.height) > 0.5) issues.push('Card/Crypto button heights differ');
    if (parseFloat(a.borderTopWidth) < 1) issues.push('donation button border missing');
    const borderColor = parseColor(a.borderTopColor);
    if (borderColor[3] === 0) {
      issues.push('donation button border transparent');
    } else {
      const bg = effectiveBackground(donateCard);
      if (contrast(blend(borderColor, bg), bg) < 1.8) issues.push('donation button border contrast too low');
    }
  }

  // 9. About prose uses theme article styles instead of browser defaults.
  const aboutContent = document.querySelector('.about-content');
  if (aboutContent) {
    const heading = aboutContent.querySelector('h2');
    if (heading) {
      const hs = getComputedStyle(heading);
      if (parseFloat(hs.marginTop) < 16 || parseFloat(hs.borderBottomWidth) < 1) {
        issues.push('about content headings are not styled');
      }
    }
    const link = aboutContent.querySelector('a');
    if (link) {
      const ls = getComputedStyle(link);
      if (ls.color === 'rgb(0, 0, 238)' || contrast(blend(parseColor(ls.color), effectiveBackground(link)), effectiveBackground(link)) < 4.5) {
        issues.push('about content link uses unstyled / low-contrast color');
      }
    }
  }

  // 10. Disassembly address contrast + key component text contrast.
  const contrastSelectors = [
    '.da-addr', '.article-card-title a', '.article-card-desc', '.tag-chip', '.difficulty-badge',
    '.article-action', '.donation-button', '.source-content', '.source-number', '.source-meta', '.footer-text',
    '.single-meta-info', '.article td', '.article th', '.search-trigger',
  ];
  const checked = new Set();
  for (const selector of contrastSelectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (checked.size >= 30) break;
      if (!visible(el) || !el.innerText.trim()) continue;
      if (checked.has(el)) continue;
      checked.add(el);
      const style = getComputedStyle(el);
      const fg = parseColor(style.color);
      const bg = effectiveBackground(el);
      const ratio = contrast(blend(fg, bg), bg);
      const fontSize = parseFloat(style.fontSize);
      const fontWeight = parseInt(style.fontWeight, 10) || 400;
      const large = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minimum = selector === '.da-addr' ? 4.5 : (large ? 3 : 4.5);
      if (ratio < minimum - 0.05) {
        issues.push(`low contrast ${selector} (${ratio.toFixed(2)}:1)`);
        break;
      }
    }
  }

  // 11. RU headings/labels sanity.
  if (document.documentElement.lang === 'ru') {
    const sourcesTitle = document.querySelector('.article-sources .sources-title');
    if (sourcesTitle && sourcesTitle.innerText.trim() !== 'Источники') {
      issues.push(`RU sources title unexpected: ${sourcesTitle.innerText.trim()}`);
    }
  } else {
    const sourcesTitle = document.querySelector('.article-sources .sources-title');
    if (sourcesTitle && sourcesTitle.innerText.trim() !== 'References') {
      issues.push(`EN sources title unexpected: ${sourcesTitle.innerText.trim()}`);
    }
  }

  return { issues: [...new Set(issues)], metrics };
}

async function auditMatrix(browser, baseURL) {
  const failures = [];
  const metrics = { maxSearchOffset: 0, maxOverflow: 0, cardTitlesUnderlined: 0, footerLinksOverlap: 0 };
  let pagesChecked = 0;

  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      const page = await openPage(browser, viewport, theme);
      for (const route of ROUTES) {
        await load(page, baseURL, route);
        await ensureImagesLoaded(page);
        const result = await page.evaluate(collectPageChecks);
        pagesChecked += 1;
        if (result.metrics.searchOffset !== null) {
          metrics.maxSearchOffset = Math.max(metrics.maxSearchOffset, Math.abs(result.metrics.searchOffset));
        }
        const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
        metrics.maxOverflow = Math.max(metrics.maxOverflow, overflow);
        metrics.cardTitlesUnderlined += result.metrics.cardTitlesUnderlined;
        metrics.footerLinksOverlap += result.metrics.footerLinksOverlap;
        for (const issue of result.issues) {
          failures.push(`[${viewport.name}/${theme}] ${route}: ${issue}`);
        }
      }
      await page.close();
    }
  }
  return { failures, metrics, pagesChecked };
}

async function auditHeaderWidths(browser, baseURL) {
  const failures = [];
  const widths = [768, 769, 1024, 1025, 1100, 1200, 1280, 1319, 1320, 1440];
  const routes = ['/docs/', '/ru/docs/'];
  let maxOffset = 0;
  let maxOverflow = 0;
  const page = await openPage(browser, { width: 1440, height: 900 }, 'light');

  for (const width of widths) {
    await page.setViewport({ width, height: 800, deviceScaleFactor: 1 });
    for (const route of routes) {
      await load(page, baseURL, route);
      const result = await page.evaluate(() => {
        const r = (el) => {
          const b = el.getBoundingClientRect();
          return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height };
        };
        const visible = (el) => {
          if (!el) return false;
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden') return false;
          const b = el.getBoundingClientRect();
          return b.width > 0 && b.height > 0;
        };
        const header = document.querySelector('.header');
        const search = document.querySelector('.header-search');
        const issues = [];
        let offset = null;
        if (search && visible(search)) {
          const hr = r(header);
          const sr = r(search);
          offset = Math.round(((sr.left + sr.width / 2) - (hr.left + hr.width / 2)) * 10) / 10;
          if (Math.abs(offset) > 2) issues.push(`search center offset ${offset}px`);
          for (const selector of ['.header-left .menu-toggle', '.header-left .header-logo', '.header-left .header-menu']) {
            const el = document.querySelector(selector);
            if (el && visible(el) && r(el).right > sr.left + 0.5) issues.push(`${selector} overlaps search`);
          }
          const actions = document.querySelector('.header-actions');
          if (actions && visible(actions) && r(actions).left < sr.right - 0.5) issues.push('actions overlap search');
        }
        if (document.documentElement.scrollWidth > window.innerWidth + 0.5) {
          issues.push(`horizontal overflow ${document.documentElement.scrollWidth}px > ${window.innerWidth}px`);
        }
        return {
          issues,
          offset,
          overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        };
      });
      if (result.offset !== null) maxOffset = Math.max(maxOffset, Math.abs(result.offset));
      maxOverflow = Math.max(maxOverflow, result.overflow);
      for (const issue of result.issues) failures.push(`[header ${width}px] ${route}: ${issue}`);
    }
  }
  await page.close();
  return { failures, maxOffset, maxOverflow };
}

async function auditInteractions(browser, baseURL) {
  const failures = [];
  let checks = 0;
  const pass = () => { checks += 1; };
  const fail = (name, message) => { failures.push(`[interaction] ${name}: ${message}`); checks += 1; };

  const settle = (ms = 320) => new Promise((resolve) => setTimeout(resolve, ms));

  // Search modal + donation modal + license modal on resolver (desktop + mobile).
  for (const theme of ['dark', 'light']) {
    const page = await openPage(browser, { width: 1440, height: 900 }, theme);
    await load(page, baseURL, '/docs/architecture/resolver/');

    // Card/Crypto hover states must match and switch to the accent border.
    try {
      const base = await page.evaluate(() => {
        const a = getComputedStyle(document.querySelector('.donation-button-card'));
        const b = getComputedStyle(document.querySelector('.donation-button-crypto'));
        return { a: { border: a.borderTopColor, bg: a.backgroundColor, color: a.color }, b: { border: b.borderTopColor, bg: b.backgroundColor, color: b.color } };
      });
      await page.hover('.donation-button-card');
      const cardHover = await page.evaluate(() => {
        const s = getComputedStyle(document.querySelector('.donation-button-card'));
        return { border: s.borderTopColor, bg: s.backgroundColor, color: s.color };
      });
      await page.hover('.donation-button-crypto');
      const cryptoHover = await page.evaluate(() => {
        const s = getComputedStyle(document.querySelector('.donation-button-crypto'));
        return { border: s.borderTopColor, bg: s.backgroundColor, color: s.color };
      });
      if (JSON.stringify(cardHover) !== JSON.stringify(cryptoHover)) fail(`donation hover ${theme}`, 'Card and Crypto hover styles differ');
      if (cardHover.border === base.a.border) fail(`donation hover ${theme}`, 'hover border does not change');
      pass('donation hover');
    } catch (error) {
      fail(`donation hover ${theme}`, error.message);
    }

    // Search modal.
    try {
      await page.click('.search-trigger');
      await page.waitForSelector('.search-modal.active', { visible: true, timeout: 3000 });
      await settle(180);
      const ok = await page.evaluate(() => {
        const box = document.querySelector('.search-modal-content').getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`search modal ${theme}`, 'modal outside viewport');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.search-modal.active'), { timeout: 2000 });
      pass('search modal');
    } catch (error) {
      fail(`search modal ${theme}`, error.message);
    }

    // Donation modal with tabs.
    try {
      await page.click('.header-link-donate');
      await page.waitForSelector('#donation-modal[open]', { visible: true, timeout: 3000 });
      await settle();
      const modalState = await page.evaluate(() => {
        const modal = document.querySelector('#donation-modal');
        const box = modal.getBoundingClientRect();
        const tabs = modal.querySelector('.donation-tabs');
        return {
          within: box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5,
          tabsVisible: tabs && getComputedStyle(tabs).display !== 'none' && !tabs.hidden,
        };
      });
      if (!modalState.within) fail(`donation modal ${theme}`, 'modal outside viewport');
      if (!modalState.tabsVisible) fail(`donation modal ${theme}`, 'Card/Crypto tabs hidden on "all" open');
      await page.click('[data-donation-tab="crypto"]');
      const cryptoVisible = await page.evaluate(() => !document.querySelector('[data-donation-panel="crypto"]').hidden);
      if (!cryptoVisible) fail(`donation modal ${theme}`, 'crypto tab did not switch');
      await page.click('[data-donation-tab="card"]');
      const cardVisible = await page.evaluate(() => !document.querySelector('[data-donation-panel="card"]').hidden);
      if (!cardVisible) fail(`donation modal ${theme}`, 'card tab did not switch');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#donation-modal[open]'), { timeout: 2000 });
      pass('donation modal');
    } catch (error) {
      fail(`donation modal ${theme}`, error.message);
    }

    // License modal.
    try {
      await page.click('.js-license-trigger');
      await page.waitForSelector('#license-modal.visible', { visible: true, timeout: 3000 });
      await settle(220);
      const within = await page.evaluate(() => {
        const box = document.querySelector('#license-modal .modal-container').getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!within) fail(`license modal ${theme}`, 'modal outside viewport');
      if (await page.$('.modal-tab[data-lang="ru"]')) {
        await page.click('.modal-tab[data-lang="ru"]');
        const lang = await page.evaluate(() => document.querySelector('.modal-tab.active')?.dataset.lang);
        if (lang !== 'ru') fail(`license modal ${theme}`, 'language tab did not switch');
      }
      await page.click('.modal-view-btn[data-view="text"]');
      const textView = await page.evaluate(() => {
        const body = document.querySelector('#modal-body');
        return body && body.innerText.trim().length > 20 && document.querySelector('.modal-view-btn.active')?.dataset.view === 'text';
      });
      if (!textView) fail(`license modal ${theme}`, 'text view did not render');
      await page.click('#modal-close');
      await page.waitForFunction(() => !document.querySelector('#license-modal').classList.contains('visible'), { timeout: 2000 });
      pass('license modal');
    } catch (error) {
      fail(`license modal ${theme}`, error.message);
    }

    // Tabs on the install page.
    try {
      await load(page, baseURL, '/docs/getting-started/install/');
      const clicked = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('.code-tabs .tab-btn')];
        if (buttons.length < 3) return false;
        buttons[1].click();
        const selected = buttons[1].getAttribute('aria-selected') === 'true';
        const panel = document.getElementById(buttons[1].getAttribute('aria-controls'));
        const firstPanel = document.getElementById(buttons[0].getAttribute('aria-controls'));
        return selected && panel && getComputedStyle(panel).display !== 'none' && firstPanel && getComputedStyle(firstPanel).display === 'none';
      });
      if (!clicked) fail(`tabs ${theme}`, 'tab switch failed');
      pass('tabs');
    } catch (error) {
      fail(`tabs ${theme}`, error.message);
    }

    // Lightbox on landing.
    try {
      await load(page, baseURL, '/');
      await page.click('.js-lightbox-trigger');
      await page.waitForSelector('.lightbox.active', { visible: true, timeout: 3000 });
      await settle(280);
      const ok = await page.evaluate(() => {
        const lightbox = document.querySelector('.lightbox');
        const media = lightbox.querySelector('#lightbox-media');
        const close = lightbox.querySelector('.lightbox-close');
        const lb = lightbox.getBoundingClientRect();
        const cb = close.getBoundingClientRect();
        return !!media && lb.width > 0 && cb.right <= window.innerWidth + 0.5 && cb.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`lightbox ${theme}`, 'lightbox media/controls missing or clipped');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.lightbox.active'), { timeout: 2000 });
      pass('lightbox');
    } catch (error) {
      fail(`lightbox ${theme}`, error.message);
    }

    await page.close();
  }

  // Mobile-only interactions: search trigger, donation bottom sheet, drawer.
  for (const theme of ['dark', 'light']) {
    const page = await openPage(browser, { width: 390, height: 844 }, theme);
    await load(page, baseURL, '/docs/architecture/resolver/');

    try {
      await page.click('.search-trigger-mobile');
      await page.waitForSelector('.search-modal.active', { visible: true, timeout: 3000 });
      await settle(180);
      const ok = await page.evaluate(() => {
        const box = document.querySelector('.search-modal-content').getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`mobile search ${theme}`, 'modal outside viewport');
      await page.click('.search-modal-close');
      await page.waitForFunction(() => !document.querySelector('.search-modal.active'), { timeout: 2000 });
      pass('mobile search');
    } catch (error) {
      fail(`mobile search ${theme}`, error.message);
    }

    try {
      await page.click('.donation-button-crypto');
      await page.waitForSelector('#donation-modal[open]', { visible: true, timeout: 3000 });
      await settle();
      const ok = await page.evaluate(() => {
        const box = document.querySelector('#donation-modal .donation-modal-inner').getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`mobile donation ${theme}`, 'modal outside viewport');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#donation-modal[open]'), { timeout: 2000 });
      pass('mobile donation');
    } catch (error) {
      fail(`mobile donation ${theme}`, error.message);
    }

    try {
      await load(page, baseURL, '/docs/');
      await page.click('.menu-toggle');
      await page.waitForFunction(() => document.querySelector('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      await settle();
      const ok = await page.evaluate(() => {
        const sidebar = document.querySelector('#sidebar');
        const overlay = document.querySelector('#overlay');
        const box = sidebar.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.width > 200 && overlay.classList.contains('show');
      });
      if (!ok) fail(`mobile drawer ${theme}`, 'drawer not visible / overlay missing');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      pass('mobile drawer');
    } catch (error) {
      fail(`mobile drawer ${theme}`, error.message);
    }

    try {
      await load(page, baseURL, '/about/');
      await page.click('.menu-toggle');
      await page.waitForFunction(() => document.querySelector('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      await settle();
      const ok = await page.evaluate(() => {
        const sidebar = document.querySelector('#sidebar');
        const overlay = document.querySelector('#overlay');
        const box = sidebar.getBoundingClientRect();
        const close = sidebar.querySelector('.sidebar-close')?.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.width > 200 &&
          overlay.classList.contains('show') && close && close.width >= 44 && close.height >= 44;
      });
      if (!ok) fail(`about mobile drawer ${theme}`, 'drawer not visible / close button too small');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      pass('about mobile drawer');
    } catch (error) {
      fail(`about mobile drawer ${theme}`, error.message);
    }

    await page.close();
  }

  // Docs section groups: hovering the first card must not clip its top/edges.
  for (const theme of ['dark', 'light']) {
    for (const viewport of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      const page = await openPage(browser, viewport, theme);
      for (const route of ['/docs/', '/ru/docs/']) {
        const selector = '.section-group-block.expanded .section-articles .article-card';
        try {
          await load(page, baseURL, route);
          await page.waitForSelector(selector, { visible: true, timeout: 3000 });
          await page.evaluate((sel) => {
            document.querySelector(sel).scrollIntoView({ block: 'center' });
          }, selector);
          await page.hover(selector);
          await settle(320);
          const geometry = await page.evaluate((sel) => {
            const card = document.querySelector(sel);
            const items = card.closest('.section-group-items');
            const content = card.closest('.section-group-content');
            const cardRect = card.getBoundingClientRect();
            const itemsRect = items ? items.getBoundingClientRect() : cardRect;
            const contentRect = content ? content.getBoundingClientRect() : itemsRect;
            return {
              cardTop: cardRect.top,
              cardLeft: cardRect.left,
              cardRight: cardRect.right,
              cardBottom: cardRect.bottom,
              itemsTop: itemsRect.top,
              itemsLeft: itemsRect.left,
              itemsRight: itemsRect.right,
              itemsBottom: itemsRect.bottom,
              contentTop: contentRect.top,
              transform: getComputedStyle(card).transform,
            };
          }, selector);
          const clipTop = Math.max(geometry.itemsTop, geometry.contentTop);
          const clipped = geometry.cardTop < clipTop - 0.5 ||
            geometry.cardLeft < geometry.itemsLeft - 0.5 ||
            geometry.cardRight > geometry.itemsRight + 0.5 ||
            geometry.cardBottom > geometry.itemsBottom + 0.5;
          if (clipped) {
            fail(`docs hover ${theme}/${viewport.name}`, `${route} first card clipped (top ${geometry.cardTop.toFixed(1)} vs container ${clipTop.toFixed(1)})`);
          } else {
            pass('docs group hover');
          }
        } catch (error) {
          fail(`docs hover ${theme}/${viewport.name}`, `${route}: ${error.message}`);
        }
      }
      await page.close();
    }
  }

  // RU modal smoke check (localized title and scope).
  {
    const page = await openPage(browser, { width: 1440, height: 900 }, 'light');
    try {
      await load(page, baseURL, '/ru/docs/architecture/resolver/');
      await page.click('.js-license-trigger');
      await page.waitForSelector('#license-modal.visible', { visible: true, timeout: 3000 });
      if (await page.$('.modal-tab[data-lang="ru"]')) {
        await page.click('.modal-tab[data-lang="ru"]');
        const state = await page.evaluate(() => {
          const active = document.querySelector('.modal-tab.active')?.dataset.lang;
          const body = document.querySelector('#modal-body')?.innerText || '';
          return { active, hasRussian: /[А-Яа-я]/.test(body) };
        });
        if (state.active !== 'ru' || !state.hasRussian) fail('RU license modal', 'Russian license tab/text missing');
      }
      await page.click('#modal-close');
      pass('RU license modal');
    } catch (error) {
      fail('RU license modal', error.message);
    }
    await page.close();
  }

  return { failures, checks };
}

async function auditAnchors(browser, baseURL) {
  const failures = [];
  let checks = 0;
  const pass = () => { checks += 1; };
  const fail = (name, message) => { failures.push(`[anchors] ${name}: ${message}`); checks += 1; };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const measure = (page, selector) => page.evaluate((sel) => {
    const target = document.querySelector(sel);
    if (!target) return null;
    const header = document.querySelector('.header');
    const container = document.querySelector('.main-content');
    const overflowY = container ? getComputedStyle(container).overflowY : '';
    const scrollable = !!container &&
      (overflowY === 'auto' || overflowY === 'scroll') &&
      container.scrollHeight > container.clientHeight + 1;
    const targetRect = target.getBoundingClientRect();
    const headerRect = header ? header.getBoundingClientRect() : { bottom: 0 };
    const containerRect = scrollable ? container.getBoundingClientRect() : null;
    const delta = scrollable
      ? targetRect.top - containerRect.top
      : targetRect.top - headerRect.bottom;
    const expected = scrollable ? 24 : 10;
    return {
      scrollable,
      delta,
      expected,
      error: delta - expected,
      targetTop: targetRect.top,
      headerBottom: headerRect.bottom,
      containerTop: containerRect ? containerRect.top : null,
    };
  }, selector);

  const waitForArrival = async (page, selector, label) => {
    const deadline = Date.now() + 5000;
    let last = null;
    let stable = 0;
    while (Date.now() < deadline) {
      last = await measure(page, selector);
      if (last && Math.abs(last.error) <= 2) {
        stable += 1;
        if (stable >= 3) return last;
      } else {
        stable = 0;
      }
      await sleep(80);
    }
    const detail = last
      ? `target top ${last.targetTop.toFixed(1)}px, header bottom ${last.headerBottom.toFixed(1)}px, ` +
        `container top ${last.containerTop === null ? 'n/a' : last.containerTop.toFixed(1)}px, ` +
        `delta ${last.delta.toFixed(1)}px, expected ${last.expected}px`
      : 'target missing';
    throw new Error(`${label} did not settle under the header (${detail})`);
  };

  const route = '/docs/architecture/resolver/';
  const targetSelector = '#incremental-solving-cost';

  for (const viewport of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    const page = await openPage(browser, viewport, 'dark');
    for (const scenario of ['mermaid', 'image', 'collapse']) {
      try {
        await load(page, baseURL, route);
        await page.evaluate((name) => {
          const hash = '#incremental-solving-cost';
          const target = document.getElementById('incremental-solving-cost');
          const link = [...document.querySelectorAll('#TableOfContents a, #TableOfContentsMobile a')]
            .find((candidate) => candidate.getAttribute('href') === hash);
          if (!target || !link) throw new Error('resolver anchor fixture missing');

          if (name === 'mermaid') {
            const media = document.querySelector('.article .mermaid-wrapper');
            if (!media) throw new Error('mermaid fixture missing');
            media.style.display = 'none';
            link.click();
            setTimeout(() => { media.style.display = ''; }, 180);
          } else if (name === 'image') {
            const img = document.createElement('img');
            img.alt = '';
            img.style.cssText = 'display:block;width:100%;max-width:420px;height:0;';
            target.parentNode.insertBefore(img, target);
            link.click();
            setTimeout(() => {
              img.style.height = 'auto';
              img.src = '/images/cover-release.webp?anchor-test=1';
            }, 650);
          } else {
            const spacer = document.createElement('div');
            spacer.style.cssText = 'height:420px;';
            target.parentNode.insertBefore(spacer, target);
            link.click();
            setTimeout(() => { spacer.remove(); }, 180);
          }
        }, scenario);
        await waitForArrival(page, targetSelector, `${viewport.name}/${scenario}`);
        pass();
      } catch (error) {
        fail(`${viewport.name}/${scenario}`, error.message);
      }
    }
    await page.close();

    const hashPage = await openPage(browser, viewport, 'dark');
    try {
      await load(hashPage, baseURL, `${route}#incremental-solving-cost`);
      await waitForArrival(hashPage, targetSelector, `${viewport.name}/initial-hash`);
      pass();
    } catch (error) {
      fail(`${viewport.name}/initial-hash`, error.message);
    }
    await hashPage.close();
  }

  return { failures, checks };
}

async function auditDocsSections(browser, baseURL) {
  const failures = [];
  let checks = 0;
  const pass = () => { checks += 1; };
  const fail = (name, message) => { failures.push(`[docs-roots] ${name}: ${message}`); checks += 1; };
  const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

  const locales = [
    {
      lang: 'en',
      docs: '/docs/',
      guides: '/guides/',
      resolver: '/docs/architecture/resolver/',
      guidePage: '/guides/publishing-and-ai/',
      docsTitle: 'Documentation',
      guidesTitle: 'Guides',
    },
    {
      lang: 'ru',
      docs: '/ru/docs/',
      guides: '/ru/guides/',
      resolver: '/ru/docs/architecture/resolver/',
      guidePage: '/ru/guides/publishing-and-ai/',
      docsTitle: 'Документация',
      guidesTitle: 'Руководства',
    },
  ];

  const readSidebar = async (page) => page.evaluate(() => {
    const visible = (el) => {
      if (!el) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const borderWidths = (style) => [
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
    ];
    const roots = [...document.querySelectorAll('#sidebar .nav-section-docs-root')].map((root) => {
      const titleWrap = [...root.children].find((child) => child.classList.contains('nav-section-title'));
      const link = titleWrap?.querySelector('.nav-section-link');
      const rootStyle = getComputedStyle(root);
      const linkStyle = link ? getComputedStyle(link) : null;
      const groupDetails = root.querySelector('.nav-group-details');
      const groupStyle = groupDetails ? getComputedStyle(groupDetails) : null;
      const groupSummary = groupDetails?.querySelector('.nav-group-summary');
      const summaryStyle = groupSummary ? getComputedStyle(groupSummary) : null;
      const nested = root.querySelector('.nav-list-nested');
      return {
        key: root.getAttribute('data-docs-root') || '',
        tag: link?.tagName || '',
        title: link?.querySelector('.nav-section-name')?.textContent.trim() || '',
        text: link?.textContent.replace(/\s+/g, ' ').trim() || '',
        href: link?.getAttribute('href') || '',
        icon: !!link?.querySelector('svg.ui-icon'),
        active: !!link?.classList.contains('active'),
        ariaCurrent: link?.getAttribute('aria-current') || '',
        hasFancyRoot: !!root.querySelector('.nav-docs-details, .nav-docs-summary, .nav-docs-overview, .nav-docs-chevron'),
        hasRootDetails: !!(titleWrap?.closest('details') || root.querySelector(':scope > details')),
        rootBorders: borderWidths(rootStyle),
        rootBg: rootStyle.backgroundColor,
        rootShadow: rootStyle.boxShadow,
        rootMarginTop: parseFloat(rootStyle.marginTop) || 0,
        rootPaddingTop: parseFloat(rootStyle.paddingTop) || 0,
        linkBorders: linkStyle ? borderWidths(linkStyle) : [],
        linkBg: linkStyle?.backgroundColor || '',
        linkShadow: linkStyle?.boxShadow || '',
        nestedBorderLeft: nested ? getComputedStyle(nested).borderLeftWidth : '',
        groupOpen: !!groupDetails?.open,
        groupBorders: groupStyle ? borderWidths(groupStyle) : [],
        groupBg: groupStyle?.backgroundColor || '',
        groupShadow: groupStyle?.boxShadow || '',
        groupSummaryBorderBottom: summaryStyle?.borderBottomWidth || '',
        groupSummaryMarginBottom: parseFloat(summaryStyle?.marginBottom || '0') || 0,
        groupSummaryBg: summaryStyle?.backgroundColor || '',
        groupSummaryBefore: groupSummary ? getComputedStyle(groupSummary, '::before').content : '',
        groupChevron: !!groupSummary?.querySelector('.nav-group-chevron'),
        overviewLinks: [...root.querySelectorAll('a')].filter((a) => /^(Overview|Обзор)$/.test(a.textContent.trim())).length,
      };
    });
    const sidebar = document.querySelector('#sidebar');
    return {
      roots,
      sidebarVisible: visible(sidebar),
      drawerOpen: !!sidebar?.classList.contains('open'),
      hrCount: document.querySelectorAll('#sidebar hr').length,
      sidebarOverflowY: sidebar ? getComputedStyle(sidebar).overflowY : '',
    };
  });

  const openDrawerIfNeeded = async (page, viewport) => {
    if (viewport.width > 1024) return;
    await page.click('.menu-toggle');
    await page.waitForFunction(() => document.querySelector('#sidebar')?.classList.contains('open'), { timeout: 2000 });
    await settle(260);
  };

  const assertFlatSidebar = (state, tag) => {
    if (!state.sidebarVisible) fail(`sidebar ${tag}`, 'docs sidebar not visible');
    if (state.hrCount !== 0) fail(`sidebar ${tag}`, `unexpected horizontal rules in sidebar (${state.hrCount})`);
    if (state.roots.length !== 2) {
      fail(`sidebar ${tag}`, `expected 2 docs roots, got ${state.roots.length}`);
      return {};
    }
    const byKey = Object.fromEntries(state.roots.map((root) => [root.key, root]));
    const docsRoot = byKey.docs;
    const guidesRoot = byKey.guides;
    if (!docsRoot || !guidesRoot) {
      fail(`sidebar ${tag}`, `missing docs/guides roots (${state.roots.map((r) => r.key).join(',')})`);
      return {};
    }
    const expected = { docs: docsRoot, guides: guidesRoot };
    for (const root of state.roots) {
      if (root.hasFancyRoot || root.hasRootDetails) fail(`sidebar ${tag}`, `${root.key} root uses a disclosure/card wrapper`);
      if (root.tag !== 'A') fail(`sidebar ${tag}`, `${root.key} heading is not a link (${root.tag})`);
      if (root.rootBorders.some((width) => width !== '0px')) fail(`sidebar ${tag}`, `${root.key} root has frame borders (${root.rootBorders.join('/')})`);
      if (root.rootBg !== 'rgba(0, 0, 0, 0)') fail(`sidebar ${tag}`, `${root.key} root has a card background (${root.rootBg})`);
      if (root.rootShadow !== 'none') fail(`sidebar ${tag}`, `${root.key} root has a box shadow (${root.rootShadow})`);
      if (root.linkBorders.some((width) => width !== '0px')) fail(`sidebar ${tag}`, `${root.key} heading has borders (${root.linkBorders.join('/')})`);
      if (root.linkBg !== 'rgba(0, 0, 0, 0)') fail(`sidebar ${tag}`, `${root.key} heading has a box background (${root.linkBg})`);
      if (root.linkShadow !== 'none') fail(`sidebar ${tag}`, `${root.key} heading has a box shadow (${root.linkShadow})`);
      if (root.overviewLinks) fail(`sidebar ${tag}`, `${root.key} still renders a duplicate overview link`);
      if (!root.icon) fail(`sidebar ${tag}`, `${root.key} heading icon missing`);
      if (root.groupBorders.some((width) => width !== '0px')) fail(`sidebar ${tag}`, `${root.key} nested group has frame borders (${root.groupBorders.join('/')})`);
      if (root.groupBg !== 'rgba(0, 0, 0, 0)') fail(`sidebar ${tag}`, `${root.key} nested group has a background (${root.groupBg})`);
      if (root.groupShadow !== 'none') fail(`sidebar ${tag}`, `${root.key} nested group has a box shadow (${root.groupShadow})`);
      if (root.groupSummaryBorderBottom !== '0px') fail(`sidebar ${tag}`, `${root.key} group summary has a divider border`);
      if (root.groupSummaryMarginBottom !== 0) fail(`sidebar ${tag}`, `${root.key} group summary has extra bottom margin`);
      if (root.groupSummaryBg !== 'rgba(0, 0, 0, 0)') fail(`sidebar ${tag}`, `${root.key} group summary has a box background (${root.groupSummaryBg})`);
      if (root.groupSummaryBefore !== 'none') fail(`sidebar ${tag}`, `${root.key} group summary renders a duplicate pseudo chevron`);
      if (!root.groupChevron) fail(`sidebar ${tag}`, `${root.key} nested group is missing its inline chevron`);
      if (root.nestedBorderLeft !== '0px') fail(`sidebar ${tag}`, `${root.key} nested list has a tree border`);
    }
    const guidesIndex = state.roots.findIndex((root) => root.key === 'guides');
    if (guidesIndex > 0) {
      const guides = state.roots[guidesIndex];
      if (guides.rootMarginTop <= 0) fail(`sidebar ${tag}`, 'guides root is missing vertical spacing from docs root');
      if (guides.rootPaddingTop !== 0) fail(`sidebar ${tag}`, 'guides root uses padding instead of plain vertical spacing');
    }
    return expected;
  };

  for (const viewport of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    for (const theme of ['dark', 'light']) {
      const page = await openPage(browser, viewport, theme);
      for (const locale of locales) {
        const tag = `${locale.lang}/${theme}/${viewport.name}`;
        try {
          await load(page, baseURL, locale.docs);
          await openDrawerIfNeeded(page, viewport);
          const state = await readSidebar(page);
          const roots = assertFlatSidebar(state, tag);
          if (roots.docs && roots.guides) {
            if (roots.docs.title !== locale.docsTitle) fail(`sidebar ${tag}`, `docs title "${roots.docs.title}"`);
            if (roots.guides.title !== locale.guidesTitle) fail(`sidebar ${tag}`, `guides title "${roots.guides.title}"`);
            if (roots.docs.href !== locale.docs) fail(`sidebar ${tag}`, `docs root href ${roots.docs.href}`);
            if (roots.guides.href !== locale.guides) fail(`sidebar ${tag}`, `guides root href ${roots.guides.href}`);
            if (!roots.docs.active || roots.docs.ariaCurrent !== 'page') fail(`sidebar ${tag}`, 'active docs root heading is not highlighted as current');
            if (roots.guides.active) fail(`sidebar ${tag}`, 'inactive guides root heading is marked active');
            if (state.roots.indexOf(roots.docs) !== 0) fail(`sidebar ${tag}`, 'docs root is not the first docs section');

            // The root heading itself navigates to the section index.
            await Promise.all([
              page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 }),
              page.click('#sidebar .nav-section-docs-root[data-docs-root="guides"] .nav-section-link'),
            ]);
            await page.evaluate(() => document.fonts.ready);
            const pathOk = new URL(page.url()).pathname === locale.guides;
            if (!pathOk) fail(`nav ${tag}`, `guides root heading navigated to ${new URL(page.url()).pathname}`);
            await openDrawerIfNeeded(page, viewport);
            const guidesState = await readSidebar(page);
            const guidesRoots = assertFlatSidebar(guidesState, `${tag}/guides`);
            if (guidesRoots.guides && guidesRoots.docs) {
              if (!guidesRoots.guides.active || guidesRoots.guides.ariaCurrent !== 'page') {
                fail(`nav ${tag}`, 'guides root heading not active on its index page');
              }
              if (guidesRoots.docs.active) fail(`nav ${tag}`, 'docs root stayed active on /guides/');
              if (pathOk) pass();
            }
          }
        } catch (error) {
          fail(`sidebar ${tag}`, error.message);
        }

        // Guide article: its root heading is active and the nested group is open
        // without inheriting generic <details> card/divider chrome.
        try {
          await load(page, baseURL, locale.guidePage);
          await openDrawerIfNeeded(page, viewport);
          const state = await readSidebar(page);
          const guidesRoots = assertFlatSidebar(state, `${tag}/guide`);
          if (guidesRoots.guides && guidesRoots.docs) {
            if (!guidesRoots.guides.active) fail(`guide page ${tag}`, 'guides root heading not active on a guide page');
            if (guidesRoots.docs.active) fail(`guide page ${tag}`, 'docs root heading active on a guide page');
            if (!guidesRoots.guides.groupOpen) fail(`guide page ${tag}`, 'active guides page group is not open');
            pass();
          }
        } catch (error) {
          fail(`guide page ${tag}`, error.message);
        }
      }
      await page.close();
    }
  }

  // 20+ entries in each of the two roots must scroll inside .sidebar on
  // desktop and inside the open mobile drawer.
  for (const viewport of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    for (const theme of ['dark', 'light']) {
      const tag = `${viewport.name}/${theme}`;
      const page = await openPage(browser, viewport, theme);
      try {
        await load(page, baseURL, '/docs/');
        await openDrawerIfNeeded(page, viewport);
        const result = await page.evaluate(() => {
          const sidebar = document.querySelector('#sidebar');
          const roots = [...sidebar.querySelectorAll('.nav-section-docs-root')];
          roots.forEach((root, rootIndex) => {
            const list = root.querySelector('.nav-list');
            if (!list) return;
            for (let i = 0; i < 24; i += 1) {
              const item = document.createElement('li');
              item.className = 'nav-item';
              const link = document.createElement('a');
              link.className = 'nav-link';
              link.href = '#scroll-test';
              link.textContent = `Test entry ${rootIndex + 1}.${i + 1}`;
              item.appendChild(link);
              list.appendChild(item);
            }
          });
          const style = getComputedStyle(sidebar);
          const rect = sidebar.getBoundingClientRect();
          const metrics = {
            overflowY: style.overflowY,
            scrollbarWidth: style.scrollbarWidth,
            scrollHeight: sidebar.scrollHeight,
            clientHeight: sidebar.clientHeight,
            itemCount: sidebar.querySelectorAll('.nav-item').length,
            rootCount: roots.length,
            drawerOpen: sidebar.classList.contains('open'),
            withinViewport: rect.left >= -0.5 && rect.right <= window.innerWidth + 0.5,
          };
          sidebar.scrollTop = 140;
          const scrollTop = sidebar.scrollTop;
          sidebar.scrollTop = sidebar.scrollHeight;
          const bottomScrollTop = sidebar.scrollTop;
          const maxScroll = sidebar.scrollHeight - sidebar.clientHeight;
          return { metrics, scrollTop, bottomScrollTop, maxScroll };
        });
        if (result.metrics.rootCount < 2) fail(`sidebar scroll ${tag}`, `expected multiple roots, got ${result.metrics.rootCount}`);
        if (result.metrics.itemCount < 48) fail(`sidebar scroll ${tag}`, `test scenario only rendered ${result.metrics.itemCount} items`);
        if (result.metrics.overflowY !== 'auto') fail(`sidebar scroll ${tag}`, `.sidebar overflow-y is ${result.metrics.overflowY}`);
        if (result.metrics.scrollbarWidth !== 'thin') fail(`sidebar scroll ${tag}`, `scrollbar is not thin (${result.metrics.scrollbarWidth})`);
        if (result.metrics.scrollHeight <= result.metrics.clientHeight + 50) {
          fail(`sidebar scroll ${tag}`, `sidebar does not overflow (${result.metrics.scrollHeight} <= ${result.metrics.clientHeight})`);
        }
        if (result.scrollTop <= 0) fail(`sidebar scroll ${tag}`, 'sidebar did not scroll after setting scrollTop');
        if (Math.abs(result.bottomScrollTop - result.maxScroll) > 2) fail(`sidebar scroll ${tag}`, 'sidebar did not reach the end of its content');
        if (viewport.width <= 1024) {
          if (!result.metrics.drawerOpen) fail(`sidebar scroll ${tag}`, 'mobile drawer is not open');
          if (!result.metrics.withinViewport) fail(`sidebar scroll ${tag}`, 'mobile drawer is outside the viewport');
        }
        pass();
      } catch (error) {
        fail(`sidebar scroll ${tag}`, error.message);
      }
      await page.close();
    }
  }

  // Page navigation + section navbox stay inside the current root.
  for (const locale of locales) {
    const page = await openPage(browser, { width: 1440, height: 900 }, 'dark');
    try {
      await load(page, baseURL, locale.resolver);
      const nav = await page.evaluate((docsPrefix) => {
        const links = [...document.querySelectorAll('.page-nav a, .section-navbox-links a')];
        return {
          navbox: !!document.querySelector('.section-navbox'),
          pageNav: document.querySelectorAll('.page-nav a').length,
          hrefs: links.map((link) => link.getAttribute('href') || ''),
        };
      }, locale.docs);
      if (!nav.navbox) fail(`root nav ${locale.lang}`, 'section navbox missing on resolver');
      if (!nav.pageNav) fail(`root nav ${locale.lang}`, 'page-nav missing on resolver');
      if (nav.hrefs.some((href) => !href.startsWith(locale.docs))) {
        fail(`root nav ${locale.lang}`, `navigation crossed docs root: ${nav.hrefs.join(', ')}`);
      } else {
        pass();
      }
    } catch (error) {
      fail(`root nav ${locale.lang}`, error.message);
    }
    await page.close();
  }

  return { failures, checks };
}

/* Runs inside the browser under print media after `beforeprint`. */
function collectPrintChecks() {
  const issues = [];
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const describe = (el) => {
    const tag = el.tagName.toLowerCase();
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
    return `${tag}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''}`;
  };
  const parseColor = (value) => {
    const text = String(value);
    const rgb = text.match(/rgba?\(([^)]+)\)/);
    if (rgb) {
      const parts = rgb[1].split(/[,\s/]+/).map(Number);
      return [parts[0], parts[1], parts[2], parts[3] ?? 1];
    }
    const srgb = text.match(/color\(srgb\s+([^)]+)\)/);
    if (srgb) {
      const parts = srgb[1].replace(/\//g, ' ').split(/\s+/).filter(Boolean).map(Number);
      return [parts[0] * 255, parts[1] * 255, parts[2] * 255, parts[3] ?? 1];
    }
    return [0, 0, 0, 0];
  };
  const luminance = (color) => {
    const channel = (value) => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
  };
  const blend = (fg, bg) => {
    const alpha = fg[3];
    return [fg[0] * alpha + bg[0] * (1 - alpha), fg[1] * alpha + bg[1] * (1 - alpha), fg[2] * alpha + bg[2] * (1 - alpha), 1];
  };
  const contrast = (a, b) => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const effectiveBackground = (el) => {
    const layers = [];
    let node = el;
    while (node) {
      const bg = parseColor(getComputedStyle(node).backgroundColor);
      if (bg[3] > 0) layers.push(bg);
      node = node.parentElement;
    }
    let base = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i -= 1) base = blend(layers[i], base);
    return base;
  };

  const forbidden = [
    '.header', '.sidebar', '.sidebar-overlay', '.toc', '.toc-nav', '.toc-sidebar', '.toc-mobile',
    '.toc-mobile-nav', '.overlay', '.scroll-top', '.scroll-top-btn', '.header-actions', '.menu-toggle',
    '.theme-toggle', '.lang-toggle', '.search-trigger', '.search-trigger-mobile', '.search-modal',
    '.modal-backdrop', '.donation-modal', '.donation-block', '.lightbox', '.define-modal-backdrop',
    '[role="dialog"]', '.breadcrumbs', '.blog-pagination', '.academic-toggle', '.project-shot-hint',
    '.copy-code-button', '.tab-copy-btn', '.article-actions', '.heading-anchor-link', '.page-nav',
    '.section-navbox', '.section-group-indicator', '.section-toolbar', '.section-filter-bar',
    '.section-expand-all', '.footer', '.footer-links', '.footer-license', '.pagefind-language',
    '.tabs-header',
  ];
  for (const selector of forbidden) {
    if ([...document.querySelectorAll(selector)].some(visible)) {
      issues.push(`print chrome visible (${selector})`);
    }
  }

  for (const el of document.querySelectorAll('.main-content button, .main-content input, .main-content select, .main-content textarea')) {
    if (visible(el)) issues.push(`interactive control visible in print (${describe(el)})`);
  }

  const main = document.querySelector('.main-content');
  if (!main) {
    issues.push('main-content missing');
    return { issues };
  }
  if ((main.innerText || '').replace(/\s+/g, ' ').trim().length < 30) {
    issues.push('print content is nearly empty');
  }

  const after = getComputedStyle(main, '::after');
  const footerText = main.getAttribute('data-print-footer') || '';
  if (!footerText) {
    issues.push('data-print-footer missing');
  } else if (!after || after.display === 'none' || after.content === 'none' || after.content === 'normal' || after.content === '""') {
    issues.push('print footer missing');
  }

  const contentWidth = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > contentWidth + 1) {
    issues.push(`print horizontal overflow ${document.documentElement.scrollWidth} > ${contentWidth}`);
  }

  const skipSelector = '.visually-hidden, .katex-mathml, .sr-only, svg, svg *, [aria-hidden="true"]';
  for (const el of document.querySelectorAll('.main-content *')) {
    if (!visible(el) || el.closest(skipSelector)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.left < -1.5 || rect.right > contentWidth + 1.5) {
      issues.push(`print element outside page box (${describe(el)} left=${rect.left.toFixed(1)} right=${rect.right.toFixed(1)})`);
      break;
    }
  }

  let clipped = 0;
  for (const el of document.querySelectorAll('.main-content *')) {
    if (!visible(el) || el.closest(skipSelector)) continue;
    const style = getComputedStyle(el);
    const horizontal = (style.overflowX === 'hidden' || style.overflowX === 'clip') &&
      el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2;
    const vertical = (style.overflowY === 'hidden' || style.overflowY === 'clip') &&
      el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2;
    if ((horizontal || vertical) && clipped < 3) {
      issues.push(`print clipped content (${describe(el)})`);
      clipped += 1;
    }
  }

  for (const selector of ['.tab-panel', '.section-group-content']) {
    for (const el of document.querySelectorAll(`.main-content ${selector}`)) {
      if (!visible(el)) {
        issues.push(`print panel hidden (${describe(el)})`);
        break;
      }
    }
  }
  for (const details of document.querySelectorAll('.main-content details')) {
    if (visible(details) && !details.open) {
      issues.push(`print disclosure still closed (${describe(details)})`);
      break;
    }
  }
  for (const el of document.querySelectorAll('.main-content .define-inline-content')) {
    if (!visible(el)) {
      issues.push('inline definition hidden in print');
      break;
    }
  }
  if (document.querySelector('.main-content .define-mode-modal') && !document.querySelector('.main-content .define-print-content')) {
    issues.push('modal definition missing from print');
  }

  let darkBackgrounds = 0;
  for (const el of document.querySelectorAll('.main-content *')) {
    if (!visible(el) || el.closest(skipSelector) || el.closest('.mermaid')) continue;
    const style = getComputedStyle(el);
    const bg = parseColor(style.backgroundColor);
    const rect = el.getBoundingClientRect();
    if (bg[3] > 0.5 && luminance(bg) < 0.25 && rect.width * rect.height > 150) {
      if (darkBackgrounds < 2) issues.push(`dark print background (${describe(el)})`);
      darkBackgrounds += 1;
      continue;
    }
    const hasOwnText = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim());
    if (!hasOwnText) continue;
    const fg = parseColor(style.color);
    if (fg[3] <= 0.1) continue;
    const bgColor = effectiveBackground(el);
    const ratio = contrast(blend(fg, bgColor), bgColor);
    const fontSize = parseFloat(style.fontSize);
    const fontWeight = parseInt(style.fontWeight, 10) || 400;
    const large = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5) - 0.05) {
      issues.push(`low print contrast (${describe(el)} ${ratio.toFixed(2)}:1)`);
      break;
    }
  }

  for (const img of document.querySelectorAll('.main-content img')) {
    if (!visible(img)) continue;
    if (img.classList.contains('img-dark-only')) issues.push(`dark-only image visible in print (${describe(img)})`);
    if (!img.complete || img.naturalWidth === 0) issues.push(`broken image visible in print (${img.getAttribute('src') || describe(img)})`);
  }
  for (const img of document.querySelectorAll('.main-content img.img-light-only')) {
    if (!visible(img)) issues.push(`light-only image hidden in print (${describe(img)})`);
  }
  for (const el of document.querySelectorAll('.main-content .mermaid-svg-dark')) {
    if (visible(el)) issues.push('dark SSR mermaid visible in print');
  }
  for (const el of document.querySelectorAll('.main-content .mermaid-svg-light')) {
    if (!visible(el)) issues.push('light SSR mermaid hidden in print');
  }
  for (const el of document.querySelectorAll('.main-content .mermaid')) {
    if (!visible(el)) continue;
    const rendered = el.getAttribute('data-rendered') === 'true';
    const fallback = el.nextElementSibling && el.nextElementSibling.classList.contains('mermaid-print-source') ? el.nextElementSibling : null;
    if (rendered && fallback && visible(fallback)) issues.push('rendered Mermaid shows source fallback in print');
    if (!rendered && (!fallback || !visible(fallback))) issues.push('unrendered Mermaid has no visible print fallback');
    if (rendered && !el.querySelector('svg')) issues.push('rendered Mermaid has no SVG');
    if (rendered && document.documentElement.getAttribute('data-theme') === 'dark') {
      const svg = el.querySelector(':scope > .mermaid-diagram-svg');
      if (svg && getComputedStyle(svg).filter.includes('invert')) {
        const label = [...svg.querySelectorAll('.edgeLabel p, .edgeLabel span, .messageText, .noteText')]
          .find((node) => node.textContent.trim());
        if (label && luminance(parseColor(getComputedStyle(label).color)) < 0.5) {
          issues.push('dark Mermaid labels would disappear after print inversion');
        }
      }
    }
  }

  return { issues: [...new Set(issues)] };
}

async function auditPrint(browser, baseURL) {
  const failures = [];
  let checks = 0;
  const pass = () => { checks += 1; };
  const fail = (name, message) => { failures.push(`[print] ${name}: ${message}`); checks += 1; };

  const routes = [];
  const walk = (dir, rel = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), childRel);
      else if (entry.name === 'index.html' || entry.name === '404.html') {
        if (childRel === 'offline.html') continue;
        routes.push(`/${childRel.replace(/index\.html$/, '')}`);
      }
    }
  };
  walk(siteRoot);
  routes.sort();

  for (const theme of THEMES) {
    const page = await openPage(browser, { width: 1280, height: 900 }, theme);
    for (const route of routes) {
      try {
        await load(page, baseURL, route);
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => {
          window.__printPendingImages = [...document.querySelectorAll('.main-content img')]
            .filter((img) => !img.complete || img.naturalWidth === 0);
        });
        await page.emulateMediaType('print');
        await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
        const unpreparedImages = await page.evaluate(() => (window.__printPendingImages || [])
          .filter((img) => img.isConnected && !(img.getAttribute('src') || '').startsWith('data:'))
          .map((img) => img.getAttribute('src') || img.className || 'img'));
        if (unpreparedImages.length) {
          fail(`${theme} ${route}`, `lazy image not inlined before print (${unpreparedImages[0].slice(0, 80)})`);
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
        const result = await page.evaluate(collectPrintChecks);
        if (result.issues.length) {
          for (const issue of result.issues) fail(`${theme} ${route}`, issue);
        } else {
          pass();
        }
        await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
        await page.emulateMediaType(null);
      } catch (error) {
        fail(`${theme} ${route}`, error.message);
      }
    }
    await page.close();
  }
  return { failures, checks, routes: routes.length };
}

function auditBrokenLinks(root) {
  const failures = [];
  const htmlFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) htmlFiles.push(full);
    }
  };
  walk(root);

  const checked = new Set();
  const decodeHtml = (value) => value
    .replace(/&amp;/g, '&')
    .replace(/&#38;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"');
  const exists = (target) => {
    if (!fs.existsSync(target)) return false;
    const stat = fs.statSync(target);
    if (stat.isDirectory()) return fs.existsSync(path.join(target, 'index.html'));
    return true;
  };
  const isLocal = (href) => href &&
    !href.startsWith('#') &&
    !href.startsWith('//') &&
    !/^(https?:|mailto:|tel:|javascript:|data:)/i.test(href) &&
    !href.includes('{{');

  for (const file of htmlFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const html = fs.readFileSync(file, 'utf8');
    const attrRe = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
    let match;
    while ((match = attrRe.exec(html))) {
      const raw = decodeHtml(match[1] ?? match[2] ?? match[3] ?? '').trim();
      if (!isLocal(raw)) continue;
      const key = `${rel} -> ${raw}`;
      if (checked.has(key)) continue;
      checked.add(key);
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(raw, `http://local/${rel}`).pathname);
      } catch {
        failures.push(`[links] ${rel}: malformed href "${raw}"`);
        continue;
      }
      const candidates = [];
      if (pathname.endsWith('/')) candidates.push(path.join(root, pathname.slice(1), 'index.html'));
      else {
        candidates.push(path.join(root, pathname.slice(1)));
        candidates.push(path.join(root, pathname.slice(1), 'index.html'));
      }
      if (!candidates.some(exists)) failures.push(`[links] ${rel}: broken internal link "${raw}"`);
    }
  }
  return { failures, linksChecked: checked.size };
}

const { server, baseURL } = await startServer(siteRoot);
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });

  console.log(`Biforma UI audit — ${siteRoot}`);
  const matrix = await auditMatrix(browser, baseURL);
  const header = await auditHeaderWidths(browser, baseURL);
  const interactions = await auditInteractions(browser, baseURL);
  const anchors = await auditAnchors(browser, baseURL);
  const docsRoots = await auditDocsSections(browser, baseURL);
  const print = await auditPrint(browser, baseURL);
  const links = auditBrokenLinks(siteRoot);

  const allFailures = [...matrix.failures, ...header.failures, ...interactions.failures, ...anchors.failures, ...docsRoots.failures, ...print.failures, ...links.failures];
  if (allFailures.length) {
    console.log(`\nFailures (${allFailures.length}):`);
    for (const failure of allFailures) console.log(`  ✗ ${failure}`);
  }

  console.log(`\nPages checked: ${matrix.pagesChecked} (${ROUTES.length} routes × desktop/tablet/mobile × dark/light)`);
  console.log(`Max header search offset: ${matrix.metrics.maxSearchOffset.toFixed(1)}px`);
  console.log(`Max horizontal overflow: ${matrix.metrics.maxOverflow.toFixed(1)}px`);
  console.log(`Card titles underlined: ${matrix.metrics.cardTitlesUnderlined}`);
  console.log(`Footer link overlaps: ${matrix.metrics.footerLinksOverlap}`);
  console.log(`Header widths checked: ${header.maxOffset.toFixed(1)}px max offset, ${header.maxOverflow.toFixed(1)}px max overflow (768–1440px, EN/RU)`);
  console.log(`Interactive checks: ${interactions.checks - interactions.failures.length}/${interactions.checks} passed`);
  console.log(`Anchor scroll checks: ${anchors.checks - anchors.failures.length}/${anchors.checks} passed`);
  console.log(`Docs-root checks: ${docsRoots.checks - docsRoots.failures.length}/${docsRoots.checks} passed`);
  console.log(`Print checks: ${print.checks - print.failures.length}/${print.checks} passed (${print.routes} routes × dark/light)`);
  console.log(`Internal links checked: ${links.linksChecked}, broken: ${links.failures.length}`);

  if (allFailures.length) {
    console.log('\nUI audit failed.');
    process.exitCode = 1;
  } else {
    console.log('\nUI audit passed.');
  }
} finally {
  if (browser) await browser.close();
  server.close();
}
