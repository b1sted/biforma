/**
 * Prefetches internal links when the user shows hover intent.
 */
const HOVER_INTENT_DELAY = 80;
const MAX_CONCURRENT_PREFETCHES = 3;
const PREFETCH_TIMEOUT = 4000;

function isTouchPointer(event: Event): boolean {
    return 'pointerType' in event && (event as Partial<PointerEvent>).pointerType === 'touch';
}

export function initPrefetch(): void {
    if (!document.querySelector('a[href]')) return;
    if (navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''))) {
        return;
    }

    const prefetched = new Set<string>();
    const queue: string[] = [];
    let active = 0;
    let hoverTimer: ReturnType<typeof setTimeout> | null = null;
    let hoverHref = '';

    function cancelHoverIntent(): void {
        if (hoverTimer !== null) clearTimeout(hoverTimer);
        hoverTimer = null;
        hoverHref = '';
    }

    function resolvePrefetchUrl(href: string): URL | null {
        try {
            const url = new URL(href, window.location.href);
            if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
            if (url.origin !== window.location.origin) return null;
            if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
            return url;
        } catch {
            return null;
        }
    }

    function drainQueue(): void {
        while (active < MAX_CONCURRENT_PREFETCHES && queue.length > 0) {
            const url = queue.shift();
            if (!url) continue;
            active += 1;
            const link = document.createElement('link');
            link.rel = 'prefetch';
            link.href = url;
            let settled = false;
            let releaseTimer: ReturnType<typeof setTimeout> | null = null;
            const release = (): void => {
                if (settled) return;
                settled = true;
                if (releaseTimer !== null) clearTimeout(releaseTimer);
                releaseTimer = null;
                link.removeEventListener('load', release);
                link.removeEventListener('error', release);
                active = Math.max(0, active - 1);
                drainQueue();
            };
            link.addEventListener('load', release);
            link.addEventListener('error', release);
            releaseTimer = setTimeout(release, PREFETCH_TIMEOUT);
            document.head.appendChild(link);
        }
    }

    function enqueue(url: string): void {
        if (prefetched.has(url)) return;
        prefetched.add(url);
        queue.push(url);
        drainQueue();
    }

    function handleIntent(event: Event): void {
        if (isTouchPointer(event)) return;
        if (!(event.target instanceof Element)) return;

        const link = event.target.closest<HTMLAnchorElement>('a[href]');
        if (!link) return;

        const href = link.getAttribute('href');
        if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
        if (link.target === '_blank' || link.hasAttribute('download')) return;

        const url = resolvePrefetchUrl(href);
        if (!url || prefetched.has(url.href)) return;

        cancelHoverIntent();
        hoverHref = url.href;
        hoverTimer = setTimeout(() => {
            hoverTimer = null;
            const nextHref = hoverHref;
            hoverHref = '';
            if (nextHref) enqueue(nextHref);
        }, HOVER_INTENT_DELAY);
    }

    function handleLeave(event: Event): void {
        if (isTouchPointer(event)) return;
        if (!(event.target instanceof Element)) return;
        const link = event.target.closest('a[href]');
        if (!link) return;
        const related = (event as MouseEvent).relatedTarget;
        if (related instanceof Node && link.contains(related)) return;
        cancelHoverIntent();
    }

    document.addEventListener('pointerenter', handleIntent, { capture: true, passive: true });
    document.addEventListener('pointerleave', handleLeave, { capture: true, passive: true });
}
