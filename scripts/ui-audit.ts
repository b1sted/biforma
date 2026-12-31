#!/usr/bin/env node
/*
 * Biforma UI audit: serves exampleSite/public, drives system Chromium through
 * puppeteer-core, and verifies layout, component consistency, contrast and
 * interactive states across desktop/tablet/mobile, dark/light and EN/RU routes.
 *
 * Usage:
 *   node scripts/ui-audit.ts
 *   node scripts/ui-audit.ts --starter-only   # minimal sites without exampleSite fixtures
 *   npm --prefix scripts run audit:ui
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import type { Browser, Page } from 'puppeteer-core';

declare global {
  interface Window {
    __printPendingImages?: HTMLImageElement[];
    __searchClicks?: number;
    __searchScrolls?: number;
    __lastSearchClick?: string | null;
    __origSearchScrollIntoView?: typeof Element.prototype.scrollIntoView;
  }
}

interface Viewport {
  name?: string;
  width: number;
  height: number;
}

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface RectWithSize extends Rect {
  width: number;
  height: number;
}

interface PageMetrics {
  searchOffset: number | null;
  cardTitlesUnderlined: number;
  footerLinksOverlap: number;
}

interface PageCheckResult {
  issues: string[];
  metrics: PageMetrics;
}

interface AnchorMeasurement {
  scrollable: boolean;
  delta: number;
  expected: number;
  error: number;
  targetTop: number;
  headerBottom: number;
  containerTop: number | null;
}

interface SidebarTokens {
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textMuted: string;
  accentPrimary: string;
  bgTertiary: string;
  borderPrimary: string;
}

interface DocsRootInfo {
  key: string;
  tag: string;
  title: string;
  text: string;
  href: string;
  icon: boolean;
  active: boolean;
  ariaCurrent: string;
  hasFancyRoot: boolean;
  hasRootDetails: boolean;
  rootBorders: string[];
  rootBg: string;
  rootShadow: string;
  rootMarginTop: number;
  rootPaddingTop: number;
  rootBorderTopColor: string;
  linkBorders: string[];
  linkBg: string;
  linkShadow: string;
  linkColor: string;
  linkFontSize: string;
  linkFontWeight: string;
  linkLetterSpacing: string;
  linkTextTransform: string;
  nestedBorderLeft: string;
  nestedBorderLeftColor: string;
  hasNested: boolean;
  overviewLinks: number;
  ulCount: number;
  detailsCount: number;
}

interface SidebarNodeInfo {
  kind: 'section' | 'group' | 'page' | 'unknown';
  depth: number;
  title: string;
  text: string;
  href: string;
  active: boolean;
  ariaCurrent: string;
  color: string;
  background: string;
  fontWeight: string;
  borderLeftWidth: string;
  borderRightWidth: string;
  borderLeftColor: string;
  borderRightColor: string;
  paddingTop: string;
  paddingLeft: string;
  beforeContent: string;
  hasIcon: boolean;
  hasChevron: boolean;
  chevronColor: string;
  chevronTransform: string;
  expanded: string | null;
  ariaControls: string;
  controlsExists: boolean;
  controlsHidden: boolean | null;
  controlsBorderLeftWidth: string;
  controlsBorderLeftColor: string;
  rowHeight: number;
  linkHeight: number;
  toggleWidth: number;
  toggleHeight: number;
  toggleExists: boolean;
  toggleExpanded: string | null;
}

interface SidebarRootTitleAxis {
  root: string;
  active: boolean;
  left: number;
}

interface SidebarChevronAxis {
  root: string;
  left: number;
  right: number;
}

interface SidebarState {
  roots: DocsRootInfo[];
  nodes: SidebarNodeInfo[];
  rootTitleAxes: SidebarRootTitleAxis[];
  rootChevrons: SidebarChevronAxis[];
  sidebarVisible: boolean;
  drawerOpen: boolean;
  hrCount: number;
  sidebarOverflowY: string;
  activeCount: number;
  rootIconCount: number;
  articleIconCount: number;
  detailsCount: number;
  maxListDepth: number;
  tokens: SidebarTokens;
}

type RGBA = [number, number, number, number];

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const starterOnly = process.argv.includes('--starter-only');
const siteRoot = path.resolve(
  process.env.UI_AUDIT_SITE || path.join(repoRoot, starterOnly ? 'starter/public' : 'exampleSite/public'),
);

const FALLBACK_ROUTES = [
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
  '/categories/',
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
  '/ru/categories/',
  '/ru/rss/',
  '/ru/about/',
];

const DISCOVERED_ROUTES = discoverRoutes(siteRoot);
const ROUTES = DISCOVERED_ROUTES.length ? DISCOVERED_ROUTES : FALLBACK_ROUTES;

const VIEWPORTS: Viewport[] = [
  { name: 'desktop-wide', width: 1920, height: 1080 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'mobile-large', width: 430, height: 932 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'mobile-small', width: 375, height: 667 },
];

const THEMES = ['dark', 'light'];

function discoverRoutes(root: string): string[] {
  const routes: string[] = [];
  const walkDir = (dir: string, rel = ''): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'pagefind' || entry.name === 'css' || entry.name === 'js' || entry.name === 'fonts' || entry.name === 'images' || entry.name === 'icons') continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walkDir(path.join(dir, entry.name), childRel);
      } else if (entry.name.endsWith('.html')) {
        if (entry.name === 'offline.html') continue;
        const html = fs.readFileSync(path.join(dir, entry.name), 'utf8');
        if (/\bhttp-equiv\s*=\s*(?:"refresh"|'refresh'|refresh)/i.test(html)) continue;
        if (entry.name === 'index.html') routes.push(`/${childRel.replace(/index\.html$/, '')}`);
        else routes.push(`/${childRel}`);
      }
    }
  };
  walkDir(root);
  return [...new Set(routes)].sort();
}

function readIconIds(root: string): string[] {
  const svgPath = path.join(root, 'icons.svg');
  if (!fs.existsSync(svgPath)) return [];
  const svg = fs.readFileSync(svgPath, 'utf8');
  return [...svg.matchAll(/\bid\s*=\s*["'](icon-[A-Za-z0-9_-]+)["']/g)].map((match) => match[1] ?? '').filter(Boolean);
}

function auditIconReferences(root: string, iconIds: string[]): { failures: string[]; usesChecked: number } {
  const failures: string[] = [];
  const known = new Set(iconIds);
  if (!fs.existsSync(path.join(root, 'icons.svg'))) {
    failures.push(`[icons] missing built icons.svg in ${root}`);
    return { failures, usesChecked: 0 };
  }
  if (!known.size) failures.push('[icons] icons.svg contains no icon symbols');
  let usesChecked = 0;
  const decode = (value: string): string => value
    .replace(/&amp;/g, '&')
    .replace(/&#38;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"');
  const walkDir = (dir: string, rel = ''): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walkDir(path.join(dir, entry.name), childRel);
      } else if (entry.name.endsWith('.html')) {
        const html = fs.readFileSync(path.join(dir, entry.name), 'utf8');
        const useRe = /<use\b[^>]*\b(?:href|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi;
        let match: RegExpExecArray | null;
        while ((match = useRe.exec(html))) {
          const raw = decode(match[1] ?? match[2] ?? match[3] ?? '');
          if (!raw.includes('icons.svg#')) continue;
          usesChecked += 1;
          const id = raw.slice(raw.indexOf('icons.svg#') + 'icons.svg#'.length).split(/[?#]/)[0] ?? '';
          if (!known.has(id)) failures.push(`[icons] ${childRel}: <use> references missing symbol ${id}`);
        }
      }
    }
  };
  walkDir(root);
  return { failures, usesChecked };
}

const MIME: Record<string, string> = {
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

function findChromium(): string {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/snap/bin/chromium',
  ].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);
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

const fullFixture = fs.existsSync(path.join(siteRoot, 'docs/architecture/resolver/index.html')) &&
  fs.existsSync(path.join(siteRoot, 'guides/index.html'));
if (!fullFixture && !starterOnly) {
  console.error(`UI audit fixtures are missing under ${siteRoot}.`);
  console.error('Missing exampleSite fixtures (docs/architecture/resolver, guides).');
  console.error('Build exampleSite first or pass --starter-only explicitly for a minimal site such as starter/public.');
  process.exit(1);
}
const auditFull = fullFixture && !starterOnly;

function startServer(root: string): Promise<{ server: http.Server; baseURL: string }> {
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
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      resolve({ server, baseURL: `http://127.0.0.1:${port}` });
    });
  });
}

async function openPage(browser: Browser, viewport: Viewport, theme: string): Promise<Page> {
  const page = await browser.newPage();
  await page.setViewport({ width: viewport.width, height: viewport.height, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((selectedTheme: string) => {
    try {
      localStorage.setItem('theme', selectedTheme);
    } catch {}
  }, theme);
  page.setDefaultNavigationTimeout(20000);
  return page;
}

async function load(page: Page, baseURL: string, route: string, settle = 0) {
  const response = await page.goto(baseURL + route, { waitUntil: 'load' });
  // Stylesheets are promoted to rel=stylesheet by a deferred script, so the
  // load event can fire before the main CSS bundle has actually applied.
  await page.evaluate(async () => {
    // The deferred loader promotes preload links to rel=stylesheet. Wait
    // until every deferred link has been promoted and its stylesheet exposes
    // rules, otherwise a route can be audited in its unstyled critical state.
    const deadline = Date.now() + 3000;
    const allReady = () => {
      if (document.querySelector<HTMLLinkElement>('link[data-deferred-style]')) return false;
      const linkSheets = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
      if (!linkSheets.length) return false;
      return linkSheets.every((link) => link.sheet && link.sheet.cssRules && link.sheet.cssRules.length > 0);
    };
    while (!allReady() && Date.now() < deadline) {
      await new Promise<void>((resolve) => setTimeout(resolve, 25));
    }
    const sheets = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
    await Promise.all(sheets.map((link) => {
      const loaded = () => link.sheet && link.sheet.cssRules && link.sheet.cssRules.length > 0;
      if (loaded()) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const check = () => {
          if (loaded()) resolve();
        };
        link.addEventListener('load', check, { once: true });
        link.addEventListener('error', () => resolve(), { once: true });
        setTimeout(resolve, 1500);
      });
    }));
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    await document.fonts.ready;
    // Main CSS arrives through the deferred stylesheet loader. Elements with
    // a color/background transition animate from the critical style to the
    // final one for ~150ms; wait for those transitions to settle before
    // measuring contrast or geometry.
    if (typeof document.getAnimations === 'function') {
      const animDeadline = Date.now() + 400;
      while (Date.now() < animDeadline) {
        const running = document.getAnimations().filter((animation) => {
          if (animation.playState !== 'running') return false;
          const kind = animation.constructor?.name;
          return kind === 'CSSTransition' || kind === 'Animation';
        });
        if (!running.length) break;
        await new Promise<void>((resolve) => setTimeout(resolve, 25));
      }
    }
  });
  if (settle) await new Promise<void>((resolve) => setTimeout(resolve, settle));
  return response;
}

async function ensureImagesLoaded(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const images = [...document.images];
    await Promise.all(images.map((img) => {
      if (img.complete) return Promise.resolve();
      img.loading = 'eager';
      return new Promise<void>((resolve) => {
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

/*
 * Layout audit helpers. These functions are serialized and executed inside
 * the browser, so each one must be self-contained (no Node-scope helpers).
 */

interface LayoutAuditResult {
  spacing: string[];
  icons: string[];
  grids: string[];
}

function collectLayoutChecks(iconIds: string[], scopeSelector?: string): LayoutAuditResult {
  const spacing: string[] = [];
  const icons: string[] = [];
  const grids: string[] = [];
  const MIN_GAP = 8;
  const MAX_GAP = 120;

  const styleOf = (el: Element): CSSStyleDeclaration => getComputedStyle(el);
  const hidden = (el: Element): boolean => {
    if (el.matches('.visually-hidden, .pagefind-language, .define-math-templates, template, script, style, [hidden], .offline-banner')) {
      return true;
    }
    let node: Element | null = el;
    while (node && node !== document.documentElement) {
      if (node.matches('template, .visually-hidden, .pagefind-language, [hidden]')) return true;
      const style = styleOf(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return true;
      node = node.parentElement;
    }
    return false;
  };
  const visible = (el: Element | null): boolean => {
    if (!el || !el.isConnected || hidden(el)) return false;
    const style = styleOf(el);
    if (parseFloat(style.opacity) <= 0.01) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const describe = (el: Element): string => {
    const tag = el.tagName.toLowerCase();
    const cls = (el.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.');
    return `${tag}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''}`;
  };
  const rowChildren = (container: Element): Element[] =>
    [...container.children].filter((child) => {
      if (!visible(child)) return false;
      const style = styleOf(child);
      return style.position !== 'absolute' && style.position !== 'fixed';
    });

  const checkPair = (
    label: string,
    prev: Element,
    next: Element,
    opts: { min?: number; max?: number } = {},
  ): void => {
    const min = opts.min ?? MIN_GAP;
    const max = opts.max ?? MAX_GAP;
    const a = prev.getBoundingClientRect();
    const b = next.getBoundingClientRect();
    const horizontalOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5;
    if (b.top < a.bottom - 0.5) {
      // Side-by-side items in the same row are not a vertical gap.
      if (Math.abs(b.top - a.top) < 2 || !horizontalOverlap) return;
      spacing.push(`${label}: blocks overlap vertically (${(b.top - a.bottom).toFixed(1)}px) between ${describe(prev)} -> ${describe(next)}`);
      return;
    }
    const gap = b.top - a.bottom;
    if (gap < min - 0.5) {
      spacing.push(`${label}: gap ${gap.toFixed(1)}px < ${min}px between ${describe(prev)} -> ${describe(next)}`);
    } else if (gap > max + 0.5) {
      spacing.push(`${label}: excessive gap ${gap.toFixed(1)}px between ${describe(prev)} -> ${describe(next)}`);
    }
  };

  const checkStack = (container: Element, label: string, opts: { min?: number; max?: number } = {}): void => {
    const children = rowChildren(container);
    for (let i = 1; i < children.length; i += 1) {
      const prev = children[i - 1];
      const next = children[i];
      if (!prev || !next) continue;
      checkPair(label, prev, next, opts);
    }
  };

  const nextVisibleSibling = (el: Element): Element | null => {
    let node = el.nextElementSibling;
    while (node) {
      if (visible(node)) return node;
      node = node.nextElementSibling;
    }
    return null;
  };

  const roots: Element[] = [];
  if (scopeSelector) {
    for (const el of document.querySelectorAll(scopeSelector)) {
      if (visible(el)) roots.push(el);
    }
    if (!roots.length) return { spacing, icons, grids };
  } else {
    roots.push(document.documentElement);
  }

  const scopedAll = (selector: string): Element[] => {
    if (!scopeSelector) return [...document.querySelectorAll(selector)];
    const found: Element[] = [];
    for (const el of scopeSelector ? document.querySelectorAll(scopeSelector) : []) {
      if (el.matches(selector)) found.push(el);
      for (const nested of el.querySelectorAll(selector)) found.push(nested);
    }
    return [...new Set(found)];
  };

  if (scopeSelector) {
    // Modal bodies are checked while open in auditInteractions.
    checkStack(roots[0]!, `.${scopeSelector.replace(/^\./, '')} > *`, { min: MIN_GAP, max: 96 });
    for (const details of roots[0]!.querySelectorAll('details')) {
      if (!(details as HTMLDetailsElement).open) continue;
      checkStack(details, `${scopeSelector} details[open] > *`, { min: MIN_GAP, max: 96 });
    }
  } else {
    for (const container of scopedAll('.landing')) checkStack(container, '.landing > *', { max: 120 });
    for (const container of scopedAll('.landing-section-head')) {
      if (!visible(container)) continue;
      const next = nextVisibleSibling(container);
      if (next) checkPair('.landing-section-head -> next', container, next, { max: 120 });
    }
    for (const container of scopedAll('.landing-split-copy')) {
      if (visible(container)) checkStack(container, '.landing-split-copy > *', { max: 64 });
    }
    for (const container of scopedAll('.landing-final')) {
      if (visible(container)) checkStack(container, '.landing-final > *', { max: 96 });
    }
    for (const container of scopedAll('.landing-faq')) {
      if (visible(container)) checkStack(container, '.landing-faq > *', { max: 64 });
    }
    for (const container of scopedAll('.main-content-body')) {
      if (visible(container)) checkStack(container, '.main-content-body > *', { max: 120 });
    }
    // A page header keeps an explicit minimum clearance to the blog feed that
    // follows it, even when a visually hidden heading sits in between or the
    // feed is wrapped by .blog-home-wrapper. The blog home without a header
    // does not produce this pair.
    for (const header of scopedAll('.page-header')) {
      if (!visible(header)) continue;
      const next = nextVisibleSibling(header);
      let feed: Element | null = null;
      if (next?.matches('.blog-bento-feed')) {
        feed = next;
      } else if (next?.matches('.blog-home-wrapper')) {
        feed = next.querySelector(':scope > .blog-bento-feed');
      }
      if (feed && visible(feed)) {
        checkPair('.page-header -> .blog-bento-feed', header, feed, { min: 16, max: 120 });
      }
    }
    for (const container of scopedAll('.section-toolbar')) {
      if (!visible(container)) continue;
      const next = nextVisibleSibling(container);
      if (next) checkPair('.section-toolbar -> next', container, next, { max: 120 });
    }
    for (const header of scopedAll('.section-group-block.expanded .section-group-header')) {
      if (!visible(header)) continue;
      const block = header.closest('.section-group-block');
      const card = block?.querySelector('.section-group-content .article-card, .section-group-content .docs-list-item');
      if (card && visible(card)) checkPair('.section-group-header -> cards', header, card, { max: 64 });
    }
    for (const container of scopedAll('.section-groups')) {
      if (visible(container)) checkStack(container, '.section-groups > *', { max: 64 });
    }
    for (const container of scopedAll('.article')) {
      if (visible(container)) checkStack(container, '.article > *', { max: 120 });
    }
    for (const container of scopedAll('.about-intro')) {
      if (visible(container)) checkStack(container, '.about-intro > *', { max: 96 });
    }
    for (const container of scopedAll('.about-bio-group')) {
      if (visible(container)) checkStack(container, '.about-bio-group > *', { max: 64 });
    }
    for (const container of scopedAll('.modal-body, .define-modal-body')) {
      if (visible(container)) checkStack(container, '.modal-body > *', { max: 96 });
    }

    // Grid card streams: compare the gap between adjacent rows. Single-column
    // grids are row-stacks too, so this covers mobile as well as desktop.
    const gridSelectors = [
      '.section-articles',
      '.sections-grid',
      '.blog-sections-grid',
      '.blog-catalog-grid',
      '.blog-categories-grid',
      '.blog-courses-grid',
      '.suggestions-grid',
      '.rss-feeds-grid',
      '.rss-subfeeds-grid',
      '.landing-install-grid',
      '.landing-projects',
      '.landing-why',
      '.card-grid',
    ].join(', ');
    for (const grid of scopedAll(gridSelectors)) {
      if (!visible(grid)) continue;
      const style = styleOf(grid);
      if (style.display !== 'grid') continue;
      const cards = rowChildren(grid);
      if (cards.length < 2) continue;
      const rows: Array<{ top: number; bottom: number; children: Element[] }> = [];
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        let row = rows.find((candidate) => Math.abs(candidate.top - rect.top) < 2);
        if (!row) {
          row = { top: rect.top, bottom: rect.bottom, children: [] };
          rows.push(row);
        }
        row.bottom = Math.max(row.bottom, rect.bottom);
        row.children.push(card);
      }
      rows.sort((a, b) => a.top - b.top);
      for (let i = 1; i < rows.length; i += 1) {
        const prevRow = rows[i - 1];
        const row = rows[i];
        if (!prevRow || !row) continue;
        const gap = row.top - prevRow.bottom;
        const label = `${describe(grid)} row gap`;
        if (gap < MIN_GAP - 0.5) spacing.push(`${label}: ${gap.toFixed(1)}px < ${MIN_GAP}px between card rows`);
        else if (gap > MAX_GAP + 0.5) spacing.push(`${label}: excessive ${gap.toFixed(1)}px between card rows`);
      }
    }
  }

  // Blog bento rows must fill the full grid width on every breakpoint; an
  // orphaned span leaves a visible hole on the right edge of its row.
  for (const grid of scopedAll('.blog-bento-feed')) {
    if (!visible(grid)) continue;
    const style = styleOf(grid);
    if (style.display !== 'grid') continue;
    const cards = rowChildren(grid);
    if (!cards.length) continue;
    const gridRect = grid.getBoundingClientRect();
    const contentLeft = gridRect.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const contentRight = gridRect.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
    const rows: Array<{ top: number; left: number; right: number }> = [];
    for (const card of cards) {
      const box = card.getBoundingClientRect();
      let row = rows.find((candidate) => Math.abs(candidate.top - box.top) < 2);
      if (!row) {
        row = { top: box.top, left: box.left, right: box.right };
        rows.push(row);
      }
      row.left = Math.min(row.left, box.left);
      row.right = Math.max(row.right, box.right);
    }
    for (const row of rows) {
      if (row.left > contentLeft + 1.5 || row.right < contentRight - 1.5) {
        const leftGap = Math.round(row.left - contentLeft);
        const rightGap = Math.round(contentRight - row.right);
        grids.push(`${describe(grid)} has an unfilled row (${leftGap}px left, ${rightGap}px right)`);
        break;
      }
    }
  }

  // Grid template validation for docs sections.
  if (!scopeSelector) {
    for (const grid of document.querySelectorAll('.section-articles--docs')) {
      if (!visible(grid)) continue;
      const style = styleOf(grid);
      if (style.display !== 'grid') continue;
      const cards = rowChildren(grid);
      if (cards.length < 2 || window.innerWidth < 769) continue;
      const tracks = style.gridTemplateColumns.split(/\s+/).filter((part) => parseFloat(part) > 1);
      if (tracks.length < 2) {
        grids.push(`docs grid has ${tracks.length} column(s) at desktop (${style.gridTemplateColumns})`);
        continue;
      }
      const first = cards[0]?.getBoundingClientRect();
      const second = cards[1]?.getBoundingClientRect();
      if (!first || !second) continue;
      if (Math.abs(first.top - second.top) > 2 || second.left <= first.left + 1) {
        grids.push('docs grid with 2+ cards is stacked in one column instead of two equal columns');
      }
    }
  }

  // Icon sprite and visibility checks. Sprite id existence is checked even
  // for icons inside closed drawers/templates; rendering is checked for the
  // currently visible elements (and open modal bodies via scopeSelector).
  const known = new Set(iconIds);
  const iconIssue = (message: string): void => {
    if (!icons.includes(message)) icons.push(message);
  };
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const parseColor = (value: string): [number, number, number, number] => {
    const rgb = value.match(/rgba?\(([^)]+)\)/);
    if (rgb) {
      const parts = (rgb[1] ?? '').split(/[,\s/]+/).map(Number);
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    }
    const srgb = value.match(/color\(srgb\s+([^)]+)\)/);
    if (srgb) {
      const parts = (srgb[1] ?? '').replace(/\//g, ' ').split(/\s+/).filter(Boolean).map(Number);
      return [(parts[0] ?? 0) * 255, (parts[1] ?? 0) * 255, (parts[2] ?? 0) * 255, parts[3] ?? 1];
    }
    if (ctx && value && value !== 'transparent' && value !== 'none') {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000000';
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, (data[3] ?? 0) / 255];
    }
    return [0, 0, 0, 0];
  };
  const blendColor = (fg: [number, number, number, number], bg: [number, number, number, number]): [number, number, number, number] => {
    const alpha = fg[3];
    return [fg[0] * alpha + bg[0] * (1 - alpha), fg[1] * alpha + bg[1] * (1 - alpha), fg[2] * alpha + bg[2] * (1 - alpha), 1];
  };
  const lum = (color: [number, number, number, number]): number => {
    const channel = (value: number): number => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
  };
  const contrast = (a: [number, number, number, number], b: [number, number, number, number]): number => {
    const l1 = lum(a);
    const l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const effectiveBackground = (el: Element): [number, number, number, number] => {
    const layers: Array<[number, number, number, number]> = [];
    let node: Element | null = el;
    while (node) {
      const bg = parseColor(styleOf(node).backgroundColor);
      if (bg[3] > 0) layers.push(bg);
      node = node.parentElement;
    }
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    let base: [number, number, number, number] = parseColor(styleOf(document.body).backgroundColor);
    if (base[3] < 1) base = isLight ? [248, 248, 248, 1] : [13, 13, 13, 1];
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i];
      if (layer) base = blendColor(layer, base);
    }
    return base;
  };
  const opacityOf = (el: Element): number => {
    let value = 1;
    let node: Element | null = el;
    while (node && node !== document.documentElement) {
      value *= parseFloat(styleOf(node).opacity || '1');
      node = node.parentElement;
    }
    return value;
  };

  const useNodes = scopeSelector
    ? [...new Set(roots.flatMap((root) => [...root.querySelectorAll('use')]))]
    : [...document.querySelectorAll('use')];
  for (const use of useNodes) {
    const href = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
    if (!href.includes('icons.svg#')) continue;
    const id = href.slice(href.indexOf('icons.svg#') + 'icons.svg#'.length);
    if (!known.has(id)) {
      iconIssue(`missing icon sprite symbol ${id}`);
      continue;
    }
    const svg = use.closest('svg');
    if (!svg) {
      iconIssue(`icon ${id} has no svg wrapper`);
      continue;
    }
    if (hidden(svg)) continue;
    const svgRect = svg.getBoundingClientRect();
    if (svgRect.width <= 0 || svgRect.height <= 0) {
      iconIssue(`zero-size icon ${id} (${describe(svg)} ${svgRect.width.toFixed(1)}×${svgRect.height.toFixed(1)})`);
      continue;
    }
    const useRect = use.getBoundingClientRect();
    if (useRect.width <= 0 && useRect.height <= 0) {
      iconIssue(`empty icon shape ${id} (${describe(svg)})`);
    }
    const opacity = opacityOf(svg);
    // Hover/focus-revealed affordances are intentionally opacity 0 until the
    // user interacts with their parent card or heading.
    const hoverRevealed = Boolean(svg.closest('.project-meta-screenshot-hint, .project-infobox-image-hint, .project-shot-hint, .heading-anchor-link'));
    if (opacity < 0.1 && !hoverRevealed) {
      iconIssue(`invisible icon ${id} (opacity ${opacity.toFixed(2)})`);
    }
    const color = parseColor(styleOf(svg).color);
    if (color[3] < 0.1) {
      iconIssue(`transparent icon ${id} (${styleOf(svg).color})`);
    } else {
      const bg = effectiveBackground(svg);
      const ratio = contrast(blendColor(color, bg), bg);
      if (ratio < 3) {
        iconIssue(`low-contrast icon ${id} (${ratio.toFixed(2)}:1, ${styleOf(svg).color})`);
      }
    }
  }

  // Sidebar disclosure chevrons must stay visible and use the sprite.
  if (!scopeSelector) {
    for (const chevron of document.querySelectorAll('.sidebar-chevron')) {
      const sidebar = chevron.closest('#sidebar');
      if (sidebar && hidden(sidebar)) continue;
      if (hidden(chevron)) {
        iconIssue('sidebar disclosure chevron is hidden');
        continue;
      }
      const svg = chevron.querySelector('svg.ui-icon');
      if (!svg) {
        iconIssue('sidebar disclosure chevron missing svg.ui-icon');
        continue;
      }
      const rect = svg.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) {
        iconIssue(`sidebar disclosure chevron too small (${rect.width.toFixed(1)}×${rect.height.toFixed(1)})`);
      }
      const opacity = opacityOf(svg);
      if (opacity < 0.5) iconIssue(`sidebar disclosure chevron too transparent (opacity ${opacity.toFixed(2)})`);
    }
  }

  return { spacing, icons, grids };
}

