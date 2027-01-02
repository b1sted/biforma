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

const OG_TEMPLATE_VERSION = "3";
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
    avatar?: unknown;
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
}

interface CardAssets {
  fontBase64: string | null;
  logoMarkup: string | null;
  avatarDataUri: string | null;
}

export interface SiteInfo {
  title: string;
  brand: string;
  language: string;
  avatar: string;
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

function truncateDescription(value: string, max: number): string {
  const text = value.trim();
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  let cut = chars.slice(0, max).join("");
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > max * 0.55) cut = cut.slice(0, lastSpace);
  return `${cut.replace(/[\s.,;:!?—–-]+$/, "")}…`;
}

export function siteInfoFromManifest(manifest: OgManifest): SiteInfo {
  const title = toText(manifest.site?.title).trim() || "Site";
  const baseURL = toText(manifest.site?.baseURL).trim();
  let brand = title;
  if (baseURL) {
    try {
      brand = new URL(baseURL).hostname || baseURL;
    } catch {
      brand = baseURL;
    }
  }
  const language = toText(manifest.site?.lang).trim() || "en";
  const avatar = toText(manifest.site?.avatar).trim();
  return { title, brand, language, avatar };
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

  return {
    kind,
    title: toText(card.title).replace(/\s+/g, " ").trim() || "Untitled",
    description: truncateDescription(toText(card.description).replace(/\s+/g, " "), 112),
    eyebrow: truncateTo(toText(card.eyebrow).replace(/\s+/g, " ").toUpperCase(), 64),
    section: truncateTo(toText(card.section).replace(/\s+/g, " "), 28),
    author,
    initials: initialsFor(author),
    tags: normalizeTags(card.tags, kind === "article" ? 3 : 4),
    date,
    readingTime,
    difficulty,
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

function imageMimeType(filePath: string): string {
  switch (path.extname(filePath).toLowerCase()) {
    case ".svg":
      return "image/svg+xml";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".gif":
      return "image/gif";
    case ".webp":
      return "image/webp";
    case ".avif":
      return "image/avif";
    case ".bmp":
      return "image/bmp";
    case ".ico":
      return "image/x-icon";
    case ".tif":
    case ".tiff":
      return "image/tiff";
    default:
      return "image/png";
  }
}

function resolveAvatar(cli: CliOptions, avatar: string): string | null {
  const raw = avatar.trim();
  if (!raw) return null;
  if (/^(?:https?:\/\/|data:)/i.test(raw)) return raw;
  const relative = raw.replace(/^\/+/, "");
  if (!relative) return null;
  const filePath = findOptionalAssetPath(cli, scriptDir, relative);
  if (!filePath) return null;
  try {
    const data = fs.readFileSync(filePath);
    return `data:${imageMimeType(filePath)};base64,${data.toString("base64")}`;
  } catch {
    return null;
  }
}

function loadAssets(cli: CliOptions, siteInfo: SiteInfo): CardAssets {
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
    avatarDataUri: resolveAvatar(cli, siteInfo.avatar),
  };
}

function renderAvatar(card: NormalizedCard, assets: CardAssets): string {
  if (assets.avatarDataUri) {
    const src = escapeHtml(assets.avatarDataUri);
    return `<span class="og-avatar og-avatar-image"><img src="${src}" alt="" decoding="sync"></span>`;
  }
  return `<span class="og-avatar">${escapeHtml(card.initials)}</span>`;
}

function renderBrandMark(card: NormalizedCard, assets: CardAssets): string {
  if (assets.logoMarkup) {
    return `<span class="og-brand-mark">${assets.logoMarkup}</span>`;
  }
  return `<span class="og-brand-mark og-brand-mark-fallback" aria-hidden="true">${escapeHtml(card.initials)}</span>`;
}

function renderWatermark(card: NormalizedCard, assets: CardAssets): string {
  if (assets.logoMarkup) {
    return `<div class="og-watermark" aria-hidden="true">${assets.logoMarkup}</div>`;
  }
  return `<div class="og-watermark og-watermark-fallback" aria-hidden="true">${escapeHtml(card.initials)}</div>`;
}

export function buildCardHtml(
  card: NormalizedCard,
  siteInfo: SiteInfo,
  assets: CardAssets,
): string {
  const isDefault = card.kind === "default";
  const fontFace = assets.fontBase64
    ? `@font-face{font-family:'InterVariable';src:url(data:font/woff2;base64,${assets.fontBase64}) format('woff2');font-weight:100 900;font-style:normal;font-display:block;}`
    : "";
  const brandMark = renderBrandMark(card, assets);
  const watermark = renderWatermark(card, assets);
  const eyebrow = card.eyebrow
    ? `<div class="og-eyebrow">${escapeHtml(card.eyebrow)}</div>`
    : "";
  const sectionLabel = truncateTo(card.section || (isDefault ? siteInfo.brand : "Blog"), 28);
  const section = `<span class="og-pill"><span class="og-pill-dot"></span>${escapeHtml(sectionLabel)}</span>`;
  const description = card.description
    ? `<p class="og-desc">${escapeHtml(card.description)}</p>`
    : "";
  const tags = card.tags.length
    ? `<ul class="og-tags">${card.tags
        .map((tag) => `<li>#${escapeHtml(tag)}</li>`)
        .join("")}</ul>`
    : "";
  const meta = [card.date, card.readingTime, isDefault ? "" : card.difficulty]
    .filter(Boolean)
    .map((part) => escapeHtml(part))
    .join('<span class="og-sep">·</span>');
  const brandName = escapeHtml(truncateTo(siteInfo.brand, 48));
  const author = escapeHtml(truncateTo(card.author, 42));
  const avatar = renderAvatar(card, assets);

  return `<!doctype html>
<html lang="${escapeHtml(siteInfo.language)}">
<head>
<meta charset="utf-8">
<style>
  ${fontFace}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${CARD_WIDTH}px; height: ${CARD_HEIGHT}px; overflow: hidden; }
  body {
    font-family: 'InterVariable', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
    background: #0b0c0e;
    color: #f4f7fb;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .og-card {
    position: relative;
    width: ${CARD_WIDTH}px;
    height: ${CARD_HEIGHT}px;
    padding: 52px 72px 48px 76px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background:
      radial-gradient(820px 520px at 92% -12%, rgba(92, 161, 241, .24), transparent 64%),
      radial-gradient(680px 460px at -12% 112%, rgba(92, 161, 241, .11), transparent 62%),
      #0b0c0e;
  }
  .og-card::before {
    content: "";
    position: absolute;
    inset: 0;
    background-image: radial-gradient(rgba(255, 255, 255, .06) 1px, transparent 1px);
    background-size: 26px 26px;
    -webkit-mask-image: radial-gradient(ellipse 58% 68% at 68% 46%, #000 0%, transparent 100%);
    mask-image: radial-gradient(ellipse 58% 68% at 68% 46%, #000 0%, transparent 100%);
    pointer-events: none;
  }
  .og-card::after {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: linear-gradient(90deg, #5ca1f1 0%, rgba(92, 161, 241, .45) 42%, transparent 88%);
  }
  .og-watermark {
    position: absolute;
    right: 20px;
    top: 214px;
    width: 384px;
    color: #5ca1f1;
    opacity: .10;
    filter: drop-shadow(0 0 70px rgba(92, 161, 241, .40));
    pointer-events: none;
  }
  .og-watermark svg { display: block; width: 100%; height: auto; }
  .og-watermark-fallback {
    font-size: 240px;
    font-weight: 800;
    letter-spacing: -.06em;
    line-height: 1;
    text-align: center;
  }
  .og-top {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    height: 42px;
    flex: none;
  }
  .og-brand { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .og-brand-mark { width: 64px; height: 41px; color: #5ca1f1; flex: none; }
  .og-brand-mark svg { display: block; width: 100%; height: 100%; }
  .og-brand-mark-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 12px;
    border: 1px solid rgba(92, 161, 241, .48);
    background: rgba(92, 161, 241, .14);
    color: #cfe4ff;
    font-size: 16px;
    font-weight: 800;
    letter-spacing: .03em;
  }
  .og-brand-name {
    font-size: 21px;
    font-weight: 600;
    letter-spacing: -.015em;
    color: #eef3fa;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .og-pill {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 9px 17px;
    border-radius: 999px;
    border: 1px solid rgba(92, 161, 241, .28);
    background: rgba(92, 161, 241, .10);
    color: #a7cdf7;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: .13em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .og-pill-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #5ca1f1;
    box-shadow: 0 0 10px rgba(92, 161, 241, .9);
  }
  .og-main {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    justify-content: center;
    flex: 1;
    min-height: 0;
    max-width: 780px;
    padding: 22px 0 18px;
  }
  .og-eyebrow {
    font-size: 17px;
    font-weight: 650;
    line-height: 1.3;
    letter-spacing: .16em;
    text-transform: uppercase;
    color: #6db1ff;
    margin-bottom: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .og-title {
    font-size: ${isDefault ? 76 : 60}px;
    font-weight: 730;
    line-height: 1.08;
    letter-spacing: -.028em;
    color: #f7f9fc;
    max-height: ${isDefault ? 172 : 236}px;
    overflow: hidden;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }
  .og-desc {
    margin-top: 20px;
    font-size: 23px;
    font-weight: 420;
    line-height: 1.42;
    letter-spacing: -.005em;
    color: #9aa6b6;
    max-width: 720px;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  .og-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 22px;
    list-style: none;
  }
  .og-tags li {
    padding: 7px 15px;
    border-radius: 999px;
    border: 1px solid rgba(92, 161, 241, .22);
    background: rgba(92, 161, 241, .09);
    color: #a6cbf4;
    font-size: 16px;
    font-weight: 500;
    letter-spacing: .01em;
    white-space: nowrap;
  }
  .og-footer {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    flex: none;
    padding-top: 20px;
    border-top: 1px solid rgba(255, 255, 255, .075);
  }
  .og-author { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .og-avatar {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    flex: none;
    overflow: hidden;
    border-radius: 50%;
    border: 1px solid rgba(92, 161, 241, .32);
    background: radial-gradient(circle at 35% 25%, rgba(92, 161, 241, .30), rgba(92, 161, 241, .07));
    color: #7db8ff;
    font-size: 15px;
    font-weight: 650;
    letter-spacing: .02em;
  }
  .og-avatar-image img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .og-author-text {
    display: flex;
    align-items: baseline;
    gap: 9px;
    flex-wrap: wrap;
    font-size: 18px;
    color: #8d99a9;
    min-width: 0;
  }
  .og-author-name { font-size: 20px; font-weight: 600; color: #eaf0f8; letter-spacing: -.01em; }
  .og-sep { color: #4d5866; padding: 0 2px; }
  .og-domain {
    font-size: 19px;
    font-weight: 600;
    letter-spacing: -.01em;
    color: #5ca1f1;
    white-space: nowrap;
  }
</style>
</head>
<body>
  <div class="og-card" data-kind="${card.kind}">
    ${watermark}

    <header class="og-top">
      <div class="og-brand">
        ${brandMark}
        <span class="og-brand-name">${brandName}</span>
      </div>
      ${section}
    </header>

    <main class="og-main">
      ${eyebrow}
      <h1 class="og-title">${escapeHtml(card.title)}</h1>
      ${description}
      ${tags}
    </main>

    <footer class="og-footer">
      <div class="og-author">
        ${avatar}
        <span class="og-author-text">
          <span class="og-author-name">${author}</span>
          ${meta}
        </span>
      </div>
      <span class="og-domain">${brandName}</span>
    </footer>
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
  siteInfo: SiteInfo,
  outputPath: string,
  fontHash: string,
  logoHash: string,
  avatarHash: string,
): string {
  const payload = JSON.stringify([
    OG_TEMPLATE_VERSION,
    fontHash,
    logoHash,
    avatarHash,
    siteInfo,
    outputPath,
    card,
  ]);
  return crypto.createHash("sha256").update(payload).digest("hex");
}

async function renderWithBrowser(
  pending: Array<{ card: NormalizedCard; outPath: string; cachePath: string }>,
  siteInfo: SiteInfo,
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
      const html = buildCardHtml(entry.card, siteInfo, assets);
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      await page.evaluate(async () => {
        if (document.fonts && typeof document.fonts.ready?.then === "function") {
          await document.fonts.ready;
        }
        await Promise.all(
          Array.from(document.images).map((img) =>
            img.decode ? img.decode().catch(() => undefined) : Promise.resolve(),
          ),
        );

        const title = document.querySelector<HTMLElement>(".og-title");
        if (title) {
          let size = Number.parseFloat(getComputedStyle(title).fontSize) || 60;
          const min = 42;
          while (title.scrollHeight > title.clientHeight + 1 && size > min) {
            size -= 2;
            title.style.fontSize = `${size}px`;
          }
        }

        const main = document.querySelector<HTMLElement>(".og-main");
        const description = document.querySelector<HTMLElement>(".og-desc");
        if (main && description && main.scrollHeight > main.clientHeight + 1) {
          description.style.display = "none";
        }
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
  const siteInfo = siteInfoFromManifest(manifest);
  const fallbackAuthor = siteInfo.title || "Author";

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

  const assets = loadAssets(cli, siteInfo);
  const fontHash = hashAsset(assets.fontBase64 ? Buffer.from(assets.fontBase64, "base64") : null);
  const logoHash = hashAsset(assets.logoMarkup ? Buffer.from(assets.logoMarkup, "utf8") : null);
  const avatarHash = hashAsset(assets.avatarDataUri ? Buffer.from(assets.avatarDataUri, "utf8") : null);

  const entries = cards.map((card) => {
    const normalized = normalizeCard(card, fallbackAuthor);
    const outputPath = normalizeOutputPath(card.output);
    const outPath = path.join(publicDir, outputPath);
    const cachePath = path.join(
      CACHE_DIR,
      `${cacheKeyFor(normalized, siteInfo, outputPath, fontHash, logoHash, avatarHash)}.png`,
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

  await renderWithBrowser(pending, siteInfo, assets);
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
