import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');

function read(relativePath: string): string {
    return fs.readFileSync(path.join(themeRoot, relativePath), 'utf8');
}

function css(relativePath: string): string {
    return read(relativePath).replace(/\/\*[\s\S]*?\*\//g, '');
}

function ruleBody(source: string, selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = source.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'));
    assert.ok(match, `rule ${selector} not found`);
    return match[1] ?? '';
}

function mediaBlock(source: string, query: string, containingSelector: string): string {
    const needle = `@media (${query})`;
    let from = 0;
    while (from < source.length) {
        const start = source.indexOf(needle, from);
        if (start === -1) break;
        const open = source.indexOf('{', start);
        assert.notEqual(open, -1, `media query ${query} has no block`);
        let depth = 0;
        let end = -1;
        for (let i = open; i < source.length; i += 1) {
            if (source[i] === '{') depth += 1;
            else if (source[i] === '}') {
                depth -= 1;
                if (depth === 0) {
                    end = i;
                    break;
                }
            }
        }
        if (end === -1) throw new Error(`unterminated media query ${query}`);
        const block = source.slice(open + 1, end);
        if (block.includes(containingSelector)) return block;
        from = end + 1;
    }
    throw new Error(`media query ${query} with ${containingSelector} not found`);
}

test('flex children shrink and wrap long titles without pushing controls', () => {
    const donationText = ruleBody(css('assets/css/modules/donation.css'), '.donation-text');
    assert.match(donationText, /min-width:\s*0/);
    assert.match(donationText, /overflow-wrap:\s*anywhere|word-break:\s*break-word/);

    const codeLanguage = ruleBody(css('assets/css/modules/code.css'), '.code-language');
    assert.match(codeLanguage, /min-width:\s*0/);
    assert.match(codeLanguage, /overflow:\s*hidden|text-overflow:\s*ellipsis/);

    const modalSource = css('assets/css/modules/modal.css');
    const modalTitleMatch = modalSource.match(/\.modal-title,\s*\.define-modal-title,\s*\.donation-modal-header h2\s*\{([^}]*)\}/);
    assert.ok(modalTitleMatch, 'modal title rule missing');
    assert.match(modalTitleMatch[1] ?? '', /min-width:\s*0/);
    assert.match(modalTitleMatch[1] ?? '', /overflow-wrap:\s*anywhere|word-break:\s*break-word/);

    const navboxTitle = ruleBody(css('assets/css/modules/section-navbox.css'), '.section-navbox-title');
    assert.match(navboxTitle, /min-width:\s*0/);
    assert.match(navboxTitle, /overflow-wrap:\s*anywhere|word-break:\s*break-word/);
});

