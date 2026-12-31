import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

interface FixtureFile {
    path: string;
    content: string;
}

interface BuildOptions {
    minify?: boolean;
}

function isEnoent(error: Error | undefined): boolean {
    return error !== undefined && 'code' in error && error.code === 'ENOENT';
}

function withBuiltSite<T>(
    prefix: string,
    files: FixtureFile[],
    callback: (outDir: string) => T,
    options: BuildOptions = {},
): T | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), `biforma-${prefix}-`));
    const outDir = path.join(siteDir, 'public');
    try {
        for (const file of files) {
            const target = path.join(siteDir, file.path);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, file.content);
        }
        const args = [
            '--source', siteDir,
            '--themesDir', themesDir,
            '--destination', outDir,
            '--gc',
            '--ignoreCache',
            '--panicOnWarning',
        ];
        if (options.minify) args.push('--minify');
        const result = spawnSync(
            process.env.HUGO_BIN || 'hugo',
            args,
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        if (isEnoent(result.error)) return null;
        assert.equal(result.status, 0, result.stderr || result.stdout);
        return callback(outDir);
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
}

function siteConfig(params: string, extra = ''): string {
    return `baseURL = "https://test.example/"
title = "Fixture"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
${params}

[markup.goldmark.renderer]
  unsafe = true
${extra}
`;
}

function read(file: string): string {
    return fs.readFileSync(file, 'utf8');
}

test('blog-primary-root-url uses the home page when the whole site is in blog mode', (t) => {
    const html = withBuiltSite('blog-root', [
        { path: 'hugo.toml', content: siteConfig('themeMode = "blog"\n  showAbout = false') },
        { path: 'content/_index.md', content: '---\ntitle: "Home"\n---\n' },
        { path: 'content/internals/_index.md', content: '---\ntitle: "Internals"\nweight: 10\n---\n' },
        { path: 'content/internals/i-one.md', content: '---\ntitle: "Internals One"\ndate: 2026-01-01\n---\nBody.\n' },
        { path: 'content/backend/_index.md', content: '---\ntitle: "Backend"\nweight: 20\n---\n' },
        { path: 'content/backend/b-one.md', content: '---\ntitle: "Backend One"\ndate: 2026-01-02\n---\nBody.\n' },
    ], (outDir) => read(path.join(outDir, 'index.html')));
    if (html === null) {
        t.skip('hugo binary not available');
        return;
    }
    const doc = new JSDOM(html).window.document;
    const categories = [...doc.querySelectorAll<HTMLAnchorElement>('.card-category')].map((link) => link.getAttribute('href'));
    assert.ok(categories.includes('/internals/'), 'posts in the first category keep their category badge');
    assert.ok(categories.includes('/backend/'), 'posts in the second category keep their category badge');
    const allPosts = [...doc.querySelectorAll<HTMLAnchorElement>('#sidebar a')]
        .find((link) => link.textContent?.includes('All posts'));
    assert.equal(allPosts?.getAttribute('href'), '/', 'All posts points at the blog home root');
});

test('blog category sections can opt into the bento stream without changing series courses', (t) => {
    const files: FixtureFile[] = [
        { path: 'hugo.toml', content: siteConfig('themeMode = "blog"\n  showAbout = false') },
        { path: 'content/_index.md', content: '---\ntitle: "Home"\n---\n' },
        { path: 'content/internals/_index.md', content: '---\ntitle: "Internals"\nweight: 10\nsectionStyle: "bento"\n---\n' },
        { path: 'content/internals/i-one.md', content: '---\ntitle: "Internals One"\ndate: 2026-01-01\n---\nBody.\n' },
        { path: 'content/guides/_index.md', content: '---\ntitle: "Guides"\nweight: 20\nlayout: "blog-section"\n---\n' },
        { path: 'content/guides/g-one.md', content: '---\ntitle: "Guide One"\ndate: 2026-01-02\n---\nBody.\n' },
        { path: 'content/assembly/_index.md', content: '---\ntitle: "Assembly"\nweight: 30\nseries: true\n---\n' },
        { path: 'content/assembly/a-one.md', content: '---\ntitle: "Assembly One"\nweight: 10\ndate: 2026-01-03\n---\nBody.\n' },
    ];
    const result = withBuiltSite('bento', files, (outDir) => ({
        internals: read(path.join(outDir, 'internals', 'index.html')),
        guides: read(path.join(outDir, 'guides', 'index.html')),
        assembly: read(path.join(outDir, 'assembly', 'index.html')),
    }));
    if (result === null) {
        t.skip('hugo binary not available');
        return;
    }
    assert.match(result.internals, /blog-bento-feed/, 'sectionStyle: bento uses the bento flow');
    assert.match(result.guides, /blog-bento-feed/, 'layout: blog-section uses the bento flow');
    assert.doesNotMatch(result.assembly, /blog-bento-feed/, 'series: true courses keep section.html');
    assert.match(result.assembly, /section-groups/);
});

