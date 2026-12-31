/**
 * Shared asset/CLI/env directory discovery for build-time scripts.
 *
 * Both render-math.ts and render-mermaid.ts resolve vendored browser assets
 * (KaTeX, Mermaid, ELK) from the same candidate roots, honoring CLI flags,
 * theme/static environment variables and conventions for Hugo sites.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface CliOptions {
  publicDir: string;
  staticDirs: string[];
  themeDirs: string[];
  themesDirs: string[];
}

export interface EnvDirs {
  staticDirs: string[];
  themeDirs: string[];
  themesDirs: string[];
}

export function parseCli(argv: string[]): CliOptions {
  const positional: string[] = [];
  const staticDirs: string[] = [];
  const themeDirs: string[] = [];
  const themesDirs: string[] = [];

  for (const arg of argv) {
    if (arg.startsWith("--static-dir=") || arg.startsWith("--assets-dir=")) {
      staticDirs.push(arg.slice(arg.indexOf("=") + 1));
    } else if (arg.startsWith("--theme-dir=")) {
      themeDirs.push(arg.slice(arg.indexOf("=") + 1));
    } else if (arg.startsWith("--themes-dir=")) {
      themesDirs.push(arg.slice(arg.indexOf("=") + 1));
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }

  const publicDir = positional[0] || "public";
  if (positional[1]) staticDirs.push(positional[1]);

  return { publicDir, staticDirs, themeDirs, themesDirs };
}

export function listSubdirs(dir: string): string[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

export function envValues(names: string[]): string[] {
  const values: string[] = [];
  for (const name of names) {
    const value = process.env[name];
    if (value) values.push(value);
  }
  return values;
}

export function envDirs(): EnvDirs {
  const staticDirs = envValues([
    "BIFORMA_STATIC_DIR",
    "BIFORMA_ASSETS_DIR",
    "THEME_STATIC_DIR",
    "THEME_ASSETS_DIR",
    "HUGO_THEME_STATIC_DIR",
    "BIFORMA_THEME_STATIC",
    "THEME_STATIC_PATH",
    "STATIC_DIR",
  ]);
  const themeDirs = envValues([
    "BIFORMA_THEME_DIR",
    "THEME_DIR",
    "HUGO_THEME_DIR",
    "BIFORMA_THEME_PATH",
    "THEME_PATH",
  ]);
  const themesDirs = envValues(["HUGO_THEMES_DIR", "THEMES_DIR", "BIFORMA_THEMES_DIR"]);
  return { staticDirs, themeDirs, themesDirs };
}

export function collectThemeRoots(cli: CliOptions, scriptDir: string): string[] {
  const env = envDirs();
  const roots: string[] = [];
  const push = (dir: string | undefined): void => {
    if (!dir) return;
    const resolved = path.resolve(dir);
    if (!roots.includes(resolved)) roots.push(resolved);
  };

  for (const dir of [...cli.themeDirs, ...env.themeDirs]) push(dir);
  for (const dir of [...cli.staticDirs, ...env.staticDirs]) {
    const resolved = path.resolve(dir);
    if (path.basename(resolved) === "static") push(path.dirname(resolved));
    else if (path.basename(resolved) === "assets") push(path.dirname(resolved));
    else push(resolved);
  }

  push(path.join(scriptDir, ".."));
  push(path.join(scriptDir, "..", "themes", "biforma"));
  push(path.join(process.cwd(), "themes", "biforma"));
  push(process.cwd());

  for (const themesDir of [...cli.themesDirs, ...env.themesDirs]) {
    for (const dir of listSubdirs(themesDir)) push(dir);
  }
  for (const base of [path.join(scriptDir, "..", "themes"), path.join(process.cwd(), "themes")]) {
    for (const dir of listSubdirs(base)) push(dir);
  }
  return roots;
}

export function collectStaticRoots(cli: CliOptions, scriptDir: string): string[] {
  const env = envDirs();
  const roots: string[] = [];
  const push = (dir: string | undefined): void => {
    if (!dir) return;
    const resolved = path.resolve(dir);
    if (!roots.includes(resolved)) roots.push(resolved);
  };

  for (const dir of [...cli.staticDirs, ...env.staticDirs]) {
    push(dir);
    if (path.basename(path.resolve(dir)) !== "static") push(path.join(dir, "static"));
  }
  for (const root of collectThemeRoots(cli, scriptDir)) push(path.join(root, "static"));
  push(path.join(scriptDir, "..", "static"));
  push(path.join(process.cwd(), "static"));
  return roots;
}

export function findAssetPath(cli: CliOptions, scriptDir: string, relativePath: string): string {
  const candidates: string[] = [];
  for (const root of collectStaticRoots(cli, scriptDir)) {
    candidates.push(path.join(root, relativePath));
  }
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Asset not found in any candidate path:\n ${candidates.join("\n ")}`);
}

export function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith(".html")) out.push(full);
  }
  return out;
}

/**
 * Project roots that may contain font, icon or other asset files. Unlike
 * collectStaticRoots(), this includes both `<root>/assets` and `<root>/static`
 * (and the site that owns the public directory), matching Hugo's asset layout.
 */
