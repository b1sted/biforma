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
title: "Footnote regression"
sources:
  - id: test
    title: "Test Source"
---

Intro[^intro] and cite{{< cite "test" >}}.

{{< admonition type="note" title="Admonition" >}}
Admonition footnote[^adm] and again[^adm] and shared[^intro] and cite{{< cite "test" >}}.

| Col | Value |
|-----|-------|
| Cell[^table] | cite{{< cite "test" >}} |
{{< /admonition >}}

> [!NOTE]
> Alert footnote[^alert] and cite{{< cite "test" >}}.

| Col | Value |
|-----|-------|
| Footnote | Cell[^table] and cite{{< cite "test" >}} |
| Again | Cell2[^table] |

{{< tabs tabs="A,B" >}}
A footnote[^tabs] and cite{{< cite "test" >}}.
<!-- tab -->
B content.
{{< /tabs >}}

{{< details summary="Details[^det]" >}}
Details body[^tabs] and cite{{< cite "test" >}}.
{{< /details >}}

{{< define term="Term" >}}Def footnote[^def] and cite{{< cite "test" >}}.{{< /define >}}

{{< quote source="Author[^src]" >}}Quote footnote[^quote].{{< /quote >}}

{{< admonition type="warning" title="Local" >}}
Local[^local].

[^local]: Local definition.
{{< /admonition >}}

[^intro]: Intro footnote.
[^adm]: Admonition footnote.
[^alert]: Alert footnote.
[^table]: Table footnote.
[^det]: Details footnote.
[^tabs]: Tabs footnote.
[^def]: Define footnote.
[^quote]: Quote footnote.
[^src]: Source footnote.
`;

function buildFixture(): string | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-footnotes-'));
    const outDir = path.join(siteDir, 'public');
    try {
        fs.mkdirSync(path.join(siteDir, 'content', 'docs'), { recursive: true });
        fs.writeFileSync(
            path.join(siteDir, 'hugo.toml'),
            `baseURL = "https://test.example/"
title = "Footnote test"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "docs"

[markup.goldmark.renderer]
  unsafe = true
`,
        );
        fs.writeFileSync(path.join(siteDir, 'content', 'docs', '_index.md'), '---\ntitle: "Docs"\n---\n');
        fs.writeFileSync(path.join(siteDir, 'content', 'docs', 'footnotes.md'), fixture);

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
        return fs.readFileSync(path.join(outDir, 'docs', 'footnotes', 'index.html'), 'utf8');
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
}

test('footnotes and citations work in shortcodes and tables', (t) => {
    const html = buildFixture();
    if (html === null) {
        t.skip('hugo binary not available');
        return;
    }

    const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/);
    assert.ok(articleMatch, 'rendered article not found');
    const article = articleMatch[1] ?? '';

    assert.doesNotMatch(article, /\[\^[^\]]+\]/, 'unresolved footnote syntax left in article');
    assert.equal((article.match(/<div class="footnotes"/g) || []).length, 1, 'expected one shared footnotes block');

    const refs = [...article.matchAll(
        /<sup id="([^"]+)"><a href="#([^"]+)" class="footnote-ref"[^>]*>(\d+)<\/a><\/sup>/g,
    )].map(([, id, defId, num]) => ({ id: id ?? '', defId: defId ?? '', num: num ?? '' }));
    assert.equal(refs.length, 15, 'unexpected footnote reference count');

    const defIds = [...article.matchAll(/<li id="([^"]+)">/g)].map(([, id]) => id ?? '');
    assert.deepEqual(defIds, Array.from({ length: 10 }, (_, i) => `fn:${i + 1}`));
    assert.equal(new Set(refs.map((ref) => ref.id)).size, refs.length, 'footnote reference ids must be unique');

    const firstAppearance = [...new Set(refs.map((ref) => ref.defId))];
    assert.deepEqual(firstAppearance, defIds, 'footnote numbers must follow document order');
    for (const ref of refs) {
        assert.equal(ref.num, ref.defId.replace('fn:', ''));
    }

    const backlinks = [...article.matchAll(/<a href="#([^"]+)" class="footnote-backref"[^>]*>/g)]
        .map(([, href]) => href ?? '')
        .sort();
    assert.deepEqual(backlinks, refs.map((ref) => ref.id).sort(), 'each reference needs one backlink');

    assert.equal((article.match(/<p>Intro footnote\./g) || []).length, 1, 'shared footnote definition duplicated');
    assert.equal((article.match(/<p>Table footnote\./g) || []).length, 1, 'table footnote definition duplicated');
    assert.equal((article.match(/<p>Local definition\./g) || []).length, 1, 'local footnote definition missing');
    assert.match(article, /<h2 class="sources-title footnotes-title">Notes<\/h2>/);

    const citations = [...article.matchAll(/id="(cite-test-\d+)"/g)].map(([, id]) => id ?? '');
    assert.deepEqual(citations, Array.from({ length: 8 }, (_, i) => `cite-test-${i + 1}`));
    assert.equal((article.match(/class="source-backlink"/g) || []).length, 8);
});