/* Runs inside the browser for every route × viewport × theme. */
function collectPageChecks(fullFixture = true): PageCheckResult {
  const issues: string[] = [];
  const metrics: PageMetrics = {
    searchOffset: null,
    cardTitlesUnderlined: 0,
    footerLinksOverlap: 0,
  };

  // Canvas-derived optical cap-height measurements carry sub-pixel font
  // rounding noise. Allow a 2px visual tolerance instead of papering over it
  // with fractional negative margins in CSS.
  const TOP_TOLERANCE = 2;

  const visible = (el: Element | null): boolean => {
    if (!el) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const rectOf = (el: Element): RectWithSize => {
    const rect = el.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
  };
  // Effective hit area including an absolutely positioned ::before/::after
  // touch extension (used by compact breadcrumb links on touch screens).
  const touchRectOf = (el: Element): RectWithSize => {
    const base = rectOf(el);
    let touch: RectWithSize = { ...base };
    for (const pseudo of ['::before', '::after']) {
      const style = getComputedStyle(el, pseudo);
      const content = style.content;
      if (!content || content === 'none' || content === 'normal') continue;
      if (style.position !== 'absolute' && style.position !== 'fixed') continue;
      const num = (value: string): number | null => {
        const n = parseFloat(value);
        return Number.isFinite(n) ? n : null;
      };
      const top = num(style.top);
      const bottom = num(style.bottom);
      const left = num(style.left);
      const right = num(style.right);
      let topEdge = top !== null ? base.top + top : base.top;
      let bottomEdge = bottom !== null ? base.bottom - bottom : base.bottom;
      let leftEdge = left !== null ? base.left + left : base.left;
      let rightEdge = right !== null ? base.right - right : base.right;
      const width = num(style.width);
      const height = num(style.height);
      if (top === null && bottom === null && height !== null) bottomEdge = topEdge + height;
      if (left === null && right === null && width !== null) rightEdge = leftEdge + width;
      touch = {
        ...touch,
        left: Math.min(touch.left, leftEdge),
        right: Math.max(touch.right, rightEdge),
        top: Math.min(touch.top, topEdge),
        bottom: Math.max(touch.bottom, bottomEdge),
      };
      touch.width = touch.right - touch.left;
      touch.height = touch.bottom - touch.top;
    }
    return touch;
  };
  const meetsTouchTarget = (el: Element, min = 44): boolean => {
    const r = touchRectOf(el);
    return r.width >= min - 0.5 && r.height >= min - 0.5;
  };
  // Content-box top: getBoundingClientRect() returns the border box, and the
  // element's own margin already positions that border box in flow. Adding
  // border and padding yields the content box top; margin is therefore
  // accounted for through the border-box position.
  const contentBoxTop = (el: Element): number => {
    const style = getComputedStyle(el);
    return rectOf(el).top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
  };

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1;
  colorCanvas.height = 1;
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const parseColor = (value: unknown): RGBA => {
    const text = String(value);
    const rgb = text.match(/rgba?\(([^)]+)\)/);
    if (rgb) {
      const parts = (rgb[1] ?? '').split(/[,\s/]+/).map(Number);
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    }
    const srgb = text.match(/color\(srgb\s+([^)]+)\)/);
    if (srgb) {
      const parts = (srgb[1] ?? '').replace(/\//g, ' ').split(/\s+/).filter(Boolean).map(Number);
      return [(parts[0] ?? 0) * 255, (parts[1] ?? 0) * 255, (parts[2] ?? 0) * 255, parts[3] ?? 1];
    }
    if (colorCtx && text && text !== 'transparent' && text !== 'none') {
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = '#000000';
      colorCtx.fillStyle = text;
      colorCtx.fillRect(0, 0, 1, 1);
      const data = colorCtx.getImageData(0, 0, 1, 1).data;
      return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, (data[3] ?? 0) / 255];
    }
    return [0, 0, 0, 0];
  };

  const blend = (fg: RGBA, bg: RGBA): RGBA => {
    const alpha = fg[3];
    return [fg[0] * alpha + bg[0] * (1 - alpha), fg[1] * alpha + bg[1] * (1 - alpha), fg[2] * alpha + bg[2] * (1 - alpha), 1];
  };

  const luminance = (color: RGBA): number => {
    const channel = (value: number): number => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
  };

  const contrast = (a: RGBA, b: RGBA): number => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const effectiveBackground = (el: Element): RGBA => {
    const layers: RGBA[] = [];
    let node: Element | null = el;
    while (node) {
      const bg = parseColor(getComputedStyle(node).backgroundColor);
      if (bg[3] > 0) layers.push(bg);
      node = node.parentElement;
    }
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    let base: RGBA = parseColor(getComputedStyle(document.body).backgroundColor);
    if (base[3] < 1) base = isLight ? [248, 248, 248, 1] : [13, 13, 13, 1];
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (layer) base = blend(layer, base);
    }
    return base;
  };

  const describe = (el: Element): string => {
    const tag = el.tagName.toLowerCase();
    const cls = (el.getAttribute('class') || '').trim().split(/\s+/).slice(0, 3).join('.');
    return `${tag}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''}`;
  };
  const hiddenVisual = (el: Element): boolean => !!el.closest('.visually-hidden, .pagefind-language, .define-math-templates, template, script, style, [hidden], .offline-banner');
  const leafVisual = (el: Element): boolean => {
    if (el.matches('img, svg, picture, video, canvas, iframe, button, a, input, select, textarea, summary, hr')) return true;
    const style = getComputedStyle(el);
    if (parseColor(style.backgroundColor)[3] > 0) return true;
    if (parseFloat(style.borderTopWidth) > 0 || parseFloat(style.borderLeftWidth) > 0 ||
        parseFloat(style.borderRightWidth) > 0 || parseFloat(style.borderBottomWidth) > 0) return true;
    if (style.backgroundImage !== 'none' || style.boxShadow !== 'none') return true;
    return [...el.childNodes].some((node) => node.nodeType === 3 && Boolean(node.textContent?.trim()));
  };

  const isTransparentColor = (value: string): boolean => parseColor(value)[3] <= 0.001;
  const hasOwnSurface = (el: Element): boolean => {
    const style = getComputedStyle(el);
    if (!isTransparentColor(style.backgroundColor)) return true;
    const widths = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth]
      .map((value) => parseFloat(value) || 0);
    const colors = [style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor];
    return widths.some((width, index) => width > 0 && !isTransparentColor(colors[index] || ''));
  };
  // Visible ink box: text glyph rects plus icon/image rects plus any visible
  // border/background surface (including nested controls). Transparent borders
  // and padding never count as a visible edge.
  const inkOf = (root: Element): RectWithSize | null => {
    if (!visible(root) || hiddenVisual(root)) return null;
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    const add = (r: { left: number; right: number; top: number; bottom: number }): void => {
      if (r.right - r.left <= 0.05 || r.bottom - r.top <= 0.05) return;
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
      top = Math.min(top, r.top);
      bottom = Math.max(bottom, r.bottom);
    };
    const walk = (el: Element): void => {
      if (!visible(el) || hiddenVisual(el)) return;
      if (hasOwnSurface(el)) add(el.getBoundingClientRect());
      if (el.matches('svg, img, input, textarea, select, canvas')) add(el.getBoundingClientRect());
      for (const node of Array.from(el.childNodes)) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        if (!node.textContent || !node.textContent.trim()) continue;
        const parent = node.parentElement;
        if (!parent || !visible(parent) || hiddenVisual(parent)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of Array.from(range.getClientRects())) add(rect);
      }
      for (const child of Array.from(el.children)) walk(child);
    };
    walk(root);
    if (!Number.isFinite(left)) return null;
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  };
  const firstTextRect = (root: Element): RectWithSize | null => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.textContent && node.textContent.trim()) {
        const parent = node.parentElement;
        if (parent && visible(parent) && !hiddenVisual(parent)) {
          const range = document.createRange();
          range.selectNodeContents(node);
          const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.05 && r.height > 0.05);
          if (rects.length) {
            const first = rects[0]!;
            return {
              left: first.left,
              right: first.right,
              top: first.top,
              bottom: first.bottom,
              width: first.width,
              height: first.height,
            };
          }
        }
      }
      node = walker.nextNode();
    }
    return null;
  };
  const baselineOf = (style: CSSStyleDeclaration, contentTop: number): number => {
    const fontSize = parseFloat(style.fontSize) || 14;
    const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.21;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return contentTop + lineHeight / 2;
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
    const metrics = ctx.measureText('Hg');
    const ascent = metrics.fontBoundingBoxAscent || fontSize * 0.8;
    const descent = metrics.fontBoundingBoxDescent || fontSize * 0.2;
    return contentTop + (lineHeight - (ascent + descent)) / 2 + ascent;
  };
  const contentBoxOf = (el: Element): RectWithSize => {
    const r = rectOf(el);
    const style = getComputedStyle(el);
    const left = r.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const right = r.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
    const top = r.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
    const bottom = r.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom);
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  };
  const firstVisibleChildOf = (root: Element): Element | null =>
    Array.from(root.children).find((child) => visible(child) && !hiddenVisual(child)) || null;
  const lastVisibleChildOf = (root: Element): Element | null =>
    [...root.children].reverse().find((child) => visible(child) && !hiddenVisual(child)) || null;

  // Optical top of the first line of text: the cap-height line, not the line
  // box. Uses the loaded font's ascent/descent/cap ratios so half-leading and
  // the ascender gap inside the box are excluded.
  const fontMetricsCache = new Map<string, { cap: number; ascent: number; descent: number }>();
  const capMetricsFor = (style: CSSStyleDeclaration): { cap: number; ascent: number; descent: number } => {
    const key = `${style.fontStyle}|${style.fontWeight}|${style.fontFamily}`;
    const cached = fontMetricsCache.get(key);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const size = 1000;
    if (!ctx) return { cap: 0, ascent: 0, descent: 0 };
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
    const cap = ctx.measureText('H');
    const full = ctx.measureText('Hg');
    const metrics = {
      cap: cap.actualBoundingBoxAscent / size,
      ascent: full.fontBoundingBoxAscent / size,
      descent: full.fontBoundingBoxDescent / size,
    };
    fontMetricsCache.set(key, metrics);
    return metrics;
  };
  const opticalTextTop = (el: Element): number => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const fontSize = parseFloat(style.fontSize);
    const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.21;
    const metrics = capMetricsFor(style);
    const borderTop = parseFloat(style.borderTopWidth);
    const paddingTop = parseFloat(style.paddingTop);
    const contentTop = rect.top + borderTop + paddingTop;
    let lineTop = contentTop;
    if ((style.display === 'flex' || style.display === 'inline-flex') && style.alignItems === 'center') {
      const contentHeight = rect.height - borderTop - parseFloat(style.borderBottomWidth) - paddingTop - parseFloat(style.paddingBottom);
      lineTop += Math.max(0, (contentHeight - lineHeight) / 2);
    }
    const baseline = lineTop + (lineHeight - (metrics.ascent + metrics.descent) * fontSize) / 2 + metrics.ascent * fontSize;
    return baseline - metrics.cap * fontSize;
  };
  const opticalBreadcrumbTop = (crumbs: Element): number => {
    const candidates: number[] = [];
    const icon = crumbs.querySelector<HTMLElement>('.breadcrumb svg');
    if (icon && visible(icon)) {
      const r = rectOf(icon);
      // The home path's stroke starts 1 viewBox unit (of 24) below the top.
      candidates.push(r.top + r.height / 24);
    }
    for (const el of crumbs.querySelectorAll<HTMLElement>('.breadcrumb, .breadcrumb-current, .breadcrumb-sep')) {
      if (!visible(el) || !el.textContent?.trim()) continue;
      candidates.push(opticalTextTop(el));
    }
    return candidates.length ? Math.min(...candidates) : rectOf(crumbs).top;
  };
  const visualTopOf = (el: Element): number => {
    if (el.matches('.breadcrumbs')) return opticalBreadcrumbTop(el);
    if (el.matches('.toc-title')) return opticalTextTop(el);
    return rectOf(el).top;
  };
  const topmostVisualTop = (root: Element): number => {
    let best = Infinity;
    const visit = (el: Element): void => {
      for (const child of Array.from(el.children)) {
        if (!visible(child) || hiddenVisual(child)) continue;
        if (window.innerWidth > 1024 && child.matches('.breadcrumbs')) {
          const top = opticalBreadcrumbTop(child);
          if (top < best) best = top;
          continue;
        }
        if (leafVisual(child)) {
          const style = getComputedStyle(child);
          const isFramed = child.matches('img, svg, picture, video, canvas, iframe, hr') ||
            parseColor(style.backgroundColor)[3] > 0 ||
            parseFloat(style.borderTopWidth) > 0 ||
            parseFloat(style.borderLeftWidth) > 0 ||
            parseFloat(style.borderRightWidth) > 0 ||
            parseFloat(style.borderBottomWidth) > 0 ||
            style.backgroundImage !== 'none' ||
            style.boxShadow !== 'none';
          const rect = child.getBoundingClientRect();
          // A framed element aligns by its border box. A text/icon leaf aligns
          // by its content box, so hidden padding-top cannot slip through.
          const top = isFramed
            ? rect.top
            : rect.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
          if (top < best) best = top;
        } else {
          visit(child);
        }
      }
    };
    visit(root);
    return Number.isFinite(best) ? best : root.getBoundingClientRect().top;
  };
  const firstVisibleChild = (root: Element): Element | null => [...root.children].find((child) => visible(child) && !hiddenVisual(child)) || null;

  // 1. Horizontal overflow.
  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth > window.innerWidth + 0.5) {
    issues.push(`horizontal overflow ${scrollWidth}px > ${window.innerWidth}px`);
  }
  if (document.body.scrollWidth > window.innerWidth + 0.5) {
    issues.push(`body horizontal overflow ${document.body.scrollWidth}px > ${window.innerWidth}px`);
  }

  // 1a-0. Top alignment on desktop: the sidebar, main content and TOC columns
  // all share padding-top: var(--content-top-offset), so their content boxes
  // and the top of .profile-block.sidebar-block sit on one line. The profile
  // card's own border/padding must not push the main column down. Text-only
  // headers (breadcrumbs, TOC title) trim their half-leading so visible cap
  // lines sit on that same line. Pages without a profile link (docs, starter)
  // follow the identical offset.
  const headerEl = document.querySelector<HTMLElement>('.header');
  if (headerEl && window.innerWidth >= 1025) {
    const headerBounds = headerEl.getBoundingClientRect();
    if (Math.abs(headerBounds.right - window.innerWidth) > 0.5) {
      issues.push(`header right edge stops ${(window.innerWidth - headerBounds.right).toFixed(1)}px short of viewport`);
    }
    if (document.documentElement.offsetWidth !== window.innerWidth) {
      issues.push(`documentElement.offsetWidth ${document.documentElement.offsetWidth}px != innerWidth ${window.innerWidth}px`);
    }
    if (document.documentElement.scrollHeight > document.documentElement.clientHeight + 0.5) {
      issues.push(`desktop document scrolls (${document.documentElement.scrollHeight}px > ${document.documentElement.clientHeight}px)`);
    }
  }
  const bodyEl = document.querySelector<HTMLElement>('.main-content-body');
  const sidebarEl = document.querySelector<HTMLElement>('#sidebar');
  const sidebarVisible = !!sidebarEl && visible(sidebarEl) && rectOf(sidebarEl).left >= -0.5;
  if (bodyEl && window.innerWidth > 1024) {
    const rootStyle = getComputedStyle(document.documentElement);
    const contentTopOffset = parseFloat(rootStyle.getPropertyValue('--content-top-offset')) || 0;
    const checkTopOffset = (el: Element | null, label: string): void => {
      if (!el || !visible(el)) return;
      const paddingTop = parseFloat(getComputedStyle(el).paddingTop) || 0;
      if (Math.abs(paddingTop - contentTopOffset) > 0.5) {
        issues.push(`${label} top padding ${paddingTop.toFixed(1)} differs from --content-top-offset ${contentTopOffset.toFixed(1)}`);
      }
    };
    const bodyContentTop = contentBoxTop(bodyEl);
    let reference = bodyContentTop;
    let profileBlockTop: number | null = null;
    if (sidebarVisible) {
      const sidebarContentTop = contentBoxTop(sidebarEl);
      if (Math.abs(sidebarContentTop - bodyContentTop) > TOP_TOLERANCE) {
        issues.push(`sidebar/content top padding mismatch (${sidebarContentTop.toFixed(1)} vs ${bodyContentTop.toFixed(1)})`);
      }
      checkTopOffset(sidebarEl, 'sidebar');
      reference = sidebarContentTop;
      const profileBlock = sidebarEl.querySelector<HTMLElement>('.profile-block.sidebar-block, .profile-block');
      if (profileBlock && visible(profileBlock)) {
        profileBlockTop = rectOf(profileBlock).top;
        if (Math.abs(profileBlockTop - sidebarContentTop) > TOP_TOLERANCE) {
          issues.push(`profile block off sidebar top line (${profileBlockTop.toFixed(1)} vs ${sidebarContentTop.toFixed(1)})`);
        }
      }
      const profileHeader = sidebarEl.querySelector<HTMLElement>('a.profile-header.profile-header-link');
      if (profileHeader && visible(profileHeader)) {
        const profileHeaderTop = rectOf(profileHeader).top;
        if (Math.abs(profileHeaderTop - sidebarContentTop) > TOP_TOLERANCE) {
          issues.push(`profile header off sidebar top line (${profileHeaderTop.toFixed(1)} vs ${sidebarContentTop.toFixed(1)})`);
        }
      }
      const firstSidebarVisual = topmostVisualTop(sidebarEl);
      if (Math.abs(firstSidebarVisual - sidebarContentTop) > TOP_TOLERANCE) {
        issues.push(`sidebar first item off top line (${firstSidebarVisual.toFixed(1)} vs ${sidebarContentTop.toFixed(1)})`);
      }
    }
    checkTopOffset(bodyEl, 'main content');
    const firstBodyChild = firstVisibleChild(bodyEl);
    const contentTop = topmostVisualTop(bodyEl);
    if (Math.abs(contentTop - reference) > TOP_TOLERANCE) {
      issues.push(`content first block off top line (${contentTop.toFixed(1)} vs ${reference.toFixed(1)})`);
    }
    if (firstBodyChild) {
      const firstChildTop = visualTopOf(firstBodyChild);
      if (Math.abs(firstChildTop - reference) > TOP_TOLERANCE) {
        issues.push(`content first visible child off top line (${describe(firstBodyChild)} ${firstChildTop.toFixed(1)} vs ${reference.toFixed(1)})`);
      }
    }
    // Blog home: the first bento hero card starts on the same top line as the
    // sidebar profile block (1px exact box-edge tolerance).
    const blogHero = document.querySelector<HTMLElement>('.main-content-body .blog-home-wrapper .blog-bento-hero');
    const blogHomeWrapper = blogHero?.closest<HTMLElement>('.blog-home-wrapper') ?? null;
    const precedingContent = blogHomeWrapper
      ? [...bodyEl.children].some((child) => child !== blogHomeWrapper && visible(child) && !hiddenVisual(child))
      : true;
    if (blogHero && blogHomeWrapper && !precedingContent && visible(blogHero)) {
      const heroTop = rectOf(blogHero).top;
      const expectedTop = profileBlockTop ?? reference;
      if (Math.abs(heroTop - expectedTop) > 1) {
        issues.push(`blog hero top off profile block top line (${heroTop.toFixed(1)} vs ${expectedTop.toFixed(1)})`);
      }
    }
    const breadcrumbsEl = bodyEl.querySelector<HTMLElement>(':scope > .breadcrumbs');
    if (breadcrumbsEl && visible(breadcrumbsEl)) {
      const breadcrumbsTop = opticalBreadcrumbTop(breadcrumbsEl);
      if (Math.abs(breadcrumbsTop - reference) > TOP_TOLERANCE) {
        issues.push(`breadcrumbs off top line (${breadcrumbsTop.toFixed(1)} vs ${reference.toFixed(1)})`);
      }
      const crumbItems = [...breadcrumbsEl.querySelectorAll<HTMLElement>('.breadcrumb, .breadcrumb-sep, .breadcrumb-current')]
        .filter((el) => visible(el));
      for (const item of crumbItems) {
        const itemStyle = getComputedStyle(item);
        if ((itemStyle.display !== 'inline-flex' && itemStyle.display !== 'flex') || itemStyle.alignItems !== 'center') {
          issues.push(`breadcrumb item not inline-flex centered (${describe(item)})`);
          break;
        }
        if (Math.abs(parseFloat(itemStyle.lineHeight) - parseFloat(itemStyle.fontSize)) > 0.5) {
          issues.push(`breadcrumb item line-height differs from font-size (${describe(item)})`);
          break;
        }
      }
      const homeIcon = breadcrumbsEl.querySelector<HTMLElement>('.breadcrumb svg');
      if (homeIcon && visible(homeIcon)) {
        const iconStyle = getComputedStyle(homeIcon);
        const iconRect = rectOf(homeIcon);
        if (iconStyle.display !== 'block') {
          issues.push('breadcrumb home icon is not display:block');
        }
        if (iconRect.width < 11.5 || iconRect.width > 13.5 || Math.abs(iconRect.width - iconRect.height) > 0.5) {
          issues.push(`breadcrumb home icon size off (${iconRect.width.toFixed(1)}×${iconRect.height.toFixed(1)})`);
        }
      }
      for (const sep of breadcrumbsEl.querySelectorAll<HTMLElement>('.breadcrumb-sep')) {
        if (!visible(sep)) continue;
        const sepStyle = getComputedStyle(sep);
        if (sepStyle.transform !== 'none' || parseFloat(sepStyle.paddingTop) !== 0 ||
            (sepStyle.top !== 'auto' && parseFloat(sepStyle.top) !== 0)) {
          issues.push(`breadcrumb separator has vertical offset (${sepStyle.transform}, ${sepStyle.top}, ${sepStyle.paddingTop})`);
          break;
        }
      }
    }
    const tocTitle = document.querySelector<HTMLElement>('.toc-title');
    if (tocTitle && visible(tocTitle)) {
      const titleTop = opticalTextTop(tocTitle);
      if (Math.abs(titleTop - reference) > TOP_TOLERANCE) {
        issues.push(`toc title off top line (${titleTop.toFixed(1)} vs ${reference.toFixed(1)})`);
      }
      const titleStyle = getComputedStyle(tocTitle);
      const titleTopOffset = parseFloat(titleStyle.marginTop) + parseFloat(titleStyle.paddingTop);
      if (titleTopOffset > 1) {
        issues.push(`toc title has extra top offset (margin ${titleStyle.marginTop}, padding ${titleStyle.paddingTop})`);
      }
      const tocNav = document.querySelector<HTMLElement>('.toc-sidebar .toc-nav');
      if (tocNav && visible(tocNav)) {
        const navStyle = getComputedStyle(tocNav);
        if (parseFloat(navStyle.marginTop) > 0.5 || parseFloat(navStyle.paddingTop) > 0.5) {
          issues.push(`toc nav has extra top offset (margin ${navStyle.marginTop}, padding ${navStyle.paddingTop})`);
        }
      }
    }
    const tocSidebar = document.querySelector<HTMLElement>('.toc-sidebar');
    if (tocSidebar && visible(tocSidebar)) {
      checkTopOffset(tocSidebar, 'toc sidebar');
      const tocTop = contentBoxTop(tocSidebar);
      if (Math.abs(tocTop - reference) > TOP_TOLERANCE) {
        issues.push(`toc sidebar top padding mismatch (${tocTop.toFixed(1)} vs ${reference.toFixed(1)})`);
      }
    }
  }

  // 1a-0a. Blog sidebar rows share the profile card's outer box; their labels
  // and counters sit inside the card content box (matching its border +
  // padding) without negative margins pushing plates into the gutter.
  if (sidebarEl && sidebarVisible) {
    const profileHeader = sidebarEl.querySelector<HTMLElement>('a.profile-header.profile-header-link');
    if (profileHeader && visible(profileHeader)) {
      const headerRect = rectOf(profileHeader);
      const headerStyle = getComputedStyle(profileHeader);
      const contentLeft = headerRect.left + parseFloat(headerStyle.borderLeftWidth) + parseFloat(headerStyle.paddingLeft);
      const contentRight = headerRect.right - parseFloat(headerStyle.borderRightWidth) - parseFloat(headerStyle.paddingRight);
      const expectedInset = parseFloat(headerStyle.borderLeftWidth) + parseFloat(headerStyle.paddingLeft);
      const avatar = profileHeader.querySelector<HTMLElement>('.profile-avatar');
      if (avatar && visible(avatar) && Math.abs(rectOf(avatar).left - contentLeft) > 0.5) {
        issues.push(`profile header content-left mismatch (avatar ${rectOf(avatar).left.toFixed(1)} vs ${contentLeft.toFixed(1)})`);
      }
      const arrow = profileHeader.querySelector<HTMLElement>('.profile-arrow');
      if (arrow && visible(arrow)) {
        const arrowInk = inkOf(arrow);
        if (arrowInk && Math.abs(arrowInk.right - contentRight) > 0.5) {
          issues.push(`profile header content-right mismatch (arrow ${arrowInk.right.toFixed(1)} vs ${contentRight.toFixed(1)})`);
        }
      }
      const sidebarRect = rectOf(sidebarEl);
      for (const title of sidebarEl.querySelectorAll<HTMLElement>('.blog-sidebar-wrapper .sidebar-block-title')) {
        if (!visible(title)) continue;
        const ink = inkOf(title);
        if (ink && Math.abs(ink.left - headerRect.left) > 0.75) {
          issues.push(`sidebar block title misaligned with sidebar rail (${ink.left.toFixed(1)} vs ${headerRect.left.toFixed(1)})`);
        }
      }
      for (const selector of ['.category-name', '.series-name', '.featured-title']) {
        for (const label of sidebarEl.querySelectorAll<HTMLElement>(`.blog-sidebar-wrapper ${selector}`)) {
          if (!visible(label)) continue;
          const ink = inkOf(label);
          if (!ink) continue;
          if (ink.left < contentLeft - 0.75 || ink.right > contentRight + 0.75) {
            issues.push(`sidebar ${selector} outside profile content box (${ink.left.toFixed(1)}..${ink.right.toFixed(1)} vs ${contentLeft.toFixed(1)}..${contentRight.toFixed(1)})`);
          } else if (Math.abs(ink.left - contentLeft) > 0.75) {
            issues.push(`sidebar ${selector} misaligned with profile content rail (${ink.left.toFixed(1)} vs ${contentLeft.toFixed(1)})`);
          }
        }
      }
      for (const counter of sidebarEl.querySelectorAll<HTMLElement>('.blog-sidebar-wrapper .category-count, .blog-sidebar-wrapper .series-count')) {
        if (!visible(counter)) continue;
        const ink = inkOf(counter);
        if (!ink) continue;
        if (ink.left < contentLeft - 0.75 || ink.right > contentRight + 0.75) {
          issues.push(`sidebar counter outside profile content box (${ink.left.toFixed(1)}..${ink.right.toFixed(1)} vs ${contentLeft.toFixed(1)}..${contentRight.toFixed(1)})`);
        } else if (Math.abs(ink.right - contentRight) > 0.75) {
          issues.push(`sidebar counter misaligned with profile content rail (${ink.right.toFixed(1)} vs ${contentRight.toFixed(1)})`);
        }
      }
      const rowSelectors = '.blog-sidebar-wrapper .category-link, .blog-sidebar-wrapper .series-link, .blog-sidebar-wrapper .featured-link';
      for (const row of sidebarEl.querySelectorAll<HTMLElement>(rowSelectors)) {
        if (!visible(row)) continue;
        const rowStyle = getComputedStyle(row);
        const rowRect = rectOf(row);
        if (Math.abs(rowRect.left - headerRect.left) > 0.75 || Math.abs(rowRect.right - headerRect.right) > 0.75) {
          issues.push(`sidebar row plate edges differ from profile card (${rowRect.left.toFixed(1)}..${rowRect.right.toFixed(1)} vs ${headerRect.left.toFixed(1)}..${headerRect.right.toFixed(1)})`);
        }
        if (Math.abs(parseFloat(rowStyle.paddingLeft) - parseFloat(rowStyle.paddingRight)) > 0.5) {
          issues.push('sidebar row horizontal padding asymmetric');
        }
        const rowInset = parseFloat(rowStyle.borderLeftWidth) + parseFloat(rowStyle.paddingLeft);
        if (Math.abs(rowInset - expectedInset) > 0.75) {
          issues.push(`sidebar row content inset differs from profile card (${rowInset.toFixed(1)} vs ${expectedInset.toFixed(1)})`);
        }
        if (rowRect.left < sidebarRect.left - 0.5 || rowRect.right > sidebarRect.right + 0.5) {
          issues.push('sidebar row hover plate overflows sidebar');
        }
      }
      const socials = sidebarEl.querySelector<HTMLElement>('.profile-socials');
      if (socials && visible(socials)) {
        const firstSocial = socials.querySelector<HTMLElement>('.profile-social-link');
        const socialInk = firstSocial ? inkOf(firstSocial) : null;
        if (socialInk && Math.abs(socialInk.left - headerRect.left) > 0.75) {
          issues.push(`profile socials misaligned with sidebar rail (${socialInk.left.toFixed(1)} vs ${headerRect.left.toFixed(1)})`);
        }
      }
    }
    const docsNav = sidebarEl.querySelector<HTMLElement>('.sidebar-nav');
    if (docsNav && sidebarEl.getAttribute('data-theme-mode') === 'docs') {
      const navContent = contentBoxOf(docsNav);
      const rootLink = sidebarEl.querySelector<HTMLElement>('.docs-nav-root .docs-root-link');
      const groupToggle = sidebarEl.querySelector<HTMLElement>('.docs-nav-root .sidebar-group-toggle');
      for (const row of sidebarEl.querySelectorAll<HTMLElement>('.docs-nav-root .docs-root-link, .docs-nav-root .sidebar-link, .docs-nav-root .sidebar-group-toggle, .docs-nav-root .sidebar-toggle')) {
        if (!visible(row)) continue;
        const rowRect = rectOf(row);
        if (rowRect.left < navContent.left - 0.75 || rowRect.right > navContent.right + 0.75) {
          issues.push(`docs nav row plate overflows sidebar-nav (${describe(row)} ${rowRect.left.toFixed(1)}..${rowRect.right.toFixed(1)} vs ${navContent.left.toFixed(1)}..${navContent.right.toFixed(1)})`);
          break;
        }
        const rowStyle = getComputedStyle(row);
        if (parseFloat(rowStyle.marginLeft) < -0.5 || parseFloat(rowStyle.marginRight) < -0.5) {
          issues.push(`docs nav row uses negative horizontal margin (${describe(row)})`);
          break;
        }
      }
      if (rootLink && visible(rootLink)) {
        const rootRect = rectOf(rootLink);
        if (Math.abs(rootRect.width) > 0 && (Math.abs(rootRect.left - navContent.left) > 0.75 || Math.abs(rootRect.right - navContent.right) > 0.75)) {
          issues.push(`docs root link off sidebar rail (${rootRect.left.toFixed(1)}..${rootRect.right.toFixed(1)} vs ${navContent.left.toFixed(1)}..${navContent.right.toFixed(1)})`);
        }
      }
      if (rootLink && groupToggle && visible(rootLink) && visible(groupToggle)) {
        const groupRect = rectOf(groupToggle);
        if (Math.abs(groupRect.left - navContent.left) > 0.75 || Math.abs(groupRect.right - navContent.right) > 0.75) {
          issues.push(`docs group row off sidebar rail (${groupRect.left.toFixed(1)}..${groupRect.right.toFixed(1)} vs ${navContent.left.toFixed(1)}..${navContent.right.toFixed(1)})`);
        }
        const rootInk = firstTextRect(rootLink);
        if (rootInk && Math.abs(rootInk.left - navContent.left) > 0.75) {
          issues.push(`docs root label off sidebar rail (${rootInk.left.toFixed(1)} vs ${navContent.left.toFixed(1)})`);
        }
      }
    }
  }

  // 1a-0a-2. Interactive controls stay inside their container boxes without
  // negative margins dragging their borders past the container content box.
  const checkControlBoxes = (
    container: Element,
    content: RectWithSize,
    selector: string,
    label: string,
  ): void => {
    for (const control of container.querySelectorAll<HTMLElement>(selector)) {
      if (!visible(control)) continue;
      const controlRect = rectOf(control);
      if (controlRect.left < content.left - 0.75 || controlRect.right > content.right + 0.75) {
        issues.push(`${label} box outside container (${describe(control)} ${controlRect.left.toFixed(1)}..${controlRect.right.toFixed(1)} vs ${content.left.toFixed(1)}..${content.right.toFixed(1)})`);
        return;
      }
      const style = getComputedStyle(control);
      if (parseFloat(style.marginLeft) < -0.5 || parseFloat(style.marginRight) < -0.5) {
        issues.push(`${label} uses negative horizontal margin (${describe(control)})`);
        return;
      }
    }
  };
  const railHeader = document.querySelector<HTMLElement>('.header-container');
  if (railHeader && visible(railHeader)) {
    const content = contentBoxOf(railHeader);
    checkControlBoxes(railHeader, content, '.header-actions, .menu-toggle, .theme-toggle, .header-link, .search-trigger-mobile', 'header control');
  }
  const railFooter = document.querySelector<HTMLElement>('.footer-content');
  if (railFooter && visible(railFooter)) {
    const content = contentBoxOf(railFooter);
    if (window.innerWidth > 768) {
      const info = railFooter.querySelector<HTMLElement>('.footer-info');
      const infoInk = info ? inkOf(info) : null;
      if (infoInk && Math.abs(infoInk.left - content.left) > 0.75) {
        issues.push(`footer left text off rail (${infoInk.left.toFixed(1)} vs ${content.left.toFixed(1)})`);
      }
    }
    checkControlBoxes(railFooter, content, '.footer-links, .footer-link', 'footer link');
  }
  for (const codeHeader of document.querySelectorAll<HTMLElement>('.code-block-header, .tabs-header, .code-compare-header')) {
    if (!visible(codeHeader)) continue;
    const content = contentBoxOf(codeHeader);
    checkControlBoxes(codeHeader, content, '.copy-code-button, .tab-copy-btn', 'code copy button');
  }
  const toolbar = document.querySelector<HTMLElement>('.section-toolbar');
  if (toolbar && visible(toolbar)) {
    const content = contentBoxOf(toolbar);
    const firstFilter = toolbar.querySelector<HTMLElement>('.section-filter-btn, .section-filter-bar');
    const expand = toolbar.querySelector<HTMLElement>('.section-expand-all');
    const firstInk = firstFilter ? inkOf(firstFilter) : null;
    const lastInk = expand ? inkOf(expand) : null;
    if (firstInk && Math.abs(firstInk.left - content.left) > 0.75) {
      issues.push(`section toolbar first filter off rail (${firstInk.left.toFixed(1)} vs ${content.left.toFixed(1)})`);
    }
    if (lastInk && Math.abs(lastInk.right - content.right) > 0.75) {
      issues.push(`section toolbar last control off rail (${lastInk.right.toFixed(1)} vs ${content.right.toFixed(1)})`);
    }
  }
  const railNavbox = document.querySelector<HTMLElement>('.section-navbox');
  if (railNavbox && visible(railNavbox)) {
    const header = railNavbox.querySelector<HTMLElement>('.section-navbox-header');
    const title = railNavbox.querySelector<HTMLElement>('.section-navbox-title');
    if (header && title && visible(header) && visible(title)) {
      const content = contentBoxOf(header);
      const titleInk = inkOf(title);
      if (titleInk && Math.abs(titleInk.left - content.left) > 0.75) {
        issues.push(`section navbox title off header rail (${titleInk.left.toFixed(1)} vs ${content.left.toFixed(1)})`);
      }
    }
    const links = railNavbox.querySelector<HTMLElement>('.section-navbox-links');
    const firstLink = links ? firstVisibleChildOf(links) : null;
    const group = railNavbox.querySelector<HTMLElement>('.section-navbox-group');
    if (links && firstLink && group && visible(links)) {
      const railLeft = rectOf(links).left + parseFloat(getComputedStyle(group).paddingLeft);
      const linkInk = firstTextRect(firstLink);
      if (linkInk && Math.abs(linkInk.left - railLeft) > 0.75) {
        issues.push(`section navbox first link off rail (${linkInk.left.toFixed(1)} vs ${railLeft.toFixed(1)})`);
      }
    }
  }
  const aboutTabsHeader = document.querySelector<HTMLElement>('.about-tabs-header');
  if (aboutTabsHeader && visible(aboutTabsHeader)) {
    const content = contentBoxOf(aboutTabsHeader);
    const firstTab = aboutTabsHeader.querySelector<HTMLElement>('.about-tab-btn');
    if (firstTab && visible(firstTab) && Math.abs(rectOf(firstTab).left - content.left) > 0.75) {
      issues.push(`about first tab off rail (${rectOf(firstTab).left.toFixed(1)} vs ${content.left.toFixed(1)})`);
    }
    const toggle = aboutTabsHeader.querySelector<HTMLElement>('.about-tab-controls .academic-toggle');
    if (toggle && visible(toggle)) {
      const toggleInk = inkOf(toggle);
      if (toggleInk && Math.abs(toggleInk.right - content.right) > 0.75) {
        issues.push(`about academic toggle off rail (${toggleInk.right.toFixed(1)} vs ${content.right.toFixed(1)})`);
      }
    }
  }
  for (const strip of document.querySelectorAll<HTMLElement>('.tab-strip')) {
    if (!visible(strip)) continue;
    const first = firstVisibleChildOf(strip);
    if (!first) continue;
    const content = contentBoxOf(strip);
    if (Math.abs(rectOf(first).left - content.left) > 0.75) {
      issues.push(`tab strip first tab off rail (${rectOf(first).left.toFixed(1)} vs ${content.left.toFixed(1)})`);
    }
  }
  for (const footer of document.querySelectorAll<HTMLElement>('.card-footer')) {
    if (!visible(footer)) continue;
    const kids = [...footer.children].filter((child) => visible(child) && !hiddenVisual(child));
    if (!kids.length) continue;
    if (getComputedStyle(footer).flexDirection === 'row') {
      const sameRow = kids.every((child) => Math.abs(rectOf(child).top - rectOf(kids[0]!).top) < 10);
      if (sameRow) {
        const centers = kids.map((child) => {
          const ink = inkOf(child);
          return ink ? (ink.top + ink.bottom) / 2 : (rectOf(child).top + rectOf(child).bottom) / 2;
        });
        if (Math.max(...centers) - Math.min(...centers) > 1.5) {
          issues.push(`card footer row centers uneven (${(Math.max(...centers) - Math.min(...centers)).toFixed(1)}px)`);
        }
        if (kids.length > 1) {
          const content = contentBoxOf(footer);
          const firstInk = inkOf(kids[0]!);
          const lastInk = inkOf(kids[kids.length - 1]!);
          if (firstInk && Math.abs(firstInk.left - content.left) > 0.75) {
            issues.push(`card footer first item off rail (${firstInk.left.toFixed(1)} vs ${content.left.toFixed(1)})`);
          }
          if (lastInk && Math.abs(lastInk.right - content.right) > 0.75) {
            issues.push(`card footer last item off rail (${lastInk.right.toFixed(1)} vs ${content.right.toFixed(1)})`);
          }
        }
      }
    }
  }
  const railPageNav = document.querySelector<HTMLElement>('.page-nav');
  if (railPageNav && visible(railPageNav)) {
    const navBox = contentBoxOf(railPageNav);
    for (const card of railPageNav.querySelectorAll<HTMLElement>('.page-nav-card')) {
      if (!visible(card)) continue;
      const r = rectOf(card);
      if (r.left < navBox.left - 0.75 || r.right > navBox.right + 0.75) {
        issues.push(`page-nav card off rail (${r.left.toFixed(1)}..${r.right.toFixed(1)} vs ${navBox.left.toFixed(1)}..${navBox.right.toFixed(1)})`);
        break;
      }
    }
  }
  const pagination = document.querySelector<HTMLElement>('.blog-pagination');
  if (pagination && visible(pagination)) {
    const content = contentBoxOf(pagination);
    const first = firstVisibleChildOf(pagination);
    const last = lastVisibleChildOf(pagination);
    const firstInk = first ? inkOf(first) : null;
    const lastInk = last ? inkOf(last) : null;
    if (firstInk && Math.abs(firstInk.left - content.left) > 0.75) {
      issues.push(`blog pagination first control off rail (${firstInk.left.toFixed(1)} vs ${content.left.toFixed(1)})`);
    }
    if (lastInk && Math.abs(lastInk.right - content.right) > 0.75) {
      issues.push(`blog pagination last control off rail (${lastInk.right.toFixed(1)} vs ${content.right.toFixed(1)})`);
    }
  }
  const donationBlock = document.querySelector<HTMLElement>('.donation-block');
  if (donationBlock && visible(donationBlock)) {
    const content = contentBoxOf(donationBlock);
    if (window.innerWidth > 768) {
      const first = firstVisibleChildOf(donationBlock);
      const actions = donationBlock.querySelector<HTMLElement>('.donation-actions');
      const firstInk = first ? inkOf(first) : null;
      const lastInk = actions ? inkOf(actions) : null;
      if (firstInk && Math.abs(firstInk.left - content.left) > 0.75) {
        issues.push(`donation block first item off rail (${firstInk.left.toFixed(1)} vs ${content.left.toFixed(1)})`);
      }
      if (lastInk && Math.abs(lastInk.right - content.right) > 0.75) {
        issues.push(`donation block actions off rail (${lastInk.right.toFixed(1)} vs ${content.right.toFixed(1)})`);
      }
    }
    const icon = donationBlock.querySelector<HTMLElement>('.donation-icon');
    const title = donationBlock.querySelector<HTMLElement>('.donation-title');
    if (icon && title && visible(icon) && visible(title) && window.innerWidth > 768) {
      const iconRect = rectOf(icon);
      const titleLineCenter = rectOf(title).top + parseFloat(getComputedStyle(title).lineHeight) / 2;
      const delta = Math.abs((iconRect.top + iconRect.bottom) / 2 - titleLineCenter);
      if (delta > 1.5) {
        issues.push(`donation icon off title line (${delta.toFixed(1)}px)`);
      }
    }
  }
  const showcaseFooter = document.querySelector<HTMLElement>('.project-showcase-footer');
  if (showcaseFooter && visible(showcaseFooter)) {
    const content = contentBoxOf(showcaseFooter);
    const tech = showcaseFooter.querySelector<HTMLElement>('.project-showcase-tech');
    const links = showcaseFooter.querySelector<HTMLElement>('.project-showcase-links');
    const firstInk = tech ? inkOf(tech) : null;
    const lastInk = links ? inkOf(links) : null;
    if (firstInk && Math.abs(firstInk.left - content.left) > 0.75) {
      issues.push(`project showcase footer text off rail (${firstInk.left.toFixed(1)} vs ${content.left.toFixed(1)})`);
    }
    if (lastInk && Math.abs(lastInk.right - content.right) > 0.75) {
      issues.push(`project showcase footer links off rail (${lastInk.right.toFixed(1)} vs ${content.right.toFixed(1)})`);
    }
  }

  // 1a-0a-3. Notes / References share one left rail and one baseline.
  for (const section of document.querySelectorAll<HTMLElement>('.article-sources')) {
    if (!visible(section)) continue;
    const title = section.querySelector<HTMLElement>('.sources-title');
    const firstNumber = section.querySelector<HTMLElement>('.source-number');
    if (title && firstNumber) {
      const titleLeft = rectOf(title).left;
      for (const number of section.querySelectorAll<HTMLElement>('.source-number')) {
        if (!visible(number)) continue;
        const numRect = firstTextRect(number);
        if (numRect && Math.abs(numRect.left - titleLeft) > 0.75) {
          issues.push(`references number off heading rail (${numRect.left.toFixed(1)} vs ${titleLeft.toFixed(1)})`);
          break;
        }
      }
      for (const item of section.querySelectorAll<HTMLElement>('.source-item')) {
        if (!visible(item)) continue;
        const number = item.querySelector<HTMLElement>('.source-number');
        const content = item.querySelector<HTMLElement>('.source-content');
        if (!number || !content) continue;
        const numRect = firstTextRect(number);
        const contentRect = firstTextRect(content);
        if (numRect && contentRect && Math.abs(numRect.top - contentRect.top) > 0.75) {
          issues.push(`references number baseline differs from text (${numRect.top.toFixed(1)} vs ${contentRect.top.toFixed(1)})`);
          break;
        }
      }
    }
  }
  for (const footnotes of document.querySelectorAll<HTMLElement>('.article .footnotes')) {
    if (!visible(footnotes)) continue;
    const title = footnotes.querySelector<HTMLElement>('.sources-title');
    const firstLi = footnotes.querySelector<HTMLElement>('ol > li');
    if (!title || !firstLi || !visible(firstLi)) continue;
    const titleLeft = rectOf(title).left;
    if (Math.abs(rectOf(firstLi).left - titleLeft) > 0.75) {
      issues.push(`notes item off heading rail (${rectOf(firstLi).left.toFixed(1)} vs ${titleLeft.toFixed(1)})`);
    }
    const before = getComputedStyle(firstLi, '::before');
    const beforeTop = contentBoxTop(firstLi);
    const p = firstLi.querySelector<HTMLElement>('p');
    if (p && visible(p)) {
      const footnoteBaseline = baselineOf(before, beforeTop);
      const pBaseline = baselineOf(getComputedStyle(p), contentBoxTop(p));
      if (Math.abs(footnoteBaseline - pBaseline) > 0.75) {
        issues.push(`notes number baseline differs from text (${footnoteBaseline.toFixed(1)} vs ${pBaseline.toFixed(1)})`);
      }
    }
  }

  // 1a-0a-4. Text + badge rows use one optical center.
  const centerRows: Array<[string, string[]]> = [
    ['.blog-hero-top-row', ['.blog-hero-badge', '.blog-hero-date']],
    ['.blog-section-card-heading', ['h3', '.blog-section-series-badge']],
    ['.section-group-title-row', ['.section-group-title', '.section-group-count']],
    ['.card-meta-line', ['.card-meta-info', '.difficulty-badge']],
    ['.section-filter-btn', ['span:first-child', '.section-filter-count']],
  ];
  for (const [rowSelector, childSelectors] of centerRows) {
    for (const row of document.querySelectorAll<HTMLElement>(rowSelector)) {
      if (!visible(row)) continue;
      const parts = childSelectors
        .map((selector) => row.querySelector<HTMLElement>(selector))
        .filter((el): el is HTMLElement => !!el && visible(el) && !hiddenVisual(el));
      if (parts.length < 2) continue;
      const rects = parts.map(rectOf);
      const rowTops = rects.map((r) => r.top);
      if (Math.max(...rowTops) - Math.min(...rowTops) > 22) continue;
      const centers = rects.map((r) => (r.top + r.bottom) / 2);
      const spread = Math.max(...centers) - Math.min(...centers);
      const tolerance = rowSelector === '.card-meta-line' ? 2 : 1.25;
      if (spread > tolerance) {
        issues.push(`${rowSelector} text/badge centers off (${spread.toFixed(1)}px)`);
      }
    }
  }
  for (const card of document.querySelectorAll<HTMLElement>('.project-showcase-card')) {
    if (!visible(card)) continue;
    const header = card.querySelector<HTMLElement>('.project-showcase-header');
    const left = header?.querySelector<HTMLElement>('.project-showcase-header-left');
    const badge = header?.querySelector<HTMLElement>('.project-showcase-badge');
    if (header && left && badge && visible(left) && visible(badge)) {
      const lr = rectOf(left);
      const br = rectOf(badge);
      const delta = Math.abs((lr.top + lr.bottom) / 2 - (br.top + br.bottom) / 2);
      if (delta > 1.5) {
        issues.push(`project showcase badge off header center (${delta.toFixed(1)}px)`);
      }
    }
  }

  // 1a-0a-4b. Icon + label alignment inside shared controls.
  const iconPairs: Array<[string, string, string | null]> = [
    ['.admonition-title', '.admonition-icon', '.admonition-title-text'],
    ['.rss-card-header', '.rss-card-icon-box', '.rss-card-info'],
    ['.contact-link', '.contact-link-icon', '.contact-link-label'],
    ['.about-tab-btn', '.about-tab-icon', '.about-tab-label'],
    ['.section-group-header', '.section-group-icon', '.section-group-title'],
    ['.project-action-link', 'svg', null],
    ['.donation-button', 'svg', null],
    ['.search-trigger', 'svg', null],
    ['.error-btn', 'svg', null],
    ['.suggestion-card', 'svg', null],
    ['.article-action', 'svg', null],
    ['.reading-time', 'svg', null],
    ['.card-reading-time', 'svg', null],
    ['.card-category', 'svg', null],
  ];
  for (const [rowSelector, iconSelector, textSelector] of iconPairs) {
    for (const row of document.querySelectorAll<HTMLElement>(rowSelector)) {
      if (!visible(row)) continue;
      const icon = row.querySelector<HTMLElement>(iconSelector);
      if (!icon || !visible(icon)) continue;
      const iconRect = rectOf(icon);
      let textRect: RectWithSize | null = null;
      if (textSelector) {
        const textEl = row.querySelector<HTMLElement>(textSelector);
        if (textEl && visible(textEl)) textRect = rectOf(textEl);
      } else {
        textRect = contentBoxOf(row);
      }
      if (!textRect) continue;
      const delta = Math.abs((iconRect.top + iconRect.bottom) / 2 - (textRect.top + textRect.bottom) / 2);
      if (delta > 1.5) {
        issues.push(`${rowSelector} icon off text center (${delta.toFixed(1)}px)`);
        break;
      }
    }
  }

  // 1a-0a-5. Landing hero lead trimming: the visual gap from the tagline to
  // the badge pills must match the badge-to-actions gap.
  const heroCopy = document.querySelector<HTMLElement>('.landing-hero-copy');
  if (heroCopy && visible(heroCopy)) {
    const tagline = heroCopy.querySelector<HTMLElement>('.landing-tagline');
    const badges = heroCopy.querySelector<HTMLElement>('.landing-badges');
    const actions = heroCopy.querySelector<HTMLElement>('.landing-actions');
    if (tagline && badges && actions && visible(tagline) && visible(badges) && visible(actions)) {
      let taglineBottom = -Infinity;
      const walker = document.createTreeWalker(tagline, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (node.textContent && node.textContent.trim()) {
          const parent = node.parentElement;
          if (parent && visible(parent)) {
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const rect of Array.from(range.getClientRects())) {
              if (rect.width > 0.05 && rect.height > 0.05) taglineBottom = Math.max(taglineBottom, rect.bottom);
            }
          }
        }
        node = walker.nextNode();
      }
      const badgeItems = [...badges.querySelectorAll<HTMLElement>('.landing-badge')].filter(visible);
      const actionItems = [...actions.querySelectorAll<HTMLElement>('.landing-btn')].filter(visible);
      if (Number.isFinite(taglineBottom) && badgeItems.length && actionItems.length) {
        const firstBadge = inkOf(badgeItems[0]!);
        const lastBadge = inkOf(badgeItems[badgeItems.length - 1]!);
        const firstAction = inkOf(actionItems[0]!);
        if (firstBadge && lastBadge && firstAction) {
          const gapToBadges = firstBadge.top - taglineBottom;
          const gapToActions = firstAction.top - lastBadge.bottom;
          if (Math.abs(gapToBadges - gapToActions) > 1.25) {
            issues.push(`landing hero tagline gap asymmetry (${gapToBadges.toFixed(1)}px vs ${gapToActions.toFixed(1)}px)`);
          }
        }
      }
    }
  }

  // 1a-0a-6. Page header optical asymmetry guard.
  const pageHeader = document.querySelector<HTMLElement>('.page-header');
  if (pageHeader && visible(pageHeader)) {
    const title = pageHeader.querySelector<HTMLElement>('.page-title');
    const subtitle = pageHeader.querySelector<HTMLElement>('.page-subtitle');
    const metaRow = pageHeader.querySelector<HTMLElement>('.single-meta-row');
    if (title && subtitle && visible(title) && visible(subtitle)) {
      const titleInk = inkOf(title);
      const subtitleInk = inkOf(subtitle);
      if (titleInk && subtitleInk) {
        const gapTitleSubtitle = subtitleInk.top - titleInk.bottom;
        let gapSubtitleMeta: number | null = null;
        let gapMetaDivider: number | null = null;
        if (metaRow && visible(metaRow)) {
          const metaInk = inkOf(metaRow);
          if (metaInk) {
            gapSubtitleMeta = metaInk.top - subtitleInk.bottom;
            const style = getComputedStyle(pageHeader);
            const borderTop = rectOf(pageHeader).bottom - parseFloat(style.borderBottomWidth);
            gapMetaDivider = borderTop - metaInk.bottom;
          }
        }
        if (gapTitleSubtitle < 2 || gapSubtitleMeta !== null && gapSubtitleMeta < gapTitleSubtitle - 2) {
          issues.push(`page header optical stack inverted (title→subtitle ${gapTitleSubtitle.toFixed(1)}, subtitle→meta ${gapSubtitleMeta?.toFixed(1) ?? 'n/a'})`);
        }
        if (gapSubtitleMeta !== null && gapMetaDivider !== null && Math.abs(gapSubtitleMeta - gapMetaDivider) > 7) {
          issues.push(`page header vertical asymmetry (subtitle→meta ${gapSubtitleMeta.toFixed(1)} vs meta→divider ${gapMetaDivider.toFixed(1)})`);
        }
      }
    }
  }

  // 1a-0a-7. Card internal optical rhythm.
  for (const card of document.querySelectorAll<HTMLElement>('.article-card, .blog-bento-card, .blog-bento-wide, .blog-bento-hero, .blog-series-card, .blog-section-card')) {
    if (!visible(card)) continue;
    const meta = card.querySelector<HTMLElement>('.card-meta-info, .card-meta-top, .blog-hero-top-row, .blog-section-card-heading');
    const title = card.querySelector<HTMLElement>('.card-title, .blog-hero-title, .article-card-title, .blog-section-card-heading h3');
    const desc = card.querySelector<HTMLElement>('.card-desc, .blog-hero-desc, .article-card-desc, .blog-section-card-desc');
    if (!meta || !title || !desc) continue;
    if (title.contains(meta) || card.classList.contains('blog-section-card')) continue;
    const mr = rectOf(meta);
    const tr = rectOf(title);
    const dr = rectOf(desc);
    const gapMetaTitle = tr.top - mr.bottom;
    const gapTitleDesc = dr.top - tr.bottom;
    if (gapMetaTitle < -1 || gapTitleDesc < -1) {
      issues.push(`card internal blocks overlap (${describe(card)})`);
    } else if (Math.abs(gapMetaTitle - gapTitleDesc) > 2) {
      issues.push(`card internal rhythm uneven (meta→title ${gapMetaTitle.toFixed(1)} vs title→desc ${gapTitleDesc.toFixed(1)})`);
    }
  }

  // 1a-0b. Mobile/tablet header clearance: content starts close to the fixed
  // header without touching it and without a large empty band.
  if (bodyEl && headerEl && window.innerWidth <= 1024) {
    const gap = topmostVisualTop(bodyEl) - rectOf(headerEl).bottom;
    if (gap < 16) {
      issues.push(`content too close to mobile header (${gap.toFixed(1)}px gap)`);
    } else if (gap > 36) {
      issues.push(`too much space under mobile header (${gap.toFixed(1)}px gap)`);
    }
  }

  // 1a-0c. Content must fit the viewport horizontally (excluding intentional
  // internal scrollers such as code blocks, tables, math, Mermaid, tabs).
  if (bodyEl) {
    if (bodyEl.scrollWidth > bodyEl.clientWidth + 2) {
      issues.push(`main content has horizontal overflow (${bodyEl.scrollWidth} > ${bodyEl.clientWidth})`);
    }
    const skipScroller = 'pre, .code-block-wrapper, .code-block-simple, .highlight, .chroma, .table-scroll-wrapper, .listing-table-wrap, .katex-display, .equation-body, .mermaid, .tabs-nav, .breadcrumbs, .rss-url-text, .card-category-row, .visually-hidden, .pagefind-language, .sidebar, .overlay, .search-modal, .license-modal, .donation-modal, .lightbox, .toc-sidebar, .scroll-top-btn, [hidden], template, dialog';
    const insideAllowedScroller = (el: HTMLElement): boolean => {
      let node: HTMLElement | null = el.parentElement;
      while (node && node !== document.body) {
        if (node.matches(skipScroller)) return true;
        node = node.parentElement;
      }
      return false;
    };
    let outsideFound = null;
    for (const el of document.querySelectorAll<HTMLElement>('.main-content-body *, .footer *, .header *')) {
      if (!visible(el) || hiddenVisual(el) || insideAllowedScroller(el)) continue;
      const r = rectOf(el);
      if (r.left < -1 || r.right > window.innerWidth + 1) {
        outsideFound = describe(el);
        break;
      }
    }
    if (outsideFound) issues.push(`element overflows viewport horizontally (${outsideFound})`);
  }

  // 1a-0d. About layout: single vertical flow inside the content box, one
  // visible h1, standalone width/centering, plain contact touch targets, and
  // tab/card rail alignment.
  if (/(^|\/)about\/?$/i.test(location.pathname)) {
    const aboutPage = document.querySelector<HTMLElement>('.about-page');
    if (aboutPage && visible(aboutPage)) {
      const pageRect = rectOf(aboutPage);
      const body = document.querySelector<HTMLElement>('.main-content-body');
      if (body && visible(body)) {
        const bodyContent = contentBoxOf(body);
        if (pageRect.left < bodyContent.left - 1 || pageRect.right > bodyContent.right + 1) {
          issues.push('about page overflows main-content-body content box');
        }
        const docsContainer = aboutPage.closest<HTMLElement>('.docs-container');
        const standalone = !!docsContainer && (docsContainer.classList.contains('no-sidebar') || docsContainer.classList.contains('sidebar-drawer-only'));
        if (standalone && window.innerWidth >= 1025) {
          if (pageRect.width > 980.5) {
            issues.push(`about page exceeds standalone max-width (${pageRect.width.toFixed(1)}px > 980px)`);
          }
          const expectedCenter = (bodyContent.left + bodyContent.right) / 2;
          const actualCenter = (pageRect.left + pageRect.right) / 2;
          if (Math.abs(actualCenter - expectedCenter) > 2) {
            issues.push(`about page is not centered in content box (${actualCenter.toFixed(1)} vs ${expectedCenter.toFixed(1)})`);
          }
        }
      }
      if (aboutPage.scrollWidth > aboutPage.clientWidth + 1) {
        issues.push(`about page has horizontal overflow (${aboutPage.scrollWidth} > ${aboutPage.clientWidth})`);
      }
      const visibleH1 = [...document.querySelectorAll<HTMLElement>('h1')]
        .filter((heading) => visible(heading) && !hiddenVisual(heading));
      if (visibleH1.length !== 1) {
        issues.push(`about page must have exactly one visible h1 (found ${visibleH1.length})`);
      }
      for (const child of aboutPage.querySelectorAll<HTMLElement>('.about-intro, .about-bio-group, .about-meta-rows, .about-tabs-section, .about-projects, .project-showcase-card')) {
        if (!visible(child)) continue;
        const r = rectOf(child);
        if (r.left < pageRect.left - 1 || r.right > pageRect.right + 1) {
          issues.push(`about content overflows .about-page content box (${describe(child)})`);
          break;
        }
      }
      const aboutIntro = aboutPage.querySelector<HTMLElement>(':scope > .about-intro');
      const aboutTabsSection = aboutPage.querySelector<HTMLElement>(':scope > .about-tabs-section, :scope > .about-projects');
      if (aboutIntro && aboutTabsSection && visible(aboutIntro) && visible(aboutTabsSection)) {
        const gap = rectOf(aboutTabsSection).top - rectOf(aboutIntro).bottom;
        const hasHeading = !!aboutTabsSection.querySelector<HTMLElement>(':scope > .about-tabs-heading');
        if (hasHeading) {
          if (gap < 16 - 0.5) {
            issues.push(`about tabs heading too close to intro (${gap.toFixed(1)}px < 16px)`);
          }
        } else {
          const marginTop = parseFloat(getComputedStyle(aboutTabsSection).marginTop);
          if (Math.abs(marginTop - 10) > 0.5) {
            issues.push(`about tabs section margin-top expected 10px, got ${marginTop.toFixed(1)}px`);
          }
          if (gap < 8 - 0.5) {
            issues.push(`about tabs section too close to intro (${gap.toFixed(1)}px < 8px)`);
          }
        }
      }
      const layout = aboutPage.getAttribute('data-about-layout');
      const title = aboutPage.querySelector<HTMLElement>('.about-title');
      const titleBlog = aboutPage.querySelector<HTMLElement>('.about-title-blog');
      const titleProfile = aboutPage.querySelector<HTMLElement>('.about-title-profile');
      const avatar = aboutPage.querySelector<HTMLElement>('.about-avatar');
      const role = aboutPage.querySelector<HTMLElement>('.about-role');
      if (!title || !visible(title)) issues.push('about page title is hidden');
      if (layout === 'blog' && window.innerWidth >= 1025) {
        if (titleBlog && !visible(titleBlog)) issues.push('about blog title is hidden on desktop');
        for (const [selector, el] of [['.about-title-profile', titleProfile], ['.about-avatar', avatar], ['.about-role', role]] as const) {
          if (el && visible(el)) issues.push(`about ${selector} is duplicated in desktop blog layout`);
        }
      } else {
        if (layout === 'blog' && titleBlog && visible(titleBlog)) issues.push('about blog title should be hidden with profile layout');
        if (layout === 'blog' && titleProfile && !visible(titleProfile)) issues.push('about profile name is hidden on mobile/tablet');
        if (avatar && !visible(avatar)) issues.push('about profile avatar is hidden');
        if (role && !visible(role)) issues.push('about profile role is hidden');
      }
      for (const link of aboutPage.querySelectorAll<HTMLElement>('.contact-link')) {
        if (!visible(link)) continue;
        const lr = rectOf(link);
        if (lr.left < pageRect.left - 1 || lr.right > pageRect.right + 1 || lr.left < -1 || lr.right > window.innerWidth + 1) {
          issues.push(`about contact link overflows content box (${describe(link)})`);
          break;
        }
        if (window.innerWidth <= 1024 && !meetsTouchTarget(link)) {
          const tr = touchRectOf(link);
          issues.push(`about contact link touch target too small (${Math.round(tr.width)}×${Math.round(tr.height)}px)`);
          break;
        }
      }
    }

    const checkCardRails = (root: ParentNode) => {
      for (const projectCard of root.querySelectorAll<HTMLElement>('.project-showcase-card')) {
        if (!visible(projectCard)) continue;
        const pr = rectOf(projectCard);
        if (pr.left < -1 || pr.right > window.innerWidth + 1) {
          issues.push('about project card overflows viewport');
          return;
        }
        for (const child of projectCard.querySelectorAll<HTMLElement>('.project-showcase-header, .project-showcase-title, .project-action-link, .project-showcase-badge, .project-showcase-vuln-meta, .project-showcase-vuln-row, .project-showcase-links')) {
          if (!visible(child)) continue;
          const ch = rectOf(child);
          if (ch.left < pr.left - 1 || ch.right > pr.right + 1 || ch.right > window.innerWidth + 1 || ch.left < -1) {
            issues.push(`about project element overflows card (${describe(child)})`);
            return;
          }
        }
        const headerLeft = projectCard.querySelector<HTMLElement>('.project-showcase-header-left');
        const badge = projectCard.querySelector<HTMLElement>('.project-showcase-badge');
        if (headerLeft && badge && visible(headerLeft) && visible(badge)) {
          const lr = rectOf(headerLeft);
          const br = rectOf(badge);
          const delta = Math.abs((lr.top + lr.bottom) / 2 - (br.top + br.bottom) / 2);
          if (delta > 1.5) {
            issues.push(`about project showcase badge off header center (${delta.toFixed(1)}px)`);
            return;
          }
        }
        const footer = projectCard.querySelector<HTMLElement>('.project-showcase-footer');
        if (footer && visible(footer)) {
          const fc = contentBoxOf(footer);
          const tech = footer.querySelector<HTMLElement>('.project-showcase-tech');
          const links = footer.querySelector<HTMLElement>('.project-showcase-links');
          const techInk = tech ? inkOf(tech) : null;
          const linksInk = links ? inkOf(links) : null;
          if (techInk && Math.abs(techInk.left - fc.left) > 0.75) {
            issues.push(`about project footer text off rail (${techInk.left.toFixed(1)} vs ${fc.left.toFixed(1)})`);
            return;
          }
          if (linksInk && Math.abs(linksInk.right - fc.right) > 0.75) {
            issues.push(`about project footer links off rail (${linksInk.right.toFixed(1)} vs ${fc.right.toFixed(1)})`);
            return;
          }
        }
        for (const selector of ['.project-showcase-header', '.project-showcase-desc', '.project-showcase-footer']) {
          const block = projectCard.querySelector<HTMLElement>(selector);
          if (!block || !visible(block)) continue;
          const br = rectOf(block);
          const pc = contentBoxOf(projectCard);
          if (br.left < pc.left - 0.75 || br.right > pc.right + 0.75) {
            issues.push(`about project ${selector} off card content rail`);
            return;
          }
        }
      }
    };

    const tabButtons = [...document.querySelectorAll<HTMLElement>('.about-tabs .about-tab-btn')];
    const activeTab = tabButtons.find((btn) => btn.classList.contains('active'));
    const checkAboutPanel = () => {
      for (const showcase of document.querySelectorAll<HTMLElement>('.projects-showcase')) {
        if (!visible(showcase)) continue;
        checkCardRails(showcase);
      }
    };
    checkAboutPanel();
    if (tabButtons.length > 1 && typeof activeTab?.click === 'function') {
      for (const btn of tabButtons) {
        if (btn === activeTab) continue;
        btn.click();
        checkAboutPanel();
      }
      activeTab.click();
    }
  }

  // 1a-0e. Cards: tags, badges and titles must stay inside their card bounds.
  for (const card of document.querySelectorAll<HTMLElement>('.article-card, .blog-bento-card, .blog-bento-wide, .blog-bento-hero, .blog-series-card, .blog-section-card')) {
    if (!visible(card)) continue;
    const cr = rectOf(card);
    if (cr.left < -1 || cr.right > window.innerWidth + 1) {
      issues.push(`card overflows viewport (${describe(card)})`);
      break;
    }
    const childSelectors = '.tag-chip, .difficulty-badge, .blog-section-series-badge, .card-meta-line, .card-tags, .card-footer, .article-card-title, .card-title, .blog-hero-title, .blog-section-card-heading';
    const clipped = [...card.querySelectorAll<HTMLElement>(childSelectors)].find((child) => {
      if (!visible(child)) return false;
      const r = rectOf(child);
      return r.left < cr.left - 1 || r.right > cr.right + 1;
    });
    if (clipped) {
      issues.push(`card content clips horizontally (${describe(clipped)} in ${describe(card)})`);
      break;
    }
  }

  // 1a. About keeps the same mobile drawer access as every other page.
  if (window.innerWidth <= 1024 && /(^|\/)about\/?$/i.test(location.pathname) && document.querySelector<HTMLElement>('.header-menu')) {
    if (!visible(document.querySelector<HTMLElement>('.menu-toggle'))) {
      issues.push('about page missing mobile menu toggle');
    }
  }

  // 1a-ter. About starts directly with the profile card, without breadcrumbs.
  if (/(^|\/)about\/?$/i.test(location.pathname)) {
    const aboutCrumbs = document.querySelector<HTMLElement>('.main-content-body > .breadcrumbs');
    if (aboutCrumbs && visible(aboutCrumbs)) {
      issues.push('about page shows breadcrumbs by default');
    }
  }

  // 1a-bis. Primary touch-size action targets must meet the 44px policy.
  if (window.innerWidth <= 1024) {
    for (const selector of ['a.article-action', '.project-infobox-btn', '.footer-license a']) {
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        if (!visible(el)) continue;
        if (!meetsTouchTarget(el)) {
          const r = touchRectOf(el);
          issues.push(`touch target too small (${selector} ${Math.round(r.width)}×${Math.round(r.height)}px)`);
          break;
        }
      }
    }
    // Breadcrumbs intentionally narrow their horizontal hit area to avoid
    // overlapping neighbours, but must keep the full 44px height.
    for (const el of document.querySelectorAll<HTMLElement>('.breadcrumb')) {
      if (!visible(el)) continue;
      const r = touchRectOf(el);
      if (r.height < 43.5) {
        issues.push(`breadcrumb touch height too small (${Math.round(r.height)}px)`);
        break;
      }
    }

    // Inline TOC links (including nested entries) must keep a 44px hit height.
    for (const details of document.querySelectorAll<HTMLDetailsElement>('.toc-inline')) {
      const wasOpen = details.open;
      details.open = true;
      for (const link of details.querySelectorAll<HTMLElement>('.toc-inline-nav a')) {
        if (!visible(link)) continue;
        const linkRect = link.getBoundingClientRect();
        if (linkRect.height < 43.5) {
          issues.push(`toc inline link height ${linkRect.height.toFixed(1)}px < 44px`);
          break;
        }
      }
      details.open = wasOpen;
    }

    // Invisible breadcrumb touch extensions must not overlap each other.
    const crumbs = [...document.querySelectorAll<HTMLElement>('.breadcrumbs .breadcrumb')].filter(visible);
    for (let i = 1; i < crumbs.length; i += 1) {
      const prev = crumbs[i - 1];
      const next = crumbs[i];
      if (!prev || !next) continue;
      const a = touchRectOf(prev);
      const b = touchRectOf(next);
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlapX > 0.5 && overlapY > 0.5) {
        issues.push(`breadcrumb touch areas overlap (${overlapX.toFixed(1)}×${overlapY.toFixed(1)}px)`);
        break;
      }
    }
  }

  // 1b. Every <img> must decode successfully (no broken or zero-size sources).
  for (const img of document.querySelectorAll<HTMLImageElement>('img')) {
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!img.complete || img.naturalWidth === 0) {
      issues.push(`broken image (${src || img.className || 'img'} naturalWidth=${img.naturalWidth})`);
      break;
    }
  }

  // 1c. Project infobox: no empty media column and no lingering zoom hint
  // without a visible, loaded preview image.
  for (const infobox of document.querySelectorAll<HTMLElement>('.project-infobox')) {
    const body = infobox.querySelector<HTMLElement>('.project-infobox-body');
    const media = infobox.querySelector<HTMLElement>('.project-infobox-media');
    const image = infobox.querySelector<HTMLImageElement>('.project-infobox-image');
    const hint = infobox.querySelector<HTMLElement>('.project-infobox-zoom-hint, .project-infobox-image-hint');
    const loadedVisible = !!image && image.complete && image.naturalWidth > 0 && visible(image) &&
      rectOf(image).width >= 24 && rectOf(image).height >= 24;
    if (hint && !loadedVisible) issues.push('project infobox zoom hint without visible loaded image');
    if (media && !loadedVisible) issues.push('project infobox media column rendered without visible loaded image');
    if (!media && body && !body.classList.contains('project-infobox-body--no-image')) {
      issues.push('project infobox body not single-column when image is absent');
    }
  }

  // 2. Header: centered search (desktop) and no header content overlap.
  const header = document.querySelector<HTMLElement>('.header');
  const search = document.querySelector<HTMLElement>('.header-search');
  if (header && search && visible(search)) {
    const hr = rectOf(header);
    const sr = rectOf(search);
    const offset = Math.round(((sr.left + sr.width / 2) - (hr.left + hr.width / 2)) * 10) / 10;
    metrics.searchOffset = offset;
    if (Math.abs(offset) > 2) issues.push(`search not centered (offset ${offset}px)`);

    const leftItems = ['.header-left .menu-toggle', '.header-left .header-logo', '.header-left .header-menu']
      .map((selector) => document.querySelector<HTMLElement>(selector))
      .filter((el) => el && visible(el));
    for (const item of leftItems) {
      if (!item) continue;
      if (rectOf(item).right > sr.left + 0.5) issues.push(`header left content overlaps search (${item.className})`);
    }
    const actions = document.querySelector<HTMLElement>('.header-actions');
    if (actions && visible(actions)) {
      if (rectOf(actions).left < sr.right - 0.5) issues.push('header actions overlap search');
      const container = document.querySelector<HTMLElement>('.header-container');
      const actionsInk = inkOf(actions);
      if (container && actionsInk && actionsInk.right > rectOf(container).right + 1) issues.push('header actions visible edge overflows container');
    }
  }

  // 3. Card titles: no permanent underline / border underline.
  const cardTitleSelectors = [
    '.article-card-title a',
    '.section-card h3',
    '.blog-hero-title a',
    '.card-title a',
    '.blog-series-card .card-title a',
  ];
  for (const selector of cardTitleSelectors) {
    for (const link of document.querySelectorAll<HTMLElement>(selector)) {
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
  const cardDesc = document.querySelector<HTMLElement>('.article .article-card-desc');
  if (cardDesc && parseFloat(getComputedStyle(cardDesc).marginBottom) > 2) {
    issues.push('article card description has extra bottom margin');
  }
  for (const footer of document.querySelectorAll<HTMLElement>('.card-footer')) {
    if (!visible(footer)) continue;
    if (!footer.innerText.trim() && !footer.querySelector<HTMLElement>('svg')) {
      issues.push('empty card footer leaves a gap');
      break;
    }
    if (parseFloat(getComputedStyle(footer).paddingTop) > 2) {
      issues.push('card footer has excessive top padding');
      break;
    }
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const cardPaddingToken = parseFloat(rootStyle.getPropertyValue('--card-padding')) || 20;
  const cardPaddingLgToken = parseFloat(rootStyle.getPropertyValue('--card-padding-lg')) || 24;
  const articleCardSample = document.querySelector<HTMLElement>('.article .article-card');
  if (articleCardSample && visible(articleCardSample)) {
    const style = getComputedStyle(articleCardSample);
    if (parseFloat(style.paddingTop) > cardPaddingToken + 1 || parseFloat(style.paddingBottom) > cardPaddingToken + 1) {
      issues.push(`article card vertical padding off token (${style.paddingTop}/${style.paddingBottom})`);
    }
    if (parseFloat(style.rowGap) > 10) issues.push(`article card row-gap too large (${style.rowGap})`);
  }
  const bentoCardSample = [...document.querySelectorAll<HTMLElement>('.blog-bento-card, .blog-bento-wide, .blog-bento-hero, .blog-series-card')].find(visible);
  if (bentoCardSample) {
    const style = getComputedStyle(bentoCardSample);
    const maxPadding = Math.max(cardPaddingToken, cardPaddingLgToken) + 1;
    if (parseFloat(style.paddingTop) > maxPadding || parseFloat(style.paddingBottom) > maxPadding) {
      issues.push(`bento card vertical padding off token (${style.paddingTop}/${style.paddingBottom})`);
    }
    if (parseFloat(style.rowGap) > 10) issues.push(`bento card row-gap too large (${style.rowGap})`);
  }
  const groupHeaderSample = document.querySelector<HTMLElement>('.section-group-header');
  const groupGridSample = document.querySelector<HTMLElement>('.section-group-block .section-articles');
  if (groupHeaderSample && parseFloat(getComputedStyle(groupHeaderSample).marginBottom) > 12) {
    issues.push('section group header leaves too much gap before cards');
  }
  if (groupGridSample && parseFloat(getComputedStyle(groupGridSample).rowGap) > 12) {
    issues.push('section group card gap too large');
  }

  // 4. Section group icons: no arrow-up icon duplicating the disclosure chevron.
  for (const icon of document.querySelectorAll<HTMLElement>('.section-group-icon use, .section-navbox-group-icon use')) {
    const href = icon.getAttribute('href') || icon.getAttribute('xlink:href') || '';
    if (href.includes('arrow-up')) issues.push(`section group uses arrow-up icon (${href})`);
  }
  for (const icon of document.querySelectorAll<HTMLElement>('.section-group-icon')) {
    if (icon.textContent.trim()) issues.push('section group icon rendered as text instead of SVG');
  }

  // 4b. Section navbox uses the calm card scale, not a bulky uppercase title.
  const navbox = document.querySelector<HTMLElement>('.section-navbox');
  if (navbox) {
    const navTitle = navbox.querySelector<HTMLElement>('.section-navbox-title');
    const navHeader = navbox.querySelector<HTMLElement>('.section-navbox-header');
    if (navTitle) {
      const nts = getComputedStyle(navTitle);
      if (nts.textTransform !== 'none') issues.push('section navbox title is still uppercase');
      if (parseFloat(nts.fontSize) > 21) issues.push(`section navbox title too large (${nts.fontSize})`);
    }
    if (navHeader) {
      const pad = parseFloat(getComputedStyle(navHeader).paddingTop);
      if (pad < 10) issues.push('section navbox header has cramped padding');
    }
    const navRadius = parseFloat(getComputedStyle(navbox).borderTopLeftRadius);
    if (navRadius < 6) issues.push('section navbox does not use rounded card corners');
  }

  // 5. Single article metadata: one compact line, actions right / below on mobile.
  const singleRow = document.querySelector<HTMLElement>('.page-header .single-meta-row');
  if (document.querySelector<HTMLElement>('.single-header')) {
    if (!singleRow) {
      issues.push('single article metadata row missing');
    } else {
      const meta = singleRow.querySelector<HTMLElement>('.single-meta-info');
      const actions = singleRow.querySelector<HTMLElement>('.article-actions');
      if (!meta) issues.push('single metadata info missing');
      if (!actions && fullFixture) issues.push('single metadata actions missing');
      if (meta && actions) {
        const mr = rectOf(meta);
        const ar = rectOf(actions);
        if (actions.querySelector<HTMLElement>('.article-action-updated')) issues.push('updated text duplicated in action buttons');
        const metaText = meta.innerText.replace(/\s+/g, ' ').trim();
        if (!metaText) issues.push('single metadata text empty');
        if (meta.querySelectorAll<HTMLElement>('.meta-icon').length > 1) issues.push('duplicate clock icons in single metadata');
        if (metaText) {
          const stacked = ar.top >= mr.bottom - 1;
          const metaInk = inkOf(meta);
          const rowRect = rectOf(singleRow);
          const firstAction = actions.querySelector<HTMLElement>('.article-action');
          const firstActionRect = firstAction ? rectOf(firstAction) : ar;
          if (ar.left < rowRect.left - 1 || ar.right > rowRect.right + 1) {
            issues.push('article actions box overflows metadata row');
          }
          for (const action of actions.querySelectorAll<HTMLElement>('.article-action')) {
            if (!visible(action)) continue;
            const actionRect = rectOf(action);
            if (actionRect.left < rowRect.left - 1 || actionRect.right > rowRect.right + 1) {
              issues.push(`article action box overflows metadata row (${actionRect.left.toFixed(1)}..${actionRect.right.toFixed(1)} vs ${rowRect.left.toFixed(1)}..${rowRect.right.toFixed(1)})`);
              break;
            }
            const actionStyle = getComputedStyle(action);
            if (parseFloat(actionStyle.marginLeft) < -0.5 || parseFloat(actionStyle.marginRight) < -0.5) {
              issues.push('article action uses negative horizontal margin');
              break;
            }
          }
          if (stacked) {
            if (metaInk && Math.abs(metaInk.left - rowRect.left) > 1.5) issues.push('stacked article metadata not left-aligned');
            if (Math.abs(firstActionRect.left - rowRect.left) > 1.5) issues.push('stacked article actions not left-aligned');
          } else {
            if (Math.abs((mr.top + mr.bottom) / 2 - (ar.top + ar.bottom) / 2) > 2) {
              issues.push('inline article actions not vertically aligned with metadata');
            }
            if (metaInk && Math.abs(metaInk.left - rowRect.left) > 1.5) issues.push('inline article metadata not left-aligned');
            if (Math.abs(rowRect.right - ar.right) > 1.5) issues.push('inline article actions box not right-aligned');
          }
        }
        for (const selector of ['.article-action-edit', '.article-action-markdown']) {
          const btn = actions.querySelector<HTMLElement>(selector);
          if (btn) {
            const style = getComputedStyle(btn);
            if (style.textDecorationLine.includes('underline')) issues.push(`article action underlined (${selector})`);
          }
        }
        const edit = actions.querySelector<HTMLElement>('.article-action-edit');
        const markdown = actions.querySelector<HTMLElement>('.article-action-markdown');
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
  const indexMetaRows = document.querySelectorAll<HTMLElement>('.page-header:not(.single-header) .single-meta-row');
  for (const row of indexMetaRows) {
    const meta = row.querySelector<HTMLElement>('.single-meta-info');
    const actions = row.querySelector<HTMLElement>('.article-actions');
    if (!actions) continue;
    const mr = meta ? rectOf(meta) : null;
    const ar = rectOf(actions);
    const rowRect = rectOf(row);
    const metaInk = meta ? inkOf(meta) : null;
    const metaText = meta ? meta.innerText.replace(/\s+/g, ' ').trim() : '';
    if (!metaText || !mr) {
      const firstAction = actions.querySelector<HTMLElement>('.article-action');
      const firstActionRect = firstAction ? rectOf(firstAction) : ar;
      if (Math.abs(firstActionRect.left - rowRect.left) > 1.5) issues.push('actions-only index article actions not left-aligned');
      continue;
    }
    const stacked = ar.top >= mr.bottom - 1;
    const firstAction = actions.querySelector<HTMLElement>('.article-action');
    const firstActionRect = firstAction ? rectOf(firstAction) : ar;
    if (ar.left < rowRect.left - 1 || ar.right > rowRect.right + 1) {
      issues.push('index article actions box overflows metadata row');
    }
    for (const action of actions.querySelectorAll<HTMLElement>('.article-action')) {
      if (!visible(action)) continue;
      const actionRect = rectOf(action);
      if (actionRect.left < rowRect.left - 1 || actionRect.right > rowRect.right + 1) {
        issues.push('index article action box overflows metadata row');
        break;
      }
    }
    if (stacked) {
      if (metaInk && Math.abs(metaInk.left - rowRect.left) > 1.5) issues.push('stacked index article metadata not left-aligned');
      if (Math.abs(firstActionRect.left - rowRect.left) > 1.5) issues.push('stacked index article actions not left-aligned');
    } else {
      if (Math.abs((mr.top + mr.bottom) / 2 - (ar.top + ar.bottom) / 2) > 2) {
        issues.push('inline index article actions not vertically aligned with metadata');
      }
      if (metaInk && Math.abs(metaInk.left - rowRect.left) > 1.5) issues.push('inline index article metadata not left-aligned');
      if (Math.abs(rowRect.right - ar.right) > 1.5) issues.push('inline index article actions box not right-aligned');
    }
  }

  // 5c. Blog hero / series cards must not use a thick broken left accent border.
  for (const card of document.querySelectorAll<HTMLElement>('.blog-bento-hero, .blog-series-card')) {
    if (!visible(card)) continue;
    const style = getComputedStyle(card);
    if (parseFloat(style.borderLeftWidth) > 1.5) {
      issues.push('blog card has thick left accent border');
      break;
    }
  }

  // 5d. Taxonomy cards match article cards (no stream-category duplicate meta).
  if (location.pathname.includes('/categories/') || location.pathname.includes('/tags/')) {
    const taxonomyCardsGrid = document.querySelector<HTMLElement>('.article .section-articles');
    if (taxonomyCardsGrid && [...taxonomyCardsGrid.children].some((child) => !child.matches('.article-card'))) {
      issues.push('taxonomy page mixes legacy stream cards with article cards');
    }
    const cardTitles = document.querySelectorAll<HTMLElement>('.article-card .article-card-title');
    const pageTitle = document.querySelector<HTMLElement>('.page-title');
    if (cardTitles.length && pageTitle) {
      const expected = getComputedStyle(pageTitle).color;
      for (const title of cardTitles) {
        if (getComputedStyle(title).color !== expected) {
          issues.push('taxonomy card title color differs from page title');
          break;
        }
      }
    }
    if (document.querySelector<HTMLElement>('.article .card-category')) {
      issues.push('taxonomy cards still show duplicate category link');
    }
    const taxonomyCards = document.querySelectorAll<HTMLElement>('.article .article-card');
    for (const card of taxonomyCards) {
      if (!card.querySelector<HTMLElement>('.article-card-top .card-reading-time') || !card.querySelector<HTMLElement>('.article-card-title')) {
        issues.push('taxonomy card missing article-card header/title structure');
        break;
      }
    }
    const subtitle = document.querySelector<HTMLElement>('.page-header .page-subtitle');
    const activeCount = document.querySelector<HTMLElement>('.category-link.active .category-count');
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
  const pageNav = document.querySelector<HTMLElement>('.page-nav');
  if (pageNav) {
    const cards = [...pageNav.querySelectorAll<HTMLElement>('.page-nav-card')].filter(visible);
    const firstCard = cards[0];
    const secondCard = cards[1];
    if (cards.length === 2 && firstCard && secondCard) {
      const a = rectOf(firstCard);
      const b = rectOf(secondCard);
      if (Math.abs(a.height - b.height) > 1) issues.push('page-nav cards have different heights');
      if (Math.abs(a.width - b.width) > 1) issues.push('page-nav cards have different widths');
      const prev = pageNav.querySelector<HTMLElement>('.page-nav-card.prev');
      const next = pageNav.querySelector<HTMLElement>('.page-nav-card.next');
      const prevAlign = prev ? getComputedStyle(prev).textAlign : '';
      const nextAlign = next ? getComputedStyle(next).textAlign : '';
      if (prev && prevAlign !== 'left') issues.push('page-nav previous is not left-aligned');
      if (next) {
        if (window.innerWidth <= 768) {
          if (nextAlign !== 'left') issues.push('page-nav next is not left-aligned on mobile');
        } else if (nextAlign !== 'right') {
          issues.push('page-nav next is not right-aligned');
        }
      }
    } else if (cards.length === 1 && firstCard) {
      const nr = rectOf(pageNav);
      const cr = rectOf(firstCard);
      if (Math.abs(cr.width - nr.width) > 2) issues.push('single page-nav card does not fill width');
    }
  }

  // 6. References / sources: calm footnote-like list under a thin top divider.
  const sources = document.querySelector<HTMLElement>('.article-sources');
  if (sources) {
    const sourceStyle = getComputedStyle(sources);
    const title = sources.querySelector<HTMLElement>('.sources-title');
    if (!title || !title.innerText.trim()) issues.push('sources section title missing');
    const precededByFootnotes = !!sources.previousElementSibling?.classList?.contains('footnotes');
    if (!precededByFootnotes && parseFloat(sourceStyle.borderTopWidth) < 1) {
      issues.push('sources section missing top divider');
    }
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
    const items = sources.querySelectorAll<HTMLElement>('.source-item');
    if (!items.length) issues.push('sources list empty');
    let badgeLeft: number | null = null;
    let badgeWidth: number | null = null;
    for (const item of items) {
      const itemStyle = getComputedStyle(item);
      if (parseFloat(itemStyle.marginTop) !== 0 || parseFloat(itemStyle.marginBottom) !== 0) {
        issues.push('source item has inherited article list margins');
        break;
      }
      const number = item.querySelector<HTMLElement>('.source-number');
      if (!number) {
        issues.push('source number missing');
        break;
      }
      if (/[\[\].]/.test(number.innerText || '')) issues.push('source number uses brackets or punctuation');
      const ns = getComputedStyle(number);
      if (parseFloat(ns.borderTopWidth) > 0 || ns.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        issues.push('source number is still styled as a boxed badge');
        break;
      }
      if (ns.fontVariantNumeric !== 'tabular-nums') issues.push('source number is not tabular');
      if (ns.textAlign !== 'left' && ns.textAlign !== 'start') issues.push('source number is not left-aligned with the heading rail');
      const nr = rectOf(number);
      if (badgeLeft === null || badgeWidth === null) {
        badgeLeft = nr.left;
        badgeWidth = nr.width;
      } else if (Math.abs(nr.left - badgeLeft) > 1 || Math.abs(nr.width - badgeWidth) > 1) {
        issues.push('source numbers are not evenly aligned');
        break;
      }
      const link = item.querySelector<HTMLElement>('.source-title[href]');
      if (link) {
        const ls = getComputedStyle(link);
        if (ls.textDecorationLine.includes('underline')) {
          issues.push('source link has default underline');
          break;
        }
      }
    }
    if (document.querySelector<HTMLElement>('.citation-ref') && !sources.querySelector<HTMLElement>('.source-backlink')) {
      issues.push('sources missing backlink to citation');
    }
    for (const backlink of sources.querySelectorAll<HTMLElement>('.source-backlink')) {
      if (!backlink.querySelector<HTMLElement>('svg') || /[↩]/.test(backlink.textContent || '')) {
        issues.push('source backlink is not a clean SVG control');
        break;
      }
    }
  }

  // 6b. Inline footnote and citation markers are light superscripts, not boxes.
  const footnoteRefs = [...document.querySelectorAll<HTMLElement>('.article .footnote-ref')];
  const citeRefs = [...document.querySelectorAll<HTMLElement>('.article .citation-ref')].filter((ref) => !ref.classList.contains('citation-ref--missing'));
  let footnoteColor: string | null = null;
  const ref = footnoteRefs[0];
  if (ref) {
    const style = getComputedStyle(ref);
    const parentEl = ref.closest<HTMLElement>('p, li, td, h1, h2, h3, h4') || ref.parentElement || ref;
    const parentFont = parseFloat(getComputedStyle(parentEl).fontSize) || 15;
    const refFont = parseFloat(style.fontSize) || 15;
    footnoteColor = style.color;
    if (style.display === 'inline-flex' || style.display === 'flex') issues.push('footnote marker still uses a boxed inline-flex layout');
    if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(style.borderTopWidth) > 0 || parseFloat(style.borderRadius) > 0) {
      issues.push('footnote marker still has a box background or border');
    }
    if (style.textDecorationLine.includes('underline')) issues.push('footnote marker is underlined');
    if (refFont / parentFont > 0.84 || refFont / parentFont < 0.6) {
      issues.push(`footnote marker size is not a light superscript (${(refFont / parentFont).toFixed(2)}em)`);
    }
    if (parseFloat(style.marginLeft) > 2.5) issues.push('footnote marker has an excessive left gap');
    if (style.verticalAlign === 'baseline') issues.push('footnote marker is not superscript');
    if (window.innerWidth <= 1024) {
      const after = getComputedStyle(ref, '::after');
      const left = parseFloat(after.left);
      const right = parseFloat(after.right);
      if (!after.content || after.content === 'none' || parseFloat(after.height) < 40) {
        issues.push('footnote marker missing invisible touch area');
      } else if (!(left <= -1.5 && left >= -3.5) || !(right <= -1.5 && right >= -3.5)) {
        issues.push(`footnote marker touch overhang outside -2..-3px (left=${after.left}, right=${after.right})`);
      }
    }
  }
  for (const ref of citeRefs) {
    const text = (ref.innerText || '').trim();
    if (!/^\[\d+\]$/.test(text)) issues.push('citation marker does not render as compact [n]');
    const style = getComputedStyle(ref);
    const parentEl = ref.closest<HTMLElement>('p, li, td, h1, h2, h3, h4') || ref.parentElement || ref;
    const parentFont = parseFloat(getComputedStyle(parentEl).fontSize) || 15;
    const refFont = parseFloat(style.fontSize) || 15;
    if (style.display === 'inline-flex' || style.display === 'flex') issues.push('citation marker still uses a boxed inline-flex layout');
    if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(style.borderTopWidth) > 0 || parseFloat(style.borderRadius) > 0) {
      issues.push('citation marker still has a heavy box or border');
    }
    if (style.textDecorationLine.includes('underline')) issues.push('citation marker is underlined');
    if (refFont / parentFont > 0.84 || refFont / parentFont < 0.6) {
      issues.push(`citation marker size is not a light superscript (${(refFont / parentFont).toFixed(2)}em)`);
    }
    if (parseFloat(style.marginLeft) > 2.5) issues.push('citation marker has an excessive left gap');
    if (style.verticalAlign === 'baseline') issues.push('citation marker is not superscript');
    if (footnoteColor !== null && style.color === footnoteColor) {
      issues.push('citation marker looks identical to footnote marker');
    }
    if (window.innerWidth <= 1024) {
      const after = getComputedStyle(ref, '::after');
      const left = parseFloat(after.left);
      const right = parseFloat(after.right);
      if (!after.content || after.content === 'none' || parseFloat(after.height) < 40) {
        issues.push('citation marker missing invisible touch area');
      } else if (!(left <= -1.5 && left >= -3.5) || !(right <= -1.5 && right >= -3.5)) {
        issues.push(`citation marker touch overhang outside -2..-3px (left=${after.left}, right=${after.right})`);
      }
    }
    break;
  }

  // 6c. Native Markdown footnotes use the calm reference styling.
  const footnotes = document.querySelector<HTMLElement>('.footnotes');
  if (location.pathname.includes('/docs/architecture/resolver/')) {
    if (!footnotes) issues.push('native Markdown footnote demo missing');
    if (!document.querySelector<HTMLElement>('.footnote-ref')) issues.push('native Markdown footnote reference missing');
  }
  if (footnotes) {
    const fs = getComputedStyle(footnotes);
    if (parseFloat(fs.borderTopWidth) < 1) issues.push('footnotes missing top divider');
    if (parseFloat(fs.marginBottom) > 0.5) issues.push('footnotes have extra bottom margin');
    const footnoteTitle = footnotes.querySelector<HTMLElement>('.footnotes-title');
    const expectedNotes = document.documentElement.lang === 'ru' ? 'Примечания' : 'Notes';
    if (!footnoteTitle || footnoteTitle.innerText.trim() !== expectedNotes) {
      issues.push('footnotes caption missing or unexpected');
    }
    const footnoteOl = footnotes.querySelector<HTMLElement>(':scope > ol') || footnotes.querySelector<HTMLElement>('ol');
    const footnoteLi = footnotes.querySelector<HTMLElement>('li');
    if (footnoteOl) {
      if (getComputedStyle(footnoteOl).listStyleType !== 'none') issues.push('footnotes still use browser list markers');
    }
    if (footnoteLi) {
      const fls = getComputedStyle(footnoteLi);
      if (fls.display !== 'grid') issues.push('footnote item is not in the aligned number column grid');
      const before = getComputedStyle(footnoteLi, '::before');
      if (!before.content || before.content === 'none' || before.content === 'normal') {
        issues.push('footnote item has no generated number in the aligned column');
      }
      if (before.textAlign !== 'left' && before.textAlign !== 'start') {
        issues.push('footnote number is not left-aligned with the heading rail');
      }
      if (before.lineHeight !== getComputedStyle(footnoteLi.querySelector<HTMLElement>('p') || footnoteLi).lineHeight) {
        issues.push('footnote number line-height differs from its first line');
      }
      if (before.fontSize !== getComputedStyle(footnoteLi.querySelector<HTMLElement>('p') || footnoteLi).fontSize) {
        issues.push('footnote number font-size differs from its first line');
      }
    }
    if (sources) {
      const ss = getComputedStyle(sources);
      if (fs.fontSize !== ss.fontSize || fs.color !== ss.color || fs.lineHeight !== ss.lineHeight) {
        issues.push('footnotes and sources typography differ');
      }
      const dividerCount = [fs.borderTopWidth, ss.borderTopWidth].filter((width) => parseFloat(width) >= 1).length;
      if (dividerCount !== 1) {
        issues.push(`Notes and References must share one top divider (found ${dividerCount})`);
      }
      const gap = sources.getBoundingClientRect().top - footnotes.getBoundingClientRect().bottom;
      if (gap > 32) issues.push(`footnotes and sources have a large gap (${Math.round(gap)}px)`);
      const sourcesTitle = sources.querySelector<HTMLElement>('.sources-title');
      if (footnoteTitle && sourcesTitle) {
        const ft = getComputedStyle(footnoteTitle);
        const st = getComputedStyle(sourcesTitle);
        const keys = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'lineHeight', 'marginBottom'] as const;
        for (const key of keys) {
          if (ft[key] !== st[key]) {
            issues.push(`footnotes caption style differs from sources title (${key})`);
            break;
          }
        }
      }
      const sourceItem = sources.querySelector<HTMLElement>('.source-item');
      if (sourceItem && footnoteLi) {
        if (getComputedStyle(footnoteLi).gridTemplateColumns !== getComputedStyle(sourceItem).gridTemplateColumns) {
          issues.push('footnote and source number columns are not aligned to one grid');
        }
      }
    }
    const fp = footnotes.querySelector<HTMLElement>('li p');
    if (fp && parseFloat(getComputedStyle(fp).marginBottom) > 0) {
      issues.push('footnote paragraph has extra bottom margin');
    }
    for (const backlink of footnotes.querySelectorAll<HTMLElement>('.footnote-backref')) {
      if (!backlink.querySelector<HTMLElement>('svg') || /[↩]/.test(backlink.textContent || '')) {
        issues.push('footnote backlink is not a clean SVG control');
        break;
      }
    }
  }

  // 6c-bis. Adjacent citation/footnote markers keep a visible micro-gap.
  const adjacentMarkerSelector = [
    '.citation-ref + .footnote-ref',
    '.footnote-ref + .citation-ref',
    '.citation-ref + .citation-ref',
    '.footnote-ref + .footnote-ref',
    '.citation-ref + sup > .footnote-ref',
    'sup:has(> .footnote-ref) + .citation-ref',
    'sup:has(> .footnote-ref) + sup > .footnote-ref',
  ].join(', ');
  for (const marker of document.querySelectorAll<HTMLElement>(adjacentMarkerSelector)) {
    if (!visible(marker)) continue;
    const markerStyle = getComputedStyle(marker);
    if (!(parseFloat(markerStyle.marginLeft) > 1.5)) {
      issues.push(`adjacent citation/footnote markers have insufficient horizontal gap (${markerStyle.marginLeft})`);
      break;
    }
  }

  // Adjacent reference marker touch extensions must stay within -2..-3px
  // horizontally so [1][2]-style neighbours never swallow each other's taps.
  if (window.innerWidth <= 1024) {
    const isMarker = (el: Element | null | undefined): el is HTMLElement =>
      el instanceof HTMLElement && (el.classList.contains('citation-ref') || el.classList.contains('footnote-ref'));
    for (const marker of document.querySelectorAll<HTMLElement>(adjacentMarkerSelector)) {
      if (!visible(marker)) continue;
      let prev: Element | null = null;
      if (marker.parentElement && marker.parentElement.tagName === 'SUP') {
        const previousBox = marker.parentElement.previousElementSibling;
        if (isMarker(previousBox)) prev = previousBox;
        else if (previousBox) prev = previousBox.querySelector('.footnote-ref, .citation-ref');
      } else {
        prev = marker.previousElementSibling;
      }
      if (!isMarker(prev) || !visible(prev)) continue;
      const a = touchRectOf(prev);
      const b = touchRectOf(marker);
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      if (overlapX > 2.5) {
        issues.push(`adjacent reference marker touch areas overlap (${overlapX.toFixed(1)}px)`);
        break;
      }
    }
  }

  // 6c-ter. Display formulas stay close to their introduction and following
  // text; a where-list clings even closer to its equation.
  for (const equationEl of document.querySelectorAll<HTMLElement>('.equation')) {
    if (!visible(equationEl)) continue;
    const eqRect = rectOf(equationEl);
    const prev = equationEl.previousElementSibling;
    const next = equationEl.nextElementSibling;
    if (prev && visible(prev) && !hiddenVisual(prev)) {
      const gap = eqRect.top - rectOf(prev).bottom;
      if (gap > 28.5) issues.push(`space above equation too large (${gap.toFixed(1)}px)`);
    }
    if (next && visible(next) && !hiddenVisual(next)) {
      const gap = rectOf(next).top - eqRect.bottom;
      if (next.classList.contains('equation-where')) {
        if (gap > 18.5) issues.push(`equation to where gap too large (${gap.toFixed(1)}px)`);
      } else if (gap > 28.5) {
        issues.push(`space below equation too large (${gap.toFixed(1)}px)`);
      }
    }
  }
  for (const display of document.querySelectorAll<HTMLElement>('.article .katex-display')) {
    if (display.closest('.equation') || !visible(display)) continue;
    let block: HTMLElement = display;
    const parent = display.parentElement;
    if (parent && parent.matches('.article > p') && parent.children.length === 1 && parent.firstElementChild === display) {
      block = parent;
    }
    const blockRect = rectOf(block);
    const prev = block.previousElementSibling;
    const next = block.nextElementSibling;
    if (prev && visible(prev) && !hiddenVisual(prev)) {
      const gap = blockRect.top - rectOf(prev).bottom;
      if (gap > 28.5) issues.push(`space above display formula too large (${gap.toFixed(1)}px)`);
    }
    if (next && visible(next) && !hiddenVisual(next)) {
      const gap = rectOf(next).top - blockRect.bottom;
      if (gap > 28.5) issues.push(`space below display formula too large (${gap.toFixed(1)}px)`);
    }
  }

  // 6d. Blog uses real sections instead of Hugo categories taxonomy.
  if (/(^|\/)blog(\/|$)/.test(location.pathname)) {
    const badLink = [...document.querySelectorAll<HTMLElement>('a[href*="/categories/"]')].find((link) => {
      if (!visible(link)) return false;
      // The dedicated All categories catalog is a real page; only a taxonomy
      // category link (any other label/class) is considered stale.
      const isCatalog = link.classList.contains('category-link-more') &&
        /(All categories|Все категории)/i.test(link.innerText || '');
      return !isCatalog;
    });
    if (badLink) issues.push('blog still links to /categories/ taxonomy');
    const crumbs = document.querySelector<HTMLElement>('.breadcrumbs');
    if (crumbs && /(^|\s)(Categories|Категории)(\s|$|›)/.test(crumbs.innerText)) {
      issues.push('breadcrumbs use taxonomy Categories');
    }
    const sidebarLinks = [...document.querySelectorAll<HTMLElement>('.blog-sidebar-wrapper .category-list .category-link')];
    if (!sidebarLinks.length) issues.push('blog sidebar section list missing');
    if (sidebarLinks.length > 5) issues.push(`blog sidebar category list exceeds 5 rows (${sidebarLinks.length})`);
    for (const link of sidebarLinks) {
      if (link.classList.contains('category-link-more')) continue;
      if ((link.getAttribute('href') || '').includes('/categories/')) {
        issues.push('blog sidebar links to taxonomy category');
        break;
      }
    }
    if (!sidebarLinks.some((link) => /All posts|Все посты/.test(link.innerText))) {
      issues.push('blog sidebar missing All posts entry');
    }
    const moreLink = document.querySelector<HTMLElement>('.blog-sidebar-wrapper .category-link-more');
    if (moreLink) {
      const href = moreLink.getAttribute('href') || '';
      const isCategoriesCatalog = /(^|\/)categories\/$/.test(href);
      const isSectionsCatalog = /(^|\/)sections\/$/.test(href);
      if (!href || (!isCategoriesCatalog && !isSectionsCatalog)) {
        issues.push('all categories/sections link missing or points to taxonomy');
      }
      if (!/(All (sections|categories)|Все (разделы|категории))/i.test(moreLink.innerText)) {
        issues.push('all categories/sections link is not localized');
      }
    }
    if (/\/blog\/$/.test(location.pathname)) {
      const feed = document.querySelector<HTMLElement>('.main-content-body .blog-bento-feed');
      if (!feed) {
        issues.push('blog root feed missing');
      } else {
        const seriesCard = feed.querySelector<HTMLElement>('.blog-series-card');
        if (fullFixture && !seriesCard) issues.push('blog feed missing collapsed series card');
        else if (seriesCard && !/(article series|серия статей)/i.test(seriesCard.innerText)) issues.push('series card missing series label');
        const regularCards = [...feed.querySelectorAll<HTMLElement>('article')].filter((card) => !card.classList.contains('blog-series-card'));
        if (!regularCards.length) issues.push('blog feed missing expanded regular article cards');
        for (const card of regularCards) {
          if (card.querySelector<HTMLElement>('.card-category')) {
            issues.push('blog root cards show redundant blog section badge');
            break;
          }
        }
      }
    }
    if (/\/blog\/[^/]+\/$/.test(location.pathname) && !/\/blog\/sections\/$/.test(location.pathname)) {
      for (const card of document.querySelectorAll<HTMLElement>('.blog-bento-feed .card-category')) {
        if (visible(card)) {
          issues.push('section cards show redundant current section badge');
          break;
        }
      }
    }
    if (/\/blog\/sections\/$/.test(location.pathname)) {
      const grid = document.querySelector<HTMLElement>('.main-content-body .blog-sections-grid');
      if (!grid) {
        issues.push('all sections catalog missing inside main-content-body');
      } else {
        const cards = [...grid.querySelectorAll<HTMLElement>('.blog-section-card')];
        if (!cards.length) issues.push('all sections catalog has no section cards');
        for (const card of cards) {
          if (!card.querySelector<HTMLElement>('h3')) issues.push('section card missing title');
          if (!card.querySelector<HTMLElement>('.blog-section-card-count')) issues.push('section card missing article count');
          if (!card.querySelector<HTMLElement>('.blog-section-card-updated time')) issues.push('section card missing last updated date');
        }
        if (!grid.querySelector<HTMLElement>('.blog-section-series-badge')) issues.push('section catalog missing series marker');
      }
    }
  }

  // 6e. Every page keeps a soft divider rule above the footer.
  const siteFooter = document.querySelector<HTMLElement>('.footer');
  if (siteFooter) {
    const footerStyle = getComputedStyle(siteFooter);
    if (parseFloat(footerStyle.borderTopWidth) < 1) issues.push('footer missing top divider');
  }

  // 7. Footer llms link: same compact geometry as RSS, no label, no overlap.
  const llms = document.querySelector<HTMLElement>('.footer-link-llms');
  if (llms) {
    const rss = document.querySelector<HTMLElement>('.footer-link-rss');
    const llmsStyle = getComputedStyle(llms);
    if (llms.querySelector<HTMLElement>('.footer-link-label') && visible(llms.querySelector<HTMLElement>('.footer-link-label'))) {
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
    const links = document.querySelector<HTMLElement>('.footer-links');
    const footer = document.querySelector<HTMLElement>('.footer');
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
        const prevEl = sorted[i - 1];
        const currEl = sorted[i];
        if (!prevEl || !currEl) continue;
        const prev = rectOf(prevEl);
        const curr = rectOf(currEl);
        if (Math.abs(curr.top - prev.top) < 2 && curr.left < prev.right - 0.5) {
          metrics.footerLinksOverlap += 1;
          issues.push('footer links overlap');
          break;
        }
      }
    }
  }

  // 8. Donation card/crypto buttons: identical geometry, borders and colors.
  const donateCard = document.querySelector<HTMLElement>('.donation-button-card');
  const donateCrypto = document.querySelector<HTMLElement>('.donation-button-crypto');
  if (donateCard && donateCrypto) {
    const a = getComputedStyle(donateCard);
    const b = getComputedStyle(donateCrypto);
    const keys = [
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor',
      'borderRadius', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'backgroundColor', 'color', 'fontSize', 'fontWeight', 'lineHeight',
    ] as const;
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
  const aboutContent = document.querySelector<HTMLElement>('.about-content');
  if (aboutContent) {
    const heading = aboutContent.querySelector<HTMLElement>('h2');
    if (heading) {
      const hs = getComputedStyle(heading);
      if (parseFloat(hs.marginTop) < 16 || parseFloat(hs.borderBottomWidth) < 1) {
        issues.push('about content headings are not styled');
      }
    }
    const link = aboutContent.querySelector<HTMLElement>('a');
    if (link) {
      const ls = getComputedStyle(link);
      if (ls.color === 'rgb(0, 0, 238)' || contrast(blend(parseColor(ls.color), effectiveBackground(link)), effectiveBackground(link)) < 4.5) {
        issues.push('about content link uses unstyled / low-contrast color');
      }
    }
  }
  const aboutContrastSelectors = ['.contact-link', '.tech-item', '.about-content h2', '.about-content a'];
  for (const selector of aboutContrastSelectors) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if (!visible(el) || !el.innerText.trim()) continue;
      const style = getComputedStyle(el);
      const fg = parseColor(style.color);
      const bg = effectiveBackground(el);
      const ratio = contrast(blend(fg, bg), bg);
      const fontSize = parseFloat(style.fontSize);
      const fontWeight = parseInt(style.fontWeight, 10) || 400;
      const large = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minimum = large ? 3 : 4.5;
      if (ratio < minimum - 0.05) {
        issues.push(`low contrast ${selector} (${ratio.toFixed(2)}:1)`);
        break;
      }
    }
  }

  // 10. Disassembly address contrast + key component text contrast.
  const contrastSelectors = [
    '.da-addr', '.article-card-title a', '.article-card-desc', '.tag-chip', '.difficulty-badge',
    '.article-action', '.donation-button', '.source-content', '.source-number', '.source-meta', '.footer-text',
    '.single-meta-info', '.article td', '.article th', '.search-trigger',
    '.docs-nav-root .docs-root-link', '.docs-nav-root .sidebar-link', '.docs-nav-root .sidebar-group-toggle',
  ];
  const checked = new Set();
  for (const selector of contrastSelectors) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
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
    const sourcesTitle = document.querySelector<HTMLElement>('.article-sources .sources-title');
    if (sourcesTitle && sourcesTitle.innerText.trim() !== 'Источники') {
      issues.push(`RU sources title unexpected: ${sourcesTitle.innerText.trim()}`);
    }
  } else {
    const sourcesTitle = document.querySelector<HTMLElement>('.article-sources .sources-title');
    if (sourcesTitle && sourcesTitle.innerText.trim() !== 'References') {
      issues.push(`EN sources title unexpected: ${sourcesTitle.innerText.trim()}`);
    }
  }

  return { issues: [...new Set(issues)], metrics };
}

