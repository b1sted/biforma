/**
 * Lazily loads deferred images and sources marked with data-src/data-srcset.
 */
export function initLazyLoading(): void {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('img[data-src], img[data-srcset], source[data-srcset]'));
    if (!targets.length) return;

    function load(target: HTMLElement): void {
        if (target instanceof HTMLImageElement) {
            if (target.dataset.src) {
                target.src = target.dataset.src;
                target.removeAttribute('data-src');
            }
            if (target.dataset.srcset) {
                target.srcset = target.dataset.srcset;
                target.removeAttribute('data-srcset');
            }
        } else if (target instanceof HTMLSourceElement) {
            if (target.dataset.srcset) {
                target.srcset = target.dataset.srcset;
                target.removeAttribute('data-srcset');
            }
        }
        target.removeAttribute('data-lazy');
    }

    if (!('IntersectionObserver' in window)) {
        targets.forEach(load);
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            if (entry.target instanceof HTMLElement) load(entry.target);
            observer.unobserve(entry.target);
        });
    }, { rootMargin: '50px' });

    targets.forEach((target) => observer.observe(target));
}
