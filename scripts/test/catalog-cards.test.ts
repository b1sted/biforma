import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import type { Browser, Page } from 'puppeteer-core';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

const CATEGORIES = [
    {
        slug: 'long-title',
        title: 'Очень длинный заголовок категории, который переносится на две строки',
        description: 'Короткое описание категории.',
    },
    {
        slug: 'short',
        title: 'Эссе',
        description: 'Мысли, которыми хочется поделиться, в основном про информационные технологии и разработку.',
    },
    {
        slug: 'backend',
        title: 'Бэкенд и сети',
        description: 'Продакшен-тесты бэкенда: Java-библиотеки Telegram-ботов, webhook на Javalin, Tomcat и Netty с HTTP/2 и TLS.',
    },
    {
        slug: 'practice',
        title: 'Практика',
        description: 'Пошаговые инструкции по устройствам и софту: установка, настройка, разрешения и рабочий профиль.',
    },
    {
        slug: 'internals',
        title: 'Под капотом',
        description: 'Замеры и разбор рантаймов: CPython, OpenJDK, GF(2⁸) на ARM и x86, устройство Git.',
    },
    {
        slug: 'extra',
        title: 'Дополнительно',
        description: 'Небольшая подборка заметок без длинного описания.',
    },
];

interface CatalogRow {
    top: number;
    headings: number[];
    descriptions: number[];
    metas: number[];
}

function isEnoent(error: Error | undefined): boolean {
    return error !== undefined && 'code' in error && error.code === 'ENOENT';
}