async function auditMatrix(browser: Browser, baseURL: string, iconIds: string[]) {
  const failures: string[] = [];
  const metrics = { maxSearchOffset: 0, maxOverflow: 0, cardTitlesUnderlined: 0, footerLinksOverlap: 0 };
  let pagesChecked = 0;

  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      const page = await openPage(browser, viewport, theme);
      for (const route of ROUTES) {
        await load(page, baseURL, route);
        await ensureImagesLoaded(page);
        const result = await page.evaluate(collectPageChecks);
        const layout = await page.evaluate(collectLayoutChecks, iconIds);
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
        for (const issue of layout.spacing) {
          failures.push(`[${viewport.name}/${theme}] ${route}: spacing: ${issue}`);
        }
        for (const issue of layout.icons) {
          failures.push(`[${viewport.name}/${theme}] ${route}: icon: ${issue}`);
        }
        for (const issue of layout.grids) {
          failures.push(`[${viewport.name}/${theme}] ${route}: grid: ${issue}`);
        }
      }
      await page.close();
    }
  }
  return { failures, metrics, pagesChecked };
}

async function auditLayoutMatrix(browser: Browser, baseURL: string, iconIds: string[], routes: string[] = ROUTES) {
  const failures: string[] = [];
  let pagesChecked = 0;
  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      const page = await openPage(browser, viewport, theme);
      for (const route of routes) {
        await load(page, baseURL, route);
        await ensureImagesLoaded(page);
        const layout = await page.evaluate(collectLayoutChecks, iconIds);
        const pageChecks = await page.evaluate(collectPageChecks, false);
        pagesChecked += 1;
        for (const issue of pageChecks.issues) failures.push(`[${viewport.name}/${theme}] ${route}: ${issue}`);
        for (const issue of layout.spacing) failures.push(`[${viewport.name}/${theme}] ${route}: spacing: ${issue}`);
        for (const issue of layout.icons) failures.push(`[${viewport.name}/${theme}] ${route}: icon: ${issue}`);
        for (const issue of layout.grids) failures.push(`[${viewport.name}/${theme}] ${route}: grid: ${issue}`);
      }
      await page.close();
    }
  }
  return { failures, pagesChecked };
}