test('page-nav follows string mini-series across categories and keeps course series isolated', (t) => {
    const files: FixtureFile[] = [
        { path: 'hugo.toml', content: siteConfig('themeMode = "blog"\n  showAbout = false') },
        { path: 'content/_index.md', content: '---\ntitle: "Home"\n---\n' },
        { path: 'content/internals/_index.md', content: '---\ntitle: "Internals"\nweight: 10\n---\n' },
        { path: 'content/internals/i-one.md', content: '---\ntitle: "Internals One"\ndate: 2026-01-01\nseries: "mini"\n---\nOne.\n' },
        { path: 'content/internals/hidden.md', content: '---\ntitle: "Hidden Mini"\ndate: 2025-12-31\nseries: "mini"\nsearchHidden: true\n---\nHidden.\n' },
        { path: 'content/backend/_index.md', content: '---\ntitle: "Backend"\nweight: 20\n---\n' },
        { path: 'content/backend/b-one.md', content: '---\ntitle: "Backend One"\ndate: 2026-01-02\nseries: "mini"\n---\nTwo.\n' },
        { path: 'content/assembly/_index.md', content: '---\ntitle: "Assembly"\nweight: 30\nseries: true\n---\n' },
        { path: 'content/assembly/a-one.md', content: '---\ntitle: "Assembly One"\nweight: 10\ndate: 2026-02-01\n---\nA1.\n' },
        { path: 'content/assembly/a-two.md', content: '---\ntitle: "Assembly Two"\nweight: 20\ndate: 2026-02-02\n---\nA2.\n' },
    ];
    const pages = withBuiltSite('page-nav', files, (outDir) => ({
        first: read(path.join(outDir, 'internals', 'i-one', 'index.html')),
        second: read(path.join(outDir, 'backend', 'b-one', 'index.html')),
        course: read(path.join(outDir, 'assembly', 'a-one', 'index.html')),
    }));
    if (pages === null) {
        t.skip('hugo binary not available');
        return;
    }

    const firstDoc = new JSDOM(pages.first).window.document;
    const firstNext = firstDoc.querySelector<HTMLAnchorElement>('.page-nav .page-nav-card.next');
    assert.equal(firstNext?.getAttribute('href'), '/backend/b-one/');
    assert.equal(firstDoc.querySelector('.page-nav .page-nav-card.prev'), null);
    assert.equal(firstDoc.querySelector('.page-nav a[href*="/assembly/"]'), null);
    assert.equal(firstDoc.querySelector('.page-nav a[href*="/hidden/"]'), null);

    const secondDoc = new JSDOM(pages.second).window.document;
    const secondPrev = secondDoc.querySelector<HTMLAnchorElement>('.page-nav .page-nav-card.prev');
    assert.equal(secondPrev?.getAttribute('href'), '/internals/i-one/');
    assert.equal(secondDoc.querySelector('.page-nav .page-nav-card.next'), null);
    assert.equal(secondDoc.querySelector('.page-nav a[href*="/assembly/"]'), null);

    const courseDoc = new JSDOM(pages.course).window.document;
    const courseNext = courseDoc.querySelector<HTMLAnchorElement>('.page-nav .page-nav-card.next');
    assert.equal(courseNext?.getAttribute('href'), '/assembly/a-two/');
});

