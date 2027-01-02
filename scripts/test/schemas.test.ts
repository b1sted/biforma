import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAgainstSchema } from './schema-validator.ts';
import { formatSearchExcerpt, sanitizeSearchUrl, sanitizeTitle } from '../../assets/js/modules/search.ts';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const themesDir = path.dirname(themeRoot);
const themeName = path.basename(themeRoot);

function readJson(relativePath: string): unknown {
    return JSON.parse(fs.readFileSync(path.join(themeRoot, relativePath), 'utf8'));
}

function isEnoent(error: Error | undefined): boolean {
    return error !== undefined && 'code' in error && error.code === 'ENOENT';
}

function loadHugoExampleData(): Record<string, unknown> | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-schemas-'));
    const outDir = path.join(siteDir, 'public');
    try {
        fs.cpSync(path.join(themeRoot, 'exampleSite', 'data'), path.join(siteDir, 'data'), { recursive: true });
        fs.mkdirSync(path.join(siteDir, 'content'), { recursive: true });
        fs.mkdirSync(path.join(siteDir, 'layouts'), { recursive: true });
        fs.writeFileSync(path.join(siteDir, 'content', '_index.md'), '---\ntitle: "Schema data"\n---\n');
        fs.writeFileSync(path.join(siteDir, 'layouts', 'index.json'), '{{ hugo.Data | jsonify }}');
        fs.writeFileSync(
            path.join(siteDir, 'hugo.toml'),
            `baseURL = "https://schema.example/"
title = "Schema data"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT", "section"]

[outputs]
home = ["json"]
`,
        );
        const result = spawnSync(
            process.env.HUGO_BIN || 'hugo',
            ['--source', siteDir, '--destination', outDir, '--ignoreCache', '--panicOnWarning'],
            { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        );
        if (isEnoent(result.error)) return null;
        assert.equal(result.status, 0, result.stderr || result.stdout);
        const raw: unknown = JSON.parse(fs.readFileSync(path.join(outDir, 'index.json'), 'utf8'));
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new Error('Hugo data output is not a JSON object');
        }
        return raw as Record<string, unknown>;
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
}

test('shared KaTeX and Mermaid JSON configs match their schemas', () => {
    const cases: Array<[string, string]> = [
        ['schemas/config-katex.schema.json', 'assets/js/config/katex.json'],
        ['schemas/config-mermaid.schema.json', 'assets/js/config/mermaid.json'],
    ];
    for (const [schemaPath, dataPath] of cases) {
        const schema = readJson(schemaPath);
        const data = readJson(dataPath);
        assert.deepEqual(validateAgainstSchema(data, schema), [], `${dataPath} does not match ${schemaPath}`);
    }
});

test('listing JSON data files match their schema', () => {
    const schema = readJson('schemas/listings.schema.json');
    for (const file of ['listings_en.json', 'listings_ru.json']) {
        const data: unknown = JSON.parse(fs.readFileSync(path.join(themeRoot, 'exampleSite', 'data', file), 'utf8'));
        assert.deepEqual(validateAgainstSchema(data, schema), [], `${file} does not match listings.schema.json`);
    }
});

test('YAML data files in exampleSite/data match their schemas', (t) => {
    const data = loadHugoExampleData();
    if (data === null) {
        t.skip('hugo binary not available');
        return;
    }

    const cases: Array<{ key: string; schemaPath: string }> = [
        { key: 'donations', schemaPath: 'schemas/donations.schema.json' },
        { key: 'landing_en', schemaPath: 'schemas/landing.schema.json' },
        { key: 'landing_ru', schemaPath: 'schemas/landing.schema.json' },
        { key: 'licenses', schemaPath: 'schemas/licenses.schema.json' },
        { key: 'listings_en', schemaPath: 'schemas/listings.schema.json' },
        { key: 'listings_ru', schemaPath: 'schemas/listings.schema.json' },
    ];

    for (const { key, schemaPath } of cases) {
        assert.ok(key in data, `Hugo did not load data file ${key}`);
        const schema = readJson(schemaPath);
        assert.deepEqual(
            validateAgainstSchema(data[key], schema),
            [],
            `data/${key} does not match ${schemaPath}`,
        );
    }
});

