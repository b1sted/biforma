import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import { initSidebar, initSidebarToggles } from '../../assets/js/modules/sidebar.ts';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

function sidebarMarkup(): string {
    return `
        <button type="button" class="menu-toggle" aria-expanded="false">Menu</button>
        <div id="overlay"></div>
        <aside id="sidebar">
            <button type="button" class="sidebar-close">Close</button>
            <nav class="sidebar-nav">
                <section class="sidebar-block docs-nav-root" data-docs-root="docs">
                    <a class="sidebar-block-title docs-root-link" href="/docs/">Docs</a>
                    <ul class="sidebar-list">
                        <li class="sidebar-node sidebar-node--section">
                            <div class="sidebar-row sidebar-row--split">
                                <a class="sidebar-link" href="/docs/real/">Real Section</a>
                                <button type="button" class="sidebar-toggle" aria-expanded="false" aria-controls="real-list">
                                    <span class="sidebar-chevron"></span>
                                </button>
                            </div>
                            <ul class="sidebar-list sidebar-list--nested" id="real-list" data-collapsed="true">
                                <li class="sidebar-node sidebar-node--page">
                                    <a class="sidebar-link sidebar-link--nested" href="/docs/real/page/">Page</a>
                                </li>
                            </ul>
                        </li>
                        <li class="sidebar-node sidebar-node--group">
                            <button type="button" class="sidebar-row sidebar-group-toggle" aria-expanded="false" aria-controls="group-list">
                                <span class="sidebar-link-label">Virtual Group</span>
                            </button>
                            <ul class="sidebar-list sidebar-list--nested" id="group-list" data-collapsed="true">
                                <li class="sidebar-node sidebar-node--page">
                                    <a class="sidebar-link sidebar-link--nested" href="/docs/grouped/">Grouped</a>
                                </li>
                            </ul>
                        </li>
                    </ul>
                </section>
            </nav>
        </aside>
    `;
}

function setupDom(html: string, mobile = true): JSDOM {
    const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { url: 'https://example.org/docs/' });
    Object.assign(globalThis, {
        window: dom.window,
        document: dom.window.document,
        HTMLElement: dom.window.HTMLElement,
        Element: dom.window.Element,
        Node: dom.window.Node,
        MouseEvent: dom.window.MouseEvent,
    });
    Object.defineProperty(dom.window, 'matchMedia', {
        configurable: true,
        value: () => ({
            matches: mobile,
            media: '(max-width: 1024px)',
            addEventListener: () => {},
            removeEventListener: () => {},
        }),
    });
    return dom;
}

