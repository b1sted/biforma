import MERMAID_CONFIG_RAW from '../config/mermaid.json' with { type: 'json' };

const MERMAID_CONFIG: BiformaMermaidConfig = MERMAID_CONFIG_RAW;

let renderCounter = 0;
let mermaidPromise: Promise<BiformaMermaidApi> | null = null;
let elkPromise: Promise<void> | null = null;
let elkRegistered = false;
let currentConfiguredTheme: string | null = null;
let renderAllQueue: Promise<void> = Promise.resolve();
let printPrepareAttached = false;

function assetUrl(file: string): string {
    const basePath = document.documentElement.dataset.baseUrl || '/';
    return `${basePath.endsWith('/') ? basePath : basePath + '/'}js/${file}`;
}

function loadScript(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = (err) => {
            script.remove();
            reject(err instanceof Error ? err : new Error('Failed to load script'));
        };
        document.head.appendChild(script);
    });
}

function loadMermaidRuntime(): Promise<BiformaMermaidApi> {
    if (typeof window.mermaid !== 'undefined') {
        return Promise.resolve(window.mermaid);
    }
    if (!mermaidPromise) {
        mermaidPromise = loadScript(assetUrl('mermaid.min.js'))
            .then(() => {
                if (!window.mermaid) throw new Error('Mermaid runtime did not register window.mermaid.');
                return window.mermaid;
            })
            .catch((err: unknown) => {
                mermaidPromise = null;
                throw err;
            });
    }
    return mermaidPromise;
}

// ELK is a separate layout package in Mermaid 11. Only diagrams that select
// it (front matter `layout: elk`, an init directive, the older
// `flowchart.defaultRenderer: 'elk'` form, or `flowchart-elk`) pay for the
// extra ELK bundle; everything else keeps using the built-in dagre layout.
function requiresElkLayout(source: string): boolean {
    return /\b(?:layout|defaultRenderer)["']?\s*:\s*["']?elk(?:[."'\s,}]|$)|\bflowchart-elk\b/i.test(source || '');
}

function registerElkLayouts(mermaid: BiformaMermaidApi): void {
    if (elkRegistered || window.mermaidLayoutElk === undefined) return;
    if (typeof mermaid.registerLayoutLoaders !== 'function') {
        console.warn('Mermaid does not support registerLayoutLoaders(); ELK layouts are unavailable.');
        return;
    }
    mermaid.registerLayoutLoaders(window.mermaidLayoutElk);
    elkRegistered = true;
}

async function ensureElkLayouts(mermaid: BiformaMermaidApi): Promise<void> {
    registerElkLayouts(mermaid);
    if (elkRegistered) return;
    if (elkPromise) {
        await elkPromise;
        return;
    }

    elkPromise = loadScript(assetUrl('mermaid-layout-elk.min.js'))
        .then(() => registerElkLayouts(mermaid))
        .catch((err: unknown) => {
            elkPromise = null;
            console.warn('Failed to load Mermaid ELK layouts:', err);
        });
    await elkPromise;
}

async function loadMermaid(source = ''): Promise<BiformaMermaidApi> {
    const mermaid = await loadMermaidRuntime();
    if (requiresElkLayout(source)) {
        await ensureElkLayouts(mermaid);
    }
    return mermaid;
}

export function decodeDiagram(encoded: string): string {
    try {
        const binString = atob(encoded);
        const bytes = Uint8Array.from(binString, (m) => m.codePointAt(0) ?? 0);
        return new TextDecoder().decode(bytes).trim();
    } catch {
        return encoded.trim();
    }
}

export function buildMermaidConfig(variant: string): Record<string, unknown> {
    const themeVariant: 'light' | 'dark' = variant === 'light' ? 'light' : 'dark';
    return {
        ...MERMAID_CONFIG.options,
        theme: MERMAID_CONFIG.themeNames[themeVariant],
        themeVariables: { ...MERMAID_CONFIG.themes[themeVariant] },
        fontFamily: MERMAID_CONFIG.fontFamily,
    };
}