test('alternate-links provides cross-domain hreflang metadata, noTranslation and sitemap links', (t) => {
    const files: FixtureFile[] = [
        {
            path: 'hugo.toml',
            content: `baseURL = "https://example.com/"
title = "Alt Fixture"
theme = "${themeName}"
defaultContentLanguage = "en"
disableKinds = ["taxonomy", "term", "robotsTXT"]

[params]
  themeMode = "docs"
  author = "Author"
  [params.alternateLanguage]
    lang = "ru"
    locale = "ru-RU"
    label = "Русский"
    baseURL = "https://example.ru/"
  [params.defaultLanguage]
    lang = "ru"
    locale = "ru-RU"
    label = "Русский"
    baseURL = "https://example.ru/"

[markup.goldmark.renderer]
  unsafe = true
`,
        },
        { path: 'content/_index.md', content: '---\ntitle: "Home"\n---\n' },
        { path: 'content/docs/_index.md', content: '---\ntitle: "Docs"\n---\n' },
        { path: 'content/docs/guide.md', content: '---\ntitle: "Guide"\n---\nGuide.\n' },
        { path: 'content/docs/custom.md', content: '---\ntitle: "Custom"\nalternatePath: "/ru/custom-path/"\n---\nCustom.\n' },
        { path: 'content/docs/no-trans.md', content: '---\ntitle: "No translation"\nnoTranslation: true\n---\nNone.\n' },
    ];
    const result = withBuiltSite('alt', files, (outDir) => ({
        home: read(path.join(outDir, 'index.html')),
        guide: read(path.join(outDir, 'docs', 'guide', 'index.html')),
        custom: read(path.join(outDir, 'docs', 'custom', 'index.html')),
        noTrans: read(path.join(outDir, 'docs', 'no-trans', 'index.html')),
        notFound: read(path.join(outDir, '404.html')),
        sitemap: read(path.join(outDir, 'sitemap.xml')),
    }));
    if (result === null) {
        t.skip('hugo binary not available');
        return;
    }

    assert.match(result.guide, /<link rel="alternate" hreflang="en" href="https:\/\/example\.com\/docs\/guide\/">/);
    assert.match(result.guide, /<link rel="alternate" hreflang="ru-RU" href="https:\/\/example\.ru\/docs\/guide\/">/);
    assert.match(result.guide, /<link rel="alternate" hreflang="x-default" href="https:\/\/example\.ru\/docs\/guide\/">/);
    assert.match(result.guide, /<meta property="og:locale:alternate" content="ru_RU">/);
    assert.match(result.guide, /"inLanguage": "en"/);
    const toggle = new JSDOM(result.guide).window.document.querySelector<HTMLAnchorElement>('.header-link.lang-toggle');
    assert.ok(toggle, 'cross-domain language toggle is rendered');
    assert.equal(toggle.getAttribute('href'), 'https://example.ru/docs/guide/');
    assert.equal(toggle.getAttribute('hreflang'), 'ru');
    assert.equal(toggle.getAttribute('lang'), 'ru');
    assert.match(toggle.getAttribute('aria-label') || '', /Русский/);
    assert.ok(toggle.querySelector('use[href$="#icon-globe"]'));

    assert.match(result.custom, /hreflang="ru-RU" href="https:\/\/example\.ru\/ru\/custom-path\/"/);
    assert.match(result.custom, /hreflang="x-default" href="https:\/\/example\.ru\/ru\/custom-path\/"/);

    assert.doesNotMatch(result.noTrans, /<link rel="alternate" hreflang=/);
    assert.doesNotMatch(result.notFound, /<link rel="alternate" hreflang=/);
    assert.match(result.noTrans, /hreflang="ru" lang="ru"/);
    const noTransToggle = new JSDOM(result.noTrans).window.document.querySelector<HTMLAnchorElement>('.header-link.lang-toggle');
    assert.equal(noTransToggle?.getAttribute('href'), 'https://example.ru/');

    assert.match(result.sitemap, /<loc>https:\/\/example\.com\/docs\/guide\/<\/loc>[\s\S]*?hreflang="ru-RU"[^>]*href="https:\/\/example\.ru\/docs\/guide\/"/);
    assert.match(result.sitemap, /<loc>https:\/\/example\.com\/docs\/no-trans\/<\/loc>\s*<\/url>/);
    assert.doesNotMatch(result.sitemap, /<loc>https:\/\/example\.com\/docs\/no-trans\/<\/loc>[\s\S]{0,400}?xhtml:link/);

    assert.match(result.home, /"sameAs": \[\s*"https:\/\/example\.ru\/"/);
});

test('align shortcode supports aliases, renders fragments and keeps code blocks left-aligned', (t) => {
    const page = `---
title: "Align"
date: 2026-01-01
---

{{< align "full" >}}
First aligned paragraph.
{{< /align >}}

{{< align align="JUSTIFIED" >}}
Second aligned paragraph.
{{< /align >}}

{{< align "center" >}}
Centered caption with a [link](https://example.com) and note[^n].

~~~text
+--+
|  |
+--+
~~~
{{< /align >}}

[^n]: Footnote text.
`;
    const html = withBuiltSite('align', [
        { path: 'hugo.toml', content: siteConfig('themeMode = "docs"') },
        { path: 'content/docs/_index.md', content: '---\ntitle: "Docs"\n---\n' },
        { path: 'content/docs/align.md', content: page },
    ], (outDir) => read(path.join(outDir, 'docs', 'align', 'index.html')));
    if (html === null) {
        t.skip('hugo binary not available');
        return;
    }
    const doc = new JSDOM(html).window.document;
    assert.equal(doc.querySelectorAll('.text-justify').length, 2);
    const center = doc.querySelector('.text-center');
    assert.ok(center, 'center shortcode renders text-center');
    assert.ok(center.querySelector('a[href="https://example.com"]'));
    assert.ok(center.querySelector('.code-block-wrapper'), 'code block is rendered inside the aligned wrapper');
    assert.ok(center.querySelector('.footnote-ref'), 'footnotes work inside the align fragment');
    assert.doesNotMatch(center.textContent || '', /\[\^n\]/);

    const alignCss = fs.readFileSync(path.join(themeRoot, 'assets', 'css', 'modules', 'text-align.css'), 'utf8');
    assert.match(alignCss, /\.article :is\(pre, \.code-block-wrapper\)\s*\{[^}]*text-align:\s*left;/s);
    assert.match(alignCss, /@media \(max-width: 640px\)[\s\S]*?\.text-justify\s*\{[^}]*text-align:\s*left;[^}]*hyphens:\s*manual;/s);
    const codeCss = fs.readFileSync(path.join(themeRoot, 'assets', 'css', 'modules', 'code.css'), 'utf8');
    assert.match(codeCss, /code\[data-lang="text"\][\s\S]*?line-height:\s*1\.4;/);
});