test('schema validator reports invalid enum and missing fields', () => {
    const donationsSchema = readJson('schemas/donations.schema.json');
    const errors = validateAgainstSchema({ enabled: 'yes', qr: { level: 'extreme' } }, donationsSchema);
    assert.ok(errors.some((error) => error.includes('expected boolean')), 'enabled type error missing');
    assert.ok(errors.some((error) => error.includes('must be one of')), 'qr level enum error missing');

    const katexSchema = readJson('schemas/config-katex.schema.json');
    const katexErrors = validateAgainstSchema({}, katexSchema);
    assert.ok(katexErrors.some((error) => error.includes('missing required property "output"')));
});

test('license schema accepts localized titles with extended locale tags', () => {
    const schema = readJson('schemas/licenses.schema.json');
    const valid = {
        mit: {
            title: 'MIT License',
            title_ru: 'Лицензия MIT',
            'title_pt-br': 'Licença MIT',
            'title_zh-hans': 'MIT 许可证',
            text_en: 'MIT',
        },
    };
    assert.deepEqual(validateAgainstSchema(valid, schema), []);
    const invalid = validateAgainstSchema({ mit: { title: 'MIT', title_english: 'MIT' } }, schema);
    assert.ok(invalid.length > 0, 'invalid localized title key must be rejected');
});

test('landing schema accepts hero lightbox and string or object screenshots', () => {
    const schema = readJson('schemas/landing.schema.json');
    const valid = {
        hero: {
            title: 'Landing',
            image: {
                src: '/images/hero.webp',
                alt: 'Hero preview',
                caption: 'Preview',
                lightbox: false,
            },
        },
        showcase: {
            items: [
                { name: 'String shot', screenshot: '/images/one.webp' },
                { name: 'Object shot', screenshot: { src: '/images/two.webp', alt: 'Two' } },
            ],
        },
    };
    assert.deepEqual(validateAgainstSchema(valid, schema), []);
});

test('listings schema accepts url links and entries without a name', () => {
    const schema = readJson('schemas/listings.schema.json');
    const valid = {
        '/packages/': {
            path: '/packages/',
            entries: [
                { name: 'release.tar.gz', href: '/release.tar.gz' },
                { href: '/computed-name/' },
                { url: 'https://example.org/download/file.zip' },
                { name: 'named-url', url: '/named/' },
            ],
        },
    };
    assert.deepEqual(validateAgainstSchema(valid, schema), []);
    const invalid = validateAgainstSchema({
        '/packages/': { entries: [{ name: 'no-link' }] },
    }, schema);
    assert.ok(invalid.length > 0, 'entry without href or url must be rejected');
});

test('search helpers escape untrusted URLs, titles and excerpts', () => {
    assert.equal(sanitizeSearchUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeSearchUrl('  JaVaScRiPt:alert(1)'), '');
    assert.equal(sanitizeSearchUrl('data:text/html,<script>alert(1)</script>'), '');
    assert.equal(
        sanitizeSearchUrl('/docs/?q=" onmouseover="alert(1)'),
        '/docs/?q=&quot; onmouseover=&quot;alert(1)',
    );

    assert.equal(
        sanitizeTitle('A &amp; B &lt;script&gt;alert(1)&lt;/script&gt;'),
        'A &amp; B &lt;script&gt;alert(1)&lt;/script&gt;',
    );
    assert.equal(
        sanitizeTitle('<img src=x onerror=alert(1)>'),
        '&lt;img src=x onerror=alert(1)&gt;',
    );

    assert.equal(
        formatSearchExcerpt('<mark>ok</mark> <sup>2</sup> <sub>i</sub>'),
        '<mark>ok</mark> <sup>2</sup> <sub>i</sub>',
    );
    assert.equal(
        formatSearchExcerpt('<img src=x onerror=alert(1)>'),
        '&lt;img src=x onerror=alert(1)&gt;',
    );
    assert.equal(
        formatSearchExcerpt('<mark onclick="alert(1)">ok</mark><script>alert(2)</script>'),
        '&lt;mark onclick=&quot;alert(1)&quot;&gt;ok&lt;/mark&gt;&lt;script&gt;alert(2)&lt;/script&gt;',
    );
});