export function sanitizeEdgeDasharray(svgEl: Element): void {
    svgEl.querySelectorAll('path[style*="dasharray"]').forEach((pathEl) => {
        const style = pathEl.getAttribute('style') || '';
        if (!/dasharray\s*:[^;]*-\d/.test(style)) return;
        const remaining = style
            .split(';')
            .map((part) => part.trim())
            .filter((part) => part && !/dasharray\s*:/i.test(part))
            .join('; ');
        pathEl.setAttribute('style', `${remaining}${remaining ? '; ' : ''}stroke-dasharray: none;`);
    });
}

// Once the diagram has visible labels, its accessible name comes from that
// content. Drop the static aria-label override (which would trigger
// label-content-name-mismatch) and keep the action hint as a description.
export function syncMermaidTriggerLabel(el: HTMLElement): void {
    const base = el.dataset.openLabel || window.i18n?.lightboxOpenDiagram || el.getAttribute('aria-label') || '';
    if (base && !el.hasAttribute('aria-description')) {
        el.setAttribute('aria-description', base);
    }
    if (el.querySelector('svg')) {
        el.removeAttribute('aria-label');
    }
}

function configureMermaid(mermaid: BiformaMermaidApi, force = false): void {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const variant = isLight ? 'light' : 'dark';
    const mermaidTheme = MERMAID_CONFIG.themeNames[variant];

    if (!force && currentConfiguredTheme === mermaidTheme) {
        return;
    }
    currentConfiguredTheme = mermaidTheme;

    mermaid.initialize(buildMermaidConfig(variant));
}

async function renderMermaidElement(el: HTMLElement, index = 0): Promise<void> {
    if (el.dataset.rendered === 'true') return;
    const rawCode = el.dataset.diagram ? decodeDiagram(el.dataset.diagram) : (el.textContent || '').trim();
    if (!rawCode) return;

    let mermaid: BiformaMermaidApi;
    try {
        mermaid = await loadMermaid(rawCode);
    } catch (e) {
        console.error('Failed to load Mermaid:', e);
        return;
    }

    configureMermaid(mermaid);

    renderCounter++;
    const renderId = `mermaid-svg-${Date.now()}-${renderCounter}-${index}`;

    try {
        const { svg } = await mermaid.render(renderId, rawCode);
        el.innerHTML = svg;
        el.dataset.rendered = 'true';
        syncMermaidTriggerLabel(el);

        const svgEl = el.querySelector<SVGSVGElement>('svg');
        if (svgEl) {
            svgEl.classList.add('mermaid-diagram-svg');
            sanitizeEdgeDasharray(svgEl);

            // Mirror SSR accessibility attributes (scripts/render-mermaid.ts):
            // expose the diagram as an image and point at its caption when one
            // exists, otherwise fall back to the localized diagram label.
            svgEl.setAttribute('role', 'img');
            const captionId = el.dataset.captionId;
            if (captionId) {
                svgEl.setAttribute('aria-labelledby', captionId);
            } else if (!svgEl.hasAttribute('aria-label') && el.dataset.diagramLabel) {
                svgEl.setAttribute('aria-label', el.dataset.diagramLabel);
            }

            const viewBoxWidth = svgEl.viewBox?.baseVal?.width ?? 0;
            const inlineMax = parseFloat(svgEl.style.maxWidth);
            const baseWidth = viewBoxWidth > 0 ? viewBoxWidth : (!Number.isNaN(inlineMax) && inlineMax > 0 ? inlineMax : 0);

            const scaleFactor = parseFloat(el.dataset.scale ?? '');
            const factor = (!Number.isNaN(scaleFactor) && scaleFactor > 0) ? scaleFactor : 1;

            if (baseWidth > 0) {
                svgEl.style.maxWidth = `${baseWidth * factor}px`;
                svgEl.style.width = '100%';
            } else {
                svgEl.style.maxWidth = '100%';
            }
        }
    } catch (err) {
        console.error('Mermaid rendering failed for element:', el, err);
    }
}

export async function renderMermaidToSvgString(source: string): Promise<string> {
    const mermaid = await loadMermaid(source);
    configureMermaid(mermaid, true);

    renderCounter++;
    const renderId = `mermaid-lightbox-${Date.now()}-${renderCounter}`;
    const { svg } = await mermaid.render(renderId, source);
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return svg;
    const svgEl = doc.documentElement;
    if (svgEl && svgEl.tagName.toLowerCase() === 'svg') {
        sanitizeEdgeDasharray(svgEl);
        return new XMLSerializer().serializeToString(svgEl);
    }
    return svg;
}