export function collectAssetRoots(cli: CliOptions, scriptDir: string): string[] {
  const roots: string[] = [];
  const push = (dir: string | undefined): void => {
    if (!dir) return;
    const resolved = path.resolve(dir);
    if (!roots.includes(resolved)) roots.push(resolved);
  };

  for (const dir of [...cli.staticDirs, ...envDirs().staticDirs]) {
    const resolved = path.resolve(dir);
    const base = path.basename(resolved);
    if (base === "static" || base === "assets") {
      push(path.join(path.dirname(resolved), "assets"));
      push(path.join(path.dirname(resolved), "static"));
      push(resolved);
    } else {
      push(path.join(resolved, "assets"));
      push(path.join(resolved, "static"));
      push(resolved);
    }
  }
  for (const root of collectThemeRoots(cli, scriptDir)) {
    push(path.join(root, "assets"));
    push(path.join(root, "static"));
  }
  const publicParent = path.dirname(path.resolve(cli.publicDir));
  push(path.join(publicParent, "assets"));
  push(path.join(publicParent, "static"));
  return roots;
}

export function findOptionalAssetPath(
  cli: CliOptions,
  scriptDir: string,
  relativePath: string,
): string | null {
  for (const root of collectAssetRoots(cli, scriptDir)) {
    const candidate = path.join(root, relativePath);
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Missing optional assets are expected (render-og falls back safely).
    }
  }
  return null;
}

function isExecutableFile(candidate: string): boolean {
  try {
    const stat = fs.statSync(candidate);
    if (!stat.isFile()) return false;
    fs.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function pathExecutableNames(): string[] {
  return [
    "chromium",
    "chromium-browser",
    "google-chrome",
    "google-chrome-stable",
    "chrome-headless-shell",
    "chrome",
    "microsoft-edge",
    "microsoft-edge-stable",
    "msedge",
  ];
}

function collectPuppeteerCacheCandidates(): string[] {
  const results: string[] = [];
  const cacheRoots = [
    process.env.PUPPETEER_CACHE_DIR,
    path.join(os.homedir(), ".cache", "puppeteer"),
  ].filter((value): value is string => Boolean(value));

  const wander = (dir: string, depth: number): void => {
    if (depth < 0) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        wander(full, depth - 1);
      } else if (entry.isFile() && (entry.name === "chrome" || entry.name === "chrome-headless-shell" || entry.name === "headless_shell")) {
        results.push(full);
      }
    }
  };

  for (const root of cacheRoots) {
    for (const channel of ["chrome-headless-shell", "chrome"]) {
      wander(path.join(root, channel), 4);
    }
  }
  return results;
}

/**
 * Extended system Chromium/Chrome discovery shared by render-mermaid.ts and
 * render-og.ts. Honors explicit env vars, PATH lookup and common Linux/macOS,
 * Edge and chrome-headless-shell locations.
 */
export function findSystemChrome(): string {
  const explicit = envValues(["PUPPETEER_EXECUTABLE_PATH", "CHROME_BIN"]);
  const pathCandidates: string[] = [];
  const pathDirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    for (const name of pathExecutableNames()) {
      pathCandidates.push(path.join(dir, name));
    }
  }

  const standardCandidates = [
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/microsoft-edge",
    "/usr/bin/microsoft-edge-stable",
    "/usr/bin/chrome-headless-shell",
    "/usr/local/bin/chromium",
    "/usr/local/bin/google-chrome",
    "/usr/local/bin/chrome-headless-shell",
    "/snap/bin/chromium",
    "/opt/google/chrome/chrome",
    "/opt/google/chrome/chrome-headless-shell",
    "/opt/microsoft/msedge/msedge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
  ];

  const candidates = [
    ...explicit,
    ...pathCandidates,
    ...standardCandidates,
    ...collectPuppeteerCacheCandidates(),
  ];
  for (const candidate of candidates) {
    if (candidate && isExecutableFile(candidate)) return candidate;
  }
  throw new Error(
    "No system Chromium/Chrome found. Set PUPPETEER_EXECUTABLE_PATH or CHROME_BIN to its path, or install chromium/google-chrome/chrome-headless-shell.",
  );
}
