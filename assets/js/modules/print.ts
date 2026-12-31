import { decodeBase64Utf8 } from './utils.ts';

/**
 * Print/PDF support without inline handlers.
 *
 * CSS cannot open a closed <details> element, so temporarily expand every
 * collapsed disclosure inside the main content before the print dialog and
 * restore the exact previous state afterwards. Lazy-loaded images are only
 * made eager for the duration of printing (and still-pending same-origin
 * images are inlined synchronously because print snapshots do not wait for
 * asynchronous requests), then restored to their pre-print attributes so
 * normal page loads keep native lazy loading untouched. Modal glossary
 * definitions are materialized as print-only asides for the same duration.
 */
interface LazyTargetSnapshot {
    element: HTMLElement;
    attributes: Record<string, string | null>;
}

export function initPrintLayout(): void {
    if (!document.querySelector('.main-content details, .main-content img[loading="lazy"], .main-content [data-src], .main-content [data-lazy], .main-content .define-mode-modal')) return;
    let expandedForPrint: HTMLDetailsElement[] = [];
    let lazyTargetsForPrint: LazyTargetSnapshot[] = [];
    let printing = false;

    const getScope = (): HTMLElement => document.querySelector<HTMLElement>('.main-content') || document.body;

    const readAttribute = (element: Element, name: string): string | null =>
        element.hasAttribute(name) ? element.getAttribute(name) : null;

    const restoreAttribute = (element: Element, name: string, value: string | null): void => {
        const current = readAttribute(element, name);
        if (current === value) return;
        if (value === null) {
            element.removeAttribute(name);
        } else {
            element.setAttribute(name, value);
        }
    };

    const rememberLazyTarget = (element: HTMLElement, seen: Set<HTMLElement>): void => {
        if (seen.has(element)) return;
        seen.add(element);
        lazyTargetsForPrint.push({
            element,
            attributes: {
                loading: readAttribute(element, 'loading'),
                src: readAttribute(element, 'src'),
                srcset: readAttribute(element, 'srcset'),
                sizes: readAttribute(element, 'sizes'),
                'data-src': readAttribute(element, 'data-src'),
                'data-srcset': readAttribute(element, 'data-srcset'),
                'data-lazy': readAttribute(element, 'data-lazy'),
            },
        });
    };

    // `beforeprint` listeners are synchronous and the browser snapshots the
    // page as soon as they return, so simply switching lazy images to eager
    // can still print empty boxes while the network request is in flight.
    // Fetch same-origin images synchronously and inline them during printing;
    // every changed attribute is restored by restoreLazyImages().
    const fetchImageDataUrl = (url: string): string | null => {
        if (!url || /^(?:data|blob):/i.test(url)) return null;
        try {
            const request = new XMLHttpRequest();
            request.open('GET', url, false);
            request.overrideMimeType('text/plain; charset=x-user-defined');
            request.send(null);
            if (request.status !== 200 && request.status !== 304) return null;

            const mime = (request.getResponseHeader('content-type') || 'image/png').split(';')[0]?.trim() || 'image/png';
            const text = request.responseText;
            // Encode in chunks whose byte length is a multiple of 3 so the
            // concatenated base64 output stays valid.
            const chunkSize = 3 * 0x8000;
            let encoded = '';
            for (let offset = 0; offset < text.length; offset += chunkSize) {
                const slice = text.slice(offset, offset + chunkSize);
                let binary = '';
                for (let i = 0; i < slice.length; i += 1) {
                    binary += String.fromCharCode(slice.charCodeAt(i) & 0xff);
                }
                encoded += btoa(binary);
            }
            return `data:${mime};base64,${encoded}`;
        } catch {
            return null;
        }
    };

    const inlineImageForPrint = (img: HTMLElement): void => {
        if (!(img instanceof HTMLImageElement)) return;
        if (img.complete && img.naturalWidth > 0) return;

        let url = img.currentSrc || img.getAttribute('src') || '';
        if (!url && img.hasAttribute('srcset')) {
            url = (img.getAttribute('srcset') || '').split(',')[0]?.trim().split(/\s+/)[0] || '';
        }

        // A srcset would override a data-URL src; rememberLazyTarget already
        // saved the original values so the attributes are put back after print.
        if (img.hasAttribute('srcset')) img.removeAttribute('srcset');
        if (img.hasAttribute('sizes')) img.removeAttribute('sizes');

        const dataUrl = fetchImageDataUrl(url);
        if (dataUrl) img.src = dataUrl;
    };

    const prepareLazyImages = (): void => {
        const scope = getScope();
        lazyTargetsForPrint = [];
        const seen = new Set<HTMLElement>();

        scope.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => {
            rememberLazyTarget(img, seen);
            img.setAttribute('loading', 'eager');
        });

        const deferredSelector = [
            'img[data-src]',
            'img[data-srcset]',
            'img[data-lazy]',
            'source[data-src]',
            'source[data-srcset]',
            'source[data-lazy]',
        ].join(', ');

        scope.querySelectorAll<HTMLElement>(deferredSelector).forEach((target) => {
            rememberLazyTarget(target, seen);
            if (target instanceof HTMLImageElement || target instanceof HTMLSourceElement) {
                if (target.hasAttribute('data-src')) {
                    if (target instanceof HTMLImageElement) {
                        target.src = target.getAttribute('data-src') ?? '';
                    }
                    target.removeAttribute('data-src');
                }
                if (target.hasAttribute('data-srcset')) {
                    target.srcset = target.getAttribute('data-srcset') ?? '';
                    target.removeAttribute('data-srcset');
                }
            }
            if (target.hasAttribute('data-lazy')) {
                target.removeAttribute('data-lazy');
            }
        });

        lazyTargetsForPrint.forEach(({ element }) => inlineImageForPrint(element));
    };

    const restoreLazyImages = (): void => {
        lazyTargetsForPrint.forEach(({ element, attributes }) => {
            if (!element.isConnected) return;
            Object.entries(attributes).forEach(([name, value]) => {
                restoreAttribute(element, name, value);
            });
        });
        lazyTargetsForPrint = [];
    };

    // Modal glossary terms keep their definition in a <template> until opened.
    // Materialize it as a print-only aside next to the containing block while
    // printing so the paper copy does not lose the explanation.
    const insertPrintDefinition = (trigger: Element, html: string, title: string | null): void => {
        if (!html || !html.trim()) return;
        const block = trigger.closest('p, li, dt, dd, td, th, blockquote') || trigger.parentElement;
        if (!block || !block.parentNode) return;

        const aside = document.createElement('div');
        aside.className = 'define-print-content';

        const term = document.createElement('div');
        term.className = 'define-print-term';
        term.textContent = (title || trigger.textContent || '').trim();

        const text = document.createElement('div');
        text.className = 'define-text';
        text.innerHTML = html;

        aside.append(term, text);
        if (block.tagName === 'LI') {
            block.append(aside);
            return;
        }
        let reference: Element = block;
        while (reference.nextElementSibling && reference.nextElementSibling.classList.contains('define-print-content')) {
            reference = reference.nextElementSibling;
        }
        reference.after(aside);
    };

    const preparePrintDefines = (): void => {
        const scope = getScope();
        scope.querySelectorAll<HTMLElement>('.define-wrapper.define-mode-modal').forEach((wrapper) => {
            const trigger = wrapper.querySelector('.define-trigger');
            const template = wrapper.querySelector<HTMLTemplateElement>('template.define-modal-template');
            if (!trigger || !template) return;
            const encoded = template.getAttribute('data-content');
            const html = encoded ? decodeBase64Utf8(encoded) : template.innerHTML;
            insertPrintDefinition(trigger, html, template.getAttribute('data-title'));
        });
    };

    const removePrintDefines = (): void => {
        getScope().querySelectorAll('.define-print-content').forEach((node) => node.remove());
    };

    const expand = (): void => {
        if (printing) return;
        printing = true;
        preparePrintDefines();
        prepareLazyImages();
        expandedForPrint = Array.from(getScope().querySelectorAll<HTMLDetailsElement>('details:not([open])'));
        expandedForPrint.forEach((details) => {
            details.open = true;
        });
    };

    const restore = (): void => {
        if (!printing) return;
        printing = false;
        restoreLazyImages();
        removePrintDefines();
        expandedForPrint.forEach((details) => {
            if (details.isConnected) details.open = false;
        });
        expandedForPrint = [];
    };

    window.addEventListener('beforeprint', expand);
    window.addEventListener('afterprint', restore);

    // Older WebKit/Safari expose print state through matchMedia instead of the
    // beforeprint/afterprint events. Keep the same reversible behaviour.
    if (typeof window.matchMedia === 'function') {
        const printMedia = window.matchMedia('print');
        const onChange = (event: MediaQueryListEvent): void => {
            if (event.matches) expand();
            else restore();
        };
        if (typeof printMedia.addEventListener === 'function') {
            printMedia.addEventListener('change', onChange);
        } else if (typeof printMedia.addListener === 'function') {
            printMedia.addListener(onChange);
        }
    }
}