function setupPrintRender(): void {
    if (printPrepareAttached) return;
    printPrepareAttached = true;

    const prepare = (): void => {
        void renderAllMermaid();
    };

    window.addEventListener('beforeprint', prepare);
    if (typeof window.matchMedia === 'function') {
        const printMedia = window.matchMedia('print');
        const onChange = (event: MediaQueryListEvent): void => {
            if (event.matches) prepare();
        };
        if (typeof printMedia.addEventListener === 'function') {
            printMedia.addEventListener('change', onChange);
        } else if (typeof printMedia.addListener === 'function') {
            printMedia.addListener(onChange);
        }
    }
}

function ensureMermaidElements(root: Document | Element = document): HTMLElement[] {
    const elements = Array.from(root.querySelectorAll<HTMLElement>('.mermaid:not([data-rendered="true"])'));
    if (root instanceof HTMLElement && root.matches('.mermaid:not([data-rendered="true"])')) {
        elements.unshift(root);
    }
    elements.forEach((el) => {
        if (!el.dataset.diagram) {
            el.dataset.diagram = (el.textContent || '').trim();
        }
    });
    return elements;
}

export function initMermaid(root: Document | Element = document): void {
    if (root === document && document.documentElement.dataset.mermaidInitialized === 'true') {
        return;
    }
    const elements = ensureMermaidElements(root);
    if (!elements.length && root === document) return;

    setupPrintRender();

    if (root === document) {
        document.documentElement.dataset.mermaidInitialized = 'true';
        document.addEventListener('themechange', () => {
            document.querySelectorAll<HTMLElement>('.mermaid[data-rendered="true"]').forEach((el) => {
                const isSsr = el.querySelector('.mermaid-svg-light, .mermaid-svg-dark');
                if (isSsr) return;
                el.removeAttribute('data-rendered');
                el.innerHTML = '';
            });
            void renderAllMermaid();
        });
    }

    if (!elements.length) return;

    if (!('IntersectionObserver' in window)) {
        void renderAllMermaid(root);
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            observer.unobserve(entry.target);
            if (entry.target instanceof HTMLElement) {
                void renderMermaidElement(entry.target);
            }
        });
    }, { rootMargin: '200px 0px' });

    elements.forEach((el) => observer.observe(el));
}

export function hydrateMermaid(root: Document | Element = document): void {
    if (!root) return;
    const elements = ensureMermaidElements(root);
    if (!elements.length) return;

    if (root === document) {
        initMermaid(document);
        return;
    }

    // Dynamic containers (define modal body, tabs) are already visible while
    // their content is inserted; render them immediately instead of waiting
    // for an intersection observer tick.
    initMermaidSetupOnly();
    void renderAllMermaid(root);
}

function initMermaidSetupOnly(): void {
    setupPrintRender();
    if (document.documentElement.dataset.mermaidInitialized === 'true') return;
    document.documentElement.dataset.mermaidInitialized = 'true';
    document.addEventListener('themechange', () => {
        document.querySelectorAll<HTMLElement>('.mermaid[data-rendered="true"]').forEach((el) => {
            const isSsr = el.querySelector('.mermaid-svg-light, .mermaid-svg-dark');
            if (isSsr) return;
            el.removeAttribute('data-rendered');
            el.innerHTML = '';
        });
        void renderAllMermaid();
    });
}

export async function renderAllMermaid(root: Document | Element = document): Promise<void> {
    const run = async (): Promise<void> => {
        if (root instanceof Element && !root.isConnected) return;
        const elements = ensureMermaidElements(root);
        if (!elements.length) return;

        let mermaid: BiformaMermaidApi;
        try {
            mermaid = await loadMermaid();
        } catch (e) {
            console.error('Failed to load Mermaid:', e);
            return;
        }

        configureMermaid(mermaid, true);

        for (let i = 0; i < elements.length; i++) {
            const el = elements[i];
            if (!el || el.dataset.rendered === 'true') continue;
            await renderMermaidElement(el, i);
        }
    };

    const task = renderAllQueue.then(run, run);
    renderAllQueue = task.catch(() => undefined);
    await task;
}