async function auditHeaderWidths(browser: Browser, baseURL: string) {
  const failures: string[] = [];
  const widths = [768, 769, 1024, 1025, 1100, 1200, 1280, 1319, 1320, 1440, 1920];
  const routes = ['/docs/', '/ru/docs/'];
  let maxOffset = 0;
  let maxOverflow = 0;
  const page = await openPage(browser, { width: 1440, height: 900 }, 'light');

  for (const width of widths) {
    await page.setViewport({ width, height: 800, deviceScaleFactor: 1 });
    for (const route of routes) {
      await load(page, baseURL, route);
      const result = await page.evaluate(() => {
        const r = (el: Element) => {
          const b = el.getBoundingClientRect();
          return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height };
        };
        const visible = (el: Element | null): boolean => {
          if (!el) return false;
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden') return false;
          const b = el.getBoundingClientRect();
          return b.width > 0 && b.height > 0;
        };
        const header = document.querySelector<HTMLElement>('.header');
        const search = document.querySelector<HTMLElement>('.header-search');
        const issues: string[] = [];
        let offset: number | null = null;
        if (header && search && visible(search)) {
          const hr = r(header);
          const sr = r(search);
          offset = Math.round(((sr.left + sr.width / 2) - (hr.left + hr.width / 2)) * 10) / 10;
          if (Math.abs(offset) > 2) issues.push(`search center offset ${offset}px`);
          for (const selector of ['.header-left .menu-toggle', '.header-left .header-logo', '.header-left .header-menu']) {
            const el = document.querySelector<HTMLElement>(selector);
            if (el && visible(el) && r(el).right > sr.left + 0.5) issues.push(`${selector} overlaps search`);
          }
          const actions = document.querySelector<HTMLElement>('.header-actions');
          if (actions && visible(actions) && r(actions).left < sr.right - 0.5) issues.push('actions overlap search');
        }
        if (document.documentElement.scrollWidth > window.innerWidth + 0.5) {
          issues.push(`horizontal overflow ${document.documentElement.scrollWidth}px > ${window.innerWidth}px`);
        }
        if (window.innerWidth >= 1025) {
          if (header && Math.abs(r(header).right - window.innerWidth) > 0.5) {
            issues.push(`header right edge ${r(header).right.toFixed(1)}px != innerWidth ${window.innerWidth}px`);
          }
          if (document.documentElement.offsetWidth !== window.innerWidth) {
            issues.push(`documentElement.offsetWidth ${document.documentElement.offsetWidth}px != innerWidth ${window.innerWidth}px`);
          }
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

async function auditInitialShellStability(browser: Browser, baseURL: string) {
  const failures: string[] = [];
  let checks = 0;
  const fail = (name: string, message: string): void => {
    failures.push(`[first-render] ${name}: ${message}`);
    checks += 1;
  };
  const pass = (): void => { checks += 1; };
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.setBypassServiceWorker(true);
  let blockDeferredAssets = true;
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = request.url();
    const isDeferredScript = /\/js\/css-async\.[^/]+\.js(?:\?|$)/.test(url);
    const isMainStylesheet = /\/css\/main\.[^/]+\.css(?:\?|$)/.test(url);
    if (blockDeferredAssets && (isDeferredScript || isMainStylesheet)) {
      void request.abort();
    } else {
      void request.continue();
    }
  });

  const measure = () => page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width };
    };
    const root = document.documentElement;
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      offsetWidth: root.offsetWidth,
      clientWidth: root.clientWidth,
      scrollHeight: root.scrollHeight,
      clientHeight: root.clientHeight,
      header: box('.header'),
      headerContainer: box('.header-container'),
      docsContainer: box('.docs-container'),
    };
  });

  try {
    for (const route of ['/', '/blog/', '/docs/']) {
      blockDeferredAssets = true;
      await page.goto(baseURL + route, { waitUntil: 'load', timeout: 20000 });
      await page.evaluate(() => new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }));
      const initial = await measure();

      const initialIssues: string[] = [];
      if (initial.offsetWidth !== initial.innerWidth) {
        initialIssues.push(`critical-only offsetWidth ${initial.offsetWidth}px != innerWidth ${initial.innerWidth}px`);
      }
      if (!initial.header || Math.abs(initial.header.right - initial.innerWidth) > 0.5) {
        initialIssues.push(`critical-only header right ${initial.header?.right ?? 'missing'}px != innerWidth ${initial.innerWidth}px`);
      }
      if (initial.scrollHeight > initial.clientHeight + 0.5) {
        initialIssues.push(`critical-only document scrolls (${initial.scrollHeight}px > ${initial.clientHeight}px)`);
      }
      if (initialIssues.length) {
        fail(`${route} critical-only`, initialIssues.join('; '));
      } else {
        pass();
      }

      blockDeferredAssets = false;
      await load(page, baseURL, route);
      const settled = await measure();
      const keys: Array<keyof typeof initial> = ['offsetWidth', 'clientWidth', 'scrollHeight', 'clientHeight'];
      const boxKeys = ['header', 'headerContainer', 'docsContainer'] as const;
      const jumps: string[] = [];
      for (const key of keys) {
        if (typeof initial[key] === 'number' && typeof settled[key] === 'number' && Math.abs((initial[key] as number) - (settled[key] as number)) > 0.5) {
          jumps.push(`${key} ${initial[key]} -> ${settled[key]}`);
        }
      }
      for (const key of boxKeys) {
        const before = initial[key];
        const after = settled[key];
        if (!before || !after) continue;
        for (const prop of ['left', 'right', 'width'] as const) {
          if (Math.abs(before[prop] - after[prop]) > 0.5) {
            jumps.push(`${key}.${prop} ${before[prop].toFixed(1)} -> ${after[prop].toFixed(1)}`);
          }
        }
      }
      if (jumps.length) {
        fail(`${route} first-paint shift`, jumps.join('; '));
      } else if (settled.offsetWidth !== settled.innerWidth) {
        fail(`${route} settled`, `offsetWidth ${settled.offsetWidth}px != innerWidth ${settled.innerWidth}px`);
      } else if (!settled.header || Math.abs(settled.header.right - settled.innerWidth) > 0.5) {
        fail(`${route} settled`, `header right ${settled.header?.right ?? 'missing'}px != innerWidth ${settled.innerWidth}px`);
      } else {
        pass();
      }
    }
  } finally {
    await page.close();
  }

  return { failures, checks };
}

async function auditLongContent(browser: Browser, baseURL: string) {
  const failures: string[] = [];
  let checks = 0;
  const pass = (_name?: string): void => { checks += 1; };
  const fail = (name: string, message: string): void => { failures.push(`[long content] ${name}: ${message}`); checks += 1; };
  const viewports = [
    { name: 'tablet-landscape', width: 1024, height: 768 },
    { name: 'tablet', width: 820, height: 1180 },
    { name: 'tablet-portrait', width: 768, height: 1024 },
    { name: 'mobile-large', width: 430, height: 932 },
    { name: 'mobile', width: 390, height: 844 },
    { name: 'mobile-small', width: 375, height: 667 },
  ];
  const routes = ['/docs/architecture/resolver/', '/blog/migrating-a-monorepo/02-ci-cache-and-rollout/'];

  for (const theme of THEMES) {
    for (const viewport of viewports) {
      const page = await openPage(browser, viewport, theme);
      for (const route of routes) {
        const tag = `${viewport.name}/${theme} ${route}`;
        try {
          await load(page, baseURL, route);
          const result = await page.evaluate(() => {
            const host = document.querySelector<HTMLElement>('.article');
            if (!host) return { error: 'article container missing' };
            // Invisible mobile touch targets on reference markers are absolutely
            // positioned pseudo-elements; they should not count as long-content
            // overflow in the scrollWidth measurement.
            const calibrationStyle = document.createElement('style');
            calibrationStyle.textContent = '.article .footnote-ref::after, .article .citation-ref::after { display: none; }';
            document.head.appendChild(calibrationStyle);
            const longToken = 'very-long-unbroken-identifier-'.repeat(14) + 'end';
            const longUrl = `https://example.com/${'path-segment-'.repeat(28)}resource?query=${'value'.repeat(24)}`;
            const box = document.createElement('div');
            box.id = 'ui-audit-long-content';

            const p = document.createElement('p');
            const link = document.createElement('a');
            link.href = longUrl;
            link.textContent = longUrl;
            p.append('Long URL: ', link, ' and inline token ', longToken);
            box.appendChild(p);

            const heading = document.createElement('h2');
            heading.textContent = longToken;
            box.appendChild(heading);

            const pre = document.createElement('pre');
            const preCode = document.createElement('code');
            preCode.textContent = `curl -fsSL ${longUrl} | ${'x'.repeat(180)}`;
            pre.appendChild(preCode);
            box.appendChild(pre);

            const tableWrap = document.createElement('div');
            tableWrap.className = 'table-scroll-wrapper';
            const table = document.createElement('table');
            const tbody = document.createElement('tbody');
            const tr = document.createElement('tr');
            for (let i = 0; i < 4; i += 1) {
              const td = document.createElement('td');
              td.style.whiteSpace = 'nowrap';
              td.textContent = i === 0 ? longUrl : longToken.slice(0, 120);
              tr.appendChild(td);
            }
            tbody.appendChild(tr);
            table.appendChild(tbody);
            tableWrap.appendChild(table);
            box.appendChild(tableWrap);

            const math = document.createElement('div');
            math.className = 'katex-display';
            const katex = document.createElement('span');
            katex.className = 'katex';
            katex.style.width = '1800px';
            katex.style.display = 'inline-block';
            katex.textContent = 'x'.repeat(260);
            math.appendChild(katex);
            box.appendChild(math);

            const mermaidWrap = document.createElement('div');
            mermaidWrap.className = 'mermaid-wrapper';
            const mermaid = document.createElement('div');
            mermaid.className = 'mermaid';
            const diagram = document.createElement('div');
            diagram.className = 'mermaid-diagram-svg';
            diagram.style.flex = '0 0 1800px';
            diagram.style.width = '1800px';
            diagram.style.height = '48px';
            diagram.textContent = 'mermaid wide diagram';
            mermaid.appendChild(diagram);
            mermaidWrap.appendChild(mermaid);
            box.appendChild(mermaidWrap);

            host.appendChild(box);
            const hostRect = host.getBoundingClientRect();
            const contentStyle = getComputedStyle(host);
            const contentLeft = hostRect.left + parseFloat(contentStyle.paddingLeft) + parseFloat(contentStyle.borderLeftWidth);
            const contentRight = hostRect.right - parseFloat(contentStyle.paddingRight) - parseFloat(contentStyle.borderRightWidth);
            const blocks: Array<{ name: string; outside: boolean; overflow: number; scrollableOk: boolean; left: number; right: number }> = [];
            const diagnostics = {
              docOverflow: document.documentElement.scrollWidth - window.innerWidth,
              bodyOverflow: document.body.scrollWidth - window.innerWidth,
              hostOverflow: host.scrollWidth - host.clientWidth,
              hostLeft: hostRect.left,
              hostRight: hostRect.right,
              contentLeft,
              contentRight,
              blocks,
            };
            const checkBlock = (name: string, el: Element, scrollable: boolean): void => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              const outside = r.left < contentLeft - 1 || r.right > contentRight + 1;
              const overflow = el.scrollWidth - el.clientWidth;
              const scrollableOk = !scrollable || ['auto', 'scroll'].includes(style.overflowX);
              diagnostics.blocks.push({ name, outside, overflow, scrollableOk, left: r.left, right: r.right });
            };
            checkBlock('paragraph', p, false);
            checkBlock('heading', heading, false);
            checkBlock('pre', pre, true);
            checkBlock('table', tableWrap, true);
            checkBlock('math', math, true);
            checkBlock('mermaid', mermaid, true);
            box.remove();
            calibrationStyle.remove();
            return diagnostics;
          });
          if ('error' in result) {
            fail(tag, result.error);
            continue;
          }
          const problems = [];
          if (result.docOverflow > 0.5) problems.push(`page overflow ${result.docOverflow}px`);
          if (result.bodyOverflow > 0.5) problems.push(`body overflow ${result.bodyOverflow}px`);
          if (result.hostOverflow > 2) problems.push(`article overflow ${result.hostOverflow}px`);
          for (const block of result.blocks) {
            if (block.outside) problems.push(`${block.name} outside content box`);
            if (!block.scrollableOk) problems.push(`${block.name} is not a horizontal scroller`);
            if (['paragraph', 'heading'].includes(block.name) && block.overflow > 2) {
              problems.push(`${block.name} text does not wrap (${block.overflow}px overflow)`);
            }
          }
          if (problems.length) fail(tag, problems.join('; '));
          else pass();
        } catch (error) {
          fail(tag, error instanceof Error ? error.message : String(error));
        }
      }
      await page.close();
    }
  }
  return { failures, checks };
}

