#!/usr/bin/env node
/**
 * scripts/render-math.ts
 *
 * Pre-renders KaTeX math to static HTML at build time, including define templates.
 * Also annotates rendered MathML with a plain-text search annotation so Pagefind
 * can index formulas by their normalized TeX source.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import KATEX_CONFIG_RAW from '../assets/js/config/katex.json' with { type: 'json' };
import { findAssetPath, parseCli, walk } from './lib/asset-locator.ts';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

interface KaTeXWindow extends Window {
  eval(code: string): unknown;
  renderMathInElement?: BiformaRenderMathInElement;
}

const KATEX_CONFIG: BiformaKatexConfig = KATEX_CONFIG_RAW;

const RENDER_OPTIONS: BiformaKatexOptions = {
  output: KATEX_CONFIG.output,
  delimiters: KATEX_CONFIG.delimiters.map((delimiter) => ({ ...delimiter })),
  throwOnError: KATEX_CONFIG.throwOnError,
  trust: (context) => KATEX_CONFIG.trustCommands.includes(context.command),
  strict: (errorCode) => (errorCode === KATEX_CONFIG.strictIgnore ? "ignore" : KATEX_CONFIG.strictDefault),
};

const MATHML_NS = "http://www.w3.org/1998/Math/MathML";

/**
 * Readable replacements for common TeX commands used in search normalization.
 * Commands such as \left and \right are structural and disappear.
 */
export const SEARCH_MATH_SYMBOLS: Record<string, string> = {
  cdot: "·",
  times: "×",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  neq: "≠",
  ne: "≠",
  approx: "≈",
  to: "→",
  rightarrow: "→",
  longrightarrow: "→",
  leftarrow: "←",
  longleftarrow: "←",
  pm: "±",
  mp: "∓",
  infty: "∞",
  ldots: "…",
  dots: "…",
  sum: "∑",
  prod: "∏",
  int: "∫",
  partial: "∂",
  sqrt: "√",
  left: "",
  right: "",
};

const TEXT_WRAPPERS = new Set([
  "text",
  "textrm",
  "textbf",
  "textit",
  "mathrm",
  "mathbf",
  "mathit",
  "mathsf",
  "mathtt",
  "operatorname",
]);

interface ScannedGroup {
  content: string;
  end: number;
}

function scanBalancedGroup(input: string, start: number): ScannedGroup | null {
  if (input[start] !== "{") return null;
  let depth = 0;
  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return { content: input.slice(start + 1, i), end: i + 1 };
    }
  }
  return null;
}

function readTexArgument(input: string, start: number): ScannedGroup | null {
  let i = start;
  while (i < input.length && /\s/.test(input[i] ?? "")) i += 1;
  if (i >= input.length) return null;
  if (input[i] === "{") return scanBalancedGroup(input, i);
  if (input[i] === "\\") {
    let j = i + 1;
    if (j < input.length && /[A-Za-z]/.test(input[j] ?? "")) {
      while (j < input.length && /[A-Za-z]/.test(input[j] ?? "")) j += 1;
    } else if (j < input.length) {
      j += 1;
    }
    return { content: input.slice(i, j), end: j };
  }
  return { content: input.slice(i, i + 1), end: i + 1 };
}

function isSingleTextWrapper(raw: string): string | null {
  const match = raw.match(/^\\([A-Za-z]+)/);
  if (!match) return null;
  const name = match[1] ?? "";
  if (!TEXT_WRAPPERS.has(name)) return null;
  let i = match[0].length;
  while (i < raw.length && /\s/.test(raw[i] ?? "")) i += 1;
  const group = scanBalancedGroup(raw, i);
  if (!group || group.end !== raw.length) return null;
  return group.content;
}

