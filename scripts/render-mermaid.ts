#!/usr/bin/env node
/**
 * scripts/render-mermaid.ts
 *
 * Pre-renders Mermaid diagrams to static SVG at build time, reproducing
 * EXACTLY what assets/js/modules/mermaid.ts does in the browser:
 *   - decodes the base64 diagram source from data-diagram
 *   - uses the same themeVariables for light/dark
 *   - applies the same post-render sizing (viewBox/scale -> max-width)
 *   - keeps .mermaid.js-mermaid-lightbox intact for lightbox.ts
 *
 * Difference from the client: it renders BOTH themes at build time and lets
 * CSS toggle between them via [data-theme], so switching the theme requires
 * no JS re-render and there is zero flash of wrong colors on load.
 *
 * Elements that fail to render keep their original data-diagram attribute
 * and are left WITHOUT data-rendered="true", so the client-side script
 * (assets/js/modules/mermaid.ts) transparently renders them as a fallback.
 *
 * Usage: node scripts/render-mermaid.ts <path-to-public-dir>
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import puppeteer from "puppeteer-core";
import type { Page } from "puppeteer-core";
import MERMAID_CONFIG_RAW from "../assets/js/config/mermaid.json" with { type: "json" };
import { findAssetPath, findSystemChrome, parseCli, walk } from "./lib/asset-locator.ts";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(scriptDir, "..", ".cache", "mermaid");

type ThemeVariant = "light" | "dark";

// Asset lookup honors BIFORMA_STATIC_DIR, HUGO_THEMES_DIR and --static-dir via lib/asset-locator.ts.

// Shared source of truth with assets/js/modules/mermaid.ts, so SSR output
// matches the client-side render pixel-for-pixel.
const MERMAID_CONFIG: BiformaMermaidConfig = MERMAID_CONFIG_RAW;

function buildMermaidConfig(variant: string): Record<string, unknown> {
  const themeVariant: ThemeVariant = variant === "light" ? "light" : "dark";
  return {
    ...MERMAID_CONFIG.options,
    theme: MERMAID_CONFIG.themeNames[themeVariant],
    themeVariables: { ...MERMAID_CONFIG.themes[themeVariant] },
    fontFamily: MERMAID_CONFIG.fontFamily,
  };
}



function decodeDiagram(base64: string | null): string {
  if (!base64) return "";
  return Buffer.from(base64, "base64").toString("utf-8").trim();
}

// Bump this whenever the SVG post-processing logic below changes so stale
// cached SVGs are re-rendered even when Mermaid and the config stayed intact.
const POSTPROCESS_VERSION = 2;

let configVersion = "";

// Folded into the cache key so any change to buildMermaidConfig() (theme
// variables, htmlLabels, etc.) invalidates stale cached SVGs automatically
// instead of silently reusing them. MERMAID_JS and ELK_JS are folded in as
// well: updating either vendored runtime must expire every cached SVG, and
// the post-processing version covers changes to the SVG rewrite pipeline.
function initConfigVersion(mermaidJs: string, elkJs: string): void {
  configVersion = crypto
    .createHash("sha1")
    .update(JSON.stringify([buildMermaidConfig("light"), buildMermaidConfig("dark")]))
    .update("\u0000")
    .update(mermaidJs)
    .update("\u0000")
    .update(elkJs)
    .update("\u0000")
    .update(String(POSTPROCESS_VERSION))
    .digest("hex")
    .slice(0, 12);
}

function cacheKeyFor(variant: string, source: string): string {
  return crypto.createHash("sha1").update(`${configVersion}\u0000${variant}\u0000${source}`).digest("hex");
}

function readCache(variant: string, source: string): string | null {
  const p = path.join(CACHE_DIR, `${cacheKeyFor(variant, source)}.svg`);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
}

function writeCache(variant: string, source: string, svg: string): void {
  fs.writeFileSync(path.join(CACHE_DIR, `${cacheKeyFor(variant, source)}.svg`), svg);
}

// SVG post-processing below mirrors the sizing tail of renderMermaidElement()
// in mermaid.ts: baseWidth = viewBox width, falling back to any inline
// max-width; final max-width = baseWidth * data-scale (default 1).

function getViewBoxWidth(svgEl: Element): number {
  const vb = svgEl.getAttribute("viewBox");
  if (!vb) return 0;
  const parts = vb.trim().split(/\s+/).map(Number);
  const width = parts[2];
  return parts.length === 4 && width !== undefined && !Number.isNaN(width) ? width : 0;
}

function getInlineMaxWidth(svgEl: Element): number {
  const style = svgEl.getAttribute("style") || "";
  const match = style.match(/max-width:\s*([\d.]+)px/);
  const width = match?.[1];
  return width !== undefined ? parseFloat(width) : NaN;
}

function setStyleProp(svgEl: Element, prop: string, value: string): void {
  const style = svgEl.getAttribute("style") || "";
  const cleaned = style
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith(`${prop}:`))
    .join("; ");
  svgEl.setAttribute("style", `${cleaned}${cleaned ? "; " : ""}${prop}: ${value}`);
}

/**
 * Mermaid occasionally emits negative stroke-dasharray values (for example
 * `stroke-dasharray: -4 4` on edge paths), which browsers treat as invalid and
 * may render as a solid or distorted line. Replace just the offending
 * declaration with `stroke-dasharray: none;`.
 */