function collectOverlayGeometry(kind: string): string[] {
  const issues: string[] = [];
  const visible = (el: Element | null): boolean => {
    if (!el || !el.isConnected) return false;
    if (el.matches('.visually-hidden, template, script, style, [hidden]')) return false;
    let node: Element | null = el;
    while (node && node !== document.documentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) <= 0.01) return false;
      node = node.parentElement;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const rect = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  };
  // Effective hit area including an absolutely positioned ::before/::after
  // touch extension, matching touchRectOf in collectPageChecks.
  const touchRect = (el: Element) => {
    const base = rect(el);
    const touch = { ...base };
    for (const pseudo of ['::before', '::after']) {
      const style = getComputedStyle(el, pseudo);
      const content = style.content;
      if (!content || content === 'none' || content === 'normal') continue;
      if (style.position !== 'absolute' && style.position !== 'fixed') continue;
      const num = (value: string): number | null => {
        const n = parseFloat(value);
        return Number.isFinite(n) ? n : null;
      };
      const top = num(style.top);
      const bottom = num(style.bottom);
      const left = num(style.left);
      const right = num(style.right);
      let topEdge = top !== null ? base.top + top : base.top;
      let bottomEdge = bottom !== null ? base.bottom - bottom : base.bottom;
      let leftEdge = left !== null ? base.left + left : base.left;
      let rightEdge = right !== null ? base.right - right : base.right;
      const width = num(style.width);
      const height = num(style.height);
      if (top === null && bottom === null && height !== null) bottomEdge = topEdge + height;
      if (left === null && right === null && width !== null) rightEdge = leftEdge + width;
      touch.left = Math.min(touch.left, leftEdge);
      touch.right = Math.max(touch.right, rightEdge);
      touch.top = Math.min(touch.top, topEdge);
      touch.bottom = Math.max(touch.bottom, bottomEdge);
      touch.width = touch.right - touch.left;
      touch.height = touch.bottom - touch.top;
    }
    return touch;
  };
  const content = (el: Element) => {
    const r = rect(el);
    const style = getComputedStyle(el);
    const htmlEl = el instanceof HTMLElement ? el : null;
    const borderX = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
    const scrollbarX = htmlEl
      ? Math.max(0, htmlEl.offsetWidth - htmlEl.clientWidth - borderX)
      : 0;
    const left = r.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const right = r.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight) - scrollbarX;
    const top = r.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
    const bottom = r.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom);
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  };
  const textBounds = (el: Element): { left: number; right: number; top: number; bottom: number } | null => {
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.textContent && node.textContent.trim()) {
        const parent = node.parentElement;
        if (parent && visible(parent)) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of Array.from(range.getClientRects())) {
            if (r.width <= 0.05 || r.height <= 0.05) continue;
            left = Math.min(left, r.left);
            right = Math.max(right, r.right);
            top = Math.min(top, r.top);
            bottom = Math.max(bottom, r.bottom);
          }
        }
      }
      node = walker.nextNode();
    }
    return Number.isFinite(left) ? { left, right, top, bottom } : null;
  };
  const near = (a: number, b: number, tolerance = 1): boolean => Math.abs(a - b) <= tolerance;

  let root: HTMLElement | null = null;
  if (kind === 'search') root = document.querySelector<HTMLElement>('.search-modal-content');
  else if (kind === 'donation') root = document.querySelector<HTMLElement>('#donation-modal .donation-modal-inner');
  else if (kind === 'license') root = document.querySelector<HTMLElement>('#license-modal .modal-container');
  else if (kind === 'define') root = document.querySelector<HTMLElement>('.define-modal-backdrop.visible .define-modal-container') || document.querySelector<HTMLElement>('.define-modal-container');
  else if (kind === 'lightbox') root = document.querySelector<HTMLElement>('.lightbox.active');
  if (!root) return [`${kind}: overlay root missing`];

  if (kind === 'lightbox') {
    const lbRect = rect(root);
    const contentEl = root.querySelector<HTMLElement>('.lightbox-content');
    if (contentEl && visible(contentEl)) {
      const cr = rect(contentEl);
      if (!near((cr.left + cr.right) / 2, (lbRect.left + lbRect.right) / 2, 1.5)) {
        issues.push(`${kind}: media not centered horizontally`);
      }
    }
    const close = root.querySelector<HTMLElement>('.lightbox-close');
    if (close && visible(close)) {
      const cr = rect(close);
      if (cr.right > lbRect.right + 0.5 || cr.top < lbRect.top - 0.5) {
        issues.push(`${kind}: close button clipped`);
      }
    }
    const toolbar = root.querySelector<HTMLElement>('.lightbox-toolbar');
    if (toolbar && visible(toolbar)) {
      const tr = rect(toolbar);
      if (tr.left < -0.5 || tr.right > window.innerWidth + 0.5 || tr.bottom > window.innerHeight + 0.5) {
        issues.push(`${kind}: toolbar outside viewport`);
      }
      const buttons = [...toolbar.querySelectorAll<HTMLElement>('.lightbox-btn')].filter(visible);
      if (buttons.length > 1) {
        const centers = buttons.map((button) => {
          const r = rect(button);
          return (r.top + r.bottom) / 2;
        });
        if (Math.max(...centers) - Math.min(...centers) > 1) issues.push(`${kind}: toolbar controls misaligned`);
      }
    }
    return issues;
  }

  const header = root.querySelector<HTMLElement>('.modal-header, .define-modal-header, .donation-modal-header, .search-modal-header');
  if (!header || !visible(header)) return [`${kind}: header missing`];
  const headerContent = content(header);

  if (kind === 'search') {
    const icon = header.querySelector<HTMLElement>('svg');
    if (icon && visible(icon) && !near(rect(icon).left, headerContent.left, 1)) {
      issues.push(`${kind}: search icon off header rail (${rect(icon).left.toFixed(1)} vs ${headerContent.left.toFixed(1)})`);
    }
  } else {
    const title = header.querySelector<HTMLElement>('h2, h3');
    const titleBounds = title ? textBounds(title) : null;
    if (titleBounds && !near(titleBounds.left, headerContent.left, 1)) {
      issues.push(`${kind}: title off header rail (${titleBounds.left.toFixed(1)} vs ${headerContent.left.toFixed(1)})`);
    }
  }

  const close = header.querySelector<HTMLElement>('.modal-close, .define-modal-close, .donation-modal-close, .search-modal-close');
  if (close && visible(close)) {
    const closeRect = rect(close);
    if (closeRect.left < headerContent.left - 0.75 || closeRect.right > headerContent.right + 0.75 ||
        closeRect.top < headerContent.top - 0.75 || closeRect.bottom > headerContent.bottom + 0.75) {
      issues.push(`${kind}: close button box outside header content (${closeRect.left.toFixed(1)}..${closeRect.right.toFixed(1)} vs ${headerContent.left.toFixed(1)}..${headerContent.right.toFixed(1)})`);
    }
    const closeTouch = touchRect(close);
    if (closeTouch.width < 43.5 || closeTouch.height < 43.5) {
      issues.push(`${kind}: close button touch target too small (${closeTouch.width.toFixed(1)}×${closeTouch.height.toFixed(1)}px)`);
    }
    const closeStyle = getComputedStyle(close);
    if (parseFloat(closeStyle.marginLeft) < -0.5 || parseFloat(closeStyle.marginRight) < -0.5) {
      issues.push(`${kind}: close button uses negative horizontal margin`);
    }
    const candidates = [...close.querySelectorAll<HTMLElement>('svg, kbd')].filter(visible);
    const visual = candidates.find((el) => el.matches('kbd')) || candidates[0];
    if (!visual) issues.push(`${kind}: close icon missing`);
  }

  const body = root.querySelector<HTMLElement>('.modal-body, .define-modal-body, .donation-modal-body, .search-results');
  if (body && visible(body)) {
    const bodyContent = content(body);
    const bodyStyle = getComputedStyle(body);
    const bodyScrollbarWidth = Math.max(
      0,
      body.offsetWidth - body.clientWidth - parseFloat(bodyStyle.borderLeftWidth) - parseFloat(bodyStyle.borderRightWidth),
    );
    if (!near(bodyContent.left, headerContent.left, 1) || !near(bodyContent.right + bodyScrollbarWidth, headerContent.right, 1)) {
      issues.push(`${kind}: body padding differs from header rail (${bodyContent.left.toFixed(1)}..${(bodyContent.right + bodyScrollbarWidth).toFixed(1)} vs ${headerContent.left.toFixed(1)}..${headerContent.right.toFixed(1)})`);
    }
    if (kind === 'search') {
      for (const item of body.querySelectorAll<HTMLElement>('.search-result-item')) {
        if (!visible(item)) continue;
        const r = rect(item);
        if (!near(r.left, bodyContent.left, 1) || !near(r.right, bodyContent.right, 1)) {
          issues.push(`${kind}: result card off rail (${r.left.toFixed(1)}..${r.right.toFixed(1)} vs ${bodyContent.left.toFixed(1)}..${bodyContent.right.toFixed(1)})`);
          break;
        }
        const style = getComputedStyle(item);
        if (!near(parseFloat(style.paddingLeft), parseFloat(style.paddingRight), 0.5)) {
          issues.push(`${kind}: result card horizontal padding asymmetric`);
          break;
        }
      }
    }
  }

  if (kind === 'license') {
    const firstTab = root.querySelector<HTMLElement>('.modal-tabs .modal-tab');
    if (firstTab && visible(firstTab) && !near(rect(firstTab).left, headerContent.left, 1)) {
      issues.push(`${kind}: first tab off rail (${rect(firstTab).left.toFixed(1)} vs ${headerContent.left.toFixed(1)})`);
    }
    const viewToggle = root.querySelector<HTMLElement>('.modal-view-toggle');
    if (viewToggle && visible(viewToggle) && !near(rect(viewToggle).right, headerContent.right, 1)) {
      issues.push(`${kind}: view toggle off right rail (${rect(viewToggle).right.toFixed(1)} vs ${headerContent.right.toFixed(1)})`);
    }
  }

  if (kind === 'donation') {
    const tabs = root.querySelector<HTMLElement>('.donation-tabs');
    if (tabs && visible(tabs)) {
      const firstTab = [...tabs.children].find((child) => visible(child) && child.matches('button'));
      if (firstTab && !near(rect(firstTab).left, headerContent.left, 1)) {
        issues.push(`${kind}: first tab off rail (${rect(firstTab).left.toFixed(1)} vs ${headerContent.left.toFixed(1)})`);
      }
    }
    if (body && visible(body)) {
      const bodyContent = content(body);
      const walletTabs = body.querySelector<HTMLElement>('.donation-wallet-tabs');
      if (walletTabs && visible(walletTabs)) {
        const firstWallet = [...walletTabs.children].find((child) => visible(child) && child.matches('button'));
        if (firstWallet && !near(rect(firstWallet).left, bodyContent.left, 1)) {
          issues.push(`${kind}: first wallet tab off rail (${rect(firstWallet).left.toFixed(1)} vs ${bodyContent.left.toFixed(1)})`);
        }
      }
      const networks = body.querySelector<HTMLElement>('.donation-networks');
      if (networks && visible(networks)) {
        const firstNetwork = [...networks.children].find((child) => visible(child) && child.matches('button'));
        if (firstNetwork && !near(rect(firstNetwork).left, bodyContent.left, 1)) {
          issues.push(`${kind}: first network button off rail (${rect(firstNetwork).left.toFixed(1)} vs ${bodyContent.left.toFixed(1)})`);
        }
      }
      const addressRow = body.querySelector<HTMLElement>('.donation-address-row');
      if (addressRow && visible(addressRow)) {
        const rowRect = rect(addressRow);
        if (!near(rowRect.left, bodyContent.left, 1) || !near(rowRect.right, bodyContent.right, 1)) {
          issues.push(`${kind}: address row off rail`);
        }
        const copy = addressRow.querySelector<HTMLElement>('.donation-copy');
        if (copy && visible(copy)) {
          const rowContent = content(addressRow);
          if (!near(rect(copy).right, rowContent.right, 1)) {
            issues.push(`${kind}: copy button off address-row rail (${rect(copy).right.toFixed(1)} vs ${rowContent.right.toFixed(1)})`);
          }
        }
      }
    }
  }

  if (kind === 'define' && body && visible(body)) {
    const bodyContent = content(body);
    const modalTable = body.querySelector<HTMLElement>('.table-scroll-wrapper table, table');
    if (modalTable) {
      const headerCell = modalTable.querySelector<HTMLElement>('thead th, th');
      const dataCell = modalTable.querySelector<HTMLElement>('tbody td, td');
      if (headerCell && dataCell && !headerCell.style.textAlign) {
        const thAlign = getComputedStyle(headerCell).textAlign;
        const tdAlign = getComputedStyle(dataCell).textAlign;
        if (thAlign !== tdAlign && thAlign !== 'left' && thAlign !== 'start') {
          issues.push(`${kind}: unaligned table header is not left-aligned with data cells (${thAlign} vs ${tdAlign})`);
        }
      }
    }
    for (const selector of ['.table-scroll-wrapper', '.code-tabs', '.mermaid-wrapper']) {
      const el = body.querySelector<HTMLElement>(selector);
      if (!el || !visible(el)) continue;
      const r = rect(el);
      if (!near(r.left, bodyContent.left, 1) || !near(r.right, bodyContent.right, 1)) {
        issues.push(`${kind}: ${selector} off body rail (${r.left.toFixed(1)}..${r.right.toFixed(1)} vs ${bodyContent.left.toFixed(1)}..${bodyContent.right.toFixed(1)})`);
      }
    }
    const references = body.querySelector<HTMLElement>('.define-modal-references');
    if (references && visible(references)) {
      const notes = references.querySelector<HTMLElement>('.footnotes, .define-modal-notes');
      const sources = references.querySelector<HTMLElement>('.article-sources, .define-modal-sources');
      if (notes && sources && visible(notes) && visible(sources)) {
        const gap = rect(sources).top - rect(notes).bottom;
        if (gap < 12 || gap > 26) {
          issues.push(`${kind}: Notes→References gap off rhythm (${gap.toFixed(1)}px)`);
        }
        const notesTitle = notes.querySelector<HTMLElement>('.sources-title, .footnotes-title');
        const sourcesTitle = sources.querySelector<HTMLElement>('.sources-title');
        if (notesTitle && sourcesTitle) {
          if (!near(rect(notesTitle).left, bodyContent.left, 1)) issues.push(`${kind}: Notes heading off rail`);
          if (!near(rect(sourcesTitle).left, bodyContent.left, 1)) issues.push(`${kind}: References heading off rail`);
          const number = sources.querySelector<HTMLElement>('.source-number');
          if (number && visible(number)) {
            const bounds = textBounds(number);
            if (bounds && !near(bounds.left, rect(sourcesTitle).left, 1)) {
              issues.push(`${kind}: reference number off heading rail (${bounds.left.toFixed(1)} vs ${rect(sourcesTitle).left.toFixed(1)})`);
            }
          }
          const sourceItem = sources.querySelector<HTMLElement>('.source-item');
          if (sourceItem && visible(sourceItem)) {
            const number = sourceItem.querySelector<HTMLElement>('.source-number');
            const contentEl = sourceItem.querySelector<HTMLElement>('.source-content');
            if (number && contentEl) {
              const nb = textBounds(number);
              const cb = textBounds(contentEl);
              if (nb && cb && !near(nb.top, cb.top, 1)) {
                issues.push(`${kind}: reference number baseline differs from text (${nb.top.toFixed(1)} vs ${cb.top.toFixed(1)})`);
              }
            }
          }
        }
      }
    }
  }

  return issues;
}