function findChromium(): string | null {
    const candidates = [
        process.env.CHROME_PATH,
        process.env.PUPPETEER_EXECUTABLE_PATH,
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/snap/bin/chromium',
    ].filter((candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0);
    return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function buildCatalogFixture(): { siteDir: string; outDir: string } | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-catalog-'));
    const outDir = path.join(siteDir, 'public');
    const write = (rel: string, content: string): void => {
        const file = path.join(siteDir, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    };
    try {
        write(
            'hugo.toml',
            `baseURL = "https://test.example/"
title = "Catalog Fixture"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "blog"
  showAbout = false
`,
        );
        write('content/_index.md', '---\ntitle: "Home"\n---\nHome.\n');
        write(
            'content/categories/_index.md',
            '---\ntitle: "All categories"\nlayout: "blog-categories"\ncatalog: "categories"\nthemeMode: "blog"\n---\n',
        );
        for (const [index, category] of CATEGORIES.entries()) {
            write(
                `content/${category.slug}/_index.md`,
                `---\ntitle: "${category.title}"\ndescription: "${category.description}"\nweight: ${index + 1}\n---\n`,
            );
            write(
                `content/${category.slug}/post.md`,
                `---\ntitle: "Post ${index + 1}"\ndate: 2026-01-0${index + 1}T00:00:00Z\n---\nBody.\n`,
            );
        }
        const result = spawnSync(
            process.env.HUGO_BIN || 'hugo',
            [
                '--source', siteDir,
                '--themesDir', themesDir,
                '--destination', outDir,
                '--gc',
                '--ignoreCache',
                '--panicOnWarning',
            ],
            { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
        );
        if (isEnoent(result.error)) {
            fs.rmSync(siteDir, { recursive: true, force: true });
            return null;
        }
        assert.equal(result.status, 0, result.stderr || result.stdout);
        return { siteDir, outDir };
    } catch (error) {
        fs.rmSync(siteDir, { recursive: true, force: true });
        throw error;
    }
}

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
                res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
                res.end('Not found');
                return;
            }
            const ext = path.extname(file).toLowerCase();
            const type =
                ext === '.html' ? 'text/html; charset=utf-8'
                : ext === '.css' ? 'text/css; charset=utf-8'
                : ext === '.js' ? 'text/javascript; charset=utf-8'
                : ext === '.svg' ? 'image/svg+xml'
                : ext === '.woff2' ? 'font/woff2'
                : 'application/octet-stream';
            res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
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

async function waitForStyles(page: Page): Promise<void> {
    await page.evaluate(async () => {
        const deadline = Date.now() + 4000;
        const ready = (): boolean => {
            if (document.querySelector<HTMLLinkElement>('link[data-deferred-style]')) return false;
            const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
            return links.length > 0 && links.every((link) => Boolean(link.sheet && link.sheet.cssRules && link.sheet.cssRules.length > 0));
        };
        while (!ready() && Date.now() < deadline) {
            await new Promise<void>((resolve) => setTimeout(resolve, 25));
        }
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
}

function measureCatalog(): { rows: CatalogRow[]; wrappedTitles: number; issues: string[] } {
    const issues: string[] = [];
    const cards = [...document.querySelectorAll<HTMLElement>('.blog-sections-grid .blog-section-card')];
    if (!cards.length) {
        return { rows: [], wrappedTitles: 0, issues: ['catalog grid has no section cards'] };
    }
    const rows: CatalogRow[] = [];
    let wrappedTitles = 0;
    for (const card of cards) {
        const cardRect = card.getBoundingClientRect();
        let row = rows.find((candidate) => Math.abs(candidate.top - cardRect.top) < 2);
        if (!row) {
            row = { top: cardRect.top, headings: [], descriptions: [], metas: [] };
            rows.push(row);
        }
        const heading = card.querySelector<HTMLElement>('.blog-section-card-heading');
        const title = card.querySelector<HTMLElement>('.blog-section-card-heading h3');
        const description = card.querySelector<HTMLElement>('.blog-section-card-desc');
        const meta = card.querySelector<HTMLElement>('.blog-section-card-meta');
        if (!heading || !title || !description || !meta) {
            issues.push(`section card is missing expected content (${card.textContent?.trim().slice(0, 32) ?? ''})`);
            continue;
        }
        row.headings.push(heading.getBoundingClientRect().top);
        row.descriptions.push(description.getBoundingClientRect().top);
        row.metas.push(meta.getBoundingClientRect().top);
        const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
        if (Number.isFinite(lineHeight) && title.getBoundingClientRect().height > lineHeight * 1.5) {
            wrappedTitles += 1;
        }
    }
    rows.sort((a, b) => a.top - b.top);
    for (const [index, row] of rows.entries()) {
        const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);
        if (row.headings.length > 1 && spread(row.headings) > 1) {
            issues.push(`row ${index + 1}: headings start at different tops (${spread(row.headings).toFixed(1)}px apart)`);
        }
        if (row.descriptions.length > 1 && spread(row.descriptions) > 1) {
            issues.push(`row ${index + 1}: descriptions start at different tops (${spread(row.descriptions).toFixed(1)}px apart)`);
        }
        if (row.metas.length > 1 && spread(row.metas) > 1) {
            issues.push(`row ${index + 1}: metadata starts at different tops (${spread(row.metas).toFixed(1)}px apart)`);
        }
    }
    return { rows, wrappedTitles, issues };
}

test('catalog cards align headings and descriptions across multi-line titles', async (t) => {
    const fixture = buildCatalogFixture();
    if (fixture === null) {
        t.skip('hugo binary not available');
        return;
    }
    let browser: Browser | undefined;
    let server: http.Server | undefined;
    try {
        const executablePath = findChromium();
        if (!executablePath) {
            t.diagnostic('Chromium not available; skipping real-browser catalog geometry checks');
            return;
        }
        const started = await startServer(fixture.outDir);
        server = started.server;
        browser = await puppeteer.launch({
            executablePath,
            headless: true,
            args: ['--no-sandbox', '--disable-dev-shm-usage'],
        });
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
        await page.goto(`${started.baseURL}/categories/`, { waitUntil: 'load' });
        await waitForStyles(page);

        const desktop = await page.evaluate(measureCatalog);
        assert.ok(desktop.rows.length >= 2, 'desktop catalog should wrap cards into rows');
        assert.ok(desktop.rows.some((row) => row.headings.length > 1), 'desktop catalog should have multi-card rows');
        assert.ok(desktop.wrappedTitles >= 1, 'fixture should render at least one two-line title');
        assert.deepEqual(desktop.issues, [], desktop.issues.join('; '));

        await page.setViewport({ width: 1024, height: 768, deviceScaleFactor: 1 });
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        const tablet = await page.evaluate(measureCatalog);
        assert.ok(tablet.rows.some((row) => row.headings.length > 1), 'tablet catalog should have multi-card rows');
        assert.deepEqual(tablet.issues, [], `tablet: ${tablet.issues.join('; ')}`);
        await page.close();
    } finally {
        if (browser) await browser.close();
        if (server) await new Promise<void>((resolve) => server?.close(() => resolve()));
        fs.rmSync(fixture.siteDir, { recursive: true, force: true });
    }
});