function parseTexSegment(input: string, aliases: string[]): string {
  let output = "";
  let i = 0;

  while (i < input.length) {
    const ch = input[i] ?? "";

    if (ch === "\\") {
      const next = input[i + 1];
      if (next === undefined) {
        i += 1;
        continue;
      }
      if (!/[A-Za-z]/.test(next)) {
        if (next === "\\") {
          output += " ";
        } else if (next === "{" || next === "}") {
          // Escaped literal braces are dropped with the rest of TeX syntax.
        } else if (next === "," || next === ";" || next === ":" || next === "!") {
          output += " ";
        } else if (next !== " ") {
          output += next;
        }
        i += 2;
        continue;
      }

      let j = i + 1;
      while (j < input.length && /[A-Za-z]/.test(input[j] ?? "")) j += 1;
      const name = input.slice(i + 1, j);
      let after = j;
      while (after < input.length && /\s/.test(input[after] ?? "")) after += 1;
      const hadSpace = after > j;

      if (name === "frac") {
        const numerator = readTexArgument(input, after);
        if (numerator) {
          const denominator = readTexArgument(input, numerator.end);
          if (denominator) {
            const top = parseTexSegment(numerator.content, aliases).trim();
            const bottom = parseTexSegment(denominator.content, aliases).trim();
            output += `(${top})/(${bottom})`;
            i = denominator.end;
            continue;
          }
        }
      }

      if (TEXT_WRAPPERS.has(name)) {
        const argument = readTexArgument(input, after);
        if (argument) {
          output += parseTexSegment(argument.content, aliases);
          i = argument.end;
          continue;
        }
        i = after;
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(SEARCH_MATH_SYMBOLS, name)) {
        const replacement = SEARCH_MATH_SYMBOLS[name] ?? "";
        output += replacement;
        if (hadSpace && replacement && !/\s$/.test(output)) output += " ";
        i = after;
        continue;
      }

      output += name;
      if (hadSpace && !/\s$/.test(output)) output += " ";
      i = after;
      continue;
    }

    if (ch === "{") {
      const group = scanBalancedGroup(input, i);
      if (group) {
        output += parseTexSegment(group.content, aliases);
        i = group.end;
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === "}") {
      i += 1;
      continue;
    }

    if (ch === "_" || ch === "^") {
      output += ch;
      let k = i + 1;
      while (k < input.length && /\s/.test(input[k] ?? "")) k += 1;
      if (input[k] === "{") {
        const group = scanBalancedGroup(input, k);
        if (group) {
          const innerNorm = parseTexSegment(group.content, aliases);
          if (ch === "_" && isSingleTextWrapper(group.content.trim()) !== null) {
            const alias = innerNorm.replace(/\s+/g, " ").trim();
            if (alias) aliases.push(alias);
          }
          output += innerNorm;
          i = group.end;
          continue;
        }
      }
      i = k;
      continue;
    }

    output += ch;
    i += 1;
  }

  return output;
}

/**
 * Normalize TeX into a searchable plain-text form: unicode symbols, readable
 * wrappers/fractions, preserved `f_GHz` subscripts plus `[GHz]` aliases for
 * long text subscripts, and no braces/backslashes.
 */
export function normalizeTexForSearch(tex: string): string {
  const aliases: string[] = [];
  let result = parseTexSegment(tex, aliases)
    .replace(/\s+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .trim();

  const seen = new Set<string>();
  for (const rawAlias of aliases) {
    const alias = rawAlias.replace(/[{}]/g, "").replace(/\\/g, "").replace(/\s+/g, " ").trim();
    if (alias.length > 2 && !seen.has(alias)) {
      seen.add(alias);
      result = `${result} [${alias}]`;
    }
  }
  return result.trim();
}

export function markMathForPagefind(root: Element): void {
  root.querySelectorAll('.katex .katex-html').forEach((el) => {
    el.setAttribute("data-pagefind-ignore", "");
  });
  root.querySelectorAll('annotation[encoding="application/x-tex"]').forEach((el) => {
    el.setAttribute("data-pagefind-ignore", "");
  });
  root
    .querySelectorAll('.katex-mathml math > semantics *:not(annotation)')
    .forEach((el) => {
      el.setAttribute("data-pagefind-ignore", "");
    });
}

/**
 * Add a searchable text/plain MathML annotation derived from the raw TeX
 * annotation while keeping the presentation MathML ignored by Pagefind.
 */
export function addSearchAnnotationForMath(root: Element): void {
  root.querySelectorAll('.katex-mathml math > semantics').forEach((semantics) => {
    const texAnnotation = semantics.querySelector('annotation[encoding="application/x-tex"]');
    if (!texAnnotation) return;

    const tex = texAnnotation.textContent ?? "";
    const document = semantics.ownerDocument;
    let annotation = semantics.querySelector('annotation[encoding="text/plain"]');
    if (!annotation) {
      annotation = document.createElementNS(MATHML_NS, "annotation");
      annotation.setAttribute("encoding", "text/plain");
      semantics.appendChild(annotation);
    }
    annotation.setAttribute("aria-hidden", "true");
    annotation.textContent = normalizeTexForSearch(tex);
  });
}

function annotateMath(root: Element): void {
  markMathForPagefind(root);
  addSearchAnnotationForMath(root);
}

function decodeBase64(str: string): string {
  return Buffer.from(str, "base64").toString("utf-8");
}

function encodeBase64(str: string): string {
  return Buffer.from(str, "utf-8").toString("base64");
}

function renderFile(filePath: string, katexJs: string, autoRenderJs: string): boolean {
  const html = fs.readFileSync(filePath, "utf8");

  if (!html.includes("auto-render.min.js")) return false;

  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const window = dom.window as unknown as KaTeXWindow;

  window.eval(katexJs);
  window.eval(autoRenderJs);

  const renderMathInElement = window.renderMathInElement;
  if (typeof renderMathInElement !== "function") {
    throw new Error("auto-render.min.js did not register renderMathInElement");
  }

  const target =
    window.document.querySelector(".main-content-body") ||
    window.document.querySelector(".main-content") ||
    window.document.body;
  renderMathInElement(target, RENDER_OPTIONS);
  annotateMath(target);

  // Pre-render KaTeX inside Base64-encoded define modal templates at build time
  window.document.querySelectorAll("template.define-modal-template[data-content]").forEach((tmpl) => {
    const rawHtml = decodeBase64(tmpl.getAttribute("data-content") ?? "");
    const div = window.document.createElement("div");
    div.innerHTML = rawHtml;
    renderMathInElement(div, RENDER_OPTIONS);
    annotateMath(div);
    tmpl.setAttribute("data-content", encodeBase64(div.innerHTML));
  });

  // Pre-render KaTeX inside define modal titles at build time
  window.document.querySelectorAll("template.define-modal-template[data-title]").forEach((tmpl) => {
    const rawTitle = tmpl.getAttribute("data-title");
    if (!rawTitle) return;
    const div = window.document.createElement("div");
    div.innerHTML = rawTitle;
    renderMathInElement(div, RENDER_OPTIONS);
    annotateMath(div);
    tmpl.setAttribute("data-title", div.innerHTML);
  });

  window.document.querySelectorAll('script[src*="katex.min.js"]').forEach((el) => el.remove());
  window.document.querySelectorAll('script[src*="auto-render.min.js"]').forEach((el) => el.remove());
  window.document.querySelectorAll('script[src*="math-fallback"]').forEach((el) => el.remove());

  fs.writeFileSync(filePath, dom.serialize());
  return true;
}

function main(): void {
  const cli = parseCli(process.argv.slice(2));
  const publicDir = cli.publicDir;

  // Asset lookup honors BIFORMA_STATIC_DIR, HUGO_THEMES_DIR and --static-dir via lib/asset-locator.ts.
  const katexJs = fs.readFileSync(findAssetPath(cli, scriptDir, path.join("js", "katex.min.js")), "utf8");
  const autoRenderJs = fs.readFileSync(
    findAssetPath(cli, scriptDir, path.join("js", "auto-render.min.js")),
    "utf8",
  );

  const files = walk(publicDir);
  let rendered = 0;
  for (const file of files) {
    try {
      if (renderFile(file, katexJs, autoRenderJs)) rendered++;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`✗ Failed to render math in ${file}:`, message);
      process.exitCode = 1;
    }
  }
  console.log(`✅ KaTeX SSR: processed ${rendered}/${files.length} HTML files.`);
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    main();
  } catch (err: unknown) {
    console.error("✗ Fatal error during KaTeX render:", err);
    process.exitCode = 1;
  }
}
