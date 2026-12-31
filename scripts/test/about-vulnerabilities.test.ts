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
title: "About"
type: "about"
layout: "about"
tabs:
  title: "Contributions"
  items:
    - id: "vulnerabilities"
      title: "Vulnerabilities"
      icon: "shield"
      sort: "severity"
      items:
        - name: "Low fixed item"
          severity: "low"
          state: "fixed"
          affected: "< 1.0.0"
          fixed: "1.0.0"
        - name: "Medium open item"
          severity: "moderate"
          state: "open"
        - name: "Critical fixed item"
          severity: "Critical"
          state: "fixed"
        - name: "High open item"
          severity: "high"
          state: "open"
        - name: "High rejected item"
          severity: "high"
          state: "closed"
          badge: "Closed"
          badge_icon: "caution"
          reason: "Not exploitable: \`@ConcurrencyLimit\` is singleton-only"
        - name: "Critical open item"
          severity: "critical"
          state: "open"
        - name: "Unknown severity item"
          state: "open"
    - id: "status"
      title: "Status"
      sort: "status"
      items:
        - name: "Still open"
          state: "open"
        - name: "Already fixed"
          state: "fixed"
        - name: "Merged work"
          state: "merged"
          badge: "Merged"
---

Body.
`;

function buildFixture(): string | null {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biforma-about-vuln-'));
    const outDir = path.join(siteDir, 'public');
    try {
        fs.mkdirSync(path.join(siteDir, 'content'), { recursive: true });
        fs.writeFileSync(
            path.join(siteDir, 'hugo.toml'),
            `baseURL = "https://test.example/"
title = "About test"
theme = "${themeName}"
disableKinds = ["taxonomy", "term", "sitemap", "robotsTXT"]

[params]
  themeMode = "docs"
`,
        );
        fs.writeFileSync(path.join(siteDir, 'content', 'about.md'), fixture);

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
        return fs.readFileSync(path.join(outDir, 'about', 'index.html'), 'utf8');
    } finally {
        fs.rmSync(siteDir, { recursive: true, force: true });
    }
}

function panelHtml(html: string, panelId: string): string {
    const start = html.indexOf(`id="${panelId}"`);
    assert.notEqual(start, -1, `panel ${panelId} not found`);
    const rest = html.slice(start);
    const nextPanel = rest.slice(1).search(/class="tab-panel/);
    return nextPanel === -1 ? rest : rest.slice(0, nextPanel + 1);
}

function cardTitles(panel: string): string[] {
    return [...panel.matchAll(/<h3 class="project-showcase-title">([^<]+)<\/h3>/g)]
        .map(([, title]) => title ?? '');
}

test('About vulnerability tabs sort by severity and render severity details', (t) => {
    const html = buildFixture();
    if (html === null) {
        t.skip('hugo binary not available');
        return;
    }

    const severityPanel = panelHtml(html, 'about-tab-vulnerabilities');
    assert.deepEqual(cardTitles(severityPanel), [
        'Critical open item',
        'Critical fixed item',
        'High open item',
        'High rejected item',
        'Medium open item',
        'Low fixed item',
        'Unknown severity item',
    ]);

    assert.match(severityPanel, /class="project-showcase-badge" data-severity="critical">Critical<\/span>/);
    assert.match(severityPanel, /class="project-showcase-badge" data-severity="high">High<\/span>/);
    assert.match(severityPanel, /class="project-showcase-badge" data-severity="medium">Medium<\/span>/);
    assert.match(severityPanel, /class="project-showcase-badge" data-severity="low">Low<\/span>/);
    assert.equal(
        (severityPanel.match(/project-showcase-badge/g) || []).length,
        6,
        'unknown severity items without an explicit badge should not get one',
    );

    const badgeSpans = [...severityPanel.matchAll(/<span class="project-showcase-badge"([^>]*)>([\s\S]*?)<\/span>/g)];
    const closedBadge = badgeSpans.find(([, , body]) => (body ?? '').includes('Closed'));
    assert.ok(closedBadge, 'explicit Closed status badge should be rendered');
    assert.doesNotMatch(closedBadge[1] ?? '', /data-severity/, 'explicit status badges should not inherit severity color');
    assert.equal(
        (severityPanel.match(/data-severity=/g) || []).length,
        5,
        'only generated severity badges should carry data-severity',
    );
    assert.doesNotMatch(html, /academic-badge/, 'status and severity badges should not use academic-badge');

    assert.match(severityPanel, /Affected:<\/span>\s*<span class="project-showcase-vuln-value">&lt; 1\.0\.0<\/span>/);
    assert.match(severityPanel, /Fixed in:<\/span>\s*<span class="project-showcase-vuln-value">1\.0\.0<\/span>/);
    assert.match(severityPanel, /Not exploitable: <code>@ConcurrencyLimit<\/code> is singleton-only/);
    assert.doesNotMatch(severityPanel, /`@ConcurrencyLimit`/);
    assert.match(html, /icons\.svg#icon-shield"/);

    const statusPanel = panelHtml(html, 'about-tab-status');
    assert.deepEqual(cardTitles(statusPanel), [
        'Already fixed',
        'Merged work',
        'Still open',
    ]);
    assert.match(statusPanel, /class="project-showcase-badge">Merged<\/span>/);
});
