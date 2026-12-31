import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import { initSectionFilter } from '../../assets/js/modules/section-filter.ts';
import { initSectionGroups } from '../../assets/js/modules/section-groups.ts';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

function isEnoent(error: Error | undefined): boolean {
    return error !== undefined && 'code' in error && error.code === 'ENOENT';
}

function buildDocsFixture(): string | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-section-page-'));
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
title = "Section groups test"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "docs"
`,
        );
        write('content/docs/_index.md', '---\ntitle: "Docs"\nweight: 10\nthemeMode: "docs"\n---\nDocs intro.\n');
        write(
            'content/docs/getting-started/install.md',
            '---\ntitle: "Install"\nweight: 10\ngroup: "getting-started"\ngroup_title: "Getting started"\n---\nInstall.\n',
        );
        write(
            'content/docs/architecture/_index.md',
            '---\ntitle: "Architecture"\nweight: 20\ndescription: "Resolver and binary layout."\n---\nArchitecture.\n',
        );
        write(
            'content/docs/architecture/resolver.md',
            '---\ntitle: "Resolver"\nweight: 20\ngroup: "architecture"\ngroup_title: "Architecture"\n---\nResolver.\n',
        );
        write(
            'content/docs/architecture/binary-inspection.md',
            '---\ntitle: "Binary inspection"\nweight: 30\ngroup: "architecture"\n---\nBinary.\n',
        );
        write(
            'content/docs/architecture/internals/_index.md',
            '---\ntitle: "Plugin internals"\nweight: 40\n---\nInternals.\n',
        );
        write(
            'content/docs/architecture/internals/plugin-internals.md',
            '---\ntitle: "Plugin manifests"\nweight: 10\ngroup: "architecture"\n---\nPlugins.\n',
        );
        write('content/docs/faq.md', '---\ntitle: "FAQ"\nweight: 50\n---\nFAQ.\n');
        write(
            'content/docs/hidden/_index.md',
            '---\ntitle: "Hidden section"\nweight: 15\nsearchHidden: true\n---\nHidden.\n',
        );
        write(
            'content/docs/hidden/secret.md',
            '---\ntitle: "Secret page"\nweight: 10\n---\nSecret.\n',
        );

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
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        if (isEnoent(result.error)) return null;
        assert.equal(result.status, 0, result.stderr || result.stdout);
        return fs.readFileSync(path.join(outDir, 'docs', 'index.html'), 'utf8');
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
}

test('docs section merges real child sections and virtual groups into one track list', (t) => {
    const html = buildDocsFixture();
    if (html === null) {
        t.skip('hugo binary not available');
        return;
    }
    const doc = new JSDOM(html).window.document;
    assert.equal(doc.querySelector('.sections-grid'), null, 'docs root must not duplicate groups with .sections-grid');

    const blocks = [...doc.querySelectorAll<HTMLElement>('.section-groups .section-group-block')];
    assert.deepEqual(
        blocks.map((block) => block.dataset.group),
        ['getting-started', 'architecture', 'ungrouped'],
        'real and virtual tracks share one weight-ordered list',
    );
    assert.deepEqual(
        blocks.map((block) => block.querySelector('.section-group-title')?.textContent?.trim()),
        ['Getting started', 'Architecture', 'General Notes'],
    );
    assert.deepEqual(
        blocks.map((block) => block.querySelector('.section-group-count')?.textContent?.trim()),
        ['1', '3', '1'],
    );

    const filterButtons = [...doc.querySelectorAll<HTMLElement>('.section-filter-bar .section-filter-btn')];
    assert.deepEqual(
        filterButtons.map((button) => ({
            label: button.querySelector('span')?.textContent?.trim(),
            count: button.querySelector('.section-filter-count')?.textContent?.trim(),
        })),
        [
            { label: 'All', count: '5' },
            { label: 'Getting started', count: '1' },
            { label: 'Architecture', count: '3' },
            { label: 'General Notes', count: '1' },
        ],
    );

    const architecture = blocks[1];
    assert.ok(architecture);
    const architectureLink = architecture.querySelector<HTMLAnchorElement>('.section-group-title a.section-group-title-link');
    assert.ok(architectureLink, 'real section group title is a link');
    assert.equal(architectureLink.textContent?.trim(), 'Architecture');
    assert.equal(architectureLink.getAttribute('href'), '/docs/architecture/');
    assert.equal(architecture.querySelector('.section-group-title')?.querySelector('a')?.textContent?.trim(), 'Architecture');
    assert.equal(architecture.querySelector('.section-group-desc')?.textContent?.trim(), 'Resolver and binary layout.');

    const architectureGrid = architecture.querySelector('.section-group-content .section-articles--docs');
    assert.ok(architectureGrid, 'real section group uses the docs article grid');
    assert.equal(architectureGrid.getAttribute('data-count'), '3');
    assert.deepEqual(
        [...architectureGrid.querySelectorAll('.article-card-title')].map((title) => title.textContent?.trim()),
        ['Plugin manifests', 'Resolver', 'Binary inspection'],
        'real section group includes nested section articles',
    );

    const gettingStarted = blocks[0];
    assert.ok(gettingStarted);
    assert.equal(gettingStarted.querySelector('.section-group-title a'), null, 'virtual group title is plain text');
    assert.equal(gettingStarted.querySelector('.section-group-content .section-articles--docs')?.getAttribute('data-count'), '1');
    assert.match(gettingStarted.querySelector('.section-group-toggle')?.getAttribute('aria-controls') || '', /^section-group-content-/);

    const toggle = architecture.querySelector('.section-group-toggle');
    assert.ok(toggle, 'real section group has a separate collapse button');
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(toggle.getAttribute('aria-controls'), architecture.querySelector('.section-group-content')?.id);

    assert.doesNotMatch(html, /Hidden section|Secret page/, 'searchHidden subsection is not rendered');
});

function sectionGroupsMarkup(): string {
    return `
        <div class="section-toolbar">
            <nav class="section-filter-bar">
                <button class="section-filter-btn active" data-group="all" type="button" aria-pressed="true">
                    <span>All</span><span class="section-filter-count">4</span>
                </button>
                <button class="section-filter-btn" data-group="getting-started" type="button" aria-pressed="false">
                    <span>Getting started</span><span class="section-filter-count">1</span>
                </button>
                <button class="section-filter-btn" data-group="architecture" type="button" aria-pressed="false">
                    <span>Architecture</span><span class="section-filter-count">3</span>
                </button>
            </nav>
            <button class="section-expand-all" id="section-toggle-all" type="button" aria-expanded="true" aria-controls="section-groups">
                <span class="section-expand-all-icon" id="section-toggle-all-icon"><svg><use href="/icons.svg#icon-chevron-up"></use></svg></span>
                <span id="section-toggle-all-text">Collapse all</span>
            </button>
        </div>
        <div class="section-groups" id="section-groups">
            <section class="section-group-block expanded" data-group="getting-started" data-group-index="0">
                <div class="section-group-header">
                    <div class="section-group-title-wrapper">
                        <div class="section-group-title-content">
                            <div class="section-group-title-row">
                                <h2 class="section-group-title">Getting started</h2>
                                <span class="section-group-count">1</span>
                            </div>
                        </div>
                    </div>
                    <button class="section-group-toggle" type="button" aria-expanded="true" aria-controls="section-group-content-0">
                        <span class="section-group-indicator"></span>
                    </button>
                </div>
                <div class="section-group-content" id="section-group-content-0"><div class="section-group-items"></div></div>
            </section>
            <section class="section-group-block expanded" data-group="architecture" data-group-index="1">
                <div class="section-group-header">
                    <div class="section-group-title-wrapper">
                        <div class="section-group-title-content">
                            <div class="section-group-title-row">
                                <h2 class="section-group-title"><a class="section-group-title-link" href="/docs/architecture/">Architecture</a></h2>
                                <span class="section-group-count">3</span>
                            </div>
                        </div>
                    </div>
                    <button class="section-group-toggle" type="button" aria-expanded="true" aria-controls="section-group-content-1">
                        <span class="section-group-indicator"></span>
                    </button>
                </div>
                <div class="section-group-content" id="section-group-content-1"><div class="section-group-items"></div></div>
            </section>
        </div>
    `;
}

function setupDom(html: string): JSDOM {
    const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { url: 'https://example.org/docs/' });
    Object.assign(globalThis, {
        window: dom.window,
        document: dom.window.document,
        localStorage: dom.window.localStorage,
        HTMLElement: dom.window.HTMLElement,
        Element: dom.window.Element,
        Node: dom.window.Node,
        MouseEvent: dom.window.MouseEvent,
    });
    return dom;
}

test('section filter applies equally to real sections and virtual groups', () => {
    const dom = setupDom(sectionGroupsMarkup());
    const { document } = dom.window;
    initSectionFilter();

    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.section-filter-btn')];
    const blocks = [...document.querySelectorAll<HTMLElement>('.section-group-block')];
    assert.equal(buttons.length, 3);
    assert.equal(blocks.length, 2);

    buttons[1]?.click();
    assert.equal(blocks[0]?.style.display, '');
    assert.equal(blocks[1]?.style.display, 'none');
    assert.equal(buttons[1]?.getAttribute('aria-pressed'), 'true');

    buttons[2]?.click();
    assert.equal(blocks[0]?.style.display, 'none');
    assert.equal(blocks[1]?.style.display, '');
    assert.equal(buttons[1]?.getAttribute('aria-pressed'), 'false');
    assert.equal(buttons[2]?.getAttribute('aria-pressed'), 'true');

    buttons[0]?.click();
    assert.equal(blocks[0]?.style.display, '');
    assert.equal(blocks[1]?.style.display, '');
    dom.window.close();
});

test('section groups collapse real and virtual tracks the same way and persist state', () => {
    const dom = setupDom(sectionGroupsMarkup());
    const { document } = dom.window;
    initSectionGroups();

    const virtualBlock = document.querySelector<HTMLElement>('.section-group-block[data-group="getting-started"]');
    const realBlock = document.querySelector<HTMLElement>('.section-group-block[data-group="architecture"]');
    const virtualToggle = virtualBlock?.querySelector<HTMLButtonElement>('.section-group-toggle');
    const realToggle = realBlock?.querySelector<HTMLButtonElement>('.section-group-toggle');
    const realLink = realBlock?.querySelector<HTMLAnchorElement>('.section-group-title-link');
    assert.ok(virtualBlock && realBlock && virtualToggle && realToggle && realLink);

    // The title link navigates without toggling the group.
    realLink.addEventListener('click', (event) => event.preventDefault());
    realLink.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    assert.equal(realBlock.classList.contains('expanded'), true);
    assert.equal(realToggle.getAttribute('aria-expanded'), 'true');

    // Clicking the virtual group title collapses it; its chevron works too.
    virtualBlock.querySelector<HTMLElement>('.section-group-title')?.dispatchEvent(
        new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    assert.equal(virtualBlock.classList.contains('expanded'), false);
    assert.equal(virtualToggle.getAttribute('aria-expanded'), 'false');

    // The real section chevron collapses without navigating.
    realToggle.click();
    assert.equal(realBlock.classList.contains('expanded'), false);
    assert.equal(realToggle.getAttribute('aria-expanded'), 'false');

    const saved = dom.window.localStorage.getItem('biforma:section-groups-state');
    assert.ok(saved);
    assert.deepEqual(JSON.parse(saved), { '0': false, '1': false });

    // A fresh page restores both real and virtual collapsed states.
    const restored = setupDom(sectionGroupsMarkup());
    for (let i = 0; i < dom.window.localStorage.length; i += 1) {
        const key = dom.window.localStorage.key(i);
        if (!key) continue;
        const value = dom.window.localStorage.getItem(key);
        if (value !== null) restored.window.localStorage.setItem(key, value);
    }
    Object.assign(globalThis, { localStorage: restored.window.localStorage });
    initSectionGroups();
    const restoredVirtual = restored.window.document.querySelector<HTMLElement>('.section-group-block[data-group="getting-started"]');
    const restoredReal = restored.window.document.querySelector<HTMLElement>('.section-group-block[data-group="architecture"]');
    assert.equal(restoredVirtual?.classList.contains('expanded'), false);
    assert.equal(restoredReal?.classList.contains('expanded'), false);
    assert.equal(restoredVirtual?.querySelector('.section-group-toggle')?.getAttribute('aria-expanded'), 'false');
    assert.equal(restoredReal?.querySelector('.section-group-toggle')?.getAttribute('aria-expanded'), 'false');

    restored.window.close();
    dom.window.close();
});