async function auditInteractions(browser: Browser, baseURL: string, iconIds: string[]) {
  const failures: string[] = [];
  let checks = 0;
  const pass = (_name?: string): void => { checks += 1; };
  const fail = (name: string, message: string): void => { failures.push(`[interaction] ${name}: ${message}`); checks += 1; };

  const settle = (ms = 320) => new Promise((resolve) => setTimeout(resolve, ms));
  const auditOverlay = async (target: Page, kind: string, label: string): Promise<void> => {
    const issues = await target.evaluate(collectOverlayGeometry, kind);
    for (const issue of issues) fail(label, issue);
    if (!issues.length) pass(`${label} geometry`);
  };

  // Search modal + donation modal + license modal on resolver (desktop + mobile).
  for (const theme of ['dark', 'light']) {
    const page = await openPage(browser, { width: 1440, height: 900 }, theme);
    await load(page, baseURL, '/docs/architecture/resolver/');

    // Compare panels render Markdown footnotes and citations, not escaped HTML.
    try {
      const compareState = await page.evaluate(() => {
        const citations = [...document.querySelectorAll<HTMLElement>('.code-compare-content .citation-ref')];
        const footnotes = [...document.querySelectorAll<HTMLElement>('.code-compare-content .footnote-ref')];
        const escaped = [...document.querySelectorAll<HTMLElement>('.code-compare-content')]
          .some((el) => /&lt;p&gt;|&lt;a /.test(el.innerHTML));
        const targets = footnotes.map((ref) => (ref.getAttribute('href') || '').replace(/^#/, ''));
        const missing = targets.filter((id) => !document.querySelector<HTMLElement>(`.article [id="${id.replace(/"/g, '\\"')}"]`));
        return {
          ok: citations.length > 0 && footnotes.length > 0 && !escaped && missing.length === 0,
          citations: citations.length,
          footnotes: footnotes.length,
          escaped,
          missing,
        };
      });
      if (!compareState.ok) fail(`compare compose ${theme}`, JSON.stringify(compareState));
      else pass();
    } catch (error) {
      fail(`compare compose ${theme}`, error instanceof Error ? error.message : String(error));
    }

    // Card/Crypto hover states must match and switch to the accent border.
    try {
      const base = await page.evaluate(() => {
        const cardEl = document.querySelector<HTMLElement>('.donation-button-card');
        const cryptoEl = document.querySelector<HTMLElement>('.donation-button-crypto');
        if (!cardEl || !cryptoEl) throw new Error('donation buttons missing');
        const a = getComputedStyle(cardEl);
        const b = getComputedStyle(cryptoEl);
        return { a: { border: a.borderTopColor, bg: a.backgroundColor, color: a.color }, b: { border: b.borderTopColor, bg: b.backgroundColor, color: b.color } };
      });
      await page.hover('.donation-button-card');
      const cardHover = await page.evaluate(() => {
        const cardEl = document.querySelector<HTMLElement>('.donation-button-card');
        if (!cardEl) throw new Error('card button missing');
        const s = getComputedStyle(cardEl);
        return { border: s.borderTopColor, bg: s.backgroundColor, color: s.color };
      });
      await page.hover('.donation-button-crypto');
      const cryptoHover = await page.evaluate(() => {
        const cryptoEl = document.querySelector<HTMLElement>('.donation-button-crypto');
        if (!cryptoEl) throw new Error('crypto button missing');
        const s = getComputedStyle(cryptoEl);
        return { border: s.borderTopColor, bg: s.backgroundColor, color: s.color };
      });
      if (JSON.stringify(cardHover) !== JSON.stringify(cryptoHover)) fail(`donation hover ${theme}`, 'Card and Crypto hover styles differ');
      if (cardHover.border === base.a.border) fail(`donation hover ${theme}`, 'hover border does not change');
      pass('donation hover');
    } catch (error) {
      fail(`donation hover ${theme}`, error instanceof Error ? error.message : String(error));
    }

    // Search modal + keyboard navigation over results.
    try {
      await page.click('.search-trigger');
      await page.waitForSelector('.search-modal.active', { visible: true, timeout: 3000 });
      await settle(320);
      const searchInert = await page.evaluate(() => document.querySelector('.docs-wrapper')?.hasAttribute('inert') === true);
      if (!searchInert) fail(`search modal ${theme}`, 'background .docs-wrapper is not inert while modal is open');
      const ok = await page.evaluate(() => {
        const content = document.querySelector<HTMLElement>('.search-modal-content');
        if (!content) return false;
        const box = content.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`search modal ${theme}`, 'modal outside viewport');
      await auditOverlay(page, 'search', `search modal ${theme}`);
      await page.evaluate(() => {
        const results = document.querySelector<HTMLElement>('#search-results');
        if (!results) throw new Error('search results container missing');
        window.__searchClicks = 0;
        window.__searchScrolls = 0;
        window.__origSearchScrollIntoView = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function (...args) {
          window.__searchScrolls = (window.__searchScrolls ?? 0) + 1;
          const original = window.__origSearchScrollIntoView;
          if (original) original.apply(this, args);
        };
        results.innerHTML = [0, 1, 2].map((i) => (
          `<a href="#search-kb-${i}" class="search-result-item" id="search-result-${i}" role="option" aria-selected="false"><span>Result ${i}</span></a>`
        )).join('');
        results.querySelectorAll<HTMLElement>('.search-result-item').forEach((item) => {
          item.addEventListener('click', (event) => {
            event.preventDefault();
            window.__searchClicks = (window.__searchClicks ?? 0) + 1;
            window.__lastSearchClick = item.id;
          });
        });
      });
      await page.focus('#search-input');
      await page.keyboard.press('ArrowDown');
      const kbDown = await page.evaluate(() => ({
        active: document.querySelector<HTMLElement>('.search-result-item.active')?.id || null,
        aria: document.querySelector<HTMLElement>('#search-input')?.getAttribute('aria-activedescendant') || null,
        scrolls: window.__searchScrolls ?? 0,
      }));
      if (kbDown.active !== 'search-result-0' || kbDown.aria !== 'search-result-0') {
        fail(`search keyboard ${theme}`, `ArrowDown did not activate first result (${JSON.stringify(kbDown)})`);
      }
      if (kbDown.scrolls < 1) fail(`search keyboard ${theme}`, 'active result was not scrolled into view');
      await page.keyboard.press('ArrowDown');
      const kbSecond = await page.evaluate(() => document.querySelector<HTMLElement>('.search-result-item.active')?.id || null);
      if (kbSecond !== 'search-result-1') fail(`search keyboard ${theme}`, `ArrowDown did not move to second result (${kbSecond})`);
      await page.keyboard.press('ArrowUp');
      const kbUp = await page.evaluate(() => document.querySelector<HTMLElement>('.search-result-item.active')?.id || null);
      if (kbUp !== 'search-result-0') fail(`search keyboard ${theme}`, `ArrowUp did not move back to first result (${kbUp})`);
      await page.keyboard.press('Enter');
      const enterState = await page.evaluate(() => {
        const original = window.__origSearchScrollIntoView;
        if (original) Element.prototype.scrollIntoView = original;
        return { clicks: window.__searchClicks ?? 0, last: window.__lastSearchClick ?? null };
      });
      if (enterState.clicks !== 1 || enterState.last !== 'search-result-0') {
        fail(`search keyboard ${theme}`, `Enter did not activate the highlighted result (${JSON.stringify(enterState)})`);
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('.search-modal.active'), { timeout: 2000 });
      const searchInertReleased = await page.evaluate(() => document.querySelector('.docs-wrapper')?.hasAttribute('inert') === false);
      if (!searchInertReleased) fail(`search modal ${theme}`, 'background .docs-wrapper stayed inert after closing modal');
      pass('search modal');
    } catch (error) {
      fail(`search modal ${theme}`, error instanceof Error ? error.message : String(error));
    }

    // Donation modal with tabs.
    try {
      await page.click('.header-link-donate');
      await page.waitForSelector('#donation-modal[open]', { visible: true, timeout: 3000 });
      await settle();
      const modalState = await page.evaluate(() => {
        const modal = document.querySelector<HTMLElement>('#donation-modal');
        if (!modal) return { within: false, tabsVisible: false };
        const box = modal.getBoundingClientRect();
        const tabs = modal.querySelector<HTMLElement>('.donation-tabs');
        return {
          within: box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5,
          tabsVisible: Boolean(tabs && getComputedStyle(tabs).display !== 'none' && !tabs.hidden),
        };
      });
      if (!modalState.within) fail(`donation modal ${theme}`, 'modal outside viewport');
      if (!modalState.tabsVisible) fail(`donation modal ${theme}`, 'Card/Crypto tabs hidden on "all" open');
      await auditOverlay(page, 'donation', `donation modal ${theme}`);
      await page.click('[data-donation-tab="crypto"]');
      const cryptoVisible = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-donation-panel="crypto"]');
        return Boolean(panel && !panel.hidden);
      });
      if (!cryptoVisible) fail(`donation modal ${theme}`, 'crypto tab did not switch');
      await settle(180);
      await auditOverlay(page, 'donation', `donation modal crypto ${theme}`);
      const walletButtons = await page.$$('.donation-wallet-tabs button');
      for (const walletButton of walletButtons) {
        await walletButton.click();
        await settle(120);
        await auditOverlay(page, 'donation', `donation modal wallet ${theme}`);
      }
      const activeNetworks = await page.$$('.donation-wallet-panel:not([hidden]) .donation-networks button');
      for (const networkButton of activeNetworks) {
        await networkButton.click();
        await settle(60);
      }
      if (activeNetworks.length) await auditOverlay(page, 'donation', `donation modal networks ${theme}`);
      await page.click('[data-donation-tab="card"]');
      const cardVisible = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-donation-panel="card"]');
        return Boolean(panel && !panel.hidden);
      });
      if (!cardVisible) fail(`donation modal ${theme}`, 'card tab did not switch');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('#donation-modal[open]'), { timeout: 2000 });
      pass('donation modal');
    } catch (error) {
      fail(`donation modal ${theme}`, error instanceof Error ? error.message : String(error));
    }

    // License modal.
    try {
      await page.click('.js-license-trigger');
      await page.waitForSelector('#license-modal.visible', { visible: true, timeout: 3000 });
      await settle(220);
      const within = await page.evaluate(() => {
        const container = document.querySelector<HTMLElement>('#license-modal .modal-container');
        if (!container) return false;
        const box = container.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!within) fail(`license modal ${theme}`, 'modal outside viewport');
      await auditOverlay(page, 'license', `license modal ${theme}`);
      if (await page.$('.modal-tab[data-lang="ru"]')) {
        await page.click('.modal-tab[data-lang="ru"]');
        const lang = await page.evaluate(() => document.querySelector<HTMLElement>('.modal-tab.active')?.dataset.lang);
        if (lang !== 'ru') fail(`license modal ${theme}`, 'language tab did not switch');
      }
      await page.click('.modal-view-btn[data-view="text"]');
      const textView = await page.evaluate(() => {
        const body = document.querySelector<HTMLElement>('#modal-body');
        return body && body.innerText.trim().length > 20 && document.querySelector<HTMLElement>('.modal-view-btn.active')?.dataset.view === 'text';
      });
      if (!textView) fail(`license modal ${theme}`, 'text view did not render');
      const licenseLayout = await page.evaluate(collectLayoutChecks, iconIds, '.modal-body');
      for (const issue of licenseLayout.spacing) fail(`license modal ${theme}`, `spacing: ${issue}`);
      for (const issue of licenseLayout.icons) fail(`license modal ${theme}`, `icon: ${issue}`);
      await page.click('#modal-close');
      await page.waitForFunction(() => {
        const modalEl = document.querySelector<HTMLElement>('#license-modal');
        return Boolean(modalEl && !modalEl.classList.contains('visible'));
      }, { timeout: 2000 });
      pass('license modal');
    } catch (error) {
      fail(`license modal ${theme}`, error instanceof Error ? error.message : String(error));
    }

    // Define modal: local notes/references, hydrated widgets, modal stack and
    // lightbox opened from inside the dialog.
    try {
      const defineTrigger = await page.$('.define-mode-modal .define-trigger');
      if (defineTrigger) {
        await defineTrigger.click();
        await page.waitForSelector('.define-modal-backdrop.visible', { visible: true, timeout: 3000 });
        await page.waitForFunction(
          () => !!document.querySelector<HTMLElement>('.define-modal-body .mermaid[data-rendered="true"] svg'),
          { timeout: 5000 },
        );
        await settle(180);
        const defineLayout = await page.evaluate(collectLayoutChecks, iconIds, '.define-modal-body');
        for (const issue of defineLayout.spacing) fail(`define modal ${theme}`, `spacing: ${issue}`);
        for (const issue of defineLayout.icons) fail(`define modal ${theme}`, `icon: ${issue}`);
        await auditOverlay(page, 'define', `define modal ${theme}`);

        const textTabs = await page.evaluate(() => {
          const body = document.querySelector<HTMLElement>('.define-modal-body');
          if (!body) return { ok: false, reason: 'define modal body missing' };
          const tabs = body.querySelector<HTMLElement>('.code-tabs');
          if (!tabs) return { ok: false, reason: 'code tabs missing in define modal' };
          const panel = tabs.querySelector<HTMLElement>(':scope > .tabs-content > .tab-panel.active');
          if (!panel) return { ok: false, reason: 'active tab panel missing' };
          const panelStyle = getComputedStyle(panel);
          const copy = tabs.querySelector<HTMLElement>(':scope > .tabs-header > .tab-copy-btn');
          const copyHidden = !copy || copy.hidden || getComputedStyle(copy).display === 'none' || copy.getBoundingClientRect().width === 0;
          const hasCode = !!panel.querySelector('pre code');
          return {
            ok: !hasCode &&
              parseFloat(panelStyle.paddingTop) > 0 && parseFloat(panelStyle.paddingBottom) > 0 &&
              parseFloat(panelStyle.paddingLeft) > 0 && parseFloat(panelStyle.paddingRight) > 0 &&
              copyHidden,
            hasCode,
            copyHidden,
            padding: [panelStyle.paddingTop, panelStyle.paddingRight, panelStyle.paddingBottom, panelStyle.paddingLeft],
            text: (panel.textContent || '').trim().slice(0, 40),
          };
        });
        if (!textTabs.ok) {
          fail(`define modal ${theme}`, `text code-tab invariant failed (${JSON.stringify(textTabs)})`);
        }

        const adjacentMarkers = await page.evaluate(() => {
          const body = document.querySelector<HTMLElement>('.define-modal-body');
          if (!body) return { ok: false, reason: 'define modal body missing', count: 0 };
          const selector = [
            '.citation-ref + .footnote-ref',
            '.footnote-ref + .citation-ref',
            '.citation-ref + .citation-ref',
            '.footnote-ref + .footnote-ref',
            '.citation-ref + sup > .footnote-ref',
            'sup:has(> .footnote-ref) + .citation-ref',
            'sup:has(> .footnote-ref) + sup > .footnote-ref',
          ].join(', ');
          const markers = [...body.querySelectorAll<HTMLElement>(selector)];
          const zero = markers.filter((marker) => !(parseFloat(getComputedStyle(marker).marginLeft) > 1.5));
          return {
            ok: zero.length === 0,
            count: markers.length,
            margins: markers.map((marker) => getComputedStyle(marker).marginLeft),
          };
        });
        if (!adjacentMarkers.ok) {
          fail(`define modal ${theme}`, `adjacent citation/footnote gap missing (${JSON.stringify(adjacentMarkers)})`);
        }

        const before = await page.evaluate(() => {
          const dm = document.querySelector<HTMLElement>('.define-modal-backdrop');
          const root = getComputedStyle(document.documentElement);
          return {
            defineZ: dm ? parseInt(getComputedStyle(dm).zIndex, 10) : NaN,
            lightboxToken: parseInt(root.getPropertyValue('--z-lightbox'), 10),
          };
        });
        if (!(before.lightboxToken > before.defineZ)) {
          fail(`define modal ${theme}`, `lightbox z-index (${before.lightboxToken}) is not above define modal (${before.defineZ})`);
        }

        const content = await page.evaluate(() => {
          const body = document.querySelector<HTMLElement>('.define-modal-body');
          if (!body) return { ok: false, reason: 'define modal body missing' };
          const notes = body.querySelector<HTMLElement>('.define-modal-notes, .footnotes');
          const refs = body.querySelector<HTMLElement>('.define-modal-sources, .article-sources');
          const tabButtons = [...body.querySelectorAll<HTMLElement>('.code-tabs .tab-btn')];
          const tableWrapped = !!body.querySelector<HTMLElement>('.table-scroll-wrapper table');
          const mermaidSvg = !!body.querySelector<HTMLElement>('.mermaid[data-rendered="true"] svg');
          const image = body.querySelector<HTMLElement>('img');
          const footnoteRef = body.querySelector<HTMLElement>('.footnote-ref');
          const citeRef = body.querySelector<HTMLElement>('.citation-ref');
          const localTarget = (id: string): boolean => [...body.querySelectorAll<HTMLElement>('[id]')].some((el) => el.id === id);
          const fnTarget = footnoteRef ? localTarget((footnoteRef.getAttribute('href') || '').slice(1)) : false;
          const citeTarget = citeRef ? localTarget((citeRef.getAttribute('href') || '').slice(1)) : false;
          const backlink = body.querySelector<HTMLElement>('.footnote-backref, .source-backlink');
          const backlinkSvg = !!backlink?.querySelector<HTMLElement>('svg');
          return {
            ok: !!notes && !!refs && tabButtons.length >= 2 && tableWrapped && mermaidSvg && !!image &&
              fnTarget && citeTarget && backlinkSvg && document.body.style.overflow === 'hidden',
            notes: !!notes,
            refs: !!refs,
            tabs: tabButtons.length,
            tableWrapped,
            mermaidSvg,
            image: !!image,
            fnTarget,
            citeTarget,
            backlinkSvg,
            locked: document.body.style.overflow === 'hidden',
          };
        });
        if (!content.ok) {
          fail(`define modal ${theme}`, `modal content/hydration incomplete (${JSON.stringify(content)})`);
        }

        const tabSwitched = await page.evaluate(() => {
          const buttons = [...document.querySelectorAll<HTMLElement>('.define-modal-body .code-tabs .tab-btn')];
          const firstButton = buttons[0];
          const secondButton = buttons[1];
          if (!firstButton || !secondButton) return false;
          secondButton.click();
          const secondId = secondButton.getAttribute('aria-controls');
          const firstId = firstButton.getAttribute('aria-controls');
          const panel = secondId ? document.getElementById(secondId) : null;
          const first = firstId ? document.getElementById(firstId) : null;
          return secondButton.getAttribute('aria-selected') === 'true' &&
            !!panel && getComputedStyle(panel).display !== 'none' &&
            !!first && getComputedStyle(first).display === 'none';
        });
        if (!tabSwitched) fail(`define modal ${theme}`, 'tabs inside define modal did not switch');

        const scrolled = await page.evaluate(async () => {
          const body = document.querySelector<HTMLElement>('.define-modal-body');
          if (!body) return { ok: false, reason: 'define modal body missing' };
          const ref = body.querySelector<HTMLElement>('.footnote-ref');
          if (!ref) return { ok: false, reason: 'local footnote reference missing' };
          const id = (ref.getAttribute('href') || '').replace(/^#/, '');
          const target = [...body.querySelectorAll<HTMLElement>('[id]')].find((el) => el.id === id);
          if (!target) return { ok: false, reason: 'local footnote target missing' };
          body.scrollTop = 0;
          ref.click();
          await new Promise<void>((resolve) => setTimeout(resolve, 700));
          const br = body.getBoundingClientRect();
          const tr = target.getBoundingClientRect();
          return {
            ok: body.scrollTop > 0 && tr.top >= br.top - 2 && tr.top < br.bottom,
            scrollTop: body.scrollTop,
            targetTop: tr.top,
            bodyTop: br.top,
          };
        });
        if (!scrolled.ok) fail(`define modal ${theme}`, `local footnote did not scroll inside modal (${JSON.stringify(scrolled)})`);

        const citeScrolled = await page.evaluate(async () => {
          const body = document.querySelector<HTMLElement>('.define-modal-body');
          if (!body) return { ok: false, reason: 'define modal body missing' };
          const ref = body.querySelector<HTMLElement>('.citation-ref');
          if (!ref) return { ok: false, reason: 'local citation reference missing' };
          const id = (ref.getAttribute('href') || '').replace(/^#/, '');
          const target = [...body.querySelectorAll<HTMLElement>('[id]')].find((el) => el.id === id);
          if (!target) return { ok: false, reason: 'local source target missing' };
          body.scrollTop = 0;
          ref.click();
          await new Promise<void>((resolve) => setTimeout(resolve, 700));
          const br = body.getBoundingClientRect();
          const tr = target.getBoundingClientRect();
          return {
            ok: body.scrollTop > 0 && tr.top >= br.top - 2 && tr.top < br.bottom,
            scrollTop: body.scrollTop,
            targetTop: tr.top,
            bodyTop: br.top,
          };
        });
        if (!citeScrolled.ok) fail(`define modal ${theme}`, `local citation did not scroll inside modal (${JSON.stringify(citeScrolled)})`);

        await page.evaluate(() => {
          const body = document.querySelector<HTMLElement>('.define-modal-body');
          if (!body) return;
          body.scrollTop = 0;
          body.querySelector<HTMLElement>('img')?.click();
        });
        await page.waitForSelector('.lightbox.active', { visible: true, timeout: 3000 });
        await settle(220);
        const imageLightbox = await page.evaluate(() => ({
          hasImage: !!document.querySelector<HTMLElement>('#lightbox-media .lightbox-image'),
          locked: document.body.style.overflow === 'hidden',
        }));
        if (!imageLightbox.hasImage) fail(`define modal ${theme}`, 'Markdown image inside define modal did not open lightbox');
        if (!imageLightbox.locked) fail(`define modal ${theme}`, 'lightbox open lost body scroll lock');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('.lightbox.active'), { timeout: 2000 });
        const afterImageClose = await page.evaluate(() => ({
          defineVisible: !!document.querySelector<HTMLElement>('.define-modal-backdrop.visible'),
          locked: document.body.style.overflow === 'hidden',
        }));
        if (!afterImageClose.defineVisible) fail(`define modal ${theme}`, 'closing lightbox also closed define modal');
        if (!afterImageClose.locked) fail(`define modal ${theme}`, 'closing lightbox over define unlocked body scroll');

        await page.evaluate(() => {
          document.querySelector<HTMLElement>('.define-modal-body .mermaid.js-mermaid-lightbox')?.click();
        });
        await page.waitForSelector('.lightbox.active', { visible: true, timeout: 3000 });
        await settle(220);
        const stacked = await page.evaluate(() => {
          const lb = document.querySelector<HTMLElement>('.lightbox');
          const dm = document.querySelector<HTMLElement>('.define-modal-backdrop');
          if (!lb || !dm) return { ok: false };
          const zLb = parseInt(getComputedStyle(lb).zIndex, 10);
          const zDm = parseInt(getComputedStyle(dm).zIndex, 10);
          const r = lb.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return {
            ok: zLb > zDm && !!top && !!top.closest<HTMLElement>('.lightbox') && !!lb.querySelector<HTMLElement>('#lightbox-media svg'),
            zLb,
            zDm,
          };
        });
        if (!stacked.ok) fail(`define modal ${theme}`, `lightbox does not stack above define modal (${JSON.stringify(stacked)})`);

        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('.lightbox.active'), { timeout: 2000 });
        const afterLightboxEscape = await page.evaluate(() => ({
          defineVisible: !!document.querySelector<HTMLElement>('.define-modal-backdrop.visible'),
          locked: document.body.style.overflow === 'hidden',
        }));
        if (!afterLightboxEscape.defineVisible) fail(`define modal ${theme}`, 'Escape closed define together with lightbox');
        if (!afterLightboxEscape.locked) fail(`define modal ${theme}`, 'Escape on lightbox unlocked scroll while define remained open');

        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('.define-modal-backdrop.visible'), { timeout: 2000 });
        const afterDefineEscape = await page.evaluate(() => ({
          locked: document.body.style.overflow === 'hidden',
        }));
        if (afterDefineEscape.locked) fail(`define modal ${theme}`, 'body scroll stayed locked after closing last modal');
        pass('define modal stack');
      }
    } catch (error) {
      fail(`define modal ${theme}`, error instanceof Error ? error.message : String(error));
    }

    // Tabs on the install page.
    try {
      await load(page, baseURL, '/docs/getting-started/install/');
      const clicked = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll<HTMLElement>('.code-tabs .tab-btn')];
        const firstButton = buttons[0];
        const secondButton = buttons[1];
        if (!firstButton || !secondButton || buttons.length < 3) return false;
        secondButton.click();
        const selected = secondButton.getAttribute('aria-selected') === 'true';
        const panelId = secondButton.getAttribute('aria-controls');
        const firstPanelId = firstButton.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        const firstPanel = firstPanelId ? document.getElementById(firstPanelId) : null;
        const copy = document.querySelector<HTMLElement>('.code-tabs > .tabs-header > .tab-copy-btn');
        const copyVisible = !!copy && !copy.hidden && getComputedStyle(copy).display !== 'none' && copy.getBoundingClientRect().width > 0;
        return Boolean(selected && panel && getComputedStyle(panel).display !== 'none' && firstPanel && getComputedStyle(firstPanel).display === 'none' && copyVisible);
      });
      if (!clicked) fail(`tabs ${theme}`, 'code tab switch / copy visibility failed');
      pass('tabs');
    } catch (error) {
      fail(`tabs ${theme}`, error instanceof Error ? error.message : String(error));
    }

    // Lightbox on landing.
    try {
      await load(page, baseURL, '/');
      await page.click('.js-lightbox-trigger');
      await page.waitForSelector('.lightbox.active', { visible: true, timeout: 3000 });
      await settle(280);
      const ok = await page.evaluate(() => {
        const lightbox = document.querySelector<HTMLElement>('.lightbox');
        if (!lightbox) return false;
        const media = lightbox.querySelector<HTMLElement>('#lightbox-media');
        const close = lightbox.querySelector<HTMLElement>('.lightbox-close');
        if (!close) return false;
        const lb = lightbox.getBoundingClientRect();
        const cb = close.getBoundingClientRect();
        return !!media && lb.width > 0 && cb.right <= window.innerWidth + 0.5 && cb.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`lightbox ${theme}`, 'lightbox media/controls missing or clipped');
      await auditOverlay(page, 'lightbox', `lightbox ${theme}`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('.lightbox.active'), { timeout: 2000 });
      pass('lightbox');
    } catch (error) {
      fail(`lightbox ${theme}`, error instanceof Error ? error.message : String(error));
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
        const content = document.querySelector<HTMLElement>('.search-modal-content');
        if (!content) return false;
        const box = content.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`mobile search ${theme}`, 'modal outside viewport');
      await auditOverlay(page, 'search', `mobile search ${theme}`);
      await page.click('.search-modal-close');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('.search-modal.active'), { timeout: 2000 });
      pass('mobile search');
    } catch (error) {
      fail(`mobile search ${theme}`, error instanceof Error ? error.message : String(error));
    }

    try {
      await page.click('.donation-button-crypto');
      await page.waitForSelector('#donation-modal[open]', { visible: true, timeout: 3000 });
      await settle();
      const ok = await page.evaluate(() => {
        const inner = document.querySelector<HTMLElement>('#donation-modal .donation-modal-inner');
        if (!inner) return false;
        const box = inner.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.bottom <= window.innerHeight + 0.5;
      });
      if (!ok) fail(`mobile donation ${theme}`, 'modal outside viewport');
      await auditOverlay(page, 'donation', `mobile donation ${theme}`);
      const cryptoPanelVisible = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>('[data-donation-panel="crypto"]');
        return Boolean(panel && !panel.hidden);
      });
      if (!cryptoPanelVisible && await page.$('[data-donation-tab="crypto"]')) {
        await page.click('[data-donation-tab="crypto"]');
        await settle(180);
        await auditOverlay(page, 'donation', `mobile donation crypto ${theme}`);
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('#donation-modal[open]'), { timeout: 2000 });
      pass('mobile donation');
    } catch (error) {
      fail(`mobile donation ${theme}`, error instanceof Error ? error.message : String(error));
    }

    try {
      await load(page, baseURL, '/docs/architecture/resolver/');
      await page.click('.js-license-trigger');
      await page.waitForSelector('#license-modal.visible', { visible: true, timeout: 3000 });
      await settle(220);
      await auditOverlay(page, 'license', `mobile license modal ${theme}`);
      await page.click('#modal-close');
      await page.waitForFunction(() => {
        const modalEl = document.querySelector<HTMLElement>('#license-modal');
        return Boolean(modalEl && !modalEl.classList.contains('visible'));
      }, { timeout: 2000 });
      pass('mobile license modal');
    } catch (error) {
      fail(`mobile license modal ${theme}`, error instanceof Error ? error.message : String(error));
    }

    try {
      const defineTrigger = await page.$('.define-mode-modal .define-trigger');
      if (defineTrigger) {
        await defineTrigger.click();
        await page.waitForSelector('.define-modal-backdrop.visible', { visible: true, timeout: 3000 });
        await settle(220);
        await auditOverlay(page, 'define', `mobile define modal ${theme}`);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('.define-modal-backdrop.visible'), { timeout: 2000 });
        pass('mobile define modal');
      }
    } catch (error) {
      fail(`mobile define modal ${theme}`, error instanceof Error ? error.message : String(error));
    }

    try {
      await load(page, baseURL, '/');
      const lightboxTrigger = await page.$('.js-lightbox-trigger');
      if (lightboxTrigger) {
        await lightboxTrigger.click();
        await page.waitForSelector('.lightbox.active', { visible: true, timeout: 3000 });
        await settle(220);
        await auditOverlay(page, 'lightbox', `mobile lightbox ${theme}`);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('.lightbox.active'), { timeout: 2000 });
        pass('mobile lightbox');
      }
    } catch (error) {
      fail(`mobile lightbox ${theme}`, error instanceof Error ? error.message : String(error));
    }

    try {
      await load(page, baseURL, '/docs/');
      await page.click('.menu-toggle');
      await page.waitForFunction(() => document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      await settle();
      const ok = await page.evaluate(() => {
        const sidebar = document.querySelector<HTMLElement>('#sidebar');
        const overlay = document.querySelector<HTMLElement>('#overlay');
        if (!sidebar || !overlay) return false;
        const box = sidebar.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.width > 200 && overlay.classList.contains('show');
      });
      if (!ok) fail(`mobile drawer ${theme}`, 'drawer not visible / overlay missing');
      const docsDrawer = await page.evaluate(() => {
        const sidebar = document.querySelector<HTMLElement>('#sidebar');
        if (!sidebar) return ['drawer missing'];
        const problems: string[] = [];
        const nav = sidebar.querySelector<HTMLElement>('.sidebar-nav');
        if (!nav) return problems;
        const ns = getComputedStyle(nav);
        const nr = nav.getBoundingClientRect();
        const navLeft = nr.left + parseFloat(ns.paddingLeft);
        const navRight = nr.right - parseFloat(ns.paddingRight);
        const rootLink = sidebar.querySelector<HTMLElement>('.docs-nav-root .docs-root-link');
        const groupToggle = sidebar.querySelector<HTMLElement>('.docs-nav-root .sidebar-group-toggle');
        if (rootLink && groupToggle) {
          const rr = rootLink.getBoundingClientRect();
          const gr = groupToggle.getBoundingClientRect();
          if (Math.abs(rr.left - navLeft) > 0.75 || Math.abs(rr.right - navRight) > 0.75) {
            problems.push(`root link ${rr.left.toFixed(1)}..${rr.right.toFixed(1)} vs ${navLeft.toFixed(1)}..${navRight.toFixed(1)}`);
          }
          if (Math.abs(gr.left - navLeft) > 0.75 || Math.abs(gr.right - navRight) > 0.75) {
            problems.push(`group row ${gr.left.toFixed(1)}..${gr.right.toFixed(1)} vs ${navLeft.toFixed(1)}..${navRight.toFixed(1)}`);
          }
          if (rootLink.querySelector<HTMLElement>('svg.ui-icon')) {
            problems.push('root heading renders an icon');
          }
          if (!groupToggle.querySelector<HTMLElement>('.sidebar-chevron svg.ui-icon')) {
            problems.push('group toggle chevron missing');
          }
          const rootStyle = getComputedStyle(rootLink);
          const rootTextLeft = rr.left + parseFloat(rootStyle.borderLeftWidth) + parseFloat(rootStyle.paddingLeft);
          if (Math.abs(rootTextLeft - navLeft) > 0.75) {
            problems.push(`root title ${rootTextLeft.toFixed(1)} vs sidebar rail ${navLeft.toFixed(1)}`);
          }
        }
        const close = sidebar.querySelector<HTMLElement>('.sidebar-close');
        const drawerHeader = sidebar.querySelector<HTMLElement>('.sidebar-drawer-header');
        if (close && drawerHeader) {
          const hs = getComputedStyle(drawerHeader);
          const hr = drawerHeader.getBoundingClientRect();
          const headerContentLeft = hr.left + parseFloat(hs.borderLeftWidth) + parseFloat(hs.paddingLeft);
          const headerContentRight = hr.right - parseFloat(hs.borderRightWidth) - parseFloat(hs.paddingRight);
          const cr = close.getBoundingClientRect();
          if (cr.left < headerContentLeft - 0.75 || cr.right > headerContentRight + 0.75) {
            problems.push(`drawer close box ${cr.left.toFixed(1)}..${cr.right.toFixed(1)} outside header content ${headerContentLeft.toFixed(1)}..${headerContentRight.toFixed(1)}`);
          }
          const cs = getComputedStyle(close);
          if (parseFloat(cs.marginLeft) < -0.5 || parseFloat(cs.marginRight) < -0.5) {
            problems.push('drawer close uses negative horizontal margin');
          }
          if (!close.querySelector<HTMLElement>('svg')) {
            problems.push('drawer close icon missing');
          }
        }
        return problems;
      });
      if (docsDrawer.length) fail(`mobile drawer ${theme}`, `geometry: ${docsDrawer.join('; ')}`);
      else pass('mobile drawer geometry');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      pass('mobile drawer');
    } catch (error) {
      fail(`mobile drawer ${theme}`, error instanceof Error ? error.message : String(error));
    }

    try {
      await load(page, baseURL, '/blog/');
      await page.click('.menu-toggle');
      await page.waitForFunction(() => document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      await settle();
      const alignment = await page.evaluate(() => {
        const sidebar = document.querySelector<HTMLElement>('#sidebar');
        if (!sidebar) return { error: 'sidebar missing in blog drawer' };
        const header = sidebar.querySelector<HTMLElement>('a.profile-header.profile-header-link');
        if (!header) return { error: 'profile header missing in blog drawer' };
        const h = header.getBoundingClientRect();
        const hs = getComputedStyle(header);
        const contentLeft = h.left + parseFloat(hs.borderLeftWidth) + parseFloat(hs.paddingLeft);
        const contentRight = h.right - parseFloat(hs.borderRightWidth) - parseFloat(hs.paddingRight);
        const expectedInset = parseFloat(hs.borderLeftWidth) + parseFloat(hs.paddingLeft);
        const problems: string[] = [];
        const avatar = header.querySelector<HTMLElement>('.profile-avatar');
        if (avatar && Math.abs(avatar.getBoundingClientRect().left - contentLeft) > 0.5) {
          problems.push(`avatar ${avatar.getBoundingClientRect().left.toFixed(1)} vs ${contentLeft.toFixed(1)}`);
        }
        for (const title of sidebar.querySelectorAll<HTMLElement>('.blog-sidebar-wrapper .sidebar-block-title')) {
          const r = title.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && Math.abs(r.left - h.left) > 0.75) {
            problems.push(`block title ${r.left.toFixed(1)} vs rail ${h.left.toFixed(1)}`);
          }
        }
        for (const selector of ['.category-name', '.series-name', '.featured-title']) {
          for (const label of sidebar.querySelectorAll<HTMLElement>(`.blog-sidebar-wrapper ${selector}`)) {
            const r = label.getBoundingClientRect();
            if (!(r.width > 0 && r.height > 0)) continue;
            if (r.left < contentLeft - 0.75 || r.right > contentRight + 0.75) {
              problems.push(`${selector} outside content box ${r.left.toFixed(1)}..${r.right.toFixed(1)} vs ${contentLeft.toFixed(1)}..${contentRight.toFixed(1)}`);
            } else if (Math.abs(r.left - contentLeft) > 0.75) {
              problems.push(`${selector} ${r.left.toFixed(1)} vs rail ${contentLeft.toFixed(1)}`);
            }
          }
        }
        for (const counter of sidebar.querySelectorAll<HTMLElement>('.blog-sidebar-wrapper .category-count, .blog-sidebar-wrapper .series-count')) {
          const r = counter.getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0)) continue;
          if (r.left < contentLeft - 0.75 || r.right > contentRight + 0.75) {
            problems.push(`count ${r.left.toFixed(1)}..${r.right.toFixed(1)} outside content box ${contentLeft.toFixed(1)}..${contentRight.toFixed(1)}`);
          } else if (Math.abs(r.right - contentRight) > 0.75) {
            problems.push(`count right ${r.right.toFixed(1)} vs rail ${contentRight.toFixed(1)}`);
          }
        }
        for (const row of sidebar.querySelectorAll<HTMLElement>('.blog-sidebar-wrapper .category-link, .blog-sidebar-wrapper .series-link, .blog-sidebar-wrapper .featured-link')) {
          const r = row.getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0)) continue;
          const rs = getComputedStyle(row);
          if (Math.abs(r.left - h.left) > 0.75 || Math.abs(r.right - h.right) > 0.75) {
            problems.push(`row plate ${r.left.toFixed(1)}..${r.right.toFixed(1)} vs ${h.left.toFixed(1)}..${h.right.toFixed(1)}`);
          }
          if (Math.abs(parseFloat(rs.paddingLeft) - parseFloat(rs.paddingRight)) > 0.5) {
            problems.push('row horizontal padding asymmetric');
          }
          const rowInset = parseFloat(rs.borderLeftWidth) + parseFloat(rs.paddingLeft);
          if (Math.abs(rowInset - expectedInset) > 0.75) {
            problems.push(`row inset ${rowInset.toFixed(1)} vs ${expectedInset.toFixed(1)}`);
          }
          const sidebarRect = sidebar.getBoundingClientRect();
          if (r.left < sidebarRect.left - 0.5 || r.right > sidebarRect.right + 0.5) {
            problems.push(`row plate overflows drawer (${r.left.toFixed(1)}..${r.right.toFixed(1)})`);
          }
        }
        const socials = sidebar.querySelector<HTMLElement>('.profile-socials');
        const firstSocial = socials?.querySelector<HTMLElement>('.profile-social-link svg');
        if (firstSocial) {
          const sr = firstSocial.getBoundingClientRect();
          if (Math.abs(sr.left - h.left) > 0.75) {
            problems.push(`profile social icon ${sr.left.toFixed(1)} vs rail ${h.left.toFixed(1)}`);
          }
        }
        return { problems };
      });
      const alignmentError = 'error' in alignment ? alignment.error : undefined;
      const alignmentProblems = 'problems' in alignment ? alignment.problems : undefined;
      if (alignmentError) fail(`blog mobile drawer alignment ${theme}`, alignmentError);
      else if (alignmentProblems && alignmentProblems.length) fail(`blog mobile drawer alignment ${theme}`, alignmentProblems.join('; '));
      else pass('blog mobile drawer alignment');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
    } catch (error) {
      fail(`blog mobile drawer alignment ${theme}`, error instanceof Error ? error.message : String(error));
    }

    try {
      await load(page, baseURL, '/about/');
      await page.click('.menu-toggle');
      await page.waitForFunction(() => document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      await settle();
      const ok = await page.evaluate(() => {
        const sidebar = document.querySelector<HTMLElement>('#sidebar');
        const overlay = document.querySelector<HTMLElement>('#overlay');
        if (!sidebar || !overlay) return false;
        const box = sidebar.getBoundingClientRect();
        const close = sidebar.querySelector<HTMLElement>('.sidebar-close')?.getBoundingClientRect();
        return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.width > 200 &&
          overlay.classList.contains('show') && !!close && close.width >= 44 && close.height >= 44;
      });
      if (!ok) fail(`about mobile drawer ${theme}`, 'drawer not visible / close button too small');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
      pass('about mobile drawer');
    } catch (error) {
      fail(`about mobile drawer ${theme}`, error instanceof Error ? error.message : String(error));
    }

    await page.close();
  }

  // Tablet navigation: search trigger, drawer and focused controls stay inside
  // the viewport at both 820px and the 1024px landscape breakpoint.
  for (const theme of ['dark', 'light']) {
    for (const viewport of [
      { name: 'tablet', width: 820, height: 1180 },
      { name: 'tablet-landscape', width: 1024, height: 768 },
    ]) {
      const page = await openPage(browser, viewport, theme);
      await load(page, baseURL, '/docs/architecture/resolver/');
      try {
        await page.click('.search-trigger');
        await page.waitForSelector('.search-modal.active', { visible: true, timeout: 3000 });
        await settle(180);
        const ok = await page.evaluate(() => {
          const content = document.querySelector<HTMLElement>('.search-modal-content');
          if (!content) return false;
          const box = content.getBoundingClientRect();
          return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5;
        });
        if (!ok) fail(`tablet search ${viewport.name}/${theme}`, 'modal outside viewport');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('.search-modal.active'), { timeout: 2000 });
        pass('tablet search');
      } catch (error) {
        fail(`tablet search ${viewport.name}/${theme}`, error instanceof Error ? error.message : String(error));
      }

      try {
        await page.click('.menu-toggle');
        await page.waitForFunction(() => document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
        await settle();
        const state = await page.evaluate(() => {
          const sidebar = document.querySelector<HTMLElement>('#sidebar');
          const overlay = document.querySelector<HTMLElement>('#overlay');
          if (!sidebar || !overlay) {
            return { within: false, overlay: false, linkOutside: true, pageOverflow: 1 };
          }
          const box = sidebar.getBoundingClientRect();
          const doc = document.documentElement;
          const links = [...sidebar.querySelectorAll<HTMLElement>('.docs-nav-root .sidebar-link, .docs-nav-root .docs-root-link, .docs-nav-root .sidebar-group-toggle')].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          const linkOutside = links.some((el) => {
            const r = el.getBoundingClientRect();
            return r.left < box.left - 1 || r.right > box.right + 1;
          });
          return {
            within: box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && box.width > 200,
            overlay: overlay.classList.contains('show'),
            linkOutside,
            pageOverflow: doc.scrollWidth - window.innerWidth,
          };
        });
        if (!state.within || !state.overlay) fail(`tablet drawer ${viewport.name}/${theme}`, 'drawer not visible / overlay missing');
        if (state.linkOutside) fail(`tablet drawer ${viewport.name}/${theme}`, 'drawer link overflows drawer');
        if (state.pageOverflow > 0.5) fail(`tablet drawer ${viewport.name}/${theme}`, 'drawer opens horizontal page overflow');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
        pass('tablet drawer');
      } catch (error) {
        fail(`tablet drawer ${viewport.name}/${theme}`, error instanceof Error ? error.message : String(error));
      }

      try {
        await load(page, baseURL, '/about/');
        await page.click('.menu-toggle');
        await page.waitForFunction(() => document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
        await settle();
        const ok = await page.evaluate(() => {
          const sidebar = document.querySelector<HTMLElement>('#sidebar');
          if (!sidebar) return false;
          const box = sidebar.getBoundingClientRect();
          const close = sidebar.querySelector<HTMLElement>('.sidebar-close')?.getBoundingClientRect();
          return box.left >= -0.5 && box.right <= window.innerWidth + 0.5 && !!close && close.width >= 44 && close.height >= 44;
        });
        if (!ok) fail(`about tablet drawer ${viewport.name}/${theme}`, 'drawer not usable');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
        pass('about tablet drawer');
      } catch (error) {
        fail(`about tablet drawer ${viewport.name}/${theme}`, error instanceof Error ? error.message : String(error));
      }
      await page.close();
    }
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
          await page.evaluate((sel: string) => {
            document.querySelector<HTMLElement>(sel)?.scrollIntoView({ block: 'center' });
          }, selector);
          await page.hover(selector);
          await settle(320);
          const geometry = await page.evaluate((sel: string) => {
            const card = document.querySelector<HTMLElement>(sel);
            if (!card) throw new Error('section card missing');
            const items = card.closest<HTMLElement>('.section-group-items');
            const content = card.closest<HTMLElement>('.section-group-content');
            const cardRect = card.getBoundingClientRect();
            const itemsRect = items ? items.getBoundingClientRect() : cardRect;
            const contentRect = content ? content.getBoundingClientRect() : itemsRect;
            const overflowOf = (el: HTMLElement | null): string => el ? getComputedStyle(el).overflow : 'visible';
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
              itemsOverflow: overflowOf(items),
              contentOverflow: overflowOf(content),
              transform: getComputedStyle(card).transform,
            };
          }, selector);
          const clipTop = Math.max(geometry.itemsTop, geometry.contentTop);
          const clips = (value: string): boolean => value === 'hidden' || value === 'clip';
          const clipsVertically = clips(geometry.itemsOverflow) || clips(geometry.contentOverflow);
          const clipped = (clipsVertically && (geometry.cardTop < clipTop - 0.5 || geometry.cardBottom > geometry.itemsBottom + 0.5)) ||
            (clips(geometry.itemsOverflow) && (geometry.cardLeft < geometry.itemsLeft - 0.5 || geometry.cardRight > geometry.itemsRight + 0.5));
          if (clipped) {
            fail(`docs hover ${theme}/${viewport.name}`, `${route} first card clipped (top ${geometry.cardTop.toFixed(1)} vs container ${clipTop.toFixed(1)})`);
          } else {
            pass('docs group hover');
          }
        } catch (error) {
          fail(`docs hover ${theme}/${viewport.name}`, `${route}: ${error instanceof Error ? error.message : String(error)}`);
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
          const active = document.querySelector<HTMLElement>('.modal-tab.active')?.dataset.lang;
          const body = document.querySelector<HTMLElement>('#modal-body')?.innerText || '';
          return { active, hasRussian: /[А-Яа-я]/.test(body) };
        });
        if (state.active !== 'ru' || !state.hasRussian) fail('RU license modal', 'Russian license tab/text missing');
      }
      await page.click('#modal-close');
      pass('RU license modal');
    } catch (error) {
      fail('RU license modal', error instanceof Error ? error.message : String(error));
    }
    await page.close();
  }

  return { failures, checks };
}

async function auditAnchors(browser: Browser, baseURL: string) {
  const failures: string[] = [];
  let checks = 0;
  const pass = (_name?: string): void => { checks += 1; };
  const fail = (name: string, message: string): void => { failures.push(`[anchors] ${name}: ${message}`); checks += 1; };
  const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  const measure = (page: Page, selector: string): Promise<AnchorMeasurement | null> => page.evaluate((sel: string) => {
    const target = document.querySelector<HTMLElement>(sel);
    if (!target) return null;
    const header = document.querySelector<HTMLElement>('.header');
    const container = document.querySelector<HTMLElement>('.main-content');
    const overflowY = container ? getComputedStyle(container).overflowY : '';
    const scrollable = !!container &&
      (overflowY === 'auto' || overflowY === 'scroll') &&
      container.scrollHeight > container.clientHeight + 1;
    const targetRect = target.getBoundingClientRect();
    const headerRect = header ? header.getBoundingClientRect() : { bottom: 0 };
    const containerRect = scrollable && container ? container.getBoundingClientRect() : null;
    const delta = scrollable && containerRect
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

  const waitForArrival = async (page: Page, selector: string, label: string): Promise<AnchorMeasurement> => {
    const deadline = Date.now() + 5000;
    let last: AnchorMeasurement | null = null;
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
        await page.evaluate((name: string) => {
          const hash = '#incremental-solving-cost';
          const target = document.getElementById('incremental-solving-cost');
          const link = [...document.querySelectorAll<HTMLElement>('#TableOfContents a, #TableOfContentsInline a')]
            .find((candidate) => candidate.getAttribute('href') === hash);
          if (!target || !link) throw new Error('resolver anchor fixture missing');

          if (name === 'mermaid') {
            const media = document.querySelector<HTMLElement>('.article .mermaid-wrapper');
            if (!media) throw new Error('mermaid fixture missing');
            media.style.display = 'none';
            link.click();
            setTimeout(() => { media.style.display = ''; }, 180);
          } else if (name === 'image') {
            const img = document.createElement('img');
            img.alt = '';
            img.style.cssText = 'display:block;width:100%;max-width:420px;height:0;';
            target.parentNode?.insertBefore(img, target);
            link.click();
            setTimeout(() => {
              img.style.height = 'auto';
              img.src = '/images/cover-release.webp?anchor-test=1';
            }, 650);
          } else {
            const spacer = document.createElement('div');
            spacer.style.cssText = 'height:420px;';
            target.parentNode?.insertBefore(spacer, target);
            link.click();
            setTimeout(() => { spacer.remove(); }, 180);
          }
        }, scenario);
        await waitForArrival(page, targetSelector, `${viewport.name}/${scenario}`);
        pass();
      } catch (error) {
        fail(`${viewport.name}/${scenario}`, error instanceof Error ? error.message : String(error));
      }
    }
    await page.close();

    const hashPage = await openPage(browser, viewport, 'dark');
    try {
      await load(hashPage, baseURL, `${route}#incremental-solving-cost`);
      await waitForArrival(hashPage, targetSelector, `${viewport.name}/initial-hash`);
      pass();
    } catch (error) {
      fail(`${viewport.name}/initial-hash`, error instanceof Error ? error.message : String(error));
    }
    await hashPage.close();
  }

  return { failures, checks };
}

