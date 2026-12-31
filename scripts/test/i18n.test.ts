import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const themeRoot = path.resolve(testDir, '../..');
const i18nDir = path.join(themeRoot, 'i18n');
const layoutsDir = path.join(themeRoot, 'layouts');

function readKeys(file: string): Set<string> {
    const content = fs.readFileSync(file, 'utf8');
    const keys = new Set<string>();
    for (const line of content.split(/\r?\n/)) {
        const match = line.trim().match(/^\[([^\]]+)\]$/);
        if (match) {
            const key = match[1]?.trim();
            if (key) keys.add(key);
        }
    }
    return keys;
}

function walkFiles(dir: string): string[] {
    const files: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walkFiles(full));
        else if (entry.isFile()) files.push(full);
    }
    return files;
}

test('i18n/en.toml and i18n/ru.toml have identical key sets', () => {
    const enKeys = readKeys(path.join(i18nDir, 'en.toml'));
    const ruKeys = readKeys(path.join(i18nDir, 'ru.toml'));

    assert.ok(enKeys.size > 0, 'en.toml has no keys');

    const missingInRu = [...enKeys].filter((key) => !ruKeys.has(key)).sort();
    const missingInEn = [...ruKeys].filter((key) => !enKeys.has(key)).sort();

    assert.deepEqual(missingInRu, [], `keys missing in ru.toml: ${missingInRu.join(', ')}`);
    assert.deepEqual(missingInEn, [], `keys missing in en.toml: ${missingInEn.join(', ')}`);
});

test('every literal i18n key used in layouts exists in i18n catalogs', () => {
    const keys = new Set([
        ...readKeys(path.join(i18nDir, 'en.toml')),
        ...readKeys(path.join(i18nDir, 'ru.toml')),
    ]);
    const missing: string[] = [];
    const callPattern = /\bi18n\s+["']([^"']+)["']/g;

    for (const file of walkFiles(layoutsDir)) {
        const content = fs.readFileSync(file, 'utf8');
        let match: RegExpExecArray | null;
        while ((match = callPattern.exec(content))) {
            const key = match[1];
            if (key && !keys.has(key)) {
                missing.push(`${path.relative(themeRoot, file)}: ${key}`);
            }
        }
    }

    assert.deepEqual(missing, [], `missing i18n keys:\n${missing.join('\n')}`);
});

test('dynamic i18n key families assembled in layouts exist in both catalogs', () => {
    const catalogs = [
        ['en.toml', readKeys(path.join(i18nDir, 'en.toml'))],
        ['ru.toml', readKeys(path.join(i18nDir, 'ru.toml'))],
    ] as const;

    const expected = new Set<string>();

    // Vulnerability severity badges are built as vulnerability_severity_<level>.
    const severitySource = fs.readFileSync(path.join(layoutsDir, 'partials', 'about-severity.html'), 'utf8');
    for (const severity of ['critical', 'high', 'medium', 'low']) {
        assert.match(severitySource, new RegExp(`"${severity}"`), `about-severity.html does not normalize ${severity}`);
        expected.add(`vulnerability_severity_${severity}`);
    }
    assert.match(
        fs.readFileSync(path.join(layoutsDir, 'partials', 'about-card.html'), 'utf8'),
        /i18n\s+\(printf\s+"vulnerability_severity_%s"/,
    );

    // Social links resolve their labels through aria_<key> for the known set.
    const socialSource = fs.readFileSync(path.join(layoutsDir, 'partials', 'social-links.html'), 'utf8');
    const socialKeysMatch = socialSource.match(/\$i18nKeys\s*:=\s*slice\s+([^\n]+)/);
    assert.ok(socialKeysMatch, 'social-links.html $i18nKeys slice not found');
    const socialKeys = [...(socialKeysMatch[1] ?? '').matchAll(/"([^"]+)"/g)].map((match) => match[1] ?? '');
    assert.ok(socialKeys.length > 0, 'social-links.html $i18nKeys is empty');
    for (const key of socialKeys) expected.add(`aria_${key}`);

    // term-main.html selects its keys conditionally between category and tag.
    for (const key of [
        'category_notes_count',
        'tag_notes_count',
        'category_articles_title',
        'tag_articles_title',
    ]) {
        expected.add(key);
    }

    // Plurals rendered through printf (i18n "<key>" .count) .count.
    for (const key of [
        'blog_series_articles',
        'articles_count',
        'notes_count',
        'tag_notes_count',
        'category_notes_count',
    ]) {
        expected.add(key);
    }

    const missing: string[] = [];
    for (const [name, keys] of catalogs) {
        for (const key of expected) {
            if (!keys.has(key)) missing.push(`${name}: ${key}`);
        }
    }
    assert.deepEqual(missing, [], `missing dynamically assembled i18n keys:\n${missing.join('\n')}`);
});
