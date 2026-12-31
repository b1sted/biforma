import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import { registerModal, unregisterModal } from '../../assets/js/modules/modal-manager.ts';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

function read(relativePath: string): string {
    return fs.readFileSync(path.join(themeRoot, relativePath), 'utf8');
}

function isEnoent(error: Error | undefined): boolean {
    return error !== undefined && 'code' in error && error.code === 'ENOENT';
}

function buildNoJsFixture(): { docs: string; tabs: string; about: string } | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-nojs-'));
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
title = "No-JS test"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "docs"

[markup.goldmark.renderer]
  unsafe = true
`,
        );
        write('content/docs/_index.md', '---\ntitle: "Docs"\nweight: 1\nthemeMode: "docs"\n---\n');
        write('content/docs/guide/_index.md', '---\ntitle: "Guide"\nweight: 10\n---\nGuide.\n');
        write('content/docs/guide/page.md', '---\ntitle: "Page"\nweight: 10\n---\nPage.\n');
        write(
            'content/docs/demo.md',
            `---
title: "Demo"
weight: 20
---

{{< tabs tabs="First,Second" >}}
First panel content.
<!-- tab -->
Second panel content.
{{< /tabs >}}

Inline {{< define term="Term" >}}short definition{{< /define >}} text.
`,
        );
        write(
            'content/about.md',
            `---
title: "About"
type: "about"
layout: "about"
tabs:
  title: "Projects"
  items:
    - id: "research"
      title: "Research"
      filter:
        field: "research"
        badge: "Research"
        show: "Show research"
        hide: "Hide research"
        showTitle: "Show research"
        hideTitle: "Hide research"
      items:
        - name: "Core project"
        - name: "Academic paper"
          research: true
---

