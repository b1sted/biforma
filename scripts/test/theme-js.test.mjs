import test from 'node:test';
import assert from 'node:assert/strict';

import { formatSearchExcerpt } from '../../assets/js/modules/search.js';
import {
    decodeURIComponentSafe,
    findActiveHeadingIndex,
    slugify,
} from '../../assets/js/modules/toc.js';
import { escapeHTML } from '../../assets/js/modules/license.js';

test('formatSearchExcerpt handles empty input', () => {
    assert.equal(formatSearchExcerpt(''), '');
    assert.equal(formatSearchExcerpt(null), '');
    assert.equal(formatSearchExcerpt(undefined), '');
});

test('formatSearchExcerpt converts inline and display math', () => {
    assert.equal(
        formatSearchExcerpt('The <mark>energy</mark> is $E=mc^2$'),
        'The <mark>energy</mark> is E=mc<sup>2</sup>',
    );
    assert.equal(formatSearchExcerpt('$$a \\times b$$'), 'a × b');
    assert.equal(
        formatSearchExcerpt('Inline $\\frac{a}{b}$ done'),
        'Inline (a)/(b) done',
    );
});

test('formatSearchExcerpt preserves currency and mark tags', () => {
    assert.equal(formatSearchExcerpt('Price $5 and $10'), 'Price $5 and $10');
    assert.equal(
        formatSearchExcerpt('Use <mark>mark</mark> tags'),
        'Use <mark>mark</mark> tags',
    );
});

test('decodeURIComponentSafe decodes valid input and preserves malformed hashes', () => {
    assert.equal(decodeURIComponentSafe('%D0%BF'), 'п');
    assert.equal(decodeURIComponentSafe('%E0%A4%A'), '%E0%A4%A');
    assert.equal(decodeURIComponentSafe('plain'), 'plain');
});

test('slugify normalizes headings', () => {
    assert.equal(slugify('Hello, World!'), 'hello-world');
    assert.equal(slugify('Привет, мир!'), 'привет-мир');
    assert.equal(slugify('  Trim Me  '), 'trim-me');
});

test('findActiveHeadingIndex finds the last heading above the activation line', () => {
    const sorted = [100, 300, 500];
    assert.equal(findActiveHeadingIndex([], true, 0), 0);
    assert.equal(findActiveHeadingIndex(sorted, true, 0), 0);
    assert.equal(findActiveHeadingIndex(sorted, true, 250), 1);
    assert.equal(findActiveHeadingIndex(sorted, true, 1000), 2);
    assert.equal(findActiveHeadingIndex(sorted, true, -50), 0);

    const unsorted = [500, 100, 300];
    assert.equal(findActiveHeadingIndex(unsorted, false, 0), 1);
    assert.equal(findActiveHeadingIndex(unsorted, false, 250), 2);
});

test('escapeHTML escapes markup for license permissions', () => {
    assert.equal(
        escapeHTML(`<a href="x">Tom & 'Jerry'</a>`),
        '&lt;a href=&quot;x&quot;&gt;Tom &amp; &#039;Jerry&#039;&lt;/a&gt;',
    );
    assert.equal(escapeHTML(null), '');
});
