import { decodeHashFragment, decodeURIComponentSafe } from './utils.ts';

export { decodeURIComponentSafe };

/*
 * The docs shell scrolls inside .main-content on desktop, but the same page
 * uses the document scroller on mobile and in embedded/preview layouts where
 * the shell is allowed to grow. Detect the real scroller instead of assuming
 * one from the viewport width: if .main-content is not actually scrollable,
 * scrolling it silently does nothing and the target is never reached.
 */
function getScrollContainer(): HTMLElement | null {
    const container = document.querySelector<HTMLElement>('.main-content');
    if (!container) return null;

    const overflowY = window.getComputedStyle(container).overflowY;
    const scrollable = (overflowY === 'auto' || overflowY === 'scroll') &&
        container.scrollHeight > container.clientHeight + 1;

    return scrollable ? container : null;
}

const ARRIVAL_TOLERANCE = 1.5;
const SCROLL_SETTLE_DELAY = 160;
const LAYOUT_SETTLE_DELAY = 60;
const USER_SCROLL_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '
]);

function getHeaderOffset(): number {
    const header = document.querySelector('.header');
    const height = header ? header.getBoundingClientRect().height : 60;
    return height + 10;
}

function readScrollTop(container: HTMLElement | null): number {
    if (container) return container.scrollTop;
    const root = document.documentElement;
    return Math.max(
        window.scrollY || 0,
        root ? root.scrollTop || 0 : 0,
        document.body ? document.body.scrollTop || 0 : 0
    );
}

function getMaxScrollTop(container: HTMLElement | null): number {
    if (container) return Math.max(0, container.scrollHeight - container.clientHeight);
    const root = document.documentElement;
    const body = document.body;
    const scrollHeight = Math.max(
        root ? root.scrollHeight : 0,
        body ? body.scrollHeight : 0
    );
    const viewportHeight = window.innerHeight || (root ? root.clientHeight : 0);
    return Math.max(0, scrollHeight - viewportHeight);
}

function computeScrollTarget(targetElement: Element, container: HTMLElement | null): number {
    let top: number;
    if (!container) {
        top = targetElement.getBoundingClientRect().top + readScrollTop(null) - getHeaderOffset();
    } else {
        const offset = 24;
        top = targetElement.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - offset;
    }
    return Math.min(Math.max(0, top), getMaxScrollTop(container));
}

function scrollToPosition(container: HTMLElement | null, top: number, behavior: ScrollBehavior): void {
    if (container) {
        container.scrollTo({ top, behavior });
    } else {
        window.scrollTo({ top, behavior });
    }
}

interface ScrollSession {
    target: Element;
    cancelled: boolean;
    programmatic: boolean;
    layoutDirty: boolean;
    sawScroll: boolean;
    settleTimer: ReturnType<typeof setTimeout> | null;
    layoutTimer: ReturnType<typeof setTimeout> | null;
    fallbackTimer: ReturnType<typeof setTimeout> | null;
    resizeObserver: ResizeObserver | null;
    dispose: (() => void) | null;
}

let activeScrollSession: ScrollSession | null = null;

function cancelActiveScrollSession(): void {
    if (!activeScrollSession) return;
    const session = activeScrollSession;
    activeScrollSession = null;
    session.cancelled = true;
    session.dispose?.();
}