test('render-table.html drops unsafe table attributes through the allowlist', (t) => {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-table-attrs-'));
    const outDir = path.join(siteDir, 'public');
    try {
        fs.mkdirSync(path.join(siteDir, 'content'), { recursive: true });
        fs.writeFileSync(
            path.join(siteDir, 'hugo.toml'),
            `baseURL = "https://table.example/"
title = "Table attrs"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "docs"

[markup.goldmark.parser.attribute]
  block = true
  title = true
`,
        );
        fs.writeFileSync(
            path.join(siteDir, 'content', '_index.md'),
            `---
title: "Home"
---

| Key | Value |
|-----|-------|
| a | b |
{class="safe" #table-id style="color:red" onclick="alert(1)" onmouseover="alert(2)" data-safe="ok"}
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
        if (isEnoent(result.error)) {
            t.skip('hugo binary not available');
            return;
        }
        assert.equal(result.status, 0, result.stderr || result.stdout);
        const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
        const tableTag = html.match(/<table\b[^>]*>/)?.[0] ?? '';
        assert.match(tableTag, /class="safe"/);
        assert.match(tableTag, /id="table-id"/);
        assert.match(tableTag, /data-safe="ok"/);
        assert.doesNotMatch(tableTag, /style=/);
        assert.doesNotMatch(tableTag, /onclick=/);
        assert.doesNotMatch(tableTag, /onmouseover=/);
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
});

test('og-manifest schema validates the Open Graph card contract', () => {
    const schema = readJson('schemas/og-manifest.schema.json');
    const valid = {
        site: { title: 'Site', baseURL: 'https://example.org/', lang: 'en', avatar: 'avatar.svg' },
        default: {
            kind: 'default',
            output: 'og/default.png',
            url: '/',
            title: 'Site',
            description: 'Site description',
            eyebrow: 'Notes',
            section: 'Blog',
            author: 'Author',
            tags: ['one', 'two'],
            date: '',
            readingTime: '',
            difficulty: '',
        },
        items: [
            {
                kind: 'article',
                output: 'og/blog/post.png',
                url: '/blog/post/',
                title: 'Post',
                description: 'Summary',
                eyebrow: 'News · Updates',
                section: 'blog',
                author: 'Author',
                tags: ['one', 'two', 'three'],
                date: 'December 10, 2026',
                readingTime: '2 min read',
                difficulty: 'Intermediate',
            },
        ],
    };
    assert.deepEqual(validateAgainstSchema(valid, schema), []);

    const tooManyTags = {
        ...valid,
        items: [{ ...valid.items[0], tags: ['a', 'b', 'c', 'd'] }],
    };
    assert.ok(
        validateAgainstSchema(tooManyTags, schema).some((error) => error.includes('at most 3 items')),
        'article cards must reject more than three tags',
    );

    const badOutput = {
        ...valid,
        items: [{ ...valid.items[0], output: 'cards/post.jpg' }],
    };
    const outputErrors = validateAgainstSchema(badOutput, schema);
    assert.ok(outputErrors.some((error) => error.includes('does not match pattern')));

    const missingDifficulty = {
        ...valid,
        items: [{ ...valid.items[0], difficulty: undefined }],
    };
    const difficultyErrors = validateAgainstSchema(missingDifficulty, schema);
    assert.ok(difficultyErrors.some((error) => error.includes('expected string')));
});