test('focus rings are not clipped by rounded overflow containers', () => {
    const toc = css('assets/css/modules/toc.css');
    assert.match(toc, /\.toc-inline-toggle:focus-visible,\s*\.toc-inline-nav a:focus-visible\s*\{[^}]*outline-offset:\s*-2px;/s);

    const code = css('assets/css/modules/code.css');
    assert.match(code, /\.code-block-wrapper pre:focus-visible[^{]*\{[^}]*outline-offset:\s*-2px;/s);

    const tables = css('assets/css/modules/tables.css');
    const tableRule = ruleBody(tables, '.article table');
    assert.match(tableRule, /overflow:\s*visible/);
    assert.match(tables, /\.article table :focus-visible,\s*\.article table:focus-visible\s*\{[^}]*outline-offset:\s*-2px;/s);

    const sectionPage = css('assets/css/modules/section-page.css');
    assert.match(sectionPage, /\.article-card:focus-within/);
    assert.match(sectionPage, /\.blog-bento-card:focus-within/);
    assert.match(sectionPage, /:has\(\.article-card-title a:focus-visible\)/);

    const about = css('assets/css/modules/about.css');
    assert.match(about, /\.about-projects-header \.academic-toggle:has\(input:focus-visible\)/);
});

test('Mermaid accessibility attributes stay in sync between SSR and client', () => {
    const client = read('assets/js/modules/mermaid.ts');
    assert.match(client, /svgEl\.setAttribute\('role',\s*'img'\)/);
    assert.match(client, /aria-labelledby/);
    assert.match(client, /diagramLabel/);

    const ssr = read('scripts/render-mermaid.ts');
    assert.match(ssr, /setAttribute\("role",\s*"img"\)/);
    assert.match(ssr, /aria-labelledby/);
    assert.match(ssr, /aria-describedby/);
    assert.match(ssr, /\["aria-labelledby",\s*"aria-describedby"\]/);

    const shortcode = read('layouts/shortcodes/mermaid.html');
    assert.match(shortcode, /class="mermaid js-mermaid-lightbox"\s+role="button"\s+tabindex="0"\s+aria-haspopup="dialog"/);
    assert.match(shortcode, /i18n "lightbox_open_diagram"/);
});

test('touch target extensions do not overlap neighbouring links or markers', () => {
    const pageHeader = css('assets/css/modules/page-header.css');
    const breadcrumbAfter = pageHeader.match(/\.breadcrumb::after\s*\{([^}]*)\}/);
    assert.ok(breadcrumbAfter, 'breadcrumb touch extension missing');
    const inset = (breadcrumbAfter[1] ?? '').match(/inset:\s*(-?[\d.]+)px\s+(-?[\d.]+)px/);
    assert.ok(inset, 'breadcrumb inset missing');
    assert.ok(Math.abs(Number(inset[2])) <= 3.5, `breadcrumb horizontal expansion too wide: ${inset[2]}px`);
    assert.ok(Math.abs(Number(inset[1])) >= 15, 'breadcrumb vertical expansion must preserve a 44px target');

    const references = css('assets/css/modules/references.css');
    const markerBlock = references.match(/\.article a\.footnote-ref::after,[\s\S]*?\.define-modal-body a\.citation-ref::after\s*\{([^}]*)\}/);
    assert.ok(markerBlock, 'reference marker touch extension missing');
    const markerBody = markerBlock[1] ?? '';
    const left = Number((markerBody.match(/left:\s*(-?[\d.]+)px/) ?? [])[1]);
    const right = Number((markerBody.match(/right:\s*(-?[\d.]+)px/) ?? [])[1]);
    assert.ok(Math.abs(left) >= 2 && Math.abs(left) <= 3, `marker left overhang ${left}px outside -2..-3px`);
    assert.ok(Math.abs(right) >= 2 && Math.abs(right) <= 3, `marker right overhang ${right}px outside -2..-3px`);
    assert.match(markerBody, /height:\s*44px/);
    assert.doesNotMatch(markerBody, /width:\s*44px/);

    const toc = css('assets/css/modules/toc.css');
    const mobileToc = mediaBlock(toc, 'max-width: 1024px', '.toc-inline-nav a');
    assert.match(mobileToc, /\.toc-inline-nav a\s*\{[^}]*min-height:\s*44px;/s);
    assert.match(mobileToc, /\.toc-inline-nav ul ul a\s*\{[^}]*min-height:\s*44px;/s);
});

test('!important stays within the budget outside @media print', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith('.css')) files.push(full);
        }
    };
    walk(path.join(themeRoot, 'assets', 'css'));
    let count = 0;
    for (const file of files) {
        const source = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        const masked = source.split('');
        const re = /@media\s+print\s*\{/g;
        let match: RegExpExecArray | null;
        while ((match = re.exec(source))) {
            const open = source.indexOf('{', match.index);
            let depth = 0;
            for (let i = open; i < source.length; i += 1) {
                if (source[i] === '{') depth += 1;
                else if (source[i] === '}') {
                    depth -= 1;
                    if (depth === 0) {
                        for (let j = match.index; j <= i; j += 1) masked[j] = ' ';
                        break;
                    }
                }
            }
        }
        count += (masked.join('').match(/!important/g) || []).length;
    }
    assert.ok(count <= 20, `!important outside @media print increased to ${count}`);
});