async function auditDocsSections(browser: Browser, baseURL: string) {
  const failures: string[] = [];
  let checks = 0;
  const pass = (_name?: string): void => { checks += 1; };
  const fail = (name: string, message: string): void => { failures.push(`[docs-roots] ${name}: ${message}`); checks += 1; };
  const settle = (ms = 300): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  const locales = [
    {
      lang: 'en',
      docs: '/docs/',
      architecture: '/docs/architecture/',
      resolver: '/docs/architecture/resolver/',
      internals: '/docs/architecture/internals/',
      leaf: '/docs/architecture/internals/plugin-internals/',
      guides: '/guides/',
      guidePage: '/guides/publishing-and-ai/',
      docsTitle: 'Documentation',
      guidesTitle: 'Guides',
      architectureTitle: 'Architecture',
      gettingStartedTitle: 'Getting started',
      internalsTitle: 'Plugin internals',
      groupTitle: 'Publishing & AI',
    },
    {
      lang: 'ru',
      docs: '/ru/docs/',
      architecture: '/ru/docs/architecture/',
      resolver: '/ru/docs/architecture/resolver/',
      internals: '/ru/docs/architecture/internals/',
      leaf: '/ru/docs/architecture/internals/plugin-internals/',
      guides: '/ru/guides/',
      guidePage: '/ru/guides/publishing-and-ai/',
      docsTitle: 'Документация',
      guidesTitle: 'Руководства',
      architectureTitle: 'Архитектура',
      gettingStartedTitle: 'Начало работы',
      internalsTitle: 'Плагины',
      groupTitle: 'Публикация и AI',
    },
  ];

  const readSidebar = async (page: Page): Promise<SidebarState> => page.evaluate(() => {
    const visible = (el: Element | null): boolean => {
      if (!el) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const borderWidths = (style: CSSStyleDeclaration): string[] => [
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
    ];
    const cssVar = (name: string): string => {
      const probe = document.createElement('div');
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      probe.style.color = `var(${name})`;
      document.body.appendChild(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    const tokens = {
      textPrimary: cssVar('--text-primary'),
      textSecondary: cssVar('--text-secondary'),
      textTertiary: cssVar('--text-tertiary'),
      textMuted: cssVar('--text-muted'),
      accentPrimary: cssVar('--accent-primary'),
      bgTertiary: cssVar('--bg-tertiary'),
      borderPrimary: cssVar('--border-primary'),
    };

    const firstTextLeft = (el: HTMLElement): number | null => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (node.textContent && node.textContent.trim()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of Array.from(range.getClientRects())) {
            if (rect.width > 0.05 && rect.height > 0.05) return rect.left;
          }
        }
        node = walker.nextNode();
      }
      return null;
    };

    const rootEls = [...document.querySelectorAll<HTMLElement>('#sidebar .docs-nav-root')];
    const rootTitleAxes: SidebarRootTitleAxis[] = [];
    const rootChevrons: SidebarChevronAxis[] = [];
    for (const root of rootEls) {
      const key = root.getAttribute('data-docs-root') || '';
      const title = root.querySelector<HTMLElement>(':scope > .docs-root-title, :scope > .docs-root-link')
        || root.querySelector<HTMLElement>('.docs-root-title, .docs-root-link');
      if (title && visible(title)) {
        const left = firstTextLeft(title);
        if (left !== null) {
          rootTitleAxes.push({
            root: key,
            active: title.classList.contains('active') || title.getAttribute('aria-current') === 'page',
            left,
          });
        }
      }
      for (const chevron of root.querySelectorAll<HTMLElement>('.sidebar-chevron')) {
        if (!visible(chevron)) continue;
        const rect = chevron.getBoundingClientRect();
        rootChevrons.push({ root: key, left: rect.left, right: rect.right });
      }
    }

    const roots: DocsRootInfo[] = rootEls.map((root) => {
      const link = root.querySelector<HTMLElement>(':scope > .docs-root-link') || root.querySelector<HTMLElement>('.docs-root-link');
      const rootStyle = getComputedStyle(root);
      const linkStyle = link ? getComputedStyle(link) : null;
      const nested = root.querySelector<HTMLElement>('.sidebar-list--nested');
      const nestedStyle = nested ? getComputedStyle(nested) : null;
      return {
        key: root.getAttribute('data-docs-root') || '',
        tag: link?.tagName || '',
        title: link?.textContent?.trim() || '',
        text: (link?.textContent || '').replace(/\s+/g, ' ').trim(),
        href: link?.getAttribute('href') || '',
        icon: !!link?.querySelector<HTMLElement>('svg.ui-icon'),
        active: !!link?.classList.contains('active'),
        ariaCurrent: link?.getAttribute('aria-current') || '',
        hasFancyRoot: !!root.querySelector<HTMLElement>('.nav-docs-details, .nav-docs-summary, .nav-docs-overview, .nav-docs-chevron'),
        hasRootDetails: !!(link?.closest('details') || root.querySelector<HTMLElement>(':scope > details')),
        rootBorders: borderWidths(rootStyle),
        rootBg: rootStyle.backgroundColor,
        rootShadow: rootStyle.boxShadow,
        rootMarginTop: parseFloat(rootStyle.marginTop) || 0,
        rootPaddingTop: parseFloat(rootStyle.paddingTop) || 0,
        rootBorderTopColor: rootStyle.borderTopColor,
        linkBorders: linkStyle ? borderWidths(linkStyle) : [],
        linkBg: linkStyle?.backgroundColor || '',
        linkShadow: linkStyle?.boxShadow || '',
        linkColor: linkStyle?.color || '',
        linkFontSize: linkStyle?.fontSize || '',
        linkFontWeight: linkStyle?.fontWeight || '',
        linkLetterSpacing: linkStyle?.letterSpacing || '',
        linkTextTransform: linkStyle?.textTransform || '',
        nestedBorderLeft: nestedStyle?.borderLeftWidth || '0px',
        nestedBorderLeftColor: nestedStyle?.borderLeftColor || '',
        hasNested: !!nested,
        overviewLinks: [...root.querySelectorAll<HTMLElement>('a')].filter((a) => /^(Overview|Обзор)$/.test(a.textContent || '')).length,
        ulCount: root.querySelectorAll('ul.sidebar-list').length,
        detailsCount: root.querySelectorAll('details').length,
      };
    });

    const nodes: SidebarNodeInfo[] = [];
    for (const root of rootEls) {
      for (const nodeEl of root.querySelectorAll<HTMLElement>('.sidebar-node')) {
        const kind: SidebarNodeInfo['kind'] = nodeEl.classList.contains('sidebar-node--section')
          ? 'section'
          : nodeEl.classList.contains('sidebar-node--group')
            ? 'group'
            : nodeEl.classList.contains('sidebar-node--page')
              ? 'page'
              : 'unknown';
        let depth = 0;
        let ancestor: HTMLElement | null = nodeEl.parentElement;
        while (ancestor) {
          if (ancestor.classList.contains('sidebar-list')) depth += 1;
          if (ancestor === root) break;
          ancestor = ancestor.parentElement;
        }
        const split = nodeEl.querySelector<HTMLElement>(':scope > .sidebar-row--split');
        const splitLink = split?.querySelector<HTMLElement>(':scope > .sidebar-link') || null;
        const directLink = nodeEl.querySelector<HTMLElement>(':scope > .sidebar-link');
        const link = splitLink || directLink;
        const groupToggle = nodeEl.querySelector<HTMLElement>(':scope > .sidebar-group-toggle');
        const splitToggle = split?.querySelector<HTMLElement>(':scope > .sidebar-toggle') || null;
        const toggle = groupToggle || splitToggle;
        const row = split || groupToggle || link;
        const label = (link || toggle)?.querySelector<HTMLElement>('.sidebar-link-label');
        const title = (label?.textContent || link?.textContent || toggle?.textContent || '').replace(/\s+/g, ' ').trim();
        const stateEl = link || toggle;
        const stateStyle = stateEl ? getComputedStyle(stateEl) : null;
        const chevron = nodeEl.querySelector<HTMLElement>('.sidebar-chevron');
        const chevronStyle = chevron ? getComputedStyle(chevron) : null;
        const controlsId = toggle?.getAttribute('aria-controls') || '';
        const controls = controlsId ? document.getElementById(controlsId) : null;
        const controlsStyle = controls ? getComputedStyle(controls) : null;
        const rowRect = row ? row.getBoundingClientRect() : null;
        const linkRect = link ? link.getBoundingClientRect() : null;
        const toggleRect = toggle ? toggle.getBoundingClientRect() : null;
        const before = stateEl ? getComputedStyle(stateEl, '::before').content : 'none';
        nodes.push({
          kind,
          depth,
          title,
          text: (nodeEl.textContent || '').replace(/\s+/g, ' ').trim(),
          href: link?.getAttribute('href') || '',
          active: !!link?.classList.contains('active'),
          ariaCurrent: link?.getAttribute('aria-current') || '',
          color: stateStyle?.color || '',
          background: stateStyle?.backgroundColor || '',
          fontWeight: stateStyle?.fontWeight || '',
          borderLeftWidth: stateStyle?.borderLeftWidth || '',
          borderRightWidth: stateStyle?.borderRightWidth || '',
          borderLeftColor: stateStyle?.borderLeftColor || '',
          borderRightColor: stateStyle?.borderRightColor || '',
          paddingTop: stateStyle?.paddingTop || '',
          paddingLeft: stateStyle?.paddingLeft || '',
          beforeContent: before,
          hasIcon: !!link?.querySelector<HTMLElement>('svg.ui-icon'),
          hasChevron: !!chevron,
          chevronColor: chevronStyle?.color || '',
          chevronTransform: chevronStyle?.transform || 'none',
          expanded: toggle?.getAttribute('aria-expanded') ?? null,
          ariaControls: controlsId,
          controlsExists: !!controls,
          controlsHidden: controls ? controls.hidden : null,
          controlsBorderLeftWidth: controlsStyle?.borderLeftWidth || '',
          controlsBorderLeftColor: controlsStyle?.borderLeftColor || '',
          rowHeight: rowRect?.height || 0,
          linkHeight: linkRect?.height || 0,
          toggleWidth: toggleRect?.width || 0,
          toggleHeight: toggleRect?.height || 0,
          toggleExists: !!toggle,
          toggleExpanded: splitToggle?.getAttribute('aria-expanded') ?? null,
        });
      }
    }

    let maxListDepth = 0;
    for (const list of document.querySelectorAll<HTMLElement>('#sidebar .docs-nav-root ul.sidebar-list')) {
      let depth = 0;
      let cursor: Element | null = list;
      while (cursor) {
        if (cursor.classList.contains('sidebar-list')) depth += 1;
        if (cursor.classList.contains('docs-nav-root')) break;
        cursor = cursor.parentElement;
      }
      if (depth > maxListDepth) maxListDepth = depth;
    }

    const sidebar = document.querySelector<HTMLElement>('#sidebar');
    const activeLinks = document.querySelectorAll<HTMLElement>(
      '#sidebar .docs-nav-root .docs-root-link.active, #sidebar .docs-nav-root .docs-root-link[aria-current="page"], #sidebar .docs-nav-root .sidebar-link.active, #sidebar .docs-nav-root .sidebar-link[aria-current="page"]',
    );
    return {
      roots,
      nodes,
      rootTitleAxes,
      rootChevrons,
      sidebarVisible: visible(sidebar),
      drawerOpen: !!sidebar?.classList.contains('open'),
      hrCount: document.querySelectorAll<HTMLElement>('#sidebar hr').length,
      sidebarOverflowY: sidebar ? getComputedStyle(sidebar).overflowY : '',
      activeCount: activeLinks.length,
      rootIconCount: document.querySelectorAll<HTMLElement>('#sidebar .docs-nav-root .docs-root-link svg.ui-icon').length,
      articleIconCount: document.querySelectorAll<HTMLElement>('#sidebar .docs-nav-root .sidebar-link svg.ui-icon').length,
      detailsCount: document.querySelectorAll<HTMLElement>('#sidebar details').length,
      maxListDepth,
      tokens,
    };
  });

  const openDrawerIfNeeded = async (page: Page, viewport: Viewport): Promise<void> => {
    if (viewport.width > 1024) return;
    await page.click('.menu-toggle');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('#sidebar')?.classList.contains('open'), { timeout: 2000 });
    await settle(260);
  };

  const loadSidebarRoute = async (page: Page, route: string): Promise<void> => {
    await page.evaluate(() => {
      try {
        for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
          const key = sessionStorage.key(i);
          if (key && key.startsWith('biforma:sidebar-branch:')) sessionStorage.removeItem(key);
        }
      } catch {
        // Storage can be unavailable in private or sandboxed contexts.
      }
    });
    await load(page, baseURL, route);
  };

  const findNode = (state: SidebarState, title: string, kind?: SidebarNodeInfo['kind']): SidebarNodeInfo | undefined =>
    state.nodes.find((node) => node.title === title && (!kind || node.kind === kind));

  const assertOnlyActiveAccent = (state: SidebarState, tag: string): void => {
    if (state.activeCount !== 1) fail(`sidebar ${tag}`, `expected exactly 1 active sidebar item, got ${state.activeCount}`);
    for (const node of state.nodes) {
      if (node.hasIcon) fail(`sidebar ${tag}`, `sidebar link "${node.title}" renders an icon`);
      if (node.beforeContent && node.beforeContent !== 'none') {
        fail(`sidebar ${tag}`, `sidebar node "${node.title}" renders a ::before accent (${node.beforeContent})`);
      }
      if (node.color === state.tokens.accentPrimary && !node.active) {
        fail(`sidebar ${tag}`, `inactive node "${node.title}" uses the active accent color`);
      }
      if (node.background === state.tokens.bgTertiary && !node.active) {
        fail(`sidebar ${tag}`, `inactive node "${node.title}" uses the active background`);
      }
      if (node.controlsExists) {
        if (node.controlsBorderLeftWidth !== '1px') {
          fail(`sidebar ${tag}`, `nested list for "${node.title}" has border-left ${node.controlsBorderLeftWidth}`);
        }
        if (node.controlsBorderLeftColor !== state.tokens.borderPrimary) {
          fail(`sidebar ${tag}`, `nested list for "${node.title}" uses wrong border color ${node.controlsBorderLeftColor}`);
        }
      }
    }
  };

  const assertCalmAncestor = (node: SidebarNodeInfo | undefined, state: SidebarState, tag: string, expectedColor: string): void => {
    if (!node) {
      fail(`sidebar ${tag}`, 'active branch ancestor missing');
      return;
    }
    if (node.active || node.ariaCurrent === 'page') fail(`sidebar ${tag}`, `ancestor "${node.title}" is marked active`);
    if (node.color !== expectedColor) {
      fail(`sidebar ${tag}`, `ancestor "${node.title}" color ${node.color} differs from calm ${expectedColor}`);
    }
    if (node.color === state.tokens.accentPrimary || node.color === state.tokens.textPrimary) {
      fail(`sidebar ${tag}`, `ancestor "${node.title}" is highlighted blue/white`);
    }
    if (node.background !== 'rgba(0, 0, 0, 0)') {
      fail(`sidebar ${tag}`, `ancestor "${node.title}" has a highlight background (${node.background})`);
    }
    if (!node.hasChevron) fail(`sidebar ${tag}`, `ancestor "${node.title}" is missing its chevron`);
    if (node.chevronTransform === 'none') fail(`sidebar ${tag}`, `open ancestor "${node.title}" chevron is not rotated`);
    if (node.chevronColor === state.tokens.accentPrimary || node.chevronColor === state.tokens.textPrimary) {
      fail(`sidebar ${tag}`, `open ancestor "${node.title}" chevron is blue/white (${node.chevronColor})`);
    }
  };

  const assertActiveNode = (node: SidebarNodeInfo | undefined, state: SidebarState, tag: string, title: string): void => {
    if (!node) {
      fail(`sidebar ${tag}`, `active node "${title}" missing`);
      return;
    }
    if (!node.active || node.ariaCurrent !== 'page') {
      fail(`sidebar ${tag}`, `"${title}" is not marked active/current`);
    }
    if (node.color !== state.tokens.accentPrimary) {
      fail(`sidebar ${tag}`, `active "${title}" color ${node.color} != accent ${state.tokens.accentPrimary}`);
    }
    if (node.background !== state.tokens.bgTertiary) {
      fail(`sidebar ${tag}`, `active "${title}" background ${node.background} != ${state.tokens.bgTertiary}`);
    }
    if (node.fontWeight !== '600') {
      fail(`sidebar ${tag}`, `active "${title}" font-weight ${node.fontWeight} != 600`);
    }
  };

  const assertSidebarAxes = (state: SidebarState, tag: string): void => {
    const chevronsByRoot = new Map<string, SidebarChevronAxis[]>();
    for (const chevron of state.rootChevrons) {
      const list = chevronsByRoot.get(chevron.root) ?? [];
      list.push(chevron);
      chevronsByRoot.set(chevron.root, list);
    }
    for (const [root, chevrons] of chevronsByRoot) {
      const first = chevrons[0];
      if (!first) continue;
      for (const chevron of chevrons.slice(1)) {
        if (Math.abs(chevron.left - first.left) > 0.5 || Math.abs(chevron.right - first.right) > 0.5) {
          fail(`sidebar ${tag}`, `${root} chevrons off vertical axis (left ${chevron.left.toFixed(2)} vs ${first.left.toFixed(2)}, right ${chevron.right.toFixed(2)} vs ${first.right.toFixed(2)})`);
          break;
        }
      }
    }
    const activeTitles = state.rootTitleAxes.filter((title) => title.active);
    const inactiveTitles = state.rootTitleAxes.filter((title) => !title.active);
    for (const active of activeTitles) {
      for (const inactive of inactiveTitles) {
        if (Math.abs(active.left - inactive.left) > 0.5) {
          fail(`sidebar ${tag}`, `active root title left ${active.left.toFixed(2)} differs from inactive ${inactive.left.toFixed(2)}`);
          return;
        }
      }
    }
  };

  const assertTouchTargets = (state: SidebarState, tag: string): void => {
    for (const node of state.nodes) {
      if (node.linkHeight > 0 && node.linkHeight < 43.5) {
        fail(`sidebar ${tag}`, `touch target "${node.title}" link height ${node.linkHeight.toFixed(1)} < 44px`);
      }
      if (node.toggleExists) {
        if (node.kind === 'group') {
          if (node.toggleWidth < 43.5 || node.toggleHeight < 43.5) {
            fail(`sidebar ${tag}`, `group toggle "${node.title}" is ${node.toggleWidth.toFixed(1)}×${node.toggleHeight.toFixed(1)} < 44×44px`);
          }
        } else if (node.toggleHeight > 0 && (node.toggleWidth < 43.5 || node.toggleHeight < 43.5)) {
          fail(`sidebar ${tag}`, `split toggle "${node.title}" is ${node.toggleWidth.toFixed(1)}×${node.toggleHeight.toFixed(1)} < 44×44px`);
        }
      }
    }
  };

  const assertFlatSidebar = (state: SidebarState, tag: string): { docs?: DocsRootInfo; guides?: DocsRootInfo } => {
    assertSidebarAxes(state, tag);
    if (!state.sidebarVisible) fail(`sidebar ${tag}`, 'docs sidebar not visible');
    if (state.hrCount !== 0) fail(`sidebar ${tag}`, `unexpected horizontal rules in sidebar (${state.hrCount})`);
    if (state.detailsCount !== 0) fail(`sidebar ${tag}`, `legacy disclosure details remain in sidebar (${state.detailsCount})`);
    if (state.maxListDepth > 2) fail(`sidebar ${tag}`, `sidebar renders a level deeper than 2 (max ul depth ${state.maxListDepth})`);
    if (state.rootIconCount !== 0) fail(`sidebar ${tag}`, `root headings render ${state.rootIconCount} icon(s)`);
    if (state.articleIconCount !== 0) fail(`sidebar ${tag}`, `sidebar article links render ${state.articleIconCount} icon(s)`);
    if (state.roots.length !== 2) {
      fail(`sidebar ${tag}`, `expected 2 docs roots, got ${state.roots.length}`);
      return {};
    }
    const byKey: Record<string, DocsRootInfo> = Object.fromEntries(state.roots.map((root) => [root.key, root]));
    const docsRoot = byKey.docs;
    const guidesRoot = byKey.guides;
    if (!docsRoot || !guidesRoot) {
      fail(`sidebar ${tag}`, `missing docs/guides roots (${state.roots.map((r) => r.key).join(',')})`);
      return {};
    }
    const expected: { docs: DocsRootInfo; guides: DocsRootInfo } = { docs: docsRoot, guides: guidesRoot };
    for (const [index, root] of state.roots.entries()) {
      const leftRightBottomZero = root.rootBorders[1] === '0px' && root.rootBorders[2] === '0px' && root.rootBorders[3] === '0px';
      if (index === 0) {
        if (root.rootBorders.some((width) => width !== '0px')) {
          fail(`sidebar ${tag}`, `${root.key} first root has unexpected borders (${root.rootBorders.join('/')})`);
        }
      } else {
        if (!leftRightBottomZero || root.rootBorders[0] !== '1px') {
          fail(`sidebar ${tag}`, `${root.key} root separator border is wrong (${root.rootBorders.join('/')})`);
        }
        if (root.rootBorderTopColor !== state.tokens.borderPrimary) {
          fail(`sidebar ${tag}`, `${root.key} separator color ${root.rootBorderTopColor} != ${state.tokens.borderPrimary}`);
        }
        if (root.rootMarginTop < 15.5 || root.rootPaddingTop < 15.5) {
          fail(`sidebar ${tag}`, `${root.key} separator spacing is ${root.rootMarginTop}/${root.rootPaddingTop}px`);
        }
      }
      if (root.hasFancyRoot || root.hasRootDetails) fail(`sidebar ${tag}`, `${root.key} root uses a disclosure/card wrapper`);
      if (root.tag !== 'A') fail(`sidebar ${tag}`, `${root.key} heading is not a link (${root.tag})`);
      if (root.rootBg !== 'rgba(0, 0, 0, 0)') fail(`sidebar ${tag}`, `${root.key} root has a card background (${root.rootBg})`);
      if (root.rootShadow !== 'none') fail(`sidebar ${tag}`, `${root.key} root has a box shadow (${root.rootShadow})`);
      if (root.linkShadow !== 'none') fail(`sidebar ${tag}`, `${root.key} heading has a box shadow (${root.linkShadow})`);
      if (root.overviewLinks) fail(`sidebar ${tag}`, `${root.key} still renders a duplicate overview link`);
      if (root.icon) fail(`sidebar ${tag}`, `${root.key} heading renders an icon`);
      if (root.ulCount < 1) fail(`sidebar ${tag}`, `${root.key} root has no sidebar-list`);
      if (root.linkFontSize !== '12px') fail(`sidebar ${tag}`, `${root.key} heading font-size ${root.linkFontSize} != 12px`);
      if (root.linkTextTransform !== 'uppercase') fail(`sidebar ${tag}`, `${root.key} heading is not uppercase (${root.linkTextTransform})`);
      if (parseFloat(root.linkLetterSpacing) < 0.5) fail(`sidebar ${tag}`, `${root.key} heading letter-spacing ${root.linkLetterSpacing} too small`);
      if (root.hasNested) {
        if (root.nestedBorderLeft !== '1px') fail(`sidebar ${tag}`, `${root.key} nested list border-left ${root.nestedBorderLeft} != 1px`);
        if (root.nestedBorderLeftColor !== state.tokens.borderPrimary) {
          fail(`sidebar ${tag}`, `${root.key} nested list border color ${root.nestedBorderLeftColor} != ${state.tokens.borderPrimary}`);
        }
      }
      if (root.active) {
        if (root.ariaCurrent !== 'page') fail(`sidebar ${tag}`, `${root.key} active root lacks aria-current`);
        if (root.linkColor !== state.tokens.accentPrimary) fail(`sidebar ${tag}`, `${root.key} active root color ${root.linkColor} != accent`);
        if (root.linkBg !== 'rgba(0, 0, 0, 0)') fail(`sidebar ${tag}`, `${root.key} active root has background ${root.linkBg}`);
        if (root.linkFontWeight !== '700') fail(`sidebar ${tag}`, `${root.key} active root font-weight ${root.linkFontWeight} != 700`);
      } else {
        if (root.ariaCurrent !== '') fail(`sidebar ${tag}`, `${root.key} inactive root has aria-current`);
        if (root.linkColor !== state.tokens.textMuted) fail(`sidebar ${tag}`, `${root.key} root color ${root.linkColor} != muted ${state.tokens.textMuted}`);
        if (root.linkBg !== 'rgba(0, 0, 0, 0)') fail(`sidebar ${tag}`, `${root.key} inactive root has background ${root.linkBg}`);
        if (root.linkFontWeight !== '700') fail(`sidebar ${tag}`, `${root.key} inactive root font-weight ${root.linkFontWeight} != 700`);
      }
    }
    return expected;
  };

  const auditRootLinkStates = async (page: Page, tag: string, routeLabel: string): Promise<void> => {
    const rootKeys = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#sidebar .docs-nav-root')]
        .filter((root) => {
          const link = root.querySelector<HTMLElement>(':scope > .docs-root-link');
          if (!link) return false;
          const style = getComputedStyle(link);
          const rect = link.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
        })
        .map((root) => root.getAttribute('data-docs-root') || '')
    );
    const readState = (selector: string) => page.evaluate((sel: string) => {
      const link = document.querySelector<HTMLElement>(sel);
      const nav = link?.closest<HTMLElement>('.sidebar-nav');
      if (!link || !nav) return null;
      const linkStyle = getComputedStyle(link);
      const navStyle = getComputedStyle(nav);
      const navRect = nav.getBoundingClientRect();
      const rect = link.getBoundingClientRect();
      return {
        active: link.classList.contains('active') || link.getAttribute('aria-current') === 'page',
        background: linkStyle.backgroundColor,
        backgroundImage: linkStyle.backgroundImage,
        marginLeft: parseFloat(linkStyle.marginLeft) || 0,
        left: rect.left,
        navLeft: navRect.left + parseFloat(navStyle.borderLeftWidth) + parseFloat(navStyle.paddingLeft),
      };
    }, selector);
    const checkState = (
      key: string,
      stateLabel: string,
      state: Awaited<ReturnType<typeof readState>>,
    ): void => {
      if (!state) {
        fail(`sidebar ${tag}`, `${routeLabel} root ${key} ${stateLabel} link missing`);
        return;
      }
      if (state.background !== 'rgba(0, 0, 0, 0)' && state.background !== 'transparent') {
        fail(`sidebar ${tag}`, `${routeLabel} root ${key} ${stateLabel} has background ${state.background}`);
      }
      if (state.backgroundImage !== 'none') {
        fail(`sidebar ${tag}`, `${routeLabel} root ${key} ${stateLabel} has background image ${state.backgroundImage}`);
      }
      if (state.marginLeft < -0.5) {
        fail(`sidebar ${tag}`, `${routeLabel} root ${key} ${stateLabel} has negative left margin ${state.marginLeft.toFixed(2)}`);
      }
      if (state.left < state.navLeft - 0.5) {
        fail(`sidebar ${tag}`, `${routeLabel} root ${key} ${stateLabel} extends left of .sidebar-nav (${state.left.toFixed(2)} < ${state.navLeft.toFixed(2)})`);
      }
    };
    for (const key of rootKeys) {
      const selector = `#sidebar .docs-nav-root[data-docs-root="${key}"] > .docs-root-link`;
      const initial = await readState(selector);
      if (initial) checkState(key, initial.active ? 'active' : 'idle', initial);
      const handle = await page.$(selector);
      if (!handle) continue;
      await handle.hover();
      await settle(220);
      const hovered = await readState(selector);
      checkState(key, hovered?.active ? 'active hover' : 'hover', hovered);
    }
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
          await loadSidebarRoute(page, locale.docs);
          await openDrawerIfNeeded(page, viewport);
          const state = await readSidebar(page);
          const roots = assertFlatSidebar(state, tag);
          await auditRootLinkStates(page, tag, locale.docs);
          assertOnlyActiveAccent(state, tag);
          if (viewport.width <= 1024) assertTouchTargets(state, tag);
          if (roots.docs && roots.guides) {
            if (roots.docs.title !== locale.docsTitle) fail(`sidebar ${tag}`, `docs title "${roots.docs.title}"`);
            if (roots.guides.title !== locale.guidesTitle) fail(`sidebar ${tag}`, `guides title "${roots.guides.title}"`);
            if (roots.docs.href !== locale.docs) fail(`sidebar ${tag}`, `docs root href ${roots.docs.href}`);
            if (roots.guides.href !== locale.guides) fail(`sidebar ${tag}`, `guides root href ${roots.guides.href}`);
            if (!roots.docs.active || roots.docs.ariaCurrent !== 'page') fail(`sidebar ${tag}`, 'active docs root heading is not highlighted as current');
            if (roots.guides.active) fail(`sidebar ${tag}`, 'inactive guides root heading is marked active');
            if (state.roots.indexOf(roots.docs) !== 0) fail(`sidebar ${tag}`, 'docs root is not the first docs section');

            const architecture = findNode(state, locale.architectureTitle, 'section');
            if (!architecture) {
              fail(`sidebar ${tag}`, 'real Architecture section node missing');
            } else {
              if (architecture.depth !== 1) fail(`sidebar ${tag}`, `Architecture is depth ${architecture.depth}`);
              if (!architecture.toggleExists) fail(`sidebar ${tag}`, 'Architecture split toggle missing');
              if (!architecture.controlsExists) fail(`sidebar ${tag}`, 'Architecture nested list not controlled by toggle');
              if (architecture.expanded !== 'false') fail(`sidebar ${tag}`, `Architecture starts expanded=${architecture.expanded} on root`);
              if (architecture.controlsHidden !== true) fail(`sidebar ${tag}`, 'Architecture nested list is not hidden on root');
              if (architecture.ariaControls === '') fail(`sidebar ${tag}`, 'Architecture toggle lacks aria-controls');
              if (architecture.hasIcon) fail(`sidebar ${tag}`, 'Architecture title renders an icon');
            }

            // Clicking the real section title navigates to its _index page
            // without using the adjacent disclosure button.
            const splitLinkSelector = `#sidebar .docs-nav-root[data-docs-root="docs"] .sidebar-node--section .sidebar-row--split > .sidebar-link[href="${locale.architecture}"]`;
            await Promise.all([
              page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 }),
              page.click(splitLinkSelector),
            ]);
            await page.evaluate(() => document.fonts.ready);
            const pathAfterSectionClick = new URL(page.url()).pathname;
            if (pathAfterSectionClick !== locale.architecture) {
              fail(`nav ${tag}`, `Architecture section title navigated to ${pathAfterSectionClick}`);
            } else {
              pass();
            }
            await openDrawerIfNeeded(page, viewport);
            const archState = await readSidebar(page);
            const archRoots = assertFlatSidebar(archState, `${tag}/architecture`);
            assertOnlyActiveAccent(archState, `${tag}/architecture`);
            if (archRoots.docs && archRoots.guides) {
              if (archRoots.docs.active) fail(`architecture ${tag}`, 'docs root stayed active on architecture page');
              const archNode = findNode(archState, locale.architectureTitle, 'section');
              assertActiveNode(archNode, archState, `${tag}/architecture`, locale.architectureTitle);
              if (archNode && (archNode.expanded !== 'false' || archNode.controlsHidden !== true)) {
                fail(`architecture ${tag}`, 'architecture children should stay collapsed on its index page');
              }
            }

            // The split chevron toggles aria-expanded / hidden without navigating.
            const toggleSelector = `#sidebar .docs-nav-root[data-docs-root="docs"] .sidebar-node--section .sidebar-row--split > .sidebar-toggle`;
            const urlBeforeToggle = page.url();
            await page.click(toggleSelector);
            await settle(120);
            let toggled = await readSidebar(page);
            let toggledNode = findNode(toggled, locale.architectureTitle, 'section');
            if (page.url() !== urlBeforeToggle) fail(`toggle ${tag}`, 'split toggle navigated away');
            if (!toggledNode || toggledNode.expanded !== 'true' || toggledNode.controlsHidden !== false) {
              fail(`toggle ${tag}`, `split toggle did not open (expanded=${toggledNode?.expanded}, hidden=${toggledNode?.controlsHidden})`);
            } else {
              pass();
            }
            await page.click(toggleSelector);
            await settle(120);
            toggled = await readSidebar(page);
            toggledNode = findNode(toggled, locale.architectureTitle, 'section');
            if (page.url() !== urlBeforeToggle) fail(`toggle ${tag}`, 'split toggle navigated away on close');
            if (!toggledNode || toggledNode.expanded !== 'false' || toggledNode.controlsHidden !== true) {
              fail(`toggle ${tag}`, `split toggle did not close (expanded=${toggledNode?.expanded}, hidden=${toggledNode?.controlsHidden})`);
            } else {
              pass();
            }
          }
        } catch (error) {
          fail(`sidebar ${tag}`, error instanceof Error ? error.message : String(error));
        }

        // Active nested page: level-1 section is expanded and calm; only the
        // exact page link is blue. Desktop split row height stays normal.
        try {
          await loadSidebarRoute(page, locale.resolver);
          await openDrawerIfNeeded(page, viewport);
          const state = await readSidebar(page);
          const roots = assertFlatSidebar(state, `${tag}/resolver`);
          assertOnlyActiveAccent(state, `${tag}/resolver`);
          if (viewport.width <= 1024) assertTouchTargets(state, `${tag}/resolver`);
          if (roots.docs && roots.guides) {
            if (roots.docs.active) fail(`resolver ${tag}`, 'docs root heading active on a child page');
            const architecture = findNode(state, locale.architectureTitle, 'section');
            assertCalmAncestor(architecture, state, `${tag}/resolver`, state.tokens.textSecondary);
            if (architecture) {
              if (architecture.expanded !== 'true' || architecture.controlsHidden !== false) {
                fail(`resolver ${tag}`, 'active branch is not auto-expanded on the server');
              }
              if (architecture.toggleWidth < 31.5 || architecture.toggleWidth > 32.5) {
                if (viewport.width > 1024) fail(`resolver ${tag}`, `desktop split toggle width ${architecture.toggleWidth.toFixed(1)} != 32px`);
              }
              if (viewport.width > 1024) {
                if (Math.abs(architecture.toggleHeight - architecture.rowHeight) > 0.75) {
                  fail(`resolver ${tag}`, `desktop split toggle height ${architecture.toggleHeight.toFixed(1)} != row ${architecture.rowHeight.toFixed(1)}`);
                }
                if (Math.abs(architecture.rowHeight - architecture.linkHeight) > 0.75) {
                  fail(`resolver ${tag}`, `split row height ${architecture.rowHeight.toFixed(1)} != regular sidebar-link ${architecture.linkHeight.toFixed(1)}`);
                }
                if (Math.abs(architecture.toggleHeight - architecture.linkHeight) > 0.75) {
                  fail(`resolver ${tag}`, `split toggle height ${architecture.toggleHeight.toFixed(1)} != row ${architecture.linkHeight.toFixed(1)}`);
                }
              }
            }
            const active = state.nodes.find((node) => node.active);
            assertActiveNode(active, state, `${tag}/resolver`, active?.title || 'active page');
            if (!active || active.depth !== 2) fail(`resolver ${tag}`, 'active page is not a level-2 link');
            if (active && active.color === state.tokens.textTertiary) {
              fail(`resolver ${tag}`, 'active nested link kept muted tertiary color');
            }
          }
        } catch (error) {
          fail(`resolver ${tag}`, error instanceof Error ? error.message : String(error));
        }

        // A page deeper than level 2 never creates a third list; its level-2
        // parent section link is the sole active item.
        try {
          await loadSidebarRoute(page, locale.leaf);
          await openDrawerIfNeeded(page, viewport);
          const state = await readSidebar(page);
          const roots = assertFlatSidebar(state, `${tag}/leaf`);
          assertOnlyActiveAccent(state, `${tag}/leaf`);
          if (viewport.width <= 1024) assertTouchTargets(state, `${tag}/leaf`);
          if (state.maxListDepth !== 2) fail(`leaf ${tag}`, `expected max list depth 2, got ${state.maxListDepth}`);
          if (roots.docs && roots.guides) {
            if (roots.docs.active) fail(`leaf ${tag}`, 'docs root active on deep page');
            const architecture = findNode(state, locale.architectureTitle, 'section');
            assertCalmAncestor(architecture, state, `${tag}/leaf`, state.tokens.textSecondary);
            if (architecture) {
              if (architecture.expanded !== 'true' || architecture.controlsHidden !== false) {
                fail(`leaf ${tag}`, 'level-1 ancestor of deep page is not expanded');
              }
            }
            const internals = findNode(state, locale.internalsTitle, 'section');
            if (!internals) {
              fail(`leaf ${tag}`, 'level-2 parent section link missing');
            } else {
              if (internals.depth !== 2) fail(`leaf ${tag}`, `level-2 parent is depth ${internals.depth}`);
              if (internals.toggleExists || internals.hasChevron) fail(`leaf ${tag}`, 'level-2 section must be a plain link without toggle/chevron');
              assertActiveNode(internals, state, `${tag}/leaf`, locale.internalsTitle);
            }
            if (state.nodes.some((node) => node.depth > 2)) fail(`leaf ${tag}`, 'sidebar contains a node below level 2');
          }
        } catch (error) {
          fail(`leaf ${tag}`, error instanceof Error ? error.message : String(error));
        }

        // Virtual group: the whole row toggles, and its page auto-expands it.
        try {
          await loadSidebarRoute(page, locale.guides);
          await openDrawerIfNeeded(page, viewport);
          await auditRootLinkStates(page, `${tag}/guides`, locale.guides);
          const state = await readSidebar(page);
          const roots = assertFlatSidebar(state, `${tag}/guides`);
          assertOnlyActiveAccent(state, `${tag}/guides`);
          if (roots.docs && roots.guides) {
            if (!roots.guides.active || roots.guides.ariaCurrent !== 'page') fail(`guides ${tag}`, 'guides root heading not active on /guides/');
            if (roots.docs.active) fail(`guides ${tag}`, 'docs root stayed active on /guides/');
            const group = findNode(state, locale.groupTitle, 'group');
            if (!group) {
              fail(`guides ${tag}`, 'virtual Publishing & AI group missing');
            } else {
              if (!group.toggleExists) fail(`guides ${tag}`, 'virtual group has no row toggle');
              if (group.expanded !== 'false' || group.controlsHidden !== true) {
                fail(`guides ${tag}`, 'virtual group should start collapsed on /guides/');
              }
              const urlBefore = page.url();
              await page.click(`#sidebar .docs-nav-root[data-docs-root="guides"] .sidebar-group-toggle[aria-controls="${group.ariaControls}"]`);
              await settle(120);
              const opened = await readSidebar(page);
              const openedGroup = findNode(opened, locale.groupTitle, 'group');
              if (page.url() !== urlBefore) fail(`guides ${tag}`, 'virtual group row click navigated');
              if (!openedGroup || openedGroup.expanded !== 'true' || openedGroup.controlsHidden !== false) {
                fail(`guides ${tag}`, 'whole-row group click did not expand its list');
              } else {
                pass();
              }
            }
          }
        } catch (error) {
          fail(`guides ${tag}`, error instanceof Error ? error.message : String(error));
        }

        try {
          await loadSidebarRoute(page, locale.guidePage);
          await openDrawerIfNeeded(page, viewport);
          const state = await readSidebar(page);
          const roots = assertFlatSidebar(state, `${tag}/guide`);
          assertOnlyActiveAccent(state, `${tag}/guide`);
          if (roots.docs && roots.guides) {
            if (roots.guides.active) fail(`guide page ${tag}`, 'guides root heading active on a guide page');
            if (roots.docs.active) fail(`guide page ${tag}`, 'docs root heading active on a guide page');
            const group = findNode(state, locale.groupTitle, 'group');
            if (!group) {
              fail(`guide page ${tag}`, 'virtual group missing on guide page');
            } else {
              if (group.expanded !== 'true' || group.controlsHidden !== false) {
                fail(`guide page ${tag}`, 'active guide group is not open on the server');
              }
              assertCalmAncestor(group, state, `${tag}/guide`, state.tokens.textSecondary);
            }
            const active = state.nodes.find((node) => node.active && node.kind === 'page');
            assertActiveNode(active, state, `${tag}/guide`, active?.title || 'guide page');
            if (!active || active.depth !== 2) fail(`guide page ${tag}`, 'active guide page is not level 2');
          }
        } catch (error) {
          fail(`guide page ${tag}`, error instanceof Error ? error.message : String(error));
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
        await loadSidebarRoute(page, '/docs/');
        await openDrawerIfNeeded(page, viewport);
        const result = await page.evaluate(() => {
          const sidebar = document.querySelector<HTMLElement>('#sidebar');
          if (!sidebar) throw new Error('sidebar missing');
          const roots = [...sidebar.querySelectorAll<HTMLElement>('.docs-nav-root')];
          roots.forEach((root, rootIndex) => {
            const list = root.querySelector<HTMLElement>(':scope > .sidebar-list');
            if (!list) return;
            for (let i = 0; i < 24; i += 1) {
              const item = document.createElement('li');
              item.className = 'sidebar-node sidebar-node--page';
              const link = document.createElement('a');
              link.className = 'sidebar-link';
              link.href = '#scroll-test';
              link.innerHTML = `<span class="sidebar-link-label">Test entry ${rootIndex + 1}.${i + 1}</span>`;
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
            itemCount: sidebar.querySelectorAll<HTMLElement>('.docs-nav-root .sidebar-node--page').length,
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
        if (result.metrics.scrollbarWidth !== 'none') fail(`sidebar scroll ${tag}`, `sidebar scrollbar is not hidden (${result.metrics.scrollbarWidth})`);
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
        fail(`sidebar scroll ${tag}`, error instanceof Error ? error.message : String(error));
      }
      await page.close();
    }
  }

  // Page navigation + section navbox stay inside the current root and work
  // with nested real sections (e.g. /docs/architecture/).
  for (const locale of locales) {
    const page = await openPage(browser, { width: 1440, height: 900 }, 'dark');
    try {
      await loadSidebarRoute(page, locale.docs);
      const docsRoot = await page.evaluate(() => {
        const root = document.querySelector<HTMLElement>('#sidebar .docs-nav-root[data-docs-root="docs"]');
        if (!root) return { ok: false, reason: 'docs root missing' };
        const cards = [...root.querySelectorAll<HTMLElement>('.sidebar-node')].map((node) => node.querySelector('.sidebar-link-label')?.textContent?.trim() || '');
        return { ok: cards.some((label) => /Architecture|Архитектура/.test(label)), reason: 'Architecture missing from /docs/ sidebar' };
      });
      if (!docsRoot.ok) fail(`root nav ${locale.lang}`, docsRoot.reason);
      else pass();

      await loadSidebarRoute(page, locale.resolver);
      const nav = await page.evaluate((_docsPrefix: string) => {
        const links = [...document.querySelectorAll<HTMLElement>('.page-nav a, .section-navbox-links a')];
        return {
          navbox: !!document.querySelector<HTMLElement>('.section-navbox'),
          pageNav: document.querySelectorAll<HTMLElement>('.page-nav a').length,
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
      fail(`root nav ${locale.lang}`, error instanceof Error ? error.message : String(error));
    }
    await page.close();
  }

  // Unified docs section tracks: real child sections and virtual groups share
  // one filterable accordion list instead of a duplicate .sections-grid.
  for (const theme of ['dark', 'light']) {
    for (const locale of locales) {
      const tag = `${locale.lang}/${theme}/docs-groups`;
      const page = await openPage(browser, { width: 1440, height: 900 }, theme);
      try {
        await page.evaluateOnNewDocument(() => {
          try {
            localStorage.removeItem('biforma:section-groups-state');
            localStorage.removeItem('biforma:section-expand-all');
          } catch {}
        });
        await load(page, baseURL, locale.docs);
        const state = await page.evaluate((architectureTitle: string, gettingStartedTitle: string) => {
          const groupsRoot = document.querySelector<HTMLElement>('.section-groups');
          const blocks = [...document.querySelectorAll<HTMLElement>('.section-groups .section-group-block')];
          const filterButtons = [...document.querySelectorAll<HTMLElement>('.section-filter-bar .section-filter-btn')];
          const allButton = filterButtons.find((button) => button.dataset.group === 'all');
          const countOf = (button: HTMLElement): number => parseInt(button.querySelector('.section-filter-count')?.textContent?.trim() || '', 10);
          const titleOf = (block: HTMLElement): string => (block.querySelector('.section-group-title')?.textContent || '').replace(/\s+/g, ' ').trim();
          const titleBlock = (title: string): HTMLElement | undefined => blocks.find((block) => titleOf(block) === title);
          const architectureBlock = titleBlock(architectureTitle);
          const gettingStartedBlock = titleBlock(gettingStartedTitle);
          const architectureLink = architectureBlock?.querySelector<HTMLAnchorElement>('.section-group-title a');
          const architectureToggle = architectureBlock?.querySelector<HTMLButtonElement>('.section-group-toggle');
          return {
            hasSectionsGrid: !!document.querySelector('.sections-grid'),
            hasGroups: !!groupsRoot,
            blockTotal: blocks.reduce((sum, block) => sum + parseInt(block.querySelector('.section-group-count')?.textContent?.trim() || '0', 10), 0),
            filterGroups: filterButtons.map((button) => button.dataset.group || ''),
            allCount: allButton ? countOf(allButton) : Number.NaN,
            filterTotal: filterButtons
              .filter((button) => button.dataset.group !== 'all')
              .reduce((sum, button) => sum + countOf(button), 0),
            architectureInGroups: !!architectureBlock,
            architectureInFilter: filterButtons.some((button) => (button.querySelector('span')?.textContent || '').trim() === architectureTitle),
            gettingStartedInGroups: !!gettingStartedBlock,
            gettingStartedInFilter: filterButtons.some((button) => (button.querySelector('span')?.textContent || '').trim() === gettingStartedTitle),
            architectureHref: architectureLink?.getAttribute('href') || '',
            architectureGroupKey: architectureBlock?.dataset.group || '',
            architectureExpanded: !!architectureBlock?.classList.contains('expanded'),
            architectureToggleAria: architectureToggle?.getAttribute('aria-expanded') || '',
            architectureArticleCount: architectureBlock?.querySelectorAll('.section-articles--docs .article-card, .docs-list-item').length || 0,
          };
        }, locale.architectureTitle, locale.gettingStartedTitle);
        if (!state.hasGroups) fail(tag, 'unified .section-groups missing on docs root');
        if (state.hasSectionsGrid) fail(tag, 'docs root still renders a duplicate .sections-grid alongside .section-groups');
        if (!state.architectureInGroups) fail(tag, 'real Architecture section missing from .section-groups');
        if (!state.gettingStartedInGroups) fail(tag, 'virtual Getting started group missing from .section-groups');
        if (!state.architectureInFilter) fail(tag, 'Architecture filter button missing from .section-filter-bar');
        if (!state.gettingStartedInFilter) fail(tag, 'Getting started filter button missing from .section-filter-bar');
        if (!Number.isFinite(state.allCount)) fail(tag, 'All filter count missing');
        if (state.allCount !== state.blockTotal) fail(tag, `All count ${state.allCount} != sum of group counts ${state.blockTotal}`);
        if (state.allCount !== state.filterTotal) fail(tag, `All count ${state.allCount} != sum of filter counts ${state.filterTotal}`);
        if (state.architectureHref !== locale.architecture) {
          fail(tag, `Architecture group title href ${state.architectureHref || '(none)'} != ${locale.architecture}`);
        }
        if (state.architectureArticleCount !== 3) {
          fail(tag, `Architecture group renders ${state.architectureArticleCount} articles, expected 3`);
        }
        if (!state.architectureExpanded || state.architectureToggleAria !== 'true') {
          fail(tag, 'Architecture group does not start expanded');
        }
        pass();

        if (state.architectureGroupKey) {
          await page.click(`.section-filter-bar .section-filter-btn[data-group="${state.architectureGroupKey}"]`);
          await settle(80);
          const filtered = await page.evaluate(() => {
            const blocks = [...document.querySelectorAll<HTMLElement>('.section-groups .section-group-block')];
            return blocks
              .filter((block) => getComputedStyle(block).display !== 'none')
              .map((block) => block.dataset.group || '');
          });
          if (filtered.length !== 1 || filtered[0] !== state.architectureGroupKey) {
            fail(tag, `Architecture filter left visible groups: ${filtered.join(', ') || '(none)'}`);
          } else {
            pass();
          }
          await page.click('.section-filter-bar .section-filter-btn[data-group="all"]');
          await settle(80);

          const toggleSelector = `.section-group-block[data-group="${state.architectureGroupKey}"] .section-group-toggle`;
          const urlBefore = page.url();
          await page.click(toggleSelector);
          await settle(320);
          const collapsed = await page.evaluate((key: string) => {
            const block = document.querySelector<HTMLElement>(`.section-group-block[data-group="${key}"]`);
            const toggle = block?.querySelector<HTMLElement>('.section-group-toggle');
            const content = block?.querySelector<HTMLElement>('.section-group-content');
            return {
              expanded: !!block?.classList.contains('expanded'),
              aria: toggle?.getAttribute('aria-expanded') || '',
              contentHeight: content ? content.getBoundingClientRect().height : -1,
            };
          }, state.architectureGroupKey);
          if (page.url() !== urlBefore) fail(tag, 'group chevron click navigated away');
          if (collapsed.expanded || collapsed.aria !== 'false' || collapsed.contentHeight > 2) {
            fail(tag, `group chevron did not collapse block (expanded=${collapsed.expanded}, aria=${collapsed.aria}, height=${collapsed.contentHeight.toFixed(1)})`);
          } else {
            pass();
          }

          await Promise.all([
            page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 }),
            page.click(`.section-group-block[data-group="${state.architectureGroupKey}"] .section-group-title-link`),
          ]);
          await page.evaluate(() => document.fonts.ready);
          const pathname = new URL(page.url()).pathname;
          if (pathname !== locale.architecture) fail(tag, `Architecture group title navigated to ${pathname}`);
          else pass();
        }
      } catch (error) {
        fail(tag, error instanceof Error ? error.message : String(error));
      }
      await page.close();
    }
  }

  return { failures, checks };
}

/* Runs inside the browser under print media after `beforeprint`. */
function collectPrintChecks(): { issues: string[] } {
  const issues: string[] = [];
  const visible = (el: Element | null): boolean => {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const describe = (el: Element): string => {
    const tag = el.tagName.toLowerCase();
    const cls = (el.getAttribute('class') || '').trim().split(/\s+/).slice(0, 3).join('.');
    return `${tag}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''}`;
  };
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1;
  colorCanvas.height = 1;
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const parseColor = (value: unknown): RGBA => {
    const text = String(value);
    const rgb = text.match(/rgba?\(([^)]+)\)/);
    if (rgb) {
      const parts = (rgb[1] ?? '').split(/[,\s/]+/).map(Number);
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    }
    const srgb = text.match(/color\(srgb\s+([^)]+)\)/);
    if (srgb) {
      const parts = (srgb[1] ?? '').replace(/\//g, ' ').split(/\s+/).filter(Boolean).map(Number);
      return [(parts[0] ?? 0) * 255, (parts[1] ?? 0) * 255, (parts[2] ?? 0) * 255, parts[3] ?? 1];
    }
    if (colorCtx && text && text !== 'transparent' && text !== 'none') {
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = '#000000';
      colorCtx.fillStyle = text;
      colorCtx.fillRect(0, 0, 1, 1);
      const data = colorCtx.getImageData(0, 0, 1, 1).data;
      return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, (data[3] ?? 0) / 255];
    }
    return [0, 0, 0, 0];
  };
  const luminance = (color: RGBA): number => {
    const channel = (value: number): number => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
  };
  const blend = (fg: RGBA, bg: RGBA): RGBA => {
    const alpha = fg[3];
    return [fg[0] * alpha + bg[0] * (1 - alpha), fg[1] * alpha + bg[1] * (1 - alpha), fg[2] * alpha + bg[2] * (1 - alpha), 1];
  };
  const contrast = (a: RGBA, b: RGBA): number => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const effectiveBackground = (el: Element): RGBA => {
    const layers: RGBA[] = [];
    let node: Element | null = el;
    while (node) {
      const bg = parseColor(getComputedStyle(node).backgroundColor);
      if (bg[3] > 0) layers.push(bg);
      node = node.parentElement;
    }
    let base: RGBA = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i];
      if (layer) base = blend(layer, base);
    }
    return base;
  };

  const forbidden = [
    '.header', '.sidebar', '.sidebar-overlay', '.toc', '.toc-nav', '.toc-sidebar', '.toc-inline',
    '.toc-inline-nav', '.overlay', '.scroll-top', '.scroll-top-btn', '.header-actions', '.menu-toggle',
    '.theme-toggle', '.lang-toggle', '.search-trigger', '.search-trigger-mobile', '.search-modal',
    '.modal-backdrop', '.donation-modal', '.donation-block', '.lightbox', '.define-modal-backdrop',
    '[role="dialog"]', '.breadcrumbs', '.blog-pagination', '.academic-toggle', '.project-shot-hint',
    '.copy-code-button', '.tab-copy-btn', '.article-actions', '.heading-anchor-link', '.page-nav',
    '.section-navbox', '.section-group-indicator', '.section-toolbar', '.section-filter-bar',
    '.section-expand-all', '.footer', '.footer-links', '.footer-license', '.pagefind-language',
    '.tabs-header',
  ];
  for (const selector of forbidden) {
    if ([...document.querySelectorAll<HTMLElement>(selector)].some(visible)) {
      issues.push(`print chrome visible (${selector})`);
    }
  }

  for (const el of document.querySelectorAll<HTMLElement>('.main-content button, .main-content input, .main-content select, .main-content textarea')) {
    if (visible(el)) issues.push(`interactive control visible in print (${describe(el)})`);
  }

  const main = document.querySelector<HTMLElement>('.main-content');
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
  for (const el of document.querySelectorAll<HTMLElement>('.main-content *')) {
    if (!visible(el) || el.closest<HTMLElement>(skipSelector)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.left < -1.5 || rect.right > contentWidth + 1.5) {
      issues.push(`print element outside page box (${describe(el)} left=${rect.left.toFixed(1)} right=${rect.right.toFixed(1)})`);
      break;
    }
  }

  let clipped = 0;
  for (const el of document.querySelectorAll<HTMLElement>('.main-content *')) {
    if (!visible(el) || el.closest<HTMLElement>(skipSelector)) continue;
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
    for (const el of document.querySelectorAll<HTMLElement>(`.main-content ${selector}`)) {
      if (!visible(el)) {
        issues.push(`print panel hidden (${describe(el)})`);
        break;
      }
    }
  }
  for (const el of document.querySelectorAll<HTMLElement>('.main-content .project-academic')) {
    if (!visible(el)) {
      issues.push(`print academic project hidden (${describe(el)})`);
      break;
    }
  }
  for (const details of document.querySelectorAll<HTMLDetailsElement>('.main-content details')) {
    if (visible(details) && !details.open) {
      issues.push(`print disclosure still closed (${describe(details)})`);
      break;
    }
  }
  for (const el of document.querySelectorAll<HTMLElement>('.main-content .define-inline-content')) {
    if (!visible(el)) {
      issues.push('inline definition hidden in print');
      break;
    }
  }
  if (document.querySelector<HTMLElement>('.main-content .define-mode-modal') && !document.querySelector<HTMLElement>('.main-content .define-print-content')) {
    issues.push('modal definition missing from print');
  }

  let darkBackgrounds = 0;
  for (const el of document.querySelectorAll<HTMLElement>('.main-content *')) {
    if (!visible(el) || el.closest<HTMLElement>(skipSelector) || el.closest<HTMLElement>('.mermaid')) continue;
    const style = getComputedStyle(el);
    const bg = parseColor(style.backgroundColor);
    const rect = el.getBoundingClientRect();
    if (bg[3] > 0.5 && luminance(bg) < 0.25 && rect.width * rect.height > 150) {
      if (darkBackgrounds < 2) issues.push(`dark print background (${describe(el)})`);
      darkBackgrounds += 1;
      continue;
    }
    const hasOwnText = [...el.childNodes].some((node) => node.nodeType === 3 && Boolean(node.textContent?.trim()));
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

  for (const img of document.querySelectorAll<HTMLImageElement>('.main-content img')) {
    if (!visible(img)) continue;
    if (img.classList.contains('img-dark-only')) issues.push(`dark-only image visible in print (${describe(img)})`);
    if (!img.complete || img.naturalWidth === 0) issues.push(`broken image visible in print (${img.getAttribute('src') || describe(img)})`);
  }
  for (const img of document.querySelectorAll<HTMLImageElement>('.main-content img.img-light-only')) {
    if (!visible(img)) issues.push(`light-only image hidden in print (${describe(img)})`);
  }
  for (const el of document.querySelectorAll<HTMLElement>('.main-content .mermaid-svg-dark')) {
    if (visible(el)) issues.push('dark SSR mermaid visible in print');
  }
  for (const el of document.querySelectorAll<HTMLElement>('.main-content .mermaid-svg-light')) {
    if (!visible(el)) issues.push('light SSR mermaid hidden in print');
  }
  for (const el of document.querySelectorAll<HTMLElement>('.main-content .mermaid')) {
    if (!visible(el)) continue;
    const rendered = el.getAttribute('data-rendered') === 'true';
    const fallback = el.nextElementSibling && el.nextElementSibling.classList.contains('mermaid-print-source') ? el.nextElementSibling : null;
    if (rendered && fallback && visible(fallback)) issues.push('rendered Mermaid shows source fallback in print');
    if (!rendered && (!fallback || !visible(fallback))) issues.push('unrendered Mermaid has no visible print fallback');
    if (rendered && !el.querySelector<HTMLElement>('svg')) issues.push('rendered Mermaid has no SVG');
    if (rendered && document.documentElement.getAttribute('data-theme') === 'dark') {
      const svg = el.querySelector<HTMLElement>(':scope > .mermaid-diagram-svg');
      if (svg && getComputedStyle(svg).filter.includes('invert')) {
        const label = [...svg.querySelectorAll<HTMLElement>('.edgeLabel p, .edgeLabel span, .messageText, .noteText')]
          .find((node) => Boolean(node.textContent?.trim()));
        if (label && luminance(parseColor(getComputedStyle(label).color)) < 0.5) {
          issues.push('dark Mermaid labels would disappear after print inversion');
        }
      }
    }
  }

  return { issues: [...new Set(issues)] };
}

async function auditPrint(browser: Browser, baseURL: string) {
  const failures: string[] = [];
  let checks = 0;
  const pass = (_name?: string): void => { checks += 1; };
  const fail = (name: string, message: string): void => { failures.push(`[print] ${name}: ${message}`); checks += 1; };

  const routes: string[] = [];
  const walk = (dir: string, rel = ''): void => {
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
          window.__printPendingImages = [...document.querySelectorAll<HTMLImageElement>('.main-content img')]
            .filter((img) => !img.complete || img.naturalWidth === 0);
        });
        await page.emulateMediaType('print');
        await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
        const unpreparedImages = await page.evaluate(() => (window.__printPendingImages || [])
          .filter((img) => img.isConnected && (!img.complete || img.naturalWidth === 0) &&
            !(img.getAttribute('src') || '').startsWith('data:'))
          .map((img) => img.getAttribute('src') || img.className || 'img'));
        if (unpreparedImages.length) {
          fail(`${theme} ${route}`, `lazy image not inlined before print (${(unpreparedImages[0] ?? '').slice(0, 80)})`);
        }
        await new Promise<void>((resolve) => setTimeout(resolve, 250));
        const result = await page.evaluate(collectPrintChecks);
        if (result.issues.length) {
          for (const issue of result.issues) fail(`${theme} ${route}`, issue);
        } else {
          pass();
        }
        await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
        await page.emulateMediaType(undefined);
      } catch (error) {
        fail(`${theme} ${route}`, error instanceof Error ? error.message : String(error));
      }
    }
    await page.close();
  }
  return { failures, checks, routes: routes.length };
}

