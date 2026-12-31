import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

function isEnoent(error: Error | undefined): boolean {
    return error !== undefined && 'code' in error && error.code === 'ENOENT';
}

const fixture = `---
title: "Stage 3 compose"
sources:
  - id: s1
    author: "Natalie Weizenbaum et al."
    title: "PubGrub: Version solving"
    publisher: "Dart team"
    year: 2019
  - id: s2
    author: "Who?"
    title: "What?!"
    publisher: "OpenSSF"
    year: 2024
  - id: s3
    author: "No Dot…"
    title: "Done…"
    publisher: "Pub"
    year: 2025
---

Main paragraph[^page] with a page citation{{< cite "s1" >}}.

{{< compare >}}
  {{< compare-left title="Before" >}}
Compare text[^cmp] with a cite{{< cite "s2" >}}.
  {{< /compare-left >}}
  {{< compare-right title="After" >}}
Right text.
  {{< /compare-right >}}
{{< /compare >}}

{{< define term="Modal term" mode="modal" >}}
Modal paragraph[^modal-page] and local[^modal-local] and math $x^2$ plus cite{{< cite "s2" >}}.

{{< tabs tabs="One,Two" >}}
First tab content.
<!-- tab -->
Second tab content.
{{< /tabs >}}

| Key | Value |
|-----|-------|
| a | b |

{{< mermaid >}}
flowchart LR
  A --> B
{{< /mermaid >}}

\`\`\`js
const answer = 42;
\`\`\`

[^modal-local]: Local modal definition.
{{< /define >}}

[^page]: Page footnote.
[^cmp]: Compare footnote.
[^modal-page]: Page definition referenced only inside the modal.
`;

function buildFixture(): string | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-stage3-'));
    const outDir = path.join(siteDir, 'public');
    try {
        fs.mkdirSync(path.join(siteDir, 'content', 'docs'), { recursive: true });
        fs.writeFileSync(
            path.join(siteDir, 'hugo.toml'),
            `baseURL = "https://test.example/"
title = "Stage 3 test"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "docs"

[markup.goldmark.renderer]
  unsafe = true
`,
        );
        fs.writeFileSync(path.join(siteDir, 'content', 'docs', '_index.md'), '---\ntitle: "Docs"\n---\n');
        fs.writeFileSync(path.join(siteDir, 'content', 'docs', 'compose.md'), fixture);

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
        return fs.readFileSync(path.join(outDir, 'docs', 'compose', 'index.html'), 'utf8');
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
}

function decodeBase64(value: string): string {
    return Buffer.from(value, 'base64').toString('utf8');
}

function extractArticle(html: string): string {
    const match = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/);
    assert.ok(match, 'rendered article not found');
    return match[1] ?? '';
}

function collectIds(html: string): Set<string> {
    return new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id ?? ''));
}

function collectInternalHrefs(html: string): string[] {
    return [...html.matchAll(/\bhref="#([^"]+)"/g)].map(([, id]) => id ?? '');
}