function scrollToElement(targetElement: Element | null, smooth = true): void {
    if (!targetElement || !targetElement.isConnected) return;
    const targetEl: Element = targetElement;

    cancelActiveScrollSession();

    const container = getScrollContainer();
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = smooth && !reduceMotion ? 'smooth' : 'auto';

    const session: ScrollSession = {
        target: targetEl,
        cancelled: false,
        programmatic: false,
        layoutDirty: false,
        sawScroll: false,
        settleTimer: null,
        layoutTimer: null,
        fallbackTimer: null,
        resizeObserver: null,
        dispose: null,
    };

    type TimerKey = 'settleTimer' | 'layoutTimer' | 'fallbackTimer';

    function clearTimer(key: TimerKey): void {
        const timer = session[key];
        if (timer === null) return;
        clearTimeout(timer);
        session[key] = null;
    }

    function issueScroll(): void {
        if (session.cancelled) return;
        const desired = computeScrollTarget(targetEl, container);
        const current = readScrollTop(container);
        session.layoutDirty = false;
        if (Math.abs(current - desired) <= ARRIVAL_TOLERANCE) {
            session.programmatic = false;
            return;
        }

        session.programmatic = true;
        session.sawScroll = false;
        clearTimer('fallbackTimer');
        scrollToPosition(container, desired, behavior);
        session.fallbackTimer = setTimeout(() => {
            session.fallbackTimer = null;
            if (session.cancelled || !session.programmatic) return;
            if (!session.sawScroll) {
                session.programmatic = false;
                verify();
            }
        }, 350);
    }

    function verify(): void {
        if (session.cancelled) return;
        if (!targetEl.isConnected) {
            cancelActiveScrollSession();
            return;
        }
        const desired = computeScrollTarget(targetEl, container);
        const current = readScrollTop(container);
        if (Math.abs(current - desired) <= ARRIVAL_TOLERANCE) {
            session.programmatic = false;
            session.layoutDirty = false;
            return;
        }
        issueScroll();
    }

    function onScroll(): void {
        if (session.cancelled) return;
        /*
         * A scroll that we did not start and that was not caused by a layout
         * change means the reader took over (for example by dragging the
         * scrollbar, which does not always fire pointerdown). Stop chasing the
         * anchor instead of fighting the user.
         */
        if (!session.programmatic && !session.layoutDirty) {
            cancelActiveScrollSession();
            return;
        }
        session.sawScroll = true;
        clearTimer('settleTimer');
        session.settleTimer = setTimeout(() => {
            session.settleTimer = null;
            session.programmatic = false;
            session.sawScroll = false;
            verify();
        }, SCROLL_SETTLE_DELAY);
    }

    function onLayoutChange(): void {
        if (session.cancelled) return;
        if (!targetEl.isConnected) {
            cancelActiveScrollSession();
            return;
        }
        session.layoutDirty = true;
        clearTimer('layoutTimer');
        session.layoutTimer = setTimeout(() => {
            session.layoutTimer = null;
            if (session.cancelled || session.programmatic) return;
            verify();
        }, LAYOUT_SETTLE_DELAY);
    }

    const onUserInput = (): void => cancelActiveScrollSession();
    const onKeyDown = (event: KeyboardEvent): void => {
        if (USER_SCROLL_KEYS.has(event.key)) cancelActiveScrollSession();
    };

    document.addEventListener('pointerdown', onUserInput, true);
    window.addEventListener('touchstart', onUserInput, { passive: true });
    window.addEventListener('wheel', onUserInput, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    if (container) container.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('load', onLayoutChange, true);
    window.addEventListener('load', onLayoutChange);
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            if (!session.cancelled) onLayoutChange();
        }).catch(() => {
            // Font loading errors are not fatal for anchor scrolling.
        });
    }

    if (typeof ResizeObserver !== 'undefined') {
        session.resizeObserver = new ResizeObserver(onLayoutChange);
        const observed = new Set<Element>();
        const observe = (element: Element | null): void => {
            if (!element || observed.has(element)) return;
            observed.add(element);
            session.resizeObserver?.observe(element);
        };
        observe(document.querySelector('.article'));
        observe(document.querySelector('.main-content-body'));
        observe(document.body);
        if (container) observe(container);
    }

    session.dispose = () => {
        clearTimer('settleTimer');
        clearTimer('layoutTimer');
        clearTimer('fallbackTimer');
        document.removeEventListener('pointerdown', onUserInput, true);
        window.removeEventListener('touchstart', onUserInput);
        window.removeEventListener('wheel', onUserInput);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('scroll', onScroll);
        if (container) container.removeEventListener('scroll', onScroll);
        document.removeEventListener('load', onLayoutChange, true);
        window.removeEventListener('load', onLayoutChange);
        if (session.resizeObserver) {
            session.resizeObserver.disconnect();
            session.resizeObserver = null;
        }
    };

    activeScrollSession = session;
    issueScroll();
}