export function sanitizeEdgeDasharray(svgEl: Element): void {
  svgEl.querySelectorAll('path[style*="dasharray"]').forEach((pathEl) => {
    const style = pathEl.getAttribute("style") || "";
    if (!/dasharray\s*:[^;]*-\d/.test(style)) return;
    const remaining = style
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part && !/dasharray\s*:/i.test(part))
      .join("; ");
    pathEl.setAttribute("style", `${remaining}${remaining ? "; " : ""}stroke-dasharray: none;`);
  });
}

// Strips CSS rules Mermaid always emits into <style>, regardless of whether
// this specific diagram uses them:
//   - .error-icon/.error-text: styling for a failed render; if we got this
//     far the render already succeeded, so this is always dead code.
//   - @keyframes edge-animation-frame/dash + .edge-animation-slow/fast: only
//     needed by diagrams with an animated edge (`e1@{ animate: true }`).
//     Kept only when such a class actually appears in the SVG body.
function stripDeadMermaidCss(svgEl: Element): void {
  const styleEl = svgEl.querySelector("style");
  if (!styleEl) return;

  let css = styleEl.textContent || "";

  css = css.replace(/[^{}]*\.error-(?:icon|text)\s*\{[^{}]*\}/g, "");

  // Check actual diagram elements via class attribute, not styleEl's own
  // textContent — the <style> block's text always contains the literal
  // rule ".edge-animation-slow{...}", so a substring check against
  // innerHTML would false-positive on every diagram, animated or not.
  const usesAnimatedEdge = svgEl.querySelector('[class*="edge-animation-"]') !== null;

  if (!usesAnimatedEdge) {
    css = css.replace(/@keyframes\s+(?:edge-animation-frame|dash)\s*\{[^{}]*\{[^{}]*\}\s*\}/g, "");
    css = css.replace(/[^{}]*\.edge-animation-(?:slow|fast)\s*\{[^{}]*\}/g, "");
  }

  styleEl.textContent = css.trim();
}