test('assets/css/custom.css is appended to the main bundle when present', (t) => {
    const marker = '--custom-site-marker: #123456;';
    const css = withBuiltSite('custom-css', [
        { path: 'hugo.toml', content: siteConfig('themeMode = "docs"') },
        { path: 'content/docs/_index.md', content: '---\ntitle: "Docs"\n---\n' },
        { path: 'content/docs/page.md', content: '---\ntitle: "Page"\n---\nBody.\n' },
        { path: 'assets/css/custom.css', content: `:root { ${marker} }\n` },
    ], (outDir) => {
        const html = read(path.join(outDir, 'docs', 'page', 'index.html'));
        const mainHref = html.match(/\/css\/main(?:\.min)?\.[0-9a-f]+\.css/)?.[0];
        assert.ok(mainHref, 'main.css bundle is linked');
        return read(path.join(outDir, mainHref.replace(/^\//, '')));
    });
    if (css === null) {
        t.skip('hugo binary not available');
        return;
    }
    assert.ok(css.includes('--custom-site-marker') && css.includes('#123456'), 'custom.css content is part of main.css');
});

test('themeMode listing renders home and nested sections as listings with pagefind body', (t) => {
    const files: FixtureFile[] = [
        {
            path: 'hugo.toml',
            content: `baseURL = "https://list.example/"
title = "Listing Site"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "listing"

[markup.goldmark.renderer]
  unsafe = true
`,
        },
        {
            path: 'data/listings.yaml',
            content: `"/":
  path: "/"
  entries:
    - name: sub
      href: /sub/
      is_dir: true
"/sub/":
  path: "/sub/"
  parent_href: "/"
  entries:
    - name: readme.txt
      href: /readme.txt
      size: 1 KB
`,
        },
        { path: 'content/_index.md', content: '---\ntitle: "Home"\n---\n' },
        { path: 'content/sub/_index.md', content: '---\ntitle: "Sub"\n---\n' },
    ];
    const result = withBuiltSite('listing', files, (outDir) => ({
        home: read(path.join(outDir, 'index.html')),
        sub: read(path.join(outDir, 'sub', 'index.html')),
    }));
    if (result === null) {
        t.skip('hugo binary not available');
        return;
    }
    assert.match(result.home, /class="listing-index" data-pagefind-body/);
    assert.match(result.home, /href="\/sub\/"/);
    assert.match(result.sub, /class="listing-index" data-pagefind-body/);
    assert.match(result.sub, /readme\.txt/);
    assert.match(result.sub, /\.\./);
});
