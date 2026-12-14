/**
 * Print/PDF support without inline handlers.
 *
 * CSS cannot open a closed <details> element, so temporarily expand every
 * collapsed disclosure inside the main content before the print dialog and
 * restore the exact previous state afterwards. Lazy-loaded images are only
 * made eager for the duration of printing, then restored to their pre-print
 * attributes; normal page loads keep native lazy loading untouched.
 */
export function initPrintLayout() {
    if (!document.querySelector('.main-content details, .main-content img[loading="lazy"], .main-content [data-src], .main-content [data-lazy]')) return;
    let expandedForPrint = [];
    let lazyTargetsForPrint = [];
    let printing = false;

    const getScope = () => document.querySelector('.main-content') || document.body;

    const readAttribute = (element, name) =>
        element.hasAttribute(name) ? element.getAttribute(name) : null;

    const restoreAttribute = (element, name, value) => {
        const current = readAttribute(element, name);
        if (current === value) return;
        if (value === null) {
            element.removeAttribute(name);
        } else {
            element.setAttribute(name, value);
        }
    };

    const rememberLazyTarget = (element, seen) => {
        if (seen.has(element)) return;
        seen.add(element);
        lazyTargetsForPrint.push({
            element,
            attributes: {
                loading: readAttribute(element, 'loading'),
                src: readAttribute(element, 'src'),
                srcset: readAttribute(element, 'srcset'),
                'data-src': readAttribute(element, 'data-src'),
                'data-srcset': readAttribute(element, 'data-srcset'),
                'data-lazy': readAttribute(element, 'data-lazy'),
            },
        });
    };

    const prepareLazyImages = () => {
        const scope = getScope();
        lazyTargetsForPrint = [];
        const seen = new Set();

        scope.querySelectorAll('img[loading="lazy"]').forEach((img) => {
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

        scope.querySelectorAll(deferredSelector).forEach((target) => {
            rememberLazyTarget(target, seen);
            if (target.hasAttribute('data-src')) {
                target.src = target.getAttribute('data-src');
                target.removeAttribute('data-src');
            }
            if (target.hasAttribute('data-srcset')) {
                target.srcset = target.getAttribute('data-srcset');
                target.removeAttribute('data-srcset');
            }
            if (target.hasAttribute('data-lazy')) {
                target.removeAttribute('data-lazy');
            }
        });
    };

    const restoreLazyImages = () => {
        lazyTargetsForPrint.forEach(({ element, attributes }) => {
            if (!element.isConnected) return;
            Object.entries(attributes).forEach(([name, value]) => {
                restoreAttribute(element, name, value);
            });
        });
        lazyTargetsForPrint = [];
    };

    const expand = () => {
        if (printing) return;
        printing = true;
        prepareLazyImages();
        expandedForPrint = Array.from(getScope().querySelectorAll('details:not([open])'));
        expandedForPrint.forEach((details) => {
            details.open = true;
        });
    };

    const restore = () => {
        if (!printing) return;
        printing = false;
        restoreLazyImages();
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
        const onChange = (event) => {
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