export function postProcessSvg(
  rawSvg: string,
  scaleAttr: string | null,
  captionId: string | null,
  diagramLabel: string,
): string {
  const namespaced = namespaceSvgIds(rawSvg);
  const dom = new JSDOM(`<div>${namespaced}</div>`);
  const svgEl = dom.window.document.querySelector("svg");
  if (!svgEl) return rawSvg;

  // .mermaid-diagram-svg (see assets/css/modules/mermaid.css) owns
  // display/margin/transparent background and edge-label color. It's set
  // on the <svg> itself, not a .mermaid ancestor, so the styling survives
  // lightbox.ts cloning this node into #lightbox-media outside the
  // .mermaid container.
  svgEl.classList.add("mermaid-diagram-svg");
  stripDeadMermaidCss(svgEl);
  sanitizeEdgeDasharray(svgEl);

  const viewBoxWidth = getViewBoxWidth(svgEl);
  const inlineMax = getInlineMaxWidth(svgEl);
  const baseWidth = viewBoxWidth > 0 ? viewBoxWidth : (!Number.isNaN(inlineMax) && inlineMax > 0 ? inlineMax : 0);

  const scaleFactor = parseFloat(scaleAttr || "");
  const factor = !Number.isNaN(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;

  if (baseWidth > 0) {
    setStyleProp(svgEl, "max-width", `${baseWidth * factor}px`);
    setStyleProp(svgEl, "width", "100%");
  } else {
    setStyleProp(svgEl, "max-width", "100%");
  }

  // Accessibility: if the diagram has a caption (figcaption from the
  // shortcode / render-codeblock.html), link the SVG to it via
  // aria-labelledby instead of duplicating the text, so it stays correct
  // if the caption is edited later. Falls back to a generic aria-label
  // when there's no caption.
  svgEl.setAttribute("role", "img");
  if (captionId) {
    svgEl.setAttribute("aria-labelledby", captionId);
  } else if (!svgEl.hasAttribute("aria-label") && diagramLabel) {
    svgEl.setAttribute("aria-label", diagramLabel);
  }

  return svgEl.outerHTML;
}

let renderCounter = 0;
let namespaceCounter = 0;

// Namespacing SVG ids matters here specifically: a page embeds BOTH the
// light and dark variant of every diagram (plus possibly several diagrams),
// and Mermaid's internal <clipPath>/<marker> ids aren't guaranteed unique
// across render() calls. url(#id) resolves GLOBALLY against the whole
// document regardless of display:none, so a visible SVG can end up
// referencing a clipPath from a hidden (other-theme) variant with different
// dimensions, producing an inexplicable clip. Renaming every id per SVG
// before insertion avoids that collision entirely.
const URL_REF_ATTRS = ["clip-path", "mask", "fill", "stroke", "marker-start", "marker-mid", "marker-end", "filter"];

function namespaceSvgIds(svgString: string): string {
  namespaceCounter++;
  const prefix = `mmd-ns-${namespaceCounter}-`;

  const dom = new JSDOM(`<div>${svgString}</div>`);
  const svgEl = dom.window.document.querySelector("svg");
  if (!svgEl) return svgString;

  const idMap = new Map<string, string>();
  svgEl.querySelectorAll("[id]").forEach((el) => {
    const oldId = el.getAttribute("id");
    if (!oldId) return;
    const newId = prefix + oldId;
    idMap.set(oldId, newId);
    el.setAttribute("id", newId);
  });

  if (idMap.size === 0) return svgString;

  const rewriteUrlRefs = (value: string): string =>
    value.replace(/url\(#([^)]+)\)/g, (m: string, id: string) => (idMap.has(id) ? `url(#${idMap.get(id) ?? id})` : m));

  svgEl.querySelectorAll("*").forEach((el) => {
    URL_REF_ATTRS.forEach((attr) => {
      const val = el.getAttribute(attr);
      if (val && val.includes("url(#")) {
        el.setAttribute(attr, rewriteUrlRefs(val));
      }
    });

    const style = el.getAttribute("style");
    if (style && style.includes("url(#")) {
      el.setAttribute("style", rewriteUrlRefs(style));
    }

    ["href", "xlink:href"].forEach((attr) => {
      const val = el.getAttribute(attr);
      if (val && val.startsWith("#")) {
        const id = val.slice(1);
        const mapped = idMap.get(id);
        if (mapped) el.setAttribute(attr, `#${mapped}`);
      }
    });

    ["aria-labelledby", "aria-describedby"].forEach((attr) => {
      const val = el.getAttribute(attr);
      if (!val) return;
      const rewritten = val
        .trim()
        .split(/\s+/)
        .map((id) => idMap.get(id) ?? id)
        .join(" ");
      if (rewritten) el.setAttribute(attr, rewritten);
    });
  });

  return svgEl.outerHTML;
}

async function renderVariant(page: Page, source: string, variant: ThemeVariant): Promise<string> {
  const cached = readCache(variant, source);
  if (cached) return cached;

  renderCounter++;
  const id = `mermaid-ssr-${variant}-${renderCounter}`;
  const config = buildMermaidConfig(variant);

  const svg = await page.evaluate(
    async (args: { source: string; id: string; config: Record<string, unknown> }) => {
      const mermaid = window.mermaid;
      if (!mermaid) throw new Error("Mermaid runtime is unavailable");
      mermaid.initialize(args.config);
      const { svg: rendered } = await mermaid.render(args.id, args.source);
      return rendered;
    },
    { source, id, config }
  );

  writeCache(variant, source, svg);
  return svg;
}

function hasMermaidInHtml(html: string): boolean {
  if (html.includes('class="mermaid') && html.includes("data-diagram=")) return true;
  if (!html.includes("define-modal-template")) return false;
  const dom = new JSDOM(html);
  return [...dom.window.document.querySelectorAll("template.define-modal-template[data-content]")].some((tmpl) => {
    const decoded = Buffer.from(tmpl.getAttribute("data-content") || "", "base64").toString("utf-8");
    return decoded.includes('class="mermaid') && decoded.includes("data-diagram=");
  });
}

async function renderElementList(
  elements: Element[],
  page: Page,
): Promise<{ rendered: number; failed: number; errors: Error[] }> {
  let rendered = 0;
  let failed = 0;
  const errors: Error[] = [];
  for (const el of elements) {
    const source = decodeDiagram(el.getAttribute("data-diagram"));
    if (!source) continue;

    const scaleAttr = el.getAttribute("data-scale");
    const captionId = el.getAttribute("data-caption-id");
    const diagramLabel = el.getAttribute("data-diagram-label") || "";

    try {
      const [lightRaw, darkRaw] = await Promise.all([
        renderVariant(page, source, "light"),
        renderVariant(page, source, "dark"),
      ]);

      const lightSvg = postProcessSvg(lightRaw, scaleAttr, captionId, diagramLabel);
      const darkSvg = postProcessSvg(darkRaw, scaleAttr, captionId, diagramLabel);
      const openLabel = el.getAttribute("data-open-label") || el.getAttribute("aria-label") || diagramLabel;

      el.innerHTML =
        `<div class="mermaid-svg-light">${lightSvg}</div>` +
        `<div class="mermaid-svg-dark">${darkSvg}</div>`;
      el.setAttribute("data-rendered", "true");
      if (openLabel) {
        el.setAttribute("aria-description", openLabel);
      }
      el.removeAttribute("aria-label");
      rendered++;
    } catch (err: unknown) {
      failed++;
      errors.push(err instanceof Error ? err : new Error(String(err)));
    }
  }
  return { rendered, failed, errors };
}

async function main(): Promise<void> {
  const cli = parseCli(process.argv.slice(2));
  const publicDir = cli.publicDir;

  // Asset lookup honors BIFORMA_STATIC_DIR, HUGO_THEMES_DIR and --static-dir via lib/asset-locator.ts.
  const mermaidJsPath = findAssetPath(cli, scriptDir, path.join("js", "mermaid.min.js"));
  const mermaidJs = fs.readFileSync(mermaidJsPath, "utf8");

  // Mermaid 11 does not bundle ELK, so the prebuilt @mermaid-js/layout-elk
  // bundle (static/js/mermaid-layout-elk.min.js) has to be registered before
  // any diagram that asks for `layout: elk` is rendered.
  const elkJsPath = findAssetPath(cli, scriptDir, path.join("js", "mermaid-layout-elk.min.js"));
  const elkJs = fs.readFileSync(elkJsPath, "utf8");

  initConfigVersion(mermaidJs, elkJs);
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const files = walk(publicDir).filter((f) => hasMermaidInHtml(fs.readFileSync(f, "utf8")));

  if (files.length === 0) {
    console.log("ℹ️  No Mermaid diagrams found, skipping pre-render.");
    return;
  }

  const executablePath = findSystemChrome();
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent("<!doctype html><html><body></body></html>");
    await page.addScriptTag({ content: mermaidJs });
    await page.addScriptTag({ content: elkJs });
    await page.evaluate(() => {
      const mermaid = window.mermaid;
      if (!mermaid) throw new Error("Mermaid runtime is unavailable");
      if (typeof mermaid.registerLayoutLoaders !== "function") {
        throw new Error("Mermaid runtime does not support registerLayoutLoaders");
      }
      mermaid.registerLayoutLoaders(window.mermaidLayoutElk);
    });

    let renderedCount = 0;
    let failedCount = 0;

    for (const file of files) {
      const html = fs.readFileSync(file, "utf8");
      const dom = new JSDOM(html);
      const { document } = dom.window;

      let fileChanged = false;

      // Regular in-page diagrams.
      const elements = [
        ...document.querySelectorAll('.mermaid[data-diagram]:not([data-rendered="true"])'),
      ];
      if (elements.length) {
        const result = await renderElementList(elements, page);
        renderedCount += result.rendered;
        failedCount += result.failed;
        for (const err of result.errors) {
          console.error(`✗ Failed to render diagram in ${file}:`, err.message);
        }
        if (result.rendered) fileChanged = true;
      }

      // Diagrams inside Base64-encoded define modal templates.
      const templates = [
        ...document.querySelectorAll("template.define-modal-template[data-content]"),
      ];
      for (const tmpl of templates) {
        const rawHtml = Buffer.from(tmpl.getAttribute("data-content") || "", "base64").toString("utf-8");
        if (!rawHtml.includes('class="mermaid') || !rawHtml.includes("data-diagram=")) continue;

        const wrapper = document.createElement("div");
        wrapper.innerHTML = rawHtml;
        const modalElements = [
          ...wrapper.querySelectorAll('.mermaid[data-diagram]:not([data-rendered="true"])'),
        ];
        if (!modalElements.length) continue;

        const result = await renderElementList(modalElements, page);
        renderedCount += result.rendered;
        failedCount += result.failed;
        for (const err of result.errors) {
          console.error(`✗ Failed to render diagram in define template of ${file}:`, err.message);
        }
        if (result.rendered) {
          tmpl.setAttribute(
            "data-content",
            Buffer.from(wrapper.innerHTML, "utf-8").toString("base64")
          );
          fileChanged = true;
        }
      }

      if (fileChanged) {
        fs.writeFileSync(file, dom.serialize());
      }
    }

    console.log(
      `✅ Mermaid SSR: rendered ${renderedCount} diagrams (both themes) across ${files.length} files` +
        (failedCount ? `, ${failedCount} failed (client-side fallback).` : ".")
    );
  } finally {
    await browser.close();
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err: unknown) => {
    console.error("✗ Fatal error during Mermaid render:", err);
    process.exitCode = 1;
  });
}