test('initSidebarToggles flips aria-expanded and hidden for split and group controls', () => {
    const dom = setupDom(sidebarMarkup());
    const { document } = dom.window;
    initSidebarToggles(document);
    // Calling twice must not bind duplicate listeners that cancel each other.
    initSidebarToggles(document);

    const toggle = document.querySelector<HTMLButtonElement>('.sidebar-toggle');
    const splitList = document.getElementById('real-list');
    assert.ok(toggle && splitList);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(splitList.hidden, true);

    toggle.click();
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(splitList.hidden, false);

    toggle.click();
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(splitList.hidden, true);

    const groupToggle = document.querySelector<HTMLButtonElement>('.sidebar-group-toggle');
    const groupList = document.getElementById('group-list');
    assert.ok(groupToggle && groupList);
    groupToggle.click();
    assert.equal(groupToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(groupList.hidden, false);

    groupToggle.click();
    assert.equal(groupToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(groupList.hidden, true);
    dom.window.close();
});

test('initSidebarToggles persists branch state and keeps the active branch expanded', () => {
    const dom = setupDom(sidebarMarkup());
    const firstDocument = dom.window.document;
    initSidebarToggles(firstDocument);
    const splitToggle = firstDocument.querySelector<HTMLButtonElement>('.sidebar-toggle');
    assert.ok(splitToggle);

    splitToggle.click();
    assert.equal(splitToggle.getAttribute('aria-expanded'), 'true');

    // A fresh page load restores the saved expanded branch.
    const restored = setupDom(sidebarMarkup());
    for (let i = 0; i < dom.window.sessionStorage.length; i += 1) {
        const key = dom.window.sessionStorage.key(i);
        if (key === null) continue;
        const value = dom.window.sessionStorage.getItem(key);
        if (value !== null) restored.window.sessionStorage.setItem(key, value);
    }
    initSidebarToggles(restored.window.document);
    const restoredToggle = restored.window.document.querySelector<HTMLButtonElement>('.sidebar-toggle');
    const restoredList = restored.window.document.getElementById('real-list');
    assert.ok(restoredToggle && restoredList);
    assert.equal(restoredToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(restoredList.hidden, false);

    // Save a collapsed state, then open a page whose active link lives inside
    // that branch: the active branch must stay expanded anyway.
    restoredToggle.click();
    assert.equal(restoredToggle.getAttribute('aria-expanded'), 'false');
    const activeMarkup = sidebarMarkup().replace(
        '<a class="sidebar-link sidebar-link--nested" href="/docs/real/page/">Page</a>',
        '<a class="sidebar-link sidebar-link--nested active" aria-current="page" href="/docs/real/page/">Page</a>',
    );
    const activeDom = setupDom(activeMarkup);
    for (let i = 0; i < restored.window.sessionStorage.length; i += 1) {
        const key = restored.window.sessionStorage.key(i);
        if (key === null) continue;
        const value = restored.window.sessionStorage.getItem(key);
        if (value !== null) activeDom.window.sessionStorage.setItem(key, value);
    }
    initSidebarToggles(activeDom.window.document);
    const activeToggle = activeDom.window.document.querySelector<HTMLButtonElement>('.sidebar-toggle');
    const activeList = activeDom.window.document.getElementById('real-list');
    assert.ok(activeToggle && activeList);
    assert.equal(activeToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(activeList.hidden, false);

    activeToggle.click();
    assert.equal(activeToggle.getAttribute('aria-expanded'), 'true', 'active branch must stay expanded');
    assert.equal(activeList.hidden, false);

    activeDom.window.close();
    restored.window.close();
    dom.window.close();
});

test('split link closes the mobile drawer while toggles keep it open', () => {
    const dom = setupDom(sidebarMarkup(), true);
    const { document, MouseEvent } = dom.window;
    initSidebar();

    const menuToggle = document.querySelector<HTMLButtonElement>('.menu-toggle');
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('overlay');
    const splitLink = document.querySelector<HTMLAnchorElement>('.sidebar-row--split .sidebar-link');
    const splitToggle = document.querySelector<HTMLButtonElement>('.sidebar-toggle');
    const groupToggle = document.querySelector<HTMLButtonElement>('.sidebar-group-toggle');
    assert.ok(menuToggle && sidebar && overlay && splitLink && splitToggle && groupToggle);

    splitLink.addEventListener('click', (event) => event.preventDefault());

    menuToggle.click();
    assert.equal(sidebar.classList.contains('open'), true);
    assert.equal(overlay.classList.contains('show'), true);

    splitToggle.click();
    assert.equal(sidebar.classList.contains('open'), true, 'split toggle must not close the drawer');
    groupToggle.click();
    assert.equal(sidebar.classList.contains('open'), true, 'group toggle must not close the drawer');

    splitLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    assert.equal(sidebar.classList.contains('open'), false, 'split link should close the drawer');
    assert.equal(overlay.classList.contains('show'), false);
    dom.window.close();
});

interface SidebarHtml {
    root: string;
    direct: string;
    grouped: string;
    realIndex: string;
    deepIndex: string;
    leaf: string;
}

function buildFixture(): SidebarHtml | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-sidebar-'));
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
title = "Sidebar tree test"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "docs"
`,
        );
        write('content/docs/_index.md', '---\ntitle: "Docs"\nweight: 1\nthemeMode: "docs"\n---\n');
        write('content/docs/direct.md', '---\ntitle: "Direct article"\nweight: 30\n---\nDirect.\n');
        write(
            'content/docs/grouped-b.md',
            '---\ntitle: "Grouped Alpha"\nweight: 15\ngroup: "virtual"\ngroup_title: "Virtual Group"\n---\nGrouped alpha.\n',
        );
        write(
            'content/docs/grouped-a.md',
            '---\ntitle: "Grouped Beta"\nweight: 25\ngroup: "virtual"\ngroup_title: "Virtual Group"\n---\nGrouped beta.\n',
        );
        write('content/docs/real/_index.md', '---\ntitle: "Real Section"\nweight: 10\n---\nReal section.\n');
        write(
            'content/docs/real/real-a.md',
            '---\ntitle: "Real Alpha"\nweight: 20\ngroup: "ignored"\ngroup_title: "Should not appear"\n---\nReal alpha.\n',
        );
        write(
            'content/docs/real/real-b.md',
            '---\ntitle: "Real Beta"\nweight: 15\ngroup: "ignored"\n---\nReal beta.\n',
        );
        write('content/docs/real/deep/_index.md', '---\ntitle: "Deep Section"\nweight: 5\n---\nDeep section.\n');
        write(
            'content/docs/real/deep/leaf.md',
            '---\ntitle: "Leaf Page"\nweight: 10\ngroup: "architecture"\n---\nLeaf page.\n',
        );

        const result = spawnSync(
            process.env.HUGO_BIN || 'hugo',
            [
                '--source', siteDir,
                '--themesDir', themesDir,
                '--theme', themeName,
                '--destination', outDir,
                '--gc',
                '--ignoreCache',
                '--panicOnWarning',
            ],
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        if (result.error && (result.error as NodeJS.ErrnoException).code === 'ENOENT') {
            fs.rmSync(siteDir, { recursive: true, force: true });
            return null;
        }
        assert.equal(result.status, 0, result.stderr || result.stdout);

        const read = (route: string): string => fs.readFileSync(path.join(outDir, route, 'index.html'), 'utf8');
        const html: SidebarHtml = {
            root: read('docs'),
            direct: read('docs/direct'),
            grouped: read('docs/grouped-b'),
            realIndex: read('docs/real'),
            deepIndex: read('docs/real/deep'),
            leaf: read('docs/real/deep/leaf'),
        };
        fs.rmSync(siteDir, { recursive: true, force: true });
        return html;
    } catch (error) {
        fs.rmSync(siteDir, { recursive: true, force: true });
        throw error;
    }
}

function parseSidebar(html: string): Document {
    return new JSDOM(html).window.document;
}

test('docs nav tree sorts a single level, keeps groups virtual, and caps depth at two', (t) => {
    const fixture = buildFixture();
    if (!fixture) {
        t.skip('hugo binary not available');
        return;
    }
    const html = fixture;
    const rootDoc = parseSidebar(html.root);
    const rootSection = rootDoc.querySelector<HTMLElement>('.docs-nav-root[data-docs-root="docs"]');
    assert.ok(rootSection, 'docs root wrapper missing data-docs-root');
    const rootLink = rootSection.querySelector<HTMLElement>('.docs-root-link');
    assert.ok(rootLink, 'docs root heading link missing');
    assert.equal(rootLink.textContent?.trim(), 'Docs');
    assert.equal(rootLink.getAttribute('aria-current'), 'page', 'root heading is current on its index');
    assert.equal(rootLink.querySelector('svg.ui-icon'), null, 'root heading must not render an icon');

    const topLevel = [...rootSection.querySelectorAll<HTMLElement>(':scope > .sidebar-list > .sidebar-node')];
    assert.deepEqual(
        topLevel.map((node) => ({
            kind: node.classList.contains('sidebar-node--section')
                ? 'section'
                : node.classList.contains('sidebar-node--group')
                    ? 'group'
                    : 'page',
            label: node.querySelector('.sidebar-link-label')?.textContent?.trim(),
        })),
        [
            { kind: 'section', label: 'Real Section' },
            { kind: 'group', label: 'Virtual Group' },
            { kind: 'page', label: 'Direct article' },
        ],
        'top-level sections/pages/groups share one weight-ordered list',
    );

    const realNode = topLevel[0];
    assert.ok(realNode);
    assert.ok(realNode.querySelector('.sidebar-row--split > .sidebar-link'), 'real section uses a split link row');
    const realToggle = realNode.querySelector<HTMLButtonElement>('.sidebar-toggle');
    assert.ok(realToggle && realToggle.getAttribute('aria-controls'), 'real section has a split toggle');
    const realList = realNode.querySelector<HTMLElement>(':scope > .sidebar-list--nested');
    assert.ok(realList);
    assert.equal(realToggle.getAttribute('aria-controls'), realList.id);
    assert.equal(realToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(realList.hidden, false, 'server HTML must not hide collapsed branches without JS');
    assert.equal(realList.getAttribute('data-collapsed'), 'true');

    const realChildren = [...realNode.querySelectorAll<HTMLElement>(':scope > .sidebar-list--nested > .sidebar-node')];
    assert.deepEqual(
        realChildren.map((node) => node.querySelector('.sidebar-link-label')?.textContent?.trim()),
        ['Deep Section', 'Real Beta', 'Real Alpha'],
    );
    assert.doesNotMatch(realNode.textContent || '', /Should not appear/, 'group front matter is ignored in real sections');
    const deepNode = realChildren[0];
    assert.ok(deepNode);
    assert.equal(deepNode.classList.contains('sidebar-node--section'), true);
    assert.equal(deepNode.querySelector('.sidebar-toggle'), null, 'level-2 section is a plain link, not a toggle');
    assert.equal(deepNode.querySelector('.sidebar-link--nested'), deepNode.querySelector('.sidebar-link'));
    assert.equal(deepNode.querySelector('ul'), null, 'no third list is created below level 2');

    const groupNode = topLevel[1];
    assert.ok(groupNode);
    const groupButton = groupNode.querySelector<HTMLButtonElement>('.sidebar-group-toggle');
    assert.ok(groupButton, 'virtual group toggles as a whole row button');
    assert.equal(groupButton.querySelector('.sidebar-link-label')?.textContent?.trim(), 'Virtual Group');
    assert.equal(groupButton.getAttribute('aria-expanded'), 'false');
    const groupList = groupNode.querySelector<HTMLElement>('.sidebar-list--nested');
    assert.ok(groupList);
    assert.equal(groupList.hidden, false, 'server HTML must not hide collapsed groups without JS');
    assert.equal(groupList.getAttribute('data-collapsed'), 'true');
    assert.deepEqual(
        [...groupList.querySelectorAll<HTMLElement>('.sidebar-node .sidebar-link-label')].map((el) => el.textContent?.trim()),
        ['Grouped Alpha', 'Grouped Beta'],
    );

    const direct = topLevel[2];
    assert.ok(direct);
    const directLink = direct.querySelector<HTMLElement>('.sidebar-link');
    assert.ok(directLink);
    assert.equal(directLink.classList.contains('sidebar-link--nested'), false);
    assert.equal(directLink.querySelector('svg.ui-icon'), null, 'article links have no icons');

    // Active branch on a real section index: only the exact section link is active.
    const realDoc = parseSidebar(html.realIndex);
    const realRootLink = realDoc.querySelector<HTMLElement>('.docs-nav-root[data-docs-root="docs"] .docs-root-link');
    assert.notEqual(realRootLink?.getAttribute('aria-current'), 'page');
    const realSplit = [...realDoc.querySelectorAll<HTMLElement>('.sidebar-node--section')]
        .find((node) => node.querySelector('.sidebar-link-label')?.textContent?.trim() === 'Real Section');
    assert.ok(realSplit);
    assert.equal(realSplit.querySelector('.sidebar-link')?.getAttribute('aria-current'), 'page');
    assert.equal(realSplit.querySelector('.sidebar-toggle')?.getAttribute('aria-expanded'), 'false');
    const realSplitList = realSplit.querySelector<HTMLElement>('.sidebar-list--nested');
    assert.equal(realSplitList?.hidden, false);
    assert.equal(realSplitList?.getAttribute('data-collapsed'), 'true');

    // Group page auto-expands its branch and highlights only the current page.
    const groupedDoc = parseSidebar(html.grouped);
    const groupedButton = groupedDoc.querySelector<HTMLElement>('.sidebar-group-toggle');
    assert.ok(groupedButton);
    assert.equal(groupedButton.getAttribute('aria-expanded'), 'true');
    const groupedList = groupedDoc.getElementById(groupedButton.getAttribute('aria-controls') || '');
    assert.ok(groupedList && !groupedList.hidden);
    assert.notEqual(groupedList.getAttribute('data-collapsed'), 'true');
    const groupedActive = groupedDoc.querySelector<HTMLElement>('.sidebar-link[aria-current="page"]');
    assert.equal(groupedActive?.querySelector('.sidebar-link-label')?.textContent?.trim(), 'Grouped Alpha');
    assert.equal(groupedDoc.querySelector('.docs-root-link')?.getAttribute('aria-current'), null);

    // Level-3 page: level-1 ancestor is expanded but not active; level-2 parent link is active.
    const leafDoc = parseSidebar(html.leaf);
    const leafRoot = leafDoc.querySelector<HTMLElement>('.docs-nav-root[data-docs-root="docs"]');
    assert.ok(leafRoot);
    assert.equal(leafRoot.querySelector('.docs-root-link')?.getAttribute('aria-current'), null);
    const leafSplit = [...leafRoot.querySelectorAll<HTMLElement>('.sidebar-node--section')]
        .find((node) => node.querySelector('.sidebar-row--split .sidebar-link-label')?.textContent?.trim() === 'Real Section');
    assert.ok(leafSplit);
    const leafSplitLink = leafSplit.querySelector('.sidebar-row--split .sidebar-link');
    assert.equal(leafSplitLink?.getAttribute('aria-current'), null, 'level-1 ancestor is not painted active');
    assert.equal(leafSplit.querySelector('.sidebar-toggle')?.getAttribute('aria-expanded'), 'true');
    const leafSplitList = leafSplit.querySelector<HTMLElement>(':scope > .sidebar-list--nested');
    assert.ok(leafSplitList && !leafSplitList.hidden);
    assert.notEqual(leafSplitList.getAttribute('data-collapsed'), 'true');
    const deepLink = leafSplitList.querySelector<HTMLElement>('.sidebar-node--section .sidebar-link');
    assert.equal(deepLink?.textContent?.trim(), 'Deep Section');
    assert.equal(deepLink?.classList.contains('active'), true, 'level-2 section is active for a deeper page');
    assert.equal(deepLink?.getAttribute('aria-current'), 'page');
    assert.equal(leafRoot.querySelectorAll('.sidebar-link.active').length, 1, 'only one active link');
    assert.equal(leafDoc.querySelectorAll('.sidebar-list--nested ul').length, 0, 'no third nested list is rendered');
    assert.equal(leafRoot.querySelectorAll('details').length, 0, 'legacy details markup is gone');

    // Level-2 section index is also active through exact equality.
    const deepIndexDoc = parseSidebar(html.deepIndex);
    const deepIndexLink = deepIndexDoc.querySelector<HTMLElement>('.sidebar-node--section .sidebar-node--section .sidebar-link');
    assert.equal(deepIndexLink?.getAttribute('aria-current'), 'page');
    assert.equal(deepIndexDoc.querySelectorAll('.sidebar-link.active').length, 1);

    // Direct root page link is current on its own page.
    const directDoc = parseSidebar(html.direct);
    const directActive = directDoc.querySelector<HTMLElement>('.sidebar-link[aria-current="page"]');
    assert.equal(directActive?.textContent?.trim(), 'Direct article');
    assert.equal(directDoc.querySelector('.docs-root-link')?.getAttribute('aria-current'), null);
});