export function initHeadingAnchors(): void {
    const anchorLinks = document.querySelectorAll<HTMLAnchorElement>('.heading-anchor-link');
    if (!anchorLinks.length) return;

    anchorLinks.forEach((anchorLink) => {
        anchorLink.addEventListener('click', (e) => {
            const href = anchorLink.getAttribute('href');
            if (!href || !href.startsWith('#')) return;

            e.preventDefault();
            const heading = anchorLink.closest('h1, h2, h3, h4, h5, h6');
            if (!heading) return;

            try {
                history.pushState(null, '', href);
            } catch {
                // Sandboxed previews can reject history updates; the scroll
                // must still work in that case.
            }
            scrollToElement(heading, true);
        });
    });
}

/*
 * Plain in-article links such as "see section 5" are native fragment links.
 * Inside the docs shell the browser has to find the right nested scroll
 * container on its own, and some engines either skip the smooth scroll or
 * land without the fixed-header offset. Route heading jumps through the same
 * scrollToElement() path as the ToC so every anchor behaves identically.
 */
export function initContentAnchors(): void {
    const article = document.querySelector<HTMLElement>('.article');
    if (!article) return;

    article.addEventListener('click', (event: MouseEvent) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!(event.target instanceof Element)) return;

        const link = event.target.closest('a[href^="#"]');
        if (!link || !article.contains(link)) return;
        if (link.classList.contains('heading-anchor-link')) return;
        if (link.closest('[role="dialog"], .modal-container, .define-modal-container')) return;

        const href = link.getAttribute('href');
        if (!href || href === '#') return;

        const id = decodeHashFragment(href);
        const target = document.getElementById(id) || document.getElementById(cleanIdKey(id));
        if (!target || !/^H[1-6]$/.test(target.tagName)) return;

        event.preventDefault();
        try {
            history.pushState(null, '', href);
        } catch {
            // See above: scrolling is more important than the URL update.
        }
        scrollToElement(target, true);
    });
}

function unwrapElement(element: Element): void {
    const parent = element.parentNode;
    if (!parent) return;
    while (element.firstChild) {
        parent.insertBefore(element.firstChild, element);
    }
    parent.removeChild(element);
}

