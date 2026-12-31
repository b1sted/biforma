import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import puppeteer from 'puppeteer-core';
import type { Browser, Page } from 'puppeteer-core';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);
const COUNTS = Array.from({ length: 14 }, (_, index) => index + 1);

interface BentoRowMeasurement {
    top: number;
    spans: number[];
    left: number;
    right: number;
}

interface BentoMeasurement {
    count: number;
    trackCount: number;
    rows: number[][];
    issues: string[];
}

interface Viewport {
    name: string;
    width: number;
    height: number;
    columns: number;
}

const VIEWPORTS: Viewport[] = [
    { name: 'desktop-1440', width: 1440, height: 900, columns: 6 },
    { name: 'tablet-1024', width: 1024, height: 768, columns: 2 },
    { name: 'tablet-820', width: 820, height: 1180, columns: 2 },
    { name: 'mobile-390', width: 390, height: 844, columns: 1 },
    { name: 'mobile-375', width: 375, height: 667, columns: 1 },
];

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
};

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

function buildBentoFixture(): { siteDir: string; outDir: string } | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-bento-'));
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
title = "Bento Fixture"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "blog"
  showAbout = false

[markup.goldmark.renderer]
  unsafe = true
`,
        );
        write('content/_index.md', '---\ntitle: "Home"\n---\nHome.\n');
        for (const count of COUNTS) {
            write(
                `content/n${count}/_index.md`,
                `---\ntitle: "N ${count}"\nlayout: "blog-section"\nweight: ${count}\n---\n`,
            );
            for (let index = 1; index <= count; index += 1) {
                const day = String(index).padStart(2, '0');
                write(
                    `content/n${count}/post-${index}.md`,
                    `---\ntitle: "Post ${count}-${index}"\ndate: 2026-01-${day}T00:00:00Z\n---\nBody.\n`,
                );
            }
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

function measureBento(expectedColumns: number): BentoMeasurement {
    const issues: string[] = [];
    const grid = document.querySelector<HTMLElement>('.blog-bento-feed');
    if (!grid) {
        return { count: 0, trackCount: 0, rows: [], issues: ['blog bento feed missing'] };
    }
    const gridStyle = getComputedStyle(grid);
    if (gridStyle.display !== 'grid') {
        return { count: grid.children.length, trackCount: 0, rows: [], issues: [`feed display is ${gridStyle.display}, expected grid`] };
    }
    const tracks = gridStyle.gridTemplateColumns.split(/\s+/).filter((part) => parseFloat(part) > 0);
    const trackCount = tracks.length;
    if (trackCount !== expectedColumns) {
        issues.push(`grid has ${trackCount} column(s), expected ${expectedColumns}`);
    }
    const columnGap = parseFloat(gridStyle.columnGap) || 0;
    const unit = parseFloat(tracks[0] ?? '0');
    const cards = [...grid.children].filter((child) => {
        const style = getComputedStyle(child);
        return style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed';
    });
    const rows: BentoRowMeasurement[] = [];
    for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const style = getComputedStyle(card);
        const spanFromToken = (value: string): number | null => {
            const match = value.match(/span\s+(\d+)/i);
            return match ? Number(match[1]) : null;
        };
        let span = spanFromToken(style.gridColumnStart) ?? spanFromToken(style.gridColumnEnd);
        if (span === null) {
            const start = parseFloat(style.gridColumnStart);
            const end = parseFloat(style.gridColumnEnd);
            if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
                span = Math.round(end - start);
            }
        }
        if (span === null && Number.isFinite(unit) && unit > 0) {
            span = Math.max(1, Math.round((rect.width + columnGap) / (unit + columnGap)));
        }
        if (span === null) {
            issues.push(`could not determine column span for card ${card.textContent?.trim().slice(0, 24) ?? ''}`);
            span = 0;
        }
        let row = rows.find((candidate) => Math.abs(candidate.top - rect.top) < 2);
        if (!row) {
            row = { top: rect.top, spans: [], left: rect.left, right: rect.right };
            rows.push(row);
        }
        row.spans.push(span);
        row.left = Math.min(row.left, rect.left);
        row.right = Math.max(row.right, rect.right);
    }
    rows.sort((a, b) => a.top - b.top);
    const gridRect = grid.getBoundingClientRect();
    const contentLeft = gridRect.left + parseFloat(gridStyle.borderLeftWidth) + parseFloat(gridStyle.paddingLeft);
    const contentRight = gridRect.right - parseFloat(gridStyle.borderRightWidth) - parseFloat(gridStyle.paddingRight);
    for (const [index, row] of rows.entries()) {
        const spanSum = row.spans.reduce((sum, value) => sum + value, 0);
        if (spanSum !== expectedColumns) {
            issues.push(`row ${index + 1} spans ${row.spans.join('+')} = ${spanSum}, expected ${expectedColumns}`);
        }
        if (row.left > contentLeft + 1.5 || row.right < contentRight - 1.5) {
            const leftGap = Math.round(row.left - contentLeft);
            const rightGap = Math.round(contentRight - row.right);
            issues.push(`row ${index + 1} does not fill the container (${leftGap}px left, ${rightGap}px right)`);
        }
    }
    return { count: cards.length, trackCount, rows: rows.map((row) => row.spans), issues };
}

test('blog bento feed fills every desktop, tablet and mobile row for N = 1..14', async (t) => {
    const fixture = buildBentoFixture();
    if (fixture === null) {
        t.skip('hugo binary not available');
        return;
    }
    let browser: Browser | undefined;
    let server: http.Server | undefined;
    try {
        const spanBySize: Record<string, number> = { full: 6, half: 3, third: 2 };
        for (const count of COUNTS) {
            const html: string = fs.readFileSync(path.join(fixture.outDir, `n${count}`, 'index.html'), 'utf8');
            const doc: Document = new JSDOM(html).window.document;
            const feed: Element | null = doc.querySelector('.blog-bento-feed');
            assert.ok(feed, `N=${count}: bento feed exists`);
            const cards: Element[] = [...feed.children];
            assert.equal(cards.length, count, `N=${count}: bento feed card count`);
            const spans: number[] = cards.map((card: Element) => {
                const size: string = card.getAttribute('data-bento-size') || '';
                const span: number | undefined = spanBySize[size];
                assert.ok(span, `N=${count}: unknown data-bento-size ${size}`);
                return span;
            });
            const rows: number[][] = [];
            let currentRow: number[] = [];
            let rowSum = 0;
            for (const span of spans) {
                currentRow.push(span);
                rowSum += span;
                assert.ok(rowSum <= 6, `N=${count}: desktop row overflows (${currentRow.join('+')})`);
                if (rowSum === 6) {
                    rows.push(currentRow);
                    currentRow = [];
                    rowSum = 0;
                }
            }
            assert.equal(rowSum, 0, `N=${count}: desktop feed leaves an incomplete row (${currentRow.join('+')})`);
            if (count === 8) {
                assert.deepEqual(rows, [[6], [3, 3], [2, 2, 2], [3, 3]], 'N=8 uses 6 | 3+3 | 2+2+2 | 3+3');
            }
        }

        const executablePath = findChromium();
        if (!executablePath) {
            t.diagnostic('Chromium not available; skipping real-browser bento geometry checks');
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
        for (const count of COUNTS) {
            await page.goto(`${started.baseURL}/n${count}/`, { waitUntil: 'load' });
            await waitForStyles(page);
            for (const viewport of VIEWPORTS) {
                await page.setViewport({ width: viewport.width, height: viewport.height, deviceScaleFactor: 1 });
                await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
                const result = await page.evaluate(measureBento, viewport.columns);
                assert.equal(result.count, count, `N=${count} @ ${viewport.name}: card count`);
                assert.deepEqual(
                    result.issues,
                    [],
                    `N=${count} @ ${viewport.name}: ${result.issues.join('; ')}`,
                );
                if (count === 8 && viewport.name === 'desktop-1440') {
                    assert.deepEqual(result.rows, [[6], [3, 3], [2, 2, 2], [3, 3]], 'N=8 desktop geometry');
                }
            }
        }
        await page.close();
    } finally {
        if (browser) await browser.close();
        if (server) await new Promise<void>((resolve) => server?.close(() => resolve()));
        fs.rmSync(fixture.siteDir, { recursive: true, force: true });
    }
});
