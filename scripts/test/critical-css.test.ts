import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');

function readCss(relativePath: string): string {
    return fs.readFileSync(path.join(themeRoot, relativePath), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
}

function normalizeDeclarations(body: string): string {
    return body
        .split(';')
        .map((part) => part.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .sort()
        .join('; ');
}

function ruleBody(css: string, selector: string): string {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'));
    assert.ok(match, `rule ${selector} not found`);
    return match[1] ?? '';
}

function mediaBlock(css: string, query: string, containingSelector: string): string {
    const needle = `@media (${query})`;
    let from = 0;
    while (from < css.length) {
        const start = css.indexOf(needle, from);
        if (start === -1) break;
        const open = css.indexOf('{', start);
        assert.notEqual(open, -1, `media query ${query} has no block`);
        let depth = 0;
        let end = -1;
        for (let i = open; i < css.length; i += 1) {
            if (css[i] === '{') depth += 1;
            else if (css[i] === '}') {
                depth -= 1;
                if (depth === 0) {
                    end = i;
                    break;
                }
            }
        }
        if (end === -1) throw new Error(`unterminated media query ${query}`);
        const block = css.slice(open + 1, end);
        if (block.includes(containingSelector)) return block;
        from = end + 1;
    }
    throw new Error(`media query ${query} with ${containingSelector} not found`);
}

function paddingBottom(body: string): string {
    const match = body.match(/padding-bottom\s*:\s*([^;]+);/);
    assert.ok(match, 'padding-bottom declaration not found');
    return (match[1] ?? '').trim();
}

test('critical.css mirrors .visually-hidden from base.css', () => {
    const base = readCss('assets/css/modules/base.css');
    const critical = readCss('assets/css/critical.css');
    assert.equal(
        normalizeDeclarations(ruleBody(critical, '.visually-hidden')),
        normalizeDeclarations(ruleBody(base, '.visually-hidden')),
        'critical.css .visually-hidden drifted from base.css',
    );
});

test('critical.css mirrors .page-header padding from page-header.css', () => {
    const pageHeader = readCss('assets/css/modules/page-header.css');
    const critical = readCss('assets/css/critical.css');

    assert.equal(
        paddingBottom(ruleBody(critical, '.page-header')),
        paddingBottom(ruleBody(pageHeader, '.page-header')),
        'desktop .page-header padding-bottom is out of sync',
    );
    assert.equal(paddingBottom(ruleBody(critical, '.page-header')), '10px');

    const pageHeaderMobile = mediaBlock(pageHeader, 'max-width: 768px', '.page-header');
    const criticalMobile = mediaBlock(critical, 'max-width: 768px', '.page-header');
    assert.equal(
        paddingBottom(ruleBody(criticalMobile, '.page-header')),
        paddingBottom(ruleBody(pageHeaderMobile, '.page-header')),
        'mobile .page-header padding-bottom is out of sync',
    );
    assert.equal(paddingBottom(ruleBody(criticalMobile, '.page-header')), '6px');
});

test('critical.css uses the shared container width token', () => {
    const critical = readCss('assets/css/critical.css');
    const body = ruleBody(critical, '.docs-container');
    assert.match(body, /max-width\s*:\s*var\(--container-max-width\)/);
    assert.doesNotMatch(body, /max-width\s*:\s*1400px/);
});