test('compare panels support footnotes and citations; sources avoid double punctuation', (t) => {
    const html = buildFixture();
    if (html === null) {
        t.skip('hugo binary not available');
        return;
    }
    const article = extractArticle(html);

    const compareLeft = article.match(/<div class="code-compare-left">[\s\S]*?<div class="code-compare-content">([\s\S]*?)<\/div><\/div>/);
    assert.ok(compareLeft, 'compare-left content missing');
    const compareHtml = compareLeft[1] ?? '';
    assert.match(compareHtml, /class="footnote-ref"/, 'compare footnote reference missing');
    assert.match(compareHtml, /class="citation-ref"/, 'compare citation reference missing');
    assert.doesNotMatch(compareHtml, /&lt;p&gt;|&lt;a /, 'compare Markdown HTML is escaped');

    const pageFootnotes = article.match(/<div class="footnotes"[\s\S]*?<\/div>/);
    assert.ok(pageFootnotes, 'page footnotes block missing');
    const pageFootnoteHtml = pageFootnotes[0];
    assert.match(pageFootnoteHtml, /<h2 class="sources-title footnotes-title">Notes<\/h2>/);
    assert.match(pageFootnoteHtml, /Page footnote\./);
    assert.match(pageFootnoteHtml, /Compare footnote\./);
    assert.doesNotMatch(pageFootnoteHtml, /Local modal definition\./, 'modal-local footnote leaked to page');
    assert.doesNotMatch(pageFootnoteHtml, /referenced only inside the modal/, 'modal page-level footnote leaked to page');
    assert.match(pageFootnoteHtml, /class="backlink-icon"/, 'footnote backlinks are not SVG icons');
    assert.doesNotMatch(pageFootnoteHtml, /&#x21a9;|↩/, 'legacy text backlink still present');

    const pageSources = article.match(/<section class="article-sources"[\s\S]*?<\/section>/);
    assert.ok(pageSources, 'page sources block missing');
    const sourcesHtml = pageSources[0];
    assert.doesNotMatch(sourcesHtml, /et al\.\./, 'author with trailing period gets a second period');
    assert.doesNotMatch(sourcesHtml, /Who\?\./, 'author with question mark gets an extra period');
    assert.doesNotMatch(sourcesHtml, /What\?!\./, 'title with punctuation gets an extra period');
    assert.doesNotMatch(sourcesHtml, /Done…\./, 'title with ellipsis gets an extra period');
    assert.match(sourcesHtml, /PubGrub: Version solving\.<\/cite>/, 'normal title still gets its final period');
    assert.match(sourcesHtml, /class="source-backlink"[^>]*><svg/, 'source backlink is not an SVG icon');

    // Page citation count must ignore the modal citation of s2.
    const pageCites = [...sourcesHtml.matchAll(/class="source-backlink" href="#([^"]+)"/g)].map(([, id]) => id);
    assert.deepEqual(pageCites.sort(), ['cite-s1-1', 'cite-s2-1'].sort());
    const pageIds = collectIds(article.replace(/<template[\s\S]*?<\/template>/g, ''));
    for (const href of collectInternalHrefs(article.replace(/<template[\s\S]*?<\/template>/g, ''))) {
        assert.ok(pageIds.has(href), `page internal anchor #${href} has no target`);
    }
});

test('define modal carries self-contained local Notes/References, widgets and feature flags', (t) => {
    const html = buildFixture();
    if (html === null) {
        t.skip('hugo binary not available');
        return;
    }

    const templateMatch = html.match(/<template class="define-modal-template"[^>]*data-content="([^"]*)"/);
    assert.ok(templateMatch, 'define modal template missing');
    const modal = decodeBase64(templateMatch[1] ?? '');

    assert.match(modal, /class="define-modal-references reference-zone"/, 'modal reference zone missing');
    assert.match(modal, /class="define-modal-notes footnotes"/, 'local Notes block missing');
    assert.match(modal, /class="sources-title footnotes-title">Notes<\/h2>/, 'local Notes heading missing');
    assert.match(modal, /class="article-sources define-modal-sources"/, 'local References block missing');
    assert.match(modal, /class="sources-title"[^>]*>References<\/h2>/, 'local References heading missing');
    assert.match(modal, /Local modal definition\./, 'local modal-only definition missing');
    assert.match(modal, /referenced only inside the modal/, 'page-level definition referenced by modal missing');
    assert.match(modal, /class="backlink-icon"/, 'modal backlinks are not SVG icons');
    assert.doesNotMatch(modal, /class="footnote-ref"[^>]*>[^<]*\[\^/, 'unresolved modal footnote syntax');

    assert.match(modal, /class="code-tabs"/, 'tabs inside modal missing');
    assert.match(modal, /<table>/, 'table inside modal missing');
    assert.match(modal, /class="mermaid js-mermaid-lightbox"[^>]*data-diagram=/, 'mermaid inside modal missing');

    // Every local reference inside the modal resolves inside the modal only.
    const modalIds = collectIds(modal);
    for (const href of collectInternalHrefs(modal)) {
        assert.ok(modalIds.has(href), `modal anchor #${href} has no local target`);
        assert.ok(href.startsWith('bifm-'), `modal anchor #${href} is not namespaced`);
    }
    const pageIds = collectIds(html.replace(/<template[\s\S]*?<\/template>/g, ''));
    for (const id of modalIds) {
        assert.ok(!pageIds.has(id), `modal id ${id} collides with page ids`);
    }

    // Feature flags must be emitted even when the component is only in the modal.
    assert.match(html, /js\/define\.bundle\./);
    assert.match(html, /js\/lightbox\.bundle\./);
    assert.match(html, /js\/katex\.min\.js/);
    assert.match(html, /js\/auto-render\.min\.js/);
    assert.match(html, /js\/math-fallback\.bundle\./);
    assert.match(html, /fonts\/JetBrainsMono-subset\.woff2/);

    const featuresSource = fs.readFileSync(path.join(themeRoot, 'layouts', 'partials', 'page-features.html'), 'utf8');
    for (const flag of ['hasTabs', 'hasCode', 'hasLightbox', 'hasMath', 'hasMermaid']) {
        assert.match(featuresSource, new RegExp(`"${flag}"`), `page-features return is missing ${flag}`);
    }
});

test('shared Mermaid and KaTeX configs are the single source of truth', () => {
    const mermaidConfig = JSON.parse(fs.readFileSync(path.join(themeRoot, 'assets/js/config/mermaid.json'), 'utf8'));
    const katexConfig = JSON.parse(fs.readFileSync(path.join(themeRoot, 'assets/js/config/katex.json'), 'utf8'));
    const mermaidClient = fs.readFileSync(path.join(themeRoot, 'assets/js/modules/mermaid.ts'), 'utf8');
    const mermaidSsr = fs.readFileSync(path.join(themeRoot, 'scripts/render-mermaid.ts'), 'utf8');

    assert.equal(mermaidConfig.themes.dark.nodeBorder, '#8a8a8a');
    assert.equal(mermaidConfig.themes.dark.lineColor, '#9a9a9a');
    assert.match(mermaidClient, /config\/mermaid\.json/);
    assert.match(mermaidSsr, /with\s*\{\s*type:\s*["']json["']\s*\}/);
    assert.doesNotMatch(mermaidClient, /nodeBorder:\s*['"]#/);
    assert.doesNotMatch(mermaidSsr, /nodeBorder:\s*['"]#/);
    assert.match(mermaidSsr, /MERMAID_CONFIG/);
    assert.match(mermaidSsr, /define-modal-template/);
    assert.match(mermaidSsr, /BIFORMA_STATIC_DIR|HUGO_THEMES_DIR|--static-dir/);

    const renderMath = fs.readFileSync(path.join(themeRoot, 'scripts/render-math.ts'), 'utf8');
    const mathFallback = fs.readFileSync(path.join(themeRoot, 'assets/js/math-fallback.ts'), 'utf8');
    const defineJs = fs.readFileSync(path.join(themeRoot, 'assets/js/modules/define.ts'), 'utf8');
    const lightboxJs = fs.readFileSync(path.join(themeRoot, 'assets/js/modules/lightbox.ts'), 'utf8');

    assert.ok(Array.isArray(katexConfig.delimiters) && katexConfig.delimiters.length >= 4);
    const configSources: Array<[string, string]> = [
        ['render-math.ts', renderMath],
        ['math-fallback.ts', mathFallback],
        ['define.ts', defineJs],
        ['lightbox.ts', lightboxJs],
    ];
    for (const [name, source] of configSources) {
        assert.doesNotMatch(source, /delimiters:\s*\[/, `${name} duplicates KaTeX delimiters`);
        assert.doesNotMatch(source, /htmlExtension/, `${name} duplicates KaTeX strict config`);
    }
    assert.match(renderMath, /katex\.json/);
    assert.match(renderMath, /with\s*\{\s*type:\s*["']json["']\s*\}/);
    assert.match(mathFallback, /katex-config\.ts/);
    assert.match(defineJs, /hydrate\.ts/);
    assert.match(lightboxJs, /katex-config\.ts/);
    assert.match(renderMath, /BIFORMA_STATIC_DIR|HUGO_THEMES_DIR|--static-dir/);
});

test('shared modal manager, hydrate and clipboard are wired into feature modules', () => {
    const root = path.join(themeRoot, 'assets/js/modules');
    const read = (name: string): string => fs.readFileSync(path.join(root, name), 'utf8');

    for (const name of ['define.ts', 'lightbox.ts', 'license.ts', 'search.ts', 'donation.ts']) {
        assert.match(read(name), /modal-manager\.ts/, `${name} must use the shared modal manager`);
    }
    for (const name of ['code-copy.ts', 'compare.ts', 'donation.ts']) {
        assert.match(read(name), /clipboard\.ts/, `${name} must use the shared clipboard module`);
    }
    assert.doesNotMatch(read('lightbox.ts'), /fixMermaidForeignObjects/);
    assert.match(read('define.ts'), /hydrateContainer\(/);
    assert.match(fs.readFileSync(path.join(themeRoot, 'assets/js/main.ts'), 'utf8'), /hydrateContainer/);
    assert.match(fs.readFileSync(path.join(root, 'hydrate.ts'), 'utf8'), /initResponsiveTables|initTabs|renderMathIn|resolveEquationRefs/);
});