async function auditProgressiveEnhancement(browser: Browser, baseURL: string) {
  const failures: string[] = [];
  let checks = 0;
  const pass = (_name?: string): void => { checks += 1; };
  const fail = (name: string, message: string): void => { failures.push(`[no-js/a11y] ${name}: ${message}`); checks += 1; };
  const settle = (ms = 200): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  // 1. Simulate no-js by removing html.js-enabled after load and verify that
  // progressive-enhancement CSS reveals all critical content again.
  const page = await openPage(browser, { width: 1440, height: 900 }, 'dark');
  try {
    await load(page, baseURL, '/docs/');
    const docsState = await page.evaluate(() => {
      document.documentElement.classList.remove('js-enabled');
      const lists = [...document.querySelectorAll<HTMLElement>('#sidebar .sidebar-list--nested')];
      const links = [...document.querySelectorAll<HTMLElement>('#sidebar .sidebar-list--nested a')];
      return {
        lists: lists.length,
        hiddenLists: lists.filter((list) => getComputedStyle(list).display === 'none').length,
        links: links.length,
        hiddenLinks: links.filter((link) => {
          const rect = link.getBoundingClientRect();
          return rect.width === 0 || rect.height === 0;
        }).length,
      };
    });
    if (!docsState.lists || !docsState.links) fail('docs no-js', `nested docs branches missing (${docsState.lists} lists, ${docsState.links} links)`);
    else if (docsState.hiddenLists || docsState.hiddenLinks) {
      fail('docs no-js', `nested docs branches hidden without js-enabled (${docsState.hiddenLists} lists, ${docsState.hiddenLinks} links)`);
    } else pass('docs no-js');

    await load(page, baseURL, '/docs/getting-started/install/');
    const tabsState = await page.evaluate(() => {
      document.documentElement.classList.remove('js-enabled');
      const panels = [...document.querySelectorAll<HTMLElement>('.tab-panel')];
      return {
        total: panels.length,
        hidden: panels.filter((panel) => getComputedStyle(panel).display === 'none' || panel.getBoundingClientRect().height === 0).length,
      };
    });
    if (!tabsState.total) fail('tabs no-js', 'tab panels missing');
    else if (tabsState.hidden) fail('tabs no-js', `${tabsState.hidden}/${tabsState.total} tab panels hidden without js-enabled`);
    else pass('tabs no-js');

    await load(page, baseURL, '/about/');
    const aboutState = await page.evaluate(() => {
      document.documentElement.classList.remove('js-enabled');
      const items = [...document.querySelectorAll<HTMLElement>('.project-academic')];
      return {
        total: items.length,
        hidden: items.filter((item) => getComputedStyle(item).display === 'none' || item.getBoundingClientRect().height === 0).length,
      };
    });
    if (!aboutState.total) fail('about no-js', 'academic project fixture missing');
    else if (aboutState.hidden) fail('about no-js', `${aboutState.hidden}/${aboutState.total} academic projects hidden without js-enabled`);
    else pass('about no-js');

    await load(page, baseURL, '/docs/architecture/resolver/');
    const defineState = await page.evaluate(() => {
      document.documentElement.classList.remove('js-enabled');
      const items = [...document.querySelectorAll<HTMLElement>('.define-inline-content')];
      const deadDonate = document.querySelectorAll<HTMLElement>('button[data-donation-open]').length;
      return {
        total: items.length,
        hidden: items.filter((item) => getComputedStyle(item).display === 'none' || item.getAttribute('aria-hidden') === 'true').length,
        deadDonate,
      };
    });
    if (!defineState.total) fail('define no-js', 'inline define fixture missing');
    else if (defineState.hidden) fail('define no-js', `${defineState.hidden}/${defineState.total} inline definitions hidden without js-enabled`);
    else pass('define no-js');
    if (defineState.deadDonate) fail('donation no-js', `${defineState.deadDonate} JS-only donation button(s) without an href fallback`);
    else pass('donation fallback');
  } catch (error) {
    fail('class removal', error instanceof Error ? error.message : String(error));
  } finally {
    await page.close();
  }

  // 2. True no-JS mobile render: the sidebar must be in-flow, visible and
  // never inert, and critical content must still be present.
  const noJsPage = await browser.newPage();
  try {
    await noJsPage.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await noJsPage.setJavaScriptEnabled(false);
    await noJsPage.goto(baseURL + '/docs/', { waitUntil: 'load', timeout: 20000 });
    await settle(300);
    const mobileState = await noJsPage.evaluate(() => {
      const sidebar = document.querySelector<HTMLElement>('#sidebar');
      if (!sidebar) return { error: 'sidebar missing' };
      const style = getComputedStyle(sidebar);
      const rect = sidebar.getBoundingClientRect();
      const nested = [...sidebar.querySelectorAll<HTMLElement>('.sidebar-list--nested')];
      return {
        jsEnabled: document.documentElement.classList.contains('js-enabled'),
        position: style.position,
        transform: style.transform,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        inertAttr: sidebar.hasAttribute('inert'),
        inertProp: sidebar.inert === true,
        hiddenNested: nested.filter((list) => getComputedStyle(list).display === 'none').length,
        innerWidth: window.innerWidth,
      };
    });
    if ('error' in mobileState) {
      fail('mobile no-js', mobileState.error || 'sidebar missing');
    } else {
      const issues: string[] = [];
      if (mobileState.jsEnabled) issues.push('js-enabled class present without JS');
      if (mobileState.position === 'fixed') issues.push('off-canvas sidebar stays fixed without JS');
      if (mobileState.transform !== 'none' && !/matrix\(1,\s*0,\s*0,\s*1,\s*0,\s*0\)/.test(mobileState.transform)) {
        issues.push(`sidebar is translated off-screen (${mobileState.transform})`);
      }
      if (mobileState.left < -0.5 || mobileState.right > mobileState.innerWidth + 0.5 || mobileState.width < 200) {
        issues.push(`sidebar outside in-flow viewport (${mobileState.left.toFixed(1)}..${mobileState.right.toFixed(1)} of ${mobileState.innerWidth})`);
      }
      if (mobileState.inertAttr || mobileState.inertProp) issues.push('sidebar is inert without JS');
      if (mobileState.hiddenNested) issues.push(`${mobileState.hiddenNested} nested docs lists hidden without JS`);
      if (issues.length) fail('mobile no-js', issues.join('; '));
      else pass('mobile no-js');
    }
  } catch (error) {
    fail('mobile no-js', error instanceof Error ? error.message : String(error));
  } finally {
    await noJsPage.close();
  }

  // 3. Keyboard access to the lightbox on Mermaid diagrams and article images.
  const kbPage = await openPage(browser, { width: 1440, height: 900 }, 'dark');
  try {
    await load(kbPage, baseURL, '/docs/architecture/resolver/');
    const mermaidState = await kbPage.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.mermaid.js-mermaid-lightbox');
      if (!el) return { error: 'mermaid fixture missing' };
      el.focus();
      return {
        role: el.getAttribute('role'),
        tabindex: el.getAttribute('tabindex'),
        popup: el.getAttribute('aria-haspopup'),
        label: el.getAttribute('aria-label') || el.getAttribute('aria-description') || '',
        focused: document.activeElement === el,
      };
    });
    if ('error' in mermaidState) {
      fail('mermaid keyboard', mermaidState.error || 'mermaid fixture missing');
    } else if (mermaidState.role !== 'button' || mermaidState.tabindex !== '0' || mermaidState.popup !== 'dialog' || !mermaidState.label || !mermaidState.focused) {
      fail('mermaid keyboard', `diagram trigger attributes incomplete (${JSON.stringify(mermaidState)})`);
    } else {
      await kbPage.keyboard.press('Enter');
      await kbPage.waitForSelector('.lightbox.active', { visible: true, timeout: 3000 });
      const opened = await kbPage.evaluate(() => ({
        hasSvg: !!document.querySelector('#lightbox-media svg'),
        inert: document.querySelector('.docs-wrapper')?.hasAttribute('inert') === true,
      }));
      if (!opened.hasSvg) fail('mermaid keyboard', 'Enter did not open the diagram in the lightbox');
      else if (!opened.inert) fail('mermaid keyboard', 'background .docs-wrapper is not inert while lightbox is open');
      else pass('mermaid keyboard');
      await kbPage.keyboard.press('Escape');
      await kbPage.waitForFunction(() => !document.querySelector<HTMLElement>('.lightbox.active'), { timeout: 2000 });
      const released = await kbPage.evaluate(() => document.querySelector('.docs-wrapper')?.hasAttribute('inert') === false);
      if (!released) fail('mermaid keyboard', 'background .docs-wrapper stayed inert after closing lightbox');
      else pass('lightbox background release');
    }

    // The example resolver keeps its only image inside the define modal, so
    // attach a temporary article image to verify the dynamic trigger path too.
    await kbPage.evaluate(() => {
      const article = document.querySelector<HTMLElement>('.article');
      if (!article) return;
      const figure = document.createElement('figure');
      const img = document.createElement('img');
      img.src = '/images/packages-preview.webp';
      img.alt = 'Keyboard lightbox fixture';
      figure.appendChild(img);
      article.appendChild(figure);
    });
    await settle(80);
    const imageState = await kbPage.evaluate(() => {
      const img = [...document.querySelectorAll<HTMLImageElement>('.article img')]
        .find((candidate) => !candidate.closest('a, .js-lightbox-trigger, .lightbox'));
      if (!img) return { error: 'article image fixture missing' };
      img.focus();
      return {
        role: img.getAttribute('role'),
        tabindex: img.getAttribute('tabindex'),
        popup: img.getAttribute('aria-haspopup'),
        label: img.getAttribute('aria-label') || '',
        focused: document.activeElement === img,
      };
    });
    if ('error' in imageState) {
      fail('image keyboard', imageState.error || 'article image fixture missing');
    } else if (imageState.role !== 'button' || imageState.tabindex !== '0' || imageState.popup !== 'dialog' || !imageState.label || !imageState.focused) {
      fail('image keyboard', `article image trigger attributes incomplete (${JSON.stringify(imageState)})`);
    } else {
      await kbPage.keyboard.press('Space');
      await kbPage.waitForSelector('.lightbox.active', { visible: true, timeout: 3000 });
      const hasImage = await kbPage.evaluate(() => !!document.querySelector('#lightbox-media .lightbox-image'));
      if (!hasImage) fail('image keyboard', 'Space did not open the article image in the lightbox');
      else pass('image keyboard');
      await kbPage.keyboard.press('Escape');
      await kbPage.waitForFunction(() => !document.querySelector<HTMLElement>('.lightbox.active'), { timeout: 2000 });
    }
    await kbPage.evaluate(() => {
      const img = [...document.querySelectorAll<HTMLImageElement>('.article img')]
        .find((candidate) => candidate.alt === 'Keyboard lightbox fixture');
      img?.closest('figure')?.remove();
    });
  } catch (error) {
    fail('keyboard lightbox', error instanceof Error ? error.message : String(error));
  } finally {
    await kbPage.close();
  }

  return { failures, checks };
}

function auditBrokenLinks(root: string) {
  const failures: string[] = [];
  const htmlFiles: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) htmlFiles.push(full);
    }
  };
  walk(root);

  const checked = new Set<string>();
  const decodeHtml = (value: string): string => value
    .replace(/&amp;/g, '&')
    .replace(/&#38;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"');
  const exists = (target: string): boolean => {
    if (!fs.existsSync(target)) return false;
    const stat = fs.statSync(target);
    if (stat.isDirectory()) return fs.existsSync(path.join(target, 'index.html'));
    return true;
  };
  const isLocal = (href: string): boolean =>
    Boolean(href) &&
    !href.startsWith('#') &&
    !href.startsWith('//') &&
    !/^(https?:|mailto:|tel:|javascript:|data:)/i.test(href) &&
    !href.includes('{{');

  for (const file of htmlFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const html = fs.readFileSync(file, 'utf8');
    const attrRe = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
    let match: RegExpExecArray | null;
    while ((match = attrRe.exec(html))) {
      const raw = decodeHtml(match[1] ?? match[2] ?? match[3] ?? '').trim();
      if (!isLocal(raw)) continue;
      const key = `${rel} -> ${raw}`;
      if (checked.has(key)) continue;
      checked.add(key);
      let pathname: string;
      try {
        pathname = decodeURIComponent(new URL(raw, `http://local/${rel}`).pathname);
      } catch {
        failures.push(`[links] ${rel}: malformed href "${raw}"`);
        continue;
      }
      const candidates: string[] = [];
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

function readMermaidThemeColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value;
}

function auditSharedConfig(root: string) {
  const failures: string[] = [];
  let checks = 0;
  const pass = (_name?: string): void => { checks += 1; };
  const fail = (name: string, message: string): void => { failures.push(`[config] ${name}: ${message}`); checks += 1; };

  try {
    const configPath = path.join(repoRoot, 'assets/js/config/mermaid.json');
    const rawConfig: unknown = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (typeof rawConfig !== 'object' || rawConfig === null || !('themes' in rawConfig)) {
      throw new Error('Mermaid config has no themes map');
    }
    const themes = rawConfig.themes;
    if (typeof themes !== 'object' || themes === null || !('dark' in themes) || !('light' in themes)) {
      throw new Error('Mermaid config is missing dark/light themes');
    }
    const readTheme = (theme: unknown, key: string): string | undefined => {
      if (typeof theme !== 'object' || theme === null || !(key in theme)) return undefined;
      return readMermaidThemeColor(theme[key as keyof typeof theme]);
    };
    const sampleColors = [
      readTheme(themes.dark, 'nodeBorder'),
      readTheme(themes.dark, 'lineColor'),
      readTheme(themes.light, 'nodeBorder'),
      readTheme(themes.light, 'lineColor'),
    ].filter((value): value is string => typeof value === 'string').map((value) => value.toLowerCase());
    if (sampleColors.length < 4) fail('mermaid config', 'shared Mermaid theme colors missing');
    else pass();

    const resolverFiles = [
      'docs/architecture/resolver/index.html',
      'ru/docs/architecture/resolver/index.html',
    ].map((rel) => path.join(root, rel)).filter((file) => fs.existsSync(file));
    if (!resolverFiles.length) {
      fail('mermaid SSR', 'resolver SSR pages missing');
    } else {
      const html = resolverFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
      const missingSsr = sampleColors.filter((color) => !html.toLowerCase().includes(color));
      if (missingSsr.length) fail('mermaid SSR', `rendered SVG missing shared colors ${missingSsr.join(', ')}`);
      else pass();

      let modalDiagrams = 0;
      let renderedModalDiagrams = 0;
      for (const match of html.matchAll(/<template[^>]*class=["']?define-modal-template[^>]*data-content=["']([^"']+)["'][^>]*>/g)) {
        const encoded = match[1];
        if (!encoded) continue;
        const decoded = Buffer.from(encoded, 'base64').toString('utf8');
        if (!decoded.includes('class="mermaid') || !decoded.includes('data-diagram=')) continue;
        modalDiagrams += 1;
        if (decoded.includes('data-rendered="true"') && decoded.includes('mermaid-svg-light') && decoded.includes('mermaid-svg-dark')) {
          renderedModalDiagrams += 1;
        }
      }
      if (modalDiagrams === 0) {
        fail('mermaid SSR modal', 'no Mermaid diagram inside define modal fixture');
      } else if (renderedModalDiagrams !== modalDiagrams) {
        fail('mermaid SSR modal', `rendered ${renderedModalDiagrams}/${modalDiagrams} modal diagrams`);
      } else {
        pass();
      }
    }

    const jsDir = path.join(root, 'js');
    const bundles = fs.existsSync(jsDir)
      ? fs.readdirSync(jsDir).filter((name) => name.endsWith('.js') && /bundle/.test(name))
        .map((name) => fs.readFileSync(path.join(jsDir, name), 'utf8')).join('\n').toLowerCase()
      : '';
    if (!bundles) {
      fail('mermaid client', 'built client bundles missing');
    } else {
      const missingClient = sampleColors.filter((color) => !bundles.includes(color));
      if (missingClient.length) fail('mermaid client', `client bundle missing shared colors ${missingClient.join(', ')}`);
      else pass();
    }
  } catch (error) {
    fail('shared config', error instanceof Error ? error.message : String(error));
  }
  return { failures, checks };
}

const { server, baseURL } = await startServer(siteRoot);
let browser: Browser | undefined;
try {
  browser = await puppeteer.launch({
    executablePath: findChromium(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--font-render-hinting=none',
      '--disable-features=OverlayScrollbar',
    ],
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });

  console.log(`Biforma UI audit — ${siteRoot}`);
  const iconIds = readIconIds(siteRoot);
  const iconRefs = auditIconReferences(siteRoot, iconIds);
  const allFailures: string[] = [...iconRefs.failures];

  if (auditFull) {
    const matrix = await auditMatrix(browser, baseURL, iconIds);
    const header = await auditHeaderWidths(browser, baseURL);
    const initialShell = await auditInitialShellStability(browser, baseURL);
    const longContent = await auditLongContent(browser, baseURL);
    const interactions = await auditInteractions(browser, baseURL, iconIds);
    const enhancement = await auditProgressiveEnhancement(browser, baseURL);
    const anchors = await auditAnchors(browser, baseURL);
    const docsRoots = await auditDocsSections(browser, baseURL);
    const print = await auditPrint(browser, baseURL);
    const links = auditBrokenLinks(siteRoot);
    const configAudit = auditSharedConfig(siteRoot);
    allFailures.push(
      ...matrix.failures,
      ...header.failures,
      ...initialShell.failures,
      ...longContent.failures,
      ...interactions.failures,
      ...enhancement.failures,
      ...anchors.failures,
      ...docsRoots.failures,
      ...print.failures,
      ...links.failures,
      ...configAudit.failures,
    );
    if (allFailures.length) {
      console.log(`\nFailures (${allFailures.length}):`);
      for (const failure of allFailures) console.log(`  ✗ ${failure}`);
    }
    console.log(`\nPages checked: ${matrix.pagesChecked} (${ROUTES.length} routes × ${VIEWPORTS.length} viewports × dark/light)`);
    console.log(`Max header search offset: ${matrix.metrics.maxSearchOffset.toFixed(1)}px`);
    console.log(`Max horizontal overflow: ${matrix.metrics.maxOverflow.toFixed(1)}px`);
    console.log(`Card titles underlined: ${matrix.metrics.cardTitlesUnderlined}`);
    console.log(`Footer link overlaps: ${matrix.metrics.footerLinksOverlap}`);
    console.log(`Header widths checked: ${header.maxOffset.toFixed(1)}px max offset, ${header.maxOverflow.toFixed(1)}px max overflow (768–1920px, EN/RU)`);
    console.log(`Initial shell checks: ${initialShell.checks - initialShell.failures.length}/${initialShell.checks} passed`);
    console.log(`Long-content checks: ${longContent.checks - longContent.failures.length}/${longContent.checks} passed`);
    console.log(`Interactive checks: ${interactions.checks - interactions.failures.length}/${interactions.checks} passed`);
    console.log(`No-JS / a11y checks: ${enhancement.checks - enhancement.failures.length}/${enhancement.checks} passed`);
    console.log(`Anchor scroll checks: ${anchors.checks - anchors.failures.length}/${anchors.checks} passed`);
    console.log(`Docs-root checks: ${docsRoots.checks - docsRoots.failures.length}/${docsRoots.checks} passed`);
    console.log(`Print checks: ${print.checks - print.failures.length}/${print.checks} passed (${print.routes} routes × dark/light)`);
    console.log(`Internal links checked: ${links.linksChecked}, broken: ${links.failures.length}`);
    console.log(`Shared config checks: ${configAudit.checks - configAudit.failures.length}/${configAudit.checks} passed`);
  } else {
    // Minimal sites (starter) have no example-only fixtures such as resolver,
    // guides, donations or license data. Audit every built page for layout,
    // spacing, icon visibility and grid integrity instead.
    const layout = await auditLayoutMatrix(browser, baseURL, iconIds);
    const links = auditBrokenLinks(siteRoot);
    allFailures.push(...layout.failures, ...links.failures);
    if (allFailures.length) {
      console.log(`\nFailures (${allFailures.length}):`);
      for (const failure of allFailures) console.log(`  ✗ ${failure}`);
    }
    console.log(`\nPages checked: ${layout.pagesChecked} (${ROUTES.length} routes × ${VIEWPORTS.length} viewports × dark/light)`);
    console.log(`Internal links checked: ${links.linksChecked}, broken: ${links.failures.length}`);
  }
  console.log(`Icon sprite references: ${iconRefs.usesChecked} checked, ${iconRefs.failures.length} broken`);

  // When the example site is audited and the starter has been built too,
  // include the starter in the layout/visibility pass so both shipped sites
  // are covered by default.
  const starterRoot = path.resolve(repoRoot, 'starter/public');
  if (auditFull && siteRoot !== starterRoot && fs.existsSync(path.join(starterRoot, 'index.html'))) {
    const starter = await startServer(starterRoot);
    try {
      const starterIconIds = readIconIds(starterRoot);
      const starterIconRefs = auditIconReferences(starterRoot, starterIconIds);
      const starterRoutes = discoverRoutes(starterRoot);
      const starterLayout = await auditLayoutMatrix(browser, starter.baseURL, starterIconIds, starterRoutes);
      const starterLinks = auditBrokenLinks(starterRoot);
      const starterFailures = [...starterIconRefs.failures, ...starterLayout.failures, ...starterLinks.failures];
      console.log(`Starter layout audit: ${starterLayout.pagesChecked} pages checked, ${starterFailures.length} failures`);
      for (const failure of starterFailures) console.log(`  ✗ [starter] ${failure}`);
      allFailures.push(...starterFailures.map((failure) => `[starter] ${failure}`));
    } finally {
      starter.server.close();
    }
  }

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
