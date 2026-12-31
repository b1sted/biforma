#!/usr/bin/env node
/**
 * scripts/render-og.ts
 *
 * Renders 1200x630 Open Graph PNG cards from <publicDir>/og-manifest.json.
 * The manifest is emitted by Hugo's optional OGManifest home output; this
 * script never rewrites HTML (head.html already points at the card URLs).
 *
 * Usage: node scripts/render-og.ts <path-to-public-dir> [--strict]
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import type { Browser, Page } from "puppeteer-core";
import { findOptionalAssetPath, findSystemChrome, parseCli } from "./lib/asset-locator.ts";
import type { CliOptions } from "./lib/asset-locator.ts";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(scriptDir, "..", ".cache/og");

const OG_TEMPLATE_VERSION = "1";
const CARD_WIDTH = 1200;
const CARD_HEIGHT = 630;

export interface OgManifestCard {
  kind?: unknown;
  output?: unknown;
  url?: unknown;
  title?: unknown;
  description?: unknown;
  eyebrow?: unknown;
  section?: unknown;
  author?: unknown;
  tags?: unknown;
  date?: unknown;
  readingTime?: unknown;
  difficulty?: unknown;
}

export interface OgManifest {
  site?: {
    title?: unknown;
    baseURL?: unknown;
    lang?: unknown;
  };
  default?: OgManifestCard;
  items?: OgManifestCard[];
}

interface NormalizedCard {
  kind: "default" | "article";
  title: string;
  description: string;
  eyebrow: string;
  section: string;
  author: string;
  initials: string;
  tags: string[];
  date: string;
  readingTime: string;
  difficulty: string;
  metaLine: string;
}

interface CardAssets {
  fontBase64: string | null;
  logoMarkup: string | null;
}

function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

export function truncateTo(value: string, max: number): string {
  const text = value.trim();
  const chars = Array.from(text);
  if (chars.length <= max) return chars.join("");
  if (max <= 1) return chars.slice(0, max).join("");
  return `${chars.slice(0, max - 1).join("").trimEnd()}…`;
}

export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "OG";
  const letters = words
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
  return letters || "OG";
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeTags(value: unknown, maxTags: number): string[] {
  if (!Array.isArray(value)) return [];
  const tags: string[] = [];
  for (const item of value) {
    const tag = truncateTo(toText(item).replace(/\s+/g, " "), 22);
    if (tag) tags.push(tag);
    if (tags.length >= maxTags) break;
  }
  return tags;
}

function formatReadingTime(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return `${value} min`;
  return toText(value).trim();
}

export function normalizeCard(card: OgManifestCard, fallbackAuthor: string): NormalizedCard {
  const kind: "default" | "article" = card.kind === "article" ? "article" : "default";
  const author = toText(card.author).trim() || fallbackAuthor || "Author";
  const date = toText(card.date).trim();
  const readingTime = formatReadingTime(card.readingTime);
  const difficulty = toText(card.difficulty).trim();
  const metaLine = [date, readingTime, difficulty].filter(Boolean).join(" · ");

  return {
    kind,
    title: toText(card.title).replace(/\s+/g, " ").trim() || "Untitled",
    description: truncateTo(toText(card.description).replace(/\s+/g, " "), 112),
    eyebrow: truncateTo(toText(card.eyebrow).replace(/\s+/g, " ").toUpperCase(), 64),
    section: truncateTo(toText(card.section).replace(/\s+/g, " "), 28),
    author,
    initials: initialsFor(author),
    tags: normalizeTags(card.tags, kind === "article" ? 3 : 4),
    date,
    readingTime,
    difficulty,
    metaLine,
  };
}

function normalizeOutputPath(output: unknown): string {
  const raw = toText(output).trim().replace(/^\/+/, "");
  if (!raw) throw new Error("OG manifest card is missing an output path");
  const normalized = path.posix.normalize(raw);
  if (normalized === "." || normalized.startsWith("../") || normalized.includes("/../")) {
    throw new Error(`Unsafe OG card output path: ${raw}`);
  }
  if (!normalized.toLowerCase().endsWith(".png")) {
    throw new Error(`OG card output must be a .png file: ${raw}`);
  }
  return normalized;
}

function readOptionalAsset(cli: CliOptions, relativePath: string): Buffer | null {
  const filePath = findOptionalAssetPath(cli, scriptDir, relativePath);
  if (!filePath) return null;
  try {
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}

function loadAssets(cli: CliOptions): CardAssets {
  // Font: assets/fonts/InterVariable.woff2 or static/fonts/InterVariable.woff2.
  const font = readOptionalAsset(cli, path.join("fonts", "InterVariable.woff2"));
  // Logo: assets/icons/logo.svg or static/icons/logo.svg; initials fallback.
  const logo = readOptionalAsset(cli, path.join("icons", "logo.svg"));
  let logoMarkup: string | null = null;
  if (logo) {
    const raw = logo.toString("utf8").trim();
    if (raw) {
      logoMarkup = raw.replace(/<\?xml[\s\S]*?\?>/i, "").replace(/<!DOCTYPE[\s\S]*?>/i, "").trim();
    }
  }
  return {
    fontBase64: font ? font.toString("base64") : null,
    logoMarkup,
  };
}

function renderBrandMark(card: NormalizedCard, assets: CardAssets): string {
  if (assets.logoMarkup) {
    return `<div class="og-logo">${assets.logoMarkup}</div>`;
  }
  return `<div class="og-logo og-logo-fallback" aria-hidden="true">${escapeHtml(card.initials)}</div>`;
}

function renderWatermark(card: NormalizedCard, assets: CardAssets): string {
  if (assets.logoMarkup) {
    return `<div class="og-watermark" aria-hidden="true">${assets.logoMarkup}</div>`;
  }
  return `<div class="og-watermark og-watermark-fallback" aria-hidden="true">${escapeHtml(card.initials)}</div>`;
}

export function buildCardHtml(
  card: NormalizedCard,
  siteTitle: string,
  assets: CardAssets,
): string {
  const fontFace = assets.fontBase64
    ? `@font-face{font-family:'InterVariable';src:url(data:font/woff2;base64,${assets.fontBase64}) format('woff2');font-weight:100 900;font-style:normal;font-display:block;}`
    : "";
  const brandMark = renderBrandMark(card, assets);
  const watermark = renderWatermark(card, assets);
  const eyebrow = card.eyebrow
    ? `<div class="og-eyebrow">${escapeHtml(card.eyebrow)}</div>`
    : "";
  const section = card.section
    ? `<span class="og-section">${escapeHtml(card.section)}</span>`
    : "";
  const description = card.description
    ? `<p class="og-description">${escapeHtml(card.description)}</p>`
    : "";
  const tags = card.tags.length
    ? `<div class="og-tags">${card.tags
        .map((tag) => `<span class="og-tag">#${escapeHtml(tag)}</span>`)
        .join("")}</div>`
    : "";
  const meta = card.metaLine
    ? `<div class="og-meta">${escapeHtml(card.metaLine)}</div>`
    : "";
  const brandName = escapeHtml(truncateTo(siteTitle.trim() || "Site", 48));
  const author = escapeHtml(truncateTo(card.author, 42));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
${fontFace}
*{box-sizing:border-box}
html,body{margin:0;padding:0;width:${CARD_WIDTH}px;height:${CARD_HEIGHT}px;overflow:hidden;background:#0b0c0e}
body{font-family:'InterVariable',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#f8fafc;-webkit-font-smoothing:antialiased}
.og-card{position:relative;width:${CARD_WIDTH}px;height:${CARD_HEIGHT}px;overflow:hidden;background-color:#0b0c0e;background-image:radial-gradient(circle at 88% 12%, rgba(92, 161, 241, 0.22), transparent 42%),radial-gradient(circle at 8% 92%, rgba(92, 161, 241, 0.14), transparent 40%)}
.og-card::before{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;background-image:linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);background-size:26px 26px}
.og-topbar{position:absolute;top:0;left:0;right:0;height:8px;z-index:4;background:linear-gradient(90deg, #5ca1f1 0%, #8cc5ff 50%, #5ca1f1 100%)}
.og-watermark{position:absolute;right:38px;bottom:18px;width:360px;height:360px;z-index:0;opacity:0.055;color:#5ca1f1;pointer-events:none;display:flex;align-items:center;justify-content:center}
.og-watermark svg{width:100%;height:100%;display:block}
.og-watermark-fallback{font-size:210px;font-weight:800;letter-spacing:-0.06em;line-height:1;color:#5ca1f1}
.og-content{position:relative;z-index:2;height:100%;display:flex;flex-direction:column;padding:54px 64px 44px}
.og-header{display:flex;align-items:center;justify-content:space-between;gap:28px;min-height:48px;margin-bottom:30px}
.og-brand{display:flex;align-items:center;gap:13px;min-width:0;color:#e8f1ff;font-size:20px;font-weight:700;letter-spacing:-0.01em}
.og-logo{width:42px;height:42px;flex:0 0 42px;display:flex;align-items:center;justify-content:center;color:#e8f1ff}
.og-logo svg{width:100%;height:100%;display:block}
.og-logo-fallback{width:42px;height:42px;border-radius:11px;border:1px solid rgba(92, 161, 241, 0.55);background:rgba(92, 161, 241, 0.18);color:#cfe4ff;font-size:15px;font-weight:800;letter-spacing:0.04em}
.og-brand-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.og-kicker{display:flex;align-items:center;gap:12px;min-width:0;justify-content:flex-end}
.og-section{font-size:15px;font-weight:600;color:#9ab4d4;padding:5px 10px;border:1px solid rgba(154, 180, 212, 0.28);border-radius:999px;white-space:nowrap}
.og-eyebrow{font-size:17px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#7fb5f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:620px}
.og-main{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:center}
.og-title{margin:0;font-size:76px;line-height:1.08;font-weight:800;letter-spacing:-0.035em;color:#f8fafc;overflow-wrap:anywhere;word-break:break-word}
.og-card[data-kind="article"] .og-title{font-size:60px}
.og-description{margin:22px 0 0;font-size:25px;line-height:1.42;color:#b9c5d4;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden}
.og-footer{margin-top:26px;display:flex;flex-direction:column;gap:16px}
.og-tags{display:flex;flex-wrap:wrap;gap:10px}
.og-tag{font-size:16px;font-weight:600;color:#b9d7fb;padding:6px 12px;border-radius:999px;background:rgba(92, 161, 241, 0.13);border:1px solid rgba(92, 161, 241, 0.28);white-space:nowrap}
.og-meta-row{display:flex;align-items:center;justify-content:space-between;gap:20px;min-width:0}
.og-author{display:flex;align-items:center;gap:10px;min-width:0;color:#dbe6f4;font-size:17px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.og-avatar{width:34px;height:34px;flex:0 0 34px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(92, 161, 241, 0.2);border:1px solid rgba(92, 161, 241, 0.48);color:#cfe4ff;font-size:12px;font-weight:800;letter-spacing:0.03em}
.og-meta{color:#8f9daf;font-size:17px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
</head>
<body data-card-kind="${card.kind}">
<div class="og-card" data-kind="${card.kind}">
  <div class="og-topbar"></div>
  ${watermark}
  <div class="og-content">
    <header class="og-header">
      <div class="og-brand">${brandMark}<span class="og-brand-name">${brandName}</span></div>
      <div class="og-kicker">${section}${eyebrow}</div>
    </header>
    <main class="og-main">
      <h1 class="og-title">${escapeHtml(card.title)}</h1>
      ${description}
    </main>
    <footer class="og-footer">
      ${tags}
      <div class="og-meta-row">
        <div class="og-author"><span class="og-avatar">${escapeHtml(card.initials)}</span><span>${author}</span></div>
        ${meta}
      </div>
    </footer>
  </div>
</div>
</body>
</html>`;
}

function hashAsset(data: Buffer | null): string {
  if (!data) return "none";
  return crypto.createHash("sha256").update(data).digest("hex");
}

function cacheKeyFor(
  card: NormalizedCard,
  siteTitle: string,
  outputPath: string,
  fontHash: string,
  logoHash: string,
): string {
  const payload = JSON.stringify([
    OG_TEMPLATE_VERSION,
    fontHash,
    logoHash,
    siteTitle,
    outputPath,
    card,
  ]);
  return crypto.createHash("sha256").update(payload).digest("hex");
}

async function renderWithBrowser(
  pending: Array<{ card: NormalizedCard; outPath: string; cachePath: string }>,
  siteTitle: string,
  assets: CardAssets,
): Promise<void> {
  let browser: Browser | null = null;
  try {
    browser = await puppeteer.launch({
      executablePath: findSystemChrome(),
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });
    const page: Page = await browser.newPage();
    await page.setViewport({ width: CARD_WIDTH, height: CARD_HEIGHT, deviceScaleFactor: 1 });

    for (const entry of pending) {
      const html = buildCardHtml(entry.card, siteTitle, assets);
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      await page.evaluate(async () => {
        if (document.fonts && typeof document.fonts.ready?.then === "function") {
          await document.fonts.ready;
        }

        function fitCard(): void {
          const main = document.querySelector<HTMLElement>(".og-main");
          const title = document.querySelector<HTMLElement>(".og-title");
          const description = document.querySelector<HTMLElement>(".og-description");
          if (!main || !title) return;

          const kind = document.body.dataset.cardKind === "article" ? "article" : "default";
          const fits = (): boolean => {
            const mainRect = main.getBoundingClientRect();
            const children = Array.from(main.children).filter(
              (child): child is HTMLElement =>
                child instanceof HTMLElement && getComputedStyle(child).display !== "none",
            );
            if (children.length === 0) return true;
            let top = Number.POSITIVE_INFINITY;
            let bottom = Number.NEGATIVE_INFINITY;
            for (const child of children) {
              const rect = child.getBoundingClientRect();
              top = Math.min(top, rect.top);
              bottom = Math.max(bottom, rect.bottom);
            }
            return top >= mainRect.top - 0.5 && bottom <= mainRect.bottom + 0.5;
          };

          let size = kind === "article" ? 60 : 76;
          title.style.fontSize = `${size}px`;
          while (!fits() && size > 42) {
            size -= 2;
            title.style.fontSize = `${size}px`;
          }
          if (!fits() && description) {
            description.style.display = "none";
          }
        }

        fitCard();
      });

      const png = await page.screenshot({
        type: "png",
        clip: { x: 0, y: 0, width: CARD_WIDTH, height: CARD_HEIGHT },
      });
      fs.mkdirSync(path.dirname(entry.cachePath), { recursive: true });
      fs.mkdirSync(path.dirname(entry.outPath), { recursive: true });
      fs.writeFileSync(entry.cachePath, png);
      fs.copyFileSync(entry.cachePath, entry.outPath);
    }
  } finally {
    if (browser) await browser.close();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const cli = parseCli(args);
  const publicDir = path.resolve(cli.publicDir);
  const manifestPath = path.join(publicDir, "og-manifest.json");

  if (!fs.existsSync(manifestPath)) {
    const message = `No og-manifest.json found in ${publicDir}; skipping Open Graph card render.`;
    if (strict) {
      console.error(`✗ ${message}`);
      process.exitCode = 1;
    } else {
      console.log(`ℹ️  ${message}`);
    }
    return;
  }

  const raw: unknown = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("og-manifest.json root must be a JSON object");
  }
  const manifest = raw as OgManifest;
  const siteTitle = toText(manifest.site?.title).trim() || "Site";
  const fallbackAuthor = toText(manifest.site?.title).trim() || "Author";

  const cards: OgManifestCard[] = [];
  if (manifest.default && typeof manifest.default === "object") cards.push(manifest.default);
  if (Array.isArray(manifest.items)) {
    for (const item of manifest.items) {
      if (item && typeof item === "object") cards.push(item);
    }
  }
  if (cards.length === 0) {
    console.log(`ℹ️  og-manifest.json in ${publicDir} has no cards to render.`);
    return;
  }

  const assets = loadAssets(cli);
  const fontHash = hashAsset(assets.fontBase64 ? Buffer.from(assets.fontBase64, "base64") : null);
  const logoHash = hashAsset(assets.logoMarkup ? Buffer.from(assets.logoMarkup, "utf8") : null);

  const entries = cards.map((card) => {
    const normalized = normalizeCard(card, fallbackAuthor);
    const outputPath = normalizeOutputPath(card.output);
    const outPath = path.join(publicDir, outputPath);
    const cachePath = path.join(
      CACHE_DIR,
      `${cacheKeyFor(normalized, siteTitle, outputPath, fontHash, logoHash)}.png`,
    );
    return { card: normalized, outPath, cachePath };
  });

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const pending: Array<{ card: NormalizedCard; outPath: string; cachePath: string }> = [];
  let cached = 0;
  for (const entry of entries) {
    if (fs.existsSync(entry.cachePath)) {
      fs.mkdirSync(path.dirname(entry.outPath), { recursive: true });
      fs.copyFileSync(entry.cachePath, entry.outPath);
      cached += 1;
    } else {
      pending.push(entry);
    }
  }

  if (pending.length === 0) {
    console.log(`✅ Open Graph cards: ${cached} up to date (cache).`);
    return;
  }

  await renderWithBrowser(pending, siteTitle, assets);
  console.log(
    `✅ Open Graph cards: rendered ${pending.length} PNG${pending.length === 1 ? "" : "s"}` +
      (cached ? `, reused ${cached} from cache.` : "."),
  );
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err: unknown) => {
    console.error("✗ Fatal error during Open Graph render:", err);
    process.exitCode = 1;
  });
}
