import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import {
    SEARCH_MATH_SYMBOLS,
    addSearchAnnotationForMath,
    markMathForPagefind,
    normalizeTexForSearch,
} from '../render-math.ts';
import { sanitizeEdgeDasharray } from '../render-mermaid.ts';
import { sanitizeEdgeDasharray as sanitizeEdgeDasharrayClient } from '../../assets/js/modules/mermaid.ts';
import { validateAgainstSchema } from './schema-validator.ts';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

interface FixtureFile {
    path: string;
    content: string;
}

function isEnoent(error: Error | undefined): boolean {
    return error !== undefined && 'code' in error && error.code === 'ENOENT';
}

function readJsonFile(filePath: string): unknown {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function metaContent(html: string, selector: string): string | null {
    const doc = new JSDOM(html).window.document;
    return doc.querySelector(selector)?.getAttribute('content') ?? null;
}

function pngDimensions(filePath: string): { width: number; height: number } {
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG', 'file is a PNG');
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test('normalizeTexForSearch handles subscripts, wrappers, fractions and symbol aliases', () => {
    assert.equal(normalizeTexForSearch('T_{\\text{op}}'), 'T_op');
    assert.equal(normalizeTexForSearch('f_{\\text{GHz}}'), 'f_GHz [GHz]');
    assert.equal(normalizeTexForSearch('\\frac{a+b}{c}'), '(a+b)/(c)');
    assert.equal(normalizeTexForSearch('\\textbf{Hello} \\mathrm{world}'), 'Hello world');
    assert.equal(normalizeTexForSearch('\\left(x\\right)'), '(x)');

    const symbols = normalizeTexForSearch('a \\le b \\cdot c \\to d \\infty');
    assert.match(symbols, /≤/);
    assert.match(symbols, /·/);
    assert.match(symbols, /→/);
    assert.match(symbols, /∞/);
    assert.doesNotMatch(symbols, /\\/);
    assert.doesNotMatch(symbols, /[{}]/);

    const expectedKeys = [
        'cdot', 'times', 'le', 'leq', 'ge', 'geq', 'neq', 'ne', 'approx',
        'to', 'rightarrow', 'longrightarrow', 'leftarrow', 'longleftarrow',
        'pm', 'mp', 'infty', 'ldots', 'dots', 'sum', 'prod', 'int',
        'partial', 'sqrt', 'left', 'right',
    ];
    for (const key of expectedKeys) {
        assert.ok(key in SEARCH_MATH_SYMBOLS, `missing symbol mapping: ${key}`);
    }
});

test('markMathForPagefind and addSearchAnnotationForMath cover presentation and raw TeX', () => {
    const dom = new JSDOM(`<!doctype html><body><div class="katex">
        <span class="katex-html">visible formula</span>
        <span class="katex-mathml"><math><semantics>
            <mrow><mi>T</mi></mrow>
            <annotation encoding="application/x-tex">T_{\\text{op}}</annotation>
        </semantics></math></span>
    </div></body>`);
    const root = dom.window.document.querySelector('.katex');
    assert.ok(root);
    markMathForPagefind(root);
    addSearchAnnotationForMath(root);

    const htmlNode = root.querySelector('.katex-html');
    assert.equal(htmlNode?.getAttribute('data-pagefind-ignore'), '');
    const rawTex = root.querySelector('annotation[encoding="application/x-tex"]');
    assert.equal(rawTex?.getAttribute('data-pagefind-ignore'), '');
    const presentation = root.querySelector('semantics > mrow');
    assert.equal(presentation?.getAttribute('data-pagefind-ignore'), '');
    const searchAnnotation = root.querySelector('annotation[encoding="text/plain"]');
    assert.ok(searchAnnotation, 'plain-text annotation was created');
    assert.equal(searchAnnotation.namespaceURI, 'http://www.w3.org/1998/Math/MathML');
    assert.equal(searchAnnotation.getAttribute('aria-hidden'), 'true');
    assert.equal(searchAnnotation.hasAttribute('data-pagefind-ignore'), false);
    assert.equal(searchAnnotation.textContent, 'T_op');

    const frequency = new JSDOM(`<div class="katex"><span class="katex-mathml"><math><semantics>
        <mrow><mi>f</mi></mrow>
        <annotation encoding="application/x-tex">f_{\\text{GHz}}</annotation>
    </semantics></math></span></div>`);
    const frequencyRoot = frequency.window.document.querySelector('.katex');
    assert.ok(frequencyRoot);
    addSearchAnnotationForMath(frequencyRoot);
    assert.equal(
        frequencyRoot.querySelector('annotation[encoding="text/plain"]')?.textContent,
        'f_GHz [GHz]',
    );
});

test('sanitizeEdgeDasharray clears negative dasharrays and preserves valid ones in SSR and client', () => {
    const check = (sanitize: (svgEl: Element) => void): void => {
        const dom = new JSDOM(`<svg>
            <path id="bad" style="fill: red; stroke-dasharray: -4 4"/>
            <path id="positive" style="stroke-dasharray: 5 5"/>
            <path id="plain" style="stroke: blue"/>
        </svg>`);
        const svg = dom.window.document.querySelector('svg');
        assert.ok(svg);
        sanitize(svg);

        const badStyle = dom.window.document.querySelector('#bad')?.getAttribute('style') ?? '';
        assert.match(badStyle, /stroke-dasharray:\s*none/);
        assert.match(badStyle, /fill:\s*red/);
        assert.doesNotMatch(badStyle, /-\d/);
        assert.equal(
            dom.window.document.querySelector('#positive')?.getAttribute('style'),
            'stroke-dasharray: 5 5',
        );
        assert.equal(
            dom.window.document.querySelector('#plain')?.getAttribute('style'),
            'stroke: blue',
        );
    };
    check(sanitizeEdgeDasharray);
    check(sanitizeEdgeDasharrayClient);

    const ssrSource = fs.readFileSync(path.join(themeRoot, 'scripts/render-mermaid.ts'), 'utf8');
    const clientSource = fs.readFileSync(path.join(themeRoot, 'assets/js/modules/mermaid.ts'), 'utf8');
    assert.match(ssrSource, /POSTPROCESS_VERSION\s*=\s*2/);
    assert.match(ssrSource, /sanitizeEdgeDasharray\(svgEl\)/);
    assert.match(clientSource, /sanitizeEdgeDasharray\(svgEl\)/);
    assert.match(ssrSource, /findSystemChrome/);
});

function createOgFixture(files: FixtureFile[]): { siteDir: string; outDir: string } {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-og-'));
    for (const file of files) {
        const target = path.join(siteDir, file.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, file.content);
    }
    return { siteDir, outDir: path.join(siteDir, 'public') };
}

function ogFixtureFiles(withOgOutput = true): FixtureFile[] {
    return [
        {
            path: 'hugo.toml',
            content: `baseURL = "https://og.example/sub/"
title = "OG Fixture"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "robotsTXT"]

[params]
  themeMode = "blog"
  description = "Site description for cards"
  author = "Ada Lovelace"
  avatar = "avatar.svg"
  defaultImage = "/images/default.png"
  ogSections = ["blog", "assembly"]
  [params.ogDefault]
    eyebrow = "Engineering notes"
    section = "Blog"
    tags = ["hugo", "opengraph", "cards", "extra", "overflow"]
${withOgOutput ? `
[outputs]
  home = ["HTML", "RSS", "LLMS", "OGManifest"]
  section = ["HTML", "RSS", "Markdown"]
  page = ["HTML", "Markdown"]
` : ''}
[markup.goldmark.renderer]
  unsafe = true
`,
        },
        {
            path: 'static/avatar.svg',
            content: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#5ca1f1"/></svg>',
        },
        { path: 'content/_index.md', content: '---\ntitle: "Home"\n---\nHome body.\n' },
        {
            path: 'content/blog/_index.md',
            content: '---\ntitle: "Blog"\ndate: 2026-01-01\nthemeMode: "blog"\n---\nBlog section.\n',
        },
        {
            path: 'content/blog/post.md',
            content: `---
title: "Generated Post"
description: "Regular description"
ogDescription: "OG specific description"
date: 2026-12-10
lastmod: 2026-12-11
categories: ["News", "Updates", "Ignored"]
tags: ["one", "two", "three", "four"]
difficulty: "Intermediate"
---
Generated post body with enough words so reading time is computed.
`,
        },
        {
            path: 'content/blog/fallback.md',
            content: `---
title: "Fallback Summary Post"
date: 2026-11-01
tags: ["fallback"]
---
Fallback summary text for description fallback.
`,
        },
        {
            path: 'content/blog/custom-image.md',
            content: `---
title: "Custom Image Post"
date: 2026-10-01
ogImage: "/custom/card.png"
---
Custom image body.
`,
        },
        {
            path: 'content/blog/no-generate.md',
            content: `---
title: "No Generate Post"
date: 2026-09-01
ogGenerate: false
---
No generate body.
`,
        },
        {
            path: 'content/blog/hidden.md',
            content: `---
title: "Hidden Post"
date: 2026-08-01
searchHidden: true
---
Hidden body.
`,
        },
        {
            path: 'content/assembly/_index.md',
            content: '---\ntitle: "Assembly"\ndate: 2026-01-02\n---\nAssembly section.\n',
        },
        {
            path: 'content/assembly/part.md',
            content: `---
title: "Assembly Part"
description: "Assembly card description"
date: 2026-07-01
tags: ["assembly", "build"]
difficulty: "Advanced"
---
Assembly part body.
`,
        },
        {
            path: 'content/docs/_index.md',
            content: '---\ntitle: "Docs"\ndate: 2026-01-03\n---\nDocs section.\n',
        },
        {
            path: 'content/docs/page.md',
            content: '---\ntitle: "Docs Page"\ndate: 2026-06-01\n---\nDocs body.\n',
        },
    ];
}

test('OGManifest output, head.html social metadata and manifest schema agree', (t) => {
    const { siteDir, outDir } = createOgFixture(ogFixtureFiles(true));
    try {
        const build = spawnSync(
            process.env.HUGO_BIN || 'hugo',
            [
                '--source', siteDir,
                '--themesDir', themesDir,
                '--destination', outDir,
                '--gc',
                '--ignoreCache',
                '--panicOnWarning',
            ],
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        if (isEnoent(build.error)) {
            t.skip('hugo binary not available');
            return;
        }
        assert.equal(build.status, 0, build.stderr || build.stdout);

        const manifestPath = path.join(outDir, 'og-manifest.json');
        assert.ok(fs.existsSync(manifestPath), 'og-manifest.json was generated');
        const manifestRaw = readJsonFile(manifestPath);
        const schema = readJsonFile(path.join(themeRoot, 'schemas/og-manifest.schema.json'));
        assert.deepEqual(validateAgainstSchema(manifestRaw, schema), []);
        assert.ok(isRecord(manifestRaw));

        const site = manifestRaw.site;
        assert.ok(isRecord(site));
        assert.equal(site.title, 'OG Fixture');
        assert.equal(site.baseURL, 'https://og.example/sub/');
        assert.equal(site.lang, 'en');
        assert.equal(site.avatar, 'avatar.svg');

        const defaultCard = manifestRaw.default;
        assert.ok(isRecord(defaultCard));
        assert.equal(defaultCard.kind, 'default');
        assert.equal(defaultCard.output, 'og/default.png');
        assert.equal(defaultCard.eyebrow, 'Engineering notes');
        assert.equal(defaultCard.section, 'Blog');
        assert.equal(defaultCard.author, 'Ada Lovelace');
        assert.deepEqual(defaultCard.tags, ['hugo', 'opengraph', 'cards', 'extra']);

        const items = manifestRaw.items;
        assert.ok(Array.isArray(items));
        const byTitle = new Map<string, Record<string, unknown>>();
        for (const item of items) {
            assert.ok(isRecord(item));
            byTitle.set(String(item.title), item);
        }
        assert.deepEqual(
            [...byTitle.keys()].sort(),
            ['Assembly Part', 'Fallback Summary Post', 'Generated Post'],
        );

        const post = byTitle.get('Generated Post');
        assert.ok(post);
        assert.equal(post.kind, 'article');
        assert.equal(post.output, 'og/blog/post.png');
        assert.equal(post.url, '/sub/blog/post/');
        assert.equal(post.description, 'OG specific description');
        assert.equal(post.eyebrow, 'News · Updates');
        assert.equal(post.section, 'blog');
        assert.equal(post.author, 'Ada Lovelace');
        assert.deepEqual(post.tags, ['one', 'two', 'three']);
        assert.equal(post.difficulty, 'Intermediate');
        assert.match(String(post.date), /December 10, 2026/);
        assert.match(String(post.readingTime), /min/);

        const fallback = byTitle.get('Fallback Summary Post');
        assert.ok(fallback);
        assert.match(String(fallback.description), /Fallback summary text/);
        assert.equal(fallback.eyebrow, 'Blog');
        assert.equal(fallback.output, 'og/blog/fallback.png');

        const assembly = byTitle.get('Assembly Part');
        assert.ok(assembly);
        assert.equal(assembly.output, 'og/assembly/part.png');
        assert.equal(assembly.difficulty, 'Advanced');

        const postHtml = fs.readFileSync(path.join(outDir, 'blog', 'post', 'index.html'), 'utf8');
        assert.equal(
            metaContent(postHtml, 'meta[property="og:description"]'),
            'OG specific description',
        );
        assert.equal(
            metaContent(postHtml, 'meta[name="twitter:description"]'),
            'OG specific description',
        );
        const postImage = metaContent(postHtml, 'meta[property="og:image"]');
        assert.match(postImage ?? '', /^https:\/\/og\.example\/sub\/og\/blog\/post\.png\?v=[0-9a-f]{8}$/);
        assert.equal(postImage, metaContent(postHtml, 'meta[name="twitter:image"]'));
        assert.equal(metaContent(postHtml, 'meta[property="og:image:type"]'), 'image/png');
        assert.equal(metaContent(postHtml, 'meta[property="og:image:width"]'), '1200');
        assert.equal(metaContent(postHtml, 'meta[property="og:image:height"]'), '630');
        assert.equal(
            metaContent(postHtml, 'meta[property="og:image:alt"]'),
            'Generated Post',
        );
        assert.equal(
            metaContent(postHtml, 'meta[name="twitter:image:alt"]'),
            'Generated Post',
        );
        assert.doesNotMatch(postHtml, /og-manifest\.json/);

        const customHtml = fs.readFileSync(path.join(outDir, 'blog', 'custom-image', 'index.html'), 'utf8');
        assert.equal(
            metaContent(customHtml, 'meta[property="og:image"]'),
            'https://og.example/sub/custom/card.png',
        );
        assert.equal(metaContent(customHtml, 'meta[property="og:image:width"]'), null);

        const noGenerateHtml = fs.readFileSync(path.join(outDir, 'blog', 'no-generate', 'index.html'), 'utf8');
        assert.equal(
            metaContent(noGenerateHtml, 'meta[property="og:image"]'),
            'https://og.example/sub/images/default.png',
        );
        assert.equal(metaContent(noGenerateHtml, 'meta[property="og:image:width"]'), '1200');
        assert.doesNotMatch(noGenerateHtml, /\/og\/blog\/no-generate\.png/);

        const hiddenHtml = fs.readFileSync(path.join(outDir, 'blog', 'hidden', 'index.html'), 'utf8');
        assert.doesNotMatch(hiddenHtml, /\/og\/blog\/hidden\.png/);
        assert.match(hiddenHtml, /noindex, nofollow/);

        const docsHtml = fs.readFileSync(path.join(outDir, 'docs', 'page', 'index.html'), 'utf8');
        assert.doesNotMatch(docsHtml, /\/og\/docs\/page\.png/);

        const sitemap = fs.readFileSync(path.join(outDir, 'sitemap.xml'), 'utf8');
        assert.doesNotMatch(sitemap, /og-manifest\.json/);
        const llms = fs.readFileSync(path.join(outDir, 'llms.txt'), 'utf8');
        assert.doesNotMatch(llms, /og-manifest\.json/);

        const render = spawnSync(
            process.execPath,
            [path.join(themeRoot, 'scripts', 'render-og.ts'), outDir],
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        assert.equal(render.status, 0, render.stderr || render.stdout);
        const defaultPng = path.join(outDir, 'og', 'default.png');
        const postPng = path.join(outDir, 'og', 'blog', 'post.png');
        assert.ok(fs.existsSync(defaultPng), 'default card PNG generated');
        assert.ok(fs.existsSync(postPng), 'article card PNG generated');
        assert.deepEqual(pngDimensions(defaultPng), { width: 1200, height: 630 });
        assert.deepEqual(pngDimensions(postPng), { width: 1200, height: 630 });

        const cachedRun = spawnSync(
            process.execPath,
            [path.join(themeRoot, 'scripts', 'render-og.ts'), outDir],
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        assert.equal(cachedRun.status, 0, cachedRun.stderr || cachedRun.stdout);
        assert.match(cachedRun.stdout, /cache/i);
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
});

test('sites without OGManifest output still build and keep fallback OG images', (t) => {
    const { siteDir, outDir } = createOgFixture(ogFixtureFiles(false));
    try {
        const build = spawnSync(
            process.env.HUGO_BIN || 'hugo',
            [
                '--source', siteDir,
                '--themesDir', themesDir,
                '--destination', outDir,
                '--gc',
                '--ignoreCache',
                '--panicOnWarning',
            ],
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        if (isEnoent(build.error)) {
            t.skip('hugo binary not available');
            return;
        }
        assert.equal(build.status, 0, build.stderr || build.stdout);
        assert.equal(fs.existsSync(path.join(outDir, 'og-manifest.json')), false);
        const postHtml = fs.readFileSync(path.join(outDir, 'blog', 'post', 'index.html'), 'utf8');
        assert.equal(
            metaContent(postHtml, 'meta[property="og:image"]'),
            'https://og.example/sub/images/default.png',
        );
        assert.doesNotMatch(postHtml, /\/og\/blog\/post\.png/);
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
});

test('render-og exits cleanly without a manifest and honors --strict', () => {
    const publicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-og-empty-'));
    try {
        const relaxed = spawnSync(
            process.execPath,
            [path.join(themeRoot, 'scripts', 'render-og.ts'), publicDir],
            { encoding: 'utf8' },
        );
        assert.equal(relaxed.status, 0, relaxed.stderr || relaxed.stdout);
        assert.match(relaxed.stdout, /No og-manifest\.json/);

        const strict = spawnSync(
            process.execPath,
            [path.join(themeRoot, 'scripts', 'render-og.ts'), publicDir, '--strict'],
            { encoding: 'utf8' },
        );
        assert.notEqual(strict.status, 0);
        assert.match(strict.stderr, /No og-manifest\.json/);
    } finally {
        fs.rmSync(publicDir, { recursive: true, force: true });
    }
});