function getCleanHeadingText(header: Element): string {
    const clone = header.cloneNode(true);
    if (!(clone instanceof Element)) return (header.textContent || '').trim();
    clone.querySelectorAll('.heading-anchor-link, .define-inline-content, template').forEach((el) => el.remove());
    return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

function getCleanHeadingTocHtml(header: Element): string {
    const clone = header.cloneNode(true);
    if (!(clone instanceof Element)) return '';
    clone.querySelectorAll('.heading-anchor-link, .define-inline-content, template').forEach((el) => el.remove());

    clone.querySelectorAll('.define-wrapper').forEach((wrapper) => {
        const trigger = wrapper.querySelector('.define-trigger, .define-math-trigger');
        if (!trigger) {
            unwrapElement(wrapper);
            return;
        }
        while (trigger.firstChild) {
            wrapper.parentNode?.insertBefore(trigger.firstChild, wrapper);
        }
        wrapper.remove();
    });

    clone.querySelectorAll('.define-trigger, .define-math-trigger, a').forEach(unwrapElement);

    return clone.innerHTML.replace(/\s+/g, ' ').trim();
}

export function slugify(text: string): string {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .replace(/[\s_]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/* Index of the last heading at or above the activation line. */
export function findActiveHeadingIndex(offsets: number[], sorted: boolean, currentScrollTop: number): number {
    const limit = currentScrollTop + 100;
    const last = offsets.length - 1;
    if (last < 0) return 0;

    if (!sorted) {
        let linearIndex = 0;
        for (let i = 0; i <= last; i++) {
            const value = offsets[i];
            if (value !== undefined && value <= limit) linearIndex = i;
        }
        return linearIndex;
    }

    let low = 0;
    let high = last;
    let result = 0;
    while (low <= high) {
        const mid = (low + high) >> 1;
        const value = offsets[mid];
        if (value !== undefined && value <= limit) {
            result = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    return result;
}

function cleanIdKey(str: string): string {
    return decodeURIComponentSafe(str).replace(/^-+|-+$/g, '');
}

export function initTocAndScroll(): void {
    const tocContainer = document.getElementById('TableOfContents') || document.getElementById('TableOfContentsInline') || document.querySelector('.toc-nav, .toc-inline-nav');
    if (!tocContainer) return;

    const tocLinks = document.querySelectorAll<HTMLAnchorElement>('#TableOfContents a, #TableOfContentsInline a, .toc-nav a, .sidebar-toc-nav a, .toc-inline-nav a');
    if (!tocLinks.length) return;

    const headings = Array.from(document.querySelectorAll<HTMLElement>('.article h1, .article h2, .article h3, .article h4, .article h5, .article h6'));
    const idToHeaderMap = new Map<string, HTMLElement>();
    const headingSet = new Set<Element>(headings);
    const usedIds = new Set<string>();
    document.querySelectorAll<HTMLElement>('[id]').forEach((element) => {
        if (!headingSet.has(element) && element.id) usedIds.add(element.id);
    });

    headings.forEach((h) => {
        const cleanText = getCleanHeadingText(h);
        const canonicalId = slugify(cleanText);
        const oldId = h.id;

        // Sync Goldmark heading IDs that lost inline shortcode content with the full canonical slug
        let desiredId = oldId;
        if (canonicalId && canonicalId !== oldId && (canonicalId.startsWith(oldId) || h.querySelector('.define-wrapper, .define-math-trigger'))) {
            desiredId = canonicalId;
        }

        const baseId = desiredId || canonicalId || 'heading';
        let uniqueId = baseId;
        let suffix = 1;
        while (usedIds.has(uniqueId)) {
            uniqueId = `${baseId}-${suffix}`;
            suffix += 1;
        }
        usedIds.add(uniqueId);

        if (uniqueId !== oldId) {
            h.id = uniqueId;
            const anchorLink = h.querySelector('.heading-anchor-link');
            if (anchorLink) {
                anchorLink.setAttribute('href', '#' + uniqueId);
            }
        }

        if (h.id) {
            idToHeaderMap.set(h.id, h);
            idToHeaderMap.set(cleanIdKey(h.id), h);
        }
        if (oldId) {
            idToHeaderMap.set(oldId, h);
            idToHeaderMap.set(cleanIdKey(oldId), h);
        }
    });

    const headerToLinksMap = new Map<HTMLElement, HTMLAnchorElement[]>();
    const observedHeadings: HTMLElement[] = [];

    function handleInitialHash(): void {
        if (!window.location.hash) return;
        const rawId = decodeURIComponentSafe(window.location.hash.substring(1));
        const target = idToHeaderMap.get(rawId) || idToHeaderMap.get(cleanIdKey(rawId)) || idToHeaderMap.get(slugify(rawId));
        if (target) {
            requestAnimationFrame(() => scrollToElement(target, false));
        }
    }

    tocLinks.forEach((link) => {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('#')) return;
        const rawId = decodeURIComponentSafe(href.substring(1));
        const header = idToHeaderMap.get(rawId) || idToHeaderMap.get(cleanIdKey(rawId));

        if (header) {
            const cleanText = getCleanHeadingText(header);
            const cleanTocHtml = getCleanHeadingTocHtml(header);

            if (/hahahugoshortcode/i.test(link.textContent || '') || header.querySelector('.define-wrapper, .define-math-trigger')) {
                const tocContent = cleanTocHtml || cleanText;
                if (tocContent) {
                    link.innerHTML = tocContent;
                }
            }

            link.setAttribute('href', '#' + header.id);

            const existingLinks = headerToLinksMap.get(header);
            if (!existingLinks) {
                headerToLinksMap.set(header, [link]);
                observedHeadings.push(header);
            } else {
                existingLinks.push(link);
            }

            link.addEventListener('click', (e) => {
                e.preventDefault();
                try {
                    history.pushState(null, '', '#' + header.id);
                } catch {
                    // The scroll must work even when history is unavailable.
                }

                const inlineToc = link.closest('.toc-inline');
                if (inlineToc) {
                    /*
                     * Closing the collapsible ToC changes the height of the
                     * article above the target. Wait for that layout change to
                     * settle before measuring, otherwise the smooth scroll is
                     * computed against the old, taller page and stops short.
                     */
                    inlineToc.removeAttribute('open');
                    requestAnimationFrame(() => scrollToElement(header, true));
                } else {
                    scrollToElement(header, true);
                }
            });
        }
    });

    handleInitialHash();

    if (!observedHeadings.length) return;

    observedHeadings.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

    function scrollTocContainer(activeLink: HTMLAnchorElement): void {
        const tocSidebar = activeLink.closest<HTMLElement>('.toc-sidebar, .sidebar-toc-section');
        if (!tocSidebar) return;

        /*
         * Compare offsets instead of getBoundingClientRect(): reading geometry
         * for every TOC link on each scroll frame forces a synchronous layout
         * and is the main source of jank while reading long articles.
         */
        const linkTop = activeLink.offsetTop;
        const linkHeight = activeLink.offsetHeight;
        const margin = 50;
        const scrollTop = tocSidebar.scrollTop;
        const isOutOfView = (linkTop < scrollTop + margin) ||
                            (linkTop + linkHeight > scrollTop + tocSidebar.clientHeight - margin);

        if (isOutOfView) {
            const targetScrollTop = linkTop - (tocSidebar.clientHeight / 2) + (linkHeight / 2);
            /*
             * Keep this instant. A smooth scroll here runs at the same time as
             * the smooth scroll of the article itself; some engines cancel the
             * page scroll when a second smooth scroll starts, so the page
             * stops before the clicked heading is reached.
             */
            tocSidebar.scrollTo({
                top: Math.max(0, targetScrollTop),
                behavior: 'auto'
            });
        }
    }

    let lastActiveHeader: HTMLElement | null = null;

    function setActiveHeading(activeHeader: HTMLElement | undefined): void {
        if (!activeHeader || activeHeader === lastActiveHeader) return;
        lastActiveHeader = activeHeader;

        tocLinks.forEach((l) => l.classList.remove('active'));
        const links = headerToLinksMap.get(activeHeader);
        if (links) {
            links.forEach((l) => {
                l.classList.add('active');
                scrollTocContainer(l);
            });
        }
    }

    let scrollContainer: HTMLElement | null = null;
    let article: HTMLElement | null = null;
    let layoutReady = false;
    const visibleHeadings = new Set<HTMLElement>();

    /*
     * Cached vertical offsets of every observed heading in the coordinate
     * space of the active scroll container. They are rebuilt only when the
     * layout can actually move: resize, or the article's own height changing
     * (details/define expansion, lazy image load, late font swap).
     */
    let headingOffsets: number[] = [];
    let offsetsSorted = true;

    function computeHeadingOffsets(): void {
        if (!scrollContainer) {
            const scrollY = window.scrollY;
            headingOffsets = observedHeadings.map((h) => h.getBoundingClientRect().top + scrollY);
        } else {
            const containerRect = scrollContainer.getBoundingClientRect();
            const base = containerRect.top - scrollContainer.scrollTop;
            headingOffsets = observedHeadings.map((h) => h.getBoundingClientRect().top - base);
        }

        offsetsSorted = headingOffsets.every((value, index) => index === 0 || value >= (headingOffsets[index - 1] ?? value));
    }

    function updateActive(): void {
        const currentScrollTop = scrollContainer ? scrollContainer.scrollTop : window.scrollY;

        if (currentScrollTop < 120) {
            setActiveHeading(observedHeadings[0]);
            return;
        }

        if (visibleHeadings.size > 0) {
            for (let i = 0; i < observedHeadings.length; i++) {
                const heading = observedHeadings[i];
                if (heading && visibleHeadings.has(heading)) {
                    setActiveHeading(heading);
                    return;
                }
            }
        }

        if (headingOffsets.length !== observedHeadings.length) {
            computeHeadingOffsets();
        }

        setActiveHeading(observedHeadings[findActiveHeadingIndex(headingOffsets, offsetsSorted, currentScrollTop)]);
    }

    let observer: IntersectionObserver | null = null;

    function setupObserver(): void {
        if (observer) {
            observer.disconnect();
            visibleHeadings.clear();
        }

        const nextObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.target instanceof HTMLElement) {
                    if (entry.isIntersecting) {
                        visibleHeadings.add(entry.target);
                    } else {
                        visibleHeadings.delete(entry.target);
                    }
                }
            });
            updateActive();
        }, {
            root: scrollContainer || null,
            rootMargin: '-20px 0px -65% 0px',
            threshold: 0
        });
        observer = nextObserver;

        observedHeadings.forEach((h) => nextObserver.observe(h));
    }

    let ticking = false;
    const onScroll = (): void => {
        if (!layoutReady || ticking) return;
        requestAnimationFrame(() => {
            updateActive();
            ticking = false;
        });
        ticking = true;
    };

    let boundScrollContainer: HTMLElement | null = null;

    function bindScrollContainer(nextContainer: HTMLElement | null): void {
        if (boundScrollContainer && boundScrollContainer !== nextContainer) {
            boundScrollContainer.removeEventListener('scroll', onScroll);
        }
        boundScrollContainer = nextContainer;
        if (boundScrollContainer) {
            boundScrollContainer.addEventListener('scroll', onScroll, { passive: true });
        }
    }

    function initLayout(): void {
        if (layoutReady) return;
        /*
         * Reading scroll offsets and heading rects synchronously during the
         * deferred bundle task forces a full-document layout before first
         * paint (Lighthouse long task / forced reflow on long articles). Wait
         * until the browser has painted once; by then the layout is already
         * warm and the observer has real geometry to work with.
         */
        scrollContainer = getScrollContainer();
        article = document.querySelector<HTMLElement>('.article');
        layoutReady = true;
        computeHeadingOffsets();
        setupObserver();
        updateActive();

        if (typeof ResizeObserver !== 'undefined') {
            let layoutResizeTimer: ReturnType<typeof setTimeout> | undefined;
            const layoutObserver = new ResizeObserver(() => {
                if (layoutResizeTimer !== undefined) clearTimeout(layoutResizeTimer);
                layoutResizeTimer = setTimeout(() => {
                    computeHeadingOffsets();
                    updateActive();
                }, 50);
            });

            /*
             * The article observer catches growth inside the prose (inline define
             * expansion, <details>, lazy images). The scroll container observer is
             * needed on mobile, where the collapsible TOC sits above the article:
             * opening it moves every heading without changing the article height.
             */
            if (article) layoutObserver.observe(article);
            if (scrollContainer && scrollContainer !== article) layoutObserver.observe(scrollContainer);
        }

        bindScrollContainer(scrollContainer);
    }

    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => requestAnimationFrame(initLayout));
    } else {
        setTimeout(initLayout, 0);
    }

    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    window.addEventListener('resize', () => {
        if (resizeTimer !== undefined) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (!layoutReady) return;
            const nextContainer = getScrollContainer();
            if (nextContainer !== scrollContainer) {
                scrollContainer = nextContainer;
                bindScrollContainer(scrollContainer);
            }
            computeHeadingOffsets();
            setupObserver();
            updateActive();
        }, 100);
    }, { passive: true });

    window.addEventListener('scroll', onScroll, { passive: true });
}