Body.
`,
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
        return {
            docs: fs.readFileSync(path.join(outDir, 'docs', 'index.html'), 'utf8'),
            tabs: fs.readFileSync(path.join(outDir, 'docs', 'demo', 'index.html'), 'utf8'),
            about: fs.readFileSync(path.join(outDir, 'about', 'index.html'), 'utf8'),
        };
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
}

test('no-js CSS keeps docs branches, tabs, academic projects and inline definitions visible', () => {
    const layout = read('assets/css/modules/layout.css');
    assert.match(layout, /html\.js-enabled\s+\.sidebar-list\[data-collapsed="true"\]/);
    assert.match(layout, /html:not\(\.js-enabled\)\s+\.sidebar-list\[data-collapsed="true"\]/);
    assert.match(layout, /html:not\(\.js-enabled\)\s+\.sidebar-list\[hidden\]/);

    const docsNav = read('layouts/partials/docs-nav-list.html');
    assert.match(docsNav, /data-collapsed="true"/);
    assert.doesNotMatch(docsNav, /\$isNested\)\s*\(not \$expanded\)\s*\}\}\s*hidden/);

    const sidebarOverlay = read('assets/css/modules/sidebar-overlay.css');
    assert.match(sidebarOverlay, /html:not\(\.js-enabled\)\s+\.sidebar\s*\{[^}]*position:\s*static;[^}]*transform:\s*none;/s);
    assert.doesNotMatch(read('layouts/partials/sidebar.html'), /\binert\b/);

    const tabsCss = read('assets/css/modules/tabs.css');
    assert.match(tabsCss, /\.tab-panel\s*\{\s*display:\s*block;/);
    assert.match(tabsCss, /html\.js-enabled\s+\.tab-panel\s*\{[^}]*display:\s*none;/s);
    assert.match(tabsCss, /html\.js-enabled\s+\.tab-panel\.active\s*\{[^}]*display:\s*block;/s);
    assert.match(tabsCss, /html:not\(\.js-enabled\)\s+\.tab-panel\[data-tab-label\]::before/);

    const about = read('assets/css/modules/about.css');
    assert.match(about, /html\.js-enabled\s+\.projects-showcase:not\(\.show-academic\)\s+\.project-academic/);

    const defineCss = read('assets/css/modules/define.css');
    assert.match(defineCss, /\.define-inline-content\s*\{[^}]*display:\s*inline;/s);
    assert.match(defineCss, /html\.js-enabled\s+\.define-inline-content\s*\{[^}]*display:\s*none;/s);
    assert.doesNotMatch(read('layouts/shortcodes/define.html'), /class="define-inline-content"[^>]*aria-hidden/);

    assert.match(read('assets/js/theme-init.ts'), /classList\.add\(['"]js-enabled['"]\)/);
});

test('donation trigger buttons keep a working href fallback without JS', () => {
    const templates = [
        'layouts/partials/donation-actions.html',
        'layouts/partials/header-inner.html',
        'layouts/partials/footer.html',
        'layouts/partials/sidebar.html',
        'layouts/partials/menu-link.html',
    ];
    for (const file of templates) {
        const source = read(file);
        const buttons = [...source.matchAll(/<button\b[^>]*data-donation-open[^>]*>/g)].map((match) => match[0]);
        assert.deepEqual(buttons, [], `${file} still has a JS-only donation button without href`);
    }
    assert.match(read('layouts/partials/donation-actions.html'), /<a href="\{\{ \$fallbackURL \}\}"[^>]*data-donation-open="crypto"/);
});

test('server HTML has no hidden docs branches, tab panels or academic projects before JS runs', (t) => {
    const fixture = buildNoJsFixture();
    if (!fixture) {
        t.skip('hugo binary not available');
        return;
    }

    const docsDoc = new JSDOM(fixture.docs).window.document;
    assert.equal(docsDoc.documentElement.classList.contains('js-enabled'), false);
    assert.equal(docsDoc.querySelector('#sidebar')?.hasAttribute('inert'), false);
    const collapsed = [...docsDoc.querySelectorAll<HTMLElement>('.sidebar-list--nested')]
        .find((list) => list.getAttribute('data-collapsed') === 'true');
    assert.ok(collapsed, 'collapsed docs branch should be marked with data-collapsed');
    assert.equal(collapsed.hasAttribute('hidden'), false, 'collapsed branch must not ship hidden without JS');
    assert.equal(collapsed.querySelectorAll('a').length > 0, true);

    const tabsDoc = new JSDOM(fixture.tabs).window.document;
    const panels = [...tabsDoc.querySelectorAll<HTMLElement>('.tab-panel')];
    assert.equal(panels.length, 2);
    assert.equal(panels.every((panel) => !panel.hasAttribute('hidden')), true);
    assert.equal(tabsDoc.querySelectorAll('.tab-panel:not(.active)').length, 1);

    const inlineDef = tabsDoc.querySelector<HTMLElement>('.define-inline-content');
    assert.ok(inlineDef, 'inline definition missing');
    assert.equal(inlineDef.hasAttribute('aria-hidden'), false);
    assert.ok((inlineDef.textContent || '').includes('short definition'));

    const aboutDoc = new JSDOM(fixture.about).window.document;
    const academic = aboutDoc.querySelectorAll<HTMLElement>('.project-academic');
    assert.equal(academic.length, 1);
    assert.equal(academic[0]?.hasAttribute('hidden'), false);
});

test('modal manager isolates background containers while modals are open', () => {
    const dom = new JSDOM(
        `<!doctype html><html><body>
            <div class="header"></div>
            <div class="docs-wrapper"></div>
            <button class="scroll-top-btn" type="button">Top</button>
            <div id="modal-a"></div>
            <div id="modal-b"></div>
        </body></html>`,
        { url: 'https://example.org/' },
    );
    Object.assign(globalThis, {
        window: dom.window,
        document: dom.window.document,
        HTMLElement: dom.window.HTMLElement,
        Element: dom.window.Element,
        Node: dom.window.Node,
        KeyboardEvent: dom.window.KeyboardEvent,
        getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    });
    globalThis.__biformaModalManager = undefined;

    const header = dom.window.document.querySelector<HTMLElement>('.header');
    const docsWrapper = dom.window.document.querySelector<HTMLElement>('.docs-wrapper');
    const scrollTop = dom.window.document.querySelector<HTMLElement>('.scroll-top-btn');
    const modalA = dom.window.document.getElementById('modal-a');
    const modalB = dom.window.document.getElementById('modal-b');
    assert.ok(header && docsWrapper && scrollTop && modalA && modalB);

    registerModal({ id: 'search-modal', element: modalA });
    assert.equal(header.hasAttribute('inert'), true);
    assert.equal(docsWrapper.hasAttribute('inert'), true);
    assert.equal(docsWrapper.inert, true);
    assert.equal(scrollTop.hasAttribute('inert'), true);

    registerModal({ id: 'lightbox', element: modalB });
    unregisterModal('lightbox');
    assert.equal(docsWrapper.hasAttribute('inert'), true, 'background stays inert while another modal is open');

    unregisterModal('search-modal');
    assert.equal(docsWrapper.hasAttribute('inert'), false);
    assert.equal(docsWrapper.inert, false);
    assert.equal(header.hasAttribute('inert'), false);
    assert.equal(scrollTop.hasAttribute('inert'), false);
    dom.window.close();
});
