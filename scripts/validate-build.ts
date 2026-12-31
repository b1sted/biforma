#!/usr/bin/env node
/**
 * Validates built HTML pages for the theme's security-critical head output:
 * - the CSP meta tag exists and its script-src allows the inline theme
 *   bootstrap by exact SHA-256 hash;
 * - analytics origins are included only for the configured providers;
 * - local script/link/image/use references resolve to files in the build.
 *
 * Usage:
 *   node scripts/validate-build.ts <public-dir> [--analytics=ga,gtm,ym]
 *                                  [--allow-external-theme-init]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

interface ScriptTag {
    attrs: string;
    body: string;
}

let root = '';
let analyticsArg = '';
let allowExternalThemeInit = false;

for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--analytics=')) analyticsArg = arg.slice('--analytics='.length);
    else if (arg === '--allow-external-theme-init') allowExternalThemeInit = true;
    else if (!root) root = arg;
}

if (!root) {
    console.error('Usage: node scripts/validate-build.ts <public-dir> [--analytics=ga,gtm,ym] [--allow-external-theme-init]');
    process.exit(2);
}

root = path.resolve(root);
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    console.error(`Build directory not found: ${root}`);
    process.exit(2);
}

const providers = new Set(analyticsArg.split(',').map((v) => v.trim()).filter(Boolean));
const invalidProviders = [...providers].filter((p) => !['ga', 'gtm', 'ym'].includes(p));
if (invalidProviders.length) {
    console.error(`Unknown analytics providers: ${invalidProviders.join(', ')} (expected ga, gtm, ym)`);
    process.exit(2);
}

const wantsGa = providers.has('ga');
const wantsGtm = providers.has('gtm');
const wantsYm = providers.has('ym');

const SKIP_HTML = new Set(['offline.html']);
const failures: string[] = [];
let pagesChecked = 0;
let inlineHashesChecked = 0;
let assetRefsChecked = 0;

function walk(dir: string, out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (entry.name.endsWith('.html') && !SKIP_HTML.has(entry.name)) out.push(full);
    }
    return out;
}

function fail(rel: string, message: string): void {
    failures.push(`${rel}: ${message}`);
}

function decodeEntities(value: string): string {
    return value
        .replace(/&#x([0-9a-f]+);/gi, (_match: string, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#([0-9]+);/g, (_match: string, dec: string) => String.fromCodePoint(Number(dec)))
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
}

function extractCSP(html: string): string[] {
    const tags = html.match(/<meta\b[^>]*>/gi) || [];
    const matches: string[] = [];
    for (const tag of tags) {
        if (!/\bhttp-equiv\s*=\s*(?:"Content-Security-Policy"|'Content-Security-Policy'|Content-Security-Policy)/i.test(tag)) continue;
        const content = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        if (content) matches.push(decodeEntities(content[1] ?? content[2] ?? content[3] ?? ''));
    }
    return matches;
}

function parseCSP(value: string): Map<string, string[]> {
    const directives = new Map<string, string[]>();
    for (const part of value.split(';')) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const tokens = trimmed.split(/\s+/);
        const name = tokens[0];
        if (!name) continue;
        directives.set(name.toLowerCase(), tokens.slice(1));
    }
    return directives;
}

function hasDirectiveToken(directives: Map<string, string[]>, directive: string, exact: string): boolean {
    return (directives.get(directive) || []).includes(exact);
}

function anyTokenMatching(
    directives: Map<string, string[]>,
    predicate: (token: string, name: string) => boolean,
): boolean {
    for (const [name, tokens] of directives) {
        for (const token of tokens) {
            if (predicate(token, name)) return true;
        }
    }
    return false;
}

function extractScripts(html: string): ScriptTag[] {
    const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    const scripts: ScriptTag[] = [];
    let match: RegExpExecArray | null;
    while ((match = scriptRe.exec(html))) {
        scripts.push({ attrs: match[1] ?? '', body: match[2] ?? '' });
    }
    return scripts;
}

function isInlineThemeInit(body: string): boolean {
    return /localStorage\.getItem\(\s*["']theme["']\s*\)/.test(body) &&
        /setAttribute\(\s*["']data-theme["']/.test(body);
}

function validateCSP(rel: string, cspValue: string): Map<string, string[]> {
    const directives = parseCSP(cspValue);
    const scriptSrc = directives.get('script-src');
    if (!scriptSrc || !scriptSrc.length) {
        if (allowExternalThemeInit && (directives.get('default-src') || []).includes("'self'")) {
            return directives;
        }
        fail(rel, 'CSP has no script-src directive');
        return directives;
    }
    if (!scriptSrc.includes("'self'")) fail(rel, "CSP script-src is missing 'self'");
    if (!scriptSrc.includes("'wasm-unsafe-eval'")) fail(rel, "CSP script-src is missing 'wasm-unsafe-eval'");

    if (wantsGa || wantsGtm) {
        if (!hasDirectiveToken(directives, 'script-src', 'https://www.googletagmanager.com')) {
            fail(rel, 'analytics configured but script-src lacks https://www.googletagmanager.com');
        }
    } else {
        if (anyTokenMatching(directives, (token) => token.includes('googletagmanager.com'))) {
            fail(rel, 'GTM/GA origin present without googleAnalytics/googleTagManager');
        }
    }

    if (wantsGa) {
        if (!hasDirectiveToken(directives, 'script-src', 'https://www.google-analytics.com')) {
            fail(rel, 'googleAnalytics configured but script-src lacks https://www.google-analytics.com');
        }
        if (!hasDirectiveToken(directives, 'connect-src', 'https://analytics.google.com')) {
            fail(rel, 'googleAnalytics configured but connect-src lacks https://analytics.google.com');
        }
    } else {
        if (anyTokenMatching(directives, (token) => token.includes('google-analytics.com') || token.includes('analytics.google.com'))) {
            fail(rel, 'Google Analytics origin present without googleAnalytics');
        }
    }

    if (wantsGtm) {
        if (!hasDirectiveToken(directives, 'frame-src', 'https://www.googletagmanager.com')) {
            fail(rel, 'googleTagManager configured but frame-src lacks https://www.googletagmanager.com');
        }
    } else if (anyTokenMatching(directives, (token, name) => name === 'frame-src' && token.includes('googletagmanager.com'))) {
        fail(rel, 'Google Tag Manager frame-src present without googleTagManager');
    }

    if (wantsYm) {
        for (const token of ['https://mc.yandex.ru', 'https://yastatic.net']) {
            if (!hasDirectiveToken(directives, 'script-src', token)) {
                fail(rel, `yandexMetrika configured but script-src lacks ${token}`);
            }
        }
        for (const token of ['https://mc.yandex.ru', 'wss://mc.yandex.ru', 'wss://*.yandex.ru']) {
            if (!hasDirectiveToken(directives, 'connect-src', token)) {
                fail(rel, `yandexMetrika configured but connect-src lacks ${token}`);
            }
        }
        if (!hasDirectiveToken(directives, 'img-src', 'https://mc.yandex.ru')) {
            fail(rel, 'yandexMetrika configured but img-src lacks https://mc.yandex.ru');
        }
        if (!hasDirectiveToken(directives, 'frame-src', 'https://mc.yandex.ru')) {
            fail(rel, 'yandexMetrika configured but frame-src lacks https://mc.yandex.ru');
        }
    } else if (anyTokenMatching(directives, (token) => token.includes('yandex') || token.includes('yastatic'))) {
        fail(rel, 'Yandex origin present without yandexMetrika');
    }

    return directives;
}

function checkLocalAssetRefs(rel: string, html: string): void {
    const tagRe = /<(script|link|img|source|use)\b([^>]*)>/gi;
    let match: RegExpExecArray | null;
    while ((match = tagRe.exec(html))) {
        const attrs = match[2] ?? '';
        const attrRe = /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
        let attr: RegExpExecArray | null;
        while ((attr = attrRe.exec(attrs))) {
            const raw = attr[1] ?? attr[2] ?? attr[3] ?? '';
            if (!raw || raw.startsWith('#') || raw.startsWith('data:')) continue;
            const ref = decodeEntities(raw);
            if (/^(?:https?:)?\/\//i.test(ref) || /^(?:mailto:|tel:|javascript:)/i.test(ref)) continue;
            if (ref.startsWith('{{')) continue;
            const clean = ref.split(/[?#]/)[0] ?? '';
            if (!clean) continue;
            let target: string;
            try {
                target = clean.startsWith('/')
                    ? path.join(root, decodeURIComponent(clean))
                    : path.resolve(path.dirname(path.join(root, rel)), decodeURIComponent(clean));
            } catch {
                fail(rel, `malformed local asset URL ${raw}`);
                continue;
            }
            assetRefsChecked += 1;
            if (!fs.existsSync(target)) {
                fail(rel, `missing local asset ${raw}`);
            }
        }
    }
}

const htmlFiles = walk(root);
if (!htmlFiles.length) {
    console.error(`No HTML files found in ${root}`);
    process.exit(1);
}

for (const file of htmlFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const html = fs.readFileSync(file, 'utf8');
    // Hugo alias pages are tiny meta-refresh redirects without a full head.
    if (/\bhttp-equiv\s*=\s*(?:"refresh"|'refresh'|refresh)/i.test(html)) continue;
    pagesChecked += 1;

    const cspValues = extractCSP(html);
    const cspValue = cspValues[0];
    if (cspValues.length !== 1 || !cspValue) {
        fail(rel, `expected 1 CSP meta tag, found ${cspValues.length}`);
        continue;
    }
    const directives = validateCSP(rel, cspValue);

    const scripts = extractScripts(html);
    const inlineBootstrap = scripts.filter((s) => !/\bsrc\s*=/i.test(s.attrs) && isInlineThemeInit(s.body));
    const externalBootstrap = scripts.filter((s) => /\bsrc\s*=\s*["']?[^"'\s>]*theme-init/i.test(s.attrs));
    const inline = inlineBootstrap[0];
    const external = externalBootstrap[0];

    if (inline && inlineBootstrap.length === 1 && externalBootstrap.length === 0) {
        const body = inline.body;
        const digest = crypto.createHash('sha256').update(body, 'utf8').digest('base64');
        const expected = `'sha256-${digest}'`;
        if (!hasDirectiveToken(directives, 'script-src', expected)) {
            fail(rel, `CSP script-src does not allow the inline theme bootstrap hash ${expected}`);
        } else {
            inlineHashesChecked += 1;
        }
    } else if (inlineBootstrap.length === 0 && external && externalBootstrap.length === 1) {
        if (!allowExternalThemeInit) {
            fail(rel, 'theme-init is external; expected the inline CSP-hashed bootstrap');
        }
        if (!/\bintegrity\s*=/.test(external.attrs)) {
            fail(rel, 'external theme-init script is missing its integrity attribute');
        }
    } else {
        fail(rel, `expected exactly one theme bootstrap script, found inline=${inlineBootstrap.length}, external=${externalBootstrap.length}`);
    }

    checkLocalAssetRefs(rel, html);
}

const summary = [
    `pages=${pagesChecked}`,
    `inlineHashes=${inlineHashesChecked}`,
    `assetRefs=${assetRefsChecked}`,
    `analytics=${[...providers].join('+') || 'none'}`,
].join(', ');

if (failures.length) {
    console.error(`Build validation failed (${failures.length} issue${failures.length === 1 ? '' : 's'}; ${summary}):`);
    for (const failure of failures.slice(0, 60)) console.error(`  ✗ ${failure}`);
    if (failures.length > 60) console.error(`  … ${failures.length - 60} more`);
    process.exit(1);
}

console.log(`Build validation passed (${summary}).`);
