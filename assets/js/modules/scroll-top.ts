export function initScrollTop(): void {
    const btn = document.getElementById('scroll-top-btn');
    if (!btn) return;

    const scrollContainer = document.querySelector<HTMLElement>('.main-content');
    let isVisible = false;

    const toggleBtn = (): void => {
        const top = Math.max(
            window.scrollY || 0,
            document.documentElement.scrollTop || 0,
            document.body ? document.body.scrollTop : 0,
            scrollContainer ? scrollContainer.scrollTop : 0
        );
        const shouldShow = top > 250;
        if (shouldShow !== isVisible) {
            isVisible = shouldShow;
            btn.classList.toggle('visible', isVisible);
        }
    };

    btn.addEventListener('click', (e) => {
        if (e && e.cancelable) e.preventDefault();
        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth';
        window.scrollTo({ top: 0, behavior });
        document.documentElement.scrollTo({ top: 0, behavior });
        if (document.body) document.body.scrollTo({ top: 0, behavior });
        if (scrollContainer) scrollContainer.scrollTo({ top: 0, behavior });
    });

    window.addEventListener('scroll', toggleBtn, { passive: true });
    if (scrollContainer) {
        scrollContainer.addEventListener('scroll', toggleBtn, { passive: true });
    }

    /*
     * Do not read scroll offsets synchronously while the deferred bundle runs:
     * on a long article that forces a full layout before the first paint.
     * Two frames guarantee the initial layout/paint has happened already.
     */
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => requestAnimationFrame(toggleBtn));
    } else {
        setTimeout(toggleBtn, 0);
    }
}
