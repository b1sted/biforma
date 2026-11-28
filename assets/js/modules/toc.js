function scrollToElement(targetElement, smooth = true) {
    if (!targetElement) return;

    const scrollContainer = document.querySelector('.main-content');
    const isMobile = window.innerWidth <= 1024;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = smooth && !reduceMotion ? 'smooth' : 'auto';

    if (isMobile || !scrollContainer) {
        const headerOffset = 70;
        const top = targetElement.getBoundingClientRect().top + window.scrollY - headerOffset;
        window.scrollTo({ top, behavior });
    } else {
        const offset = 24;
        const top = targetElement.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top + scrollContainer.scrollTop - offset;
        scrollContainer.scrollTo({ top, behavior });
    }
}

export function initHeadingAnchors() {
    const anchorLinks = document.querySelectorAll('.heading-anchor-link');
    if (!anchorLinks.length) return;

    anchorLinks.forEach((anchorLink) => {
        anchorLink.addEventListener('click', (e) => {
            const href = anchorLink.getAttribute('href');
            if (!href || !href.startsWith('#')) return;

            e.preventDefault();
            const heading = anchorLink.closest('h1, h2, h3, h4, h5, h6');
            if (!heading) return;

            history.pushState(null, null, href);
            scrollToElement(heading, true);
        });
    });
}

function unwrapElement(element) {
    const parent = element.parentNode;
    if (!parent) return;
    while (element.firstChild) {
        parent.insertBefore(element.firstChild, element);
    }
    parent.removeChild(element);
}

function getCleanHeadingText(header) {
    const clone = header.cloneNode(true);
    clone.querySelectorAll('.heading-anchor-link, .define-inline-content, template').forEach((el) => el.remove());
    return clone.textContent.replace(/\s+/g, ' ').trim();
}

function getCleanHeadingTocHtml(header) {
    const clone = header.cloneNode(true);
    clone.querySelectorAll('.heading-anchor-link, .define-inline-content, template').forEach((el) => el.remove());

    clone.querySelectorAll('.define-wrapper').forEach((wrapper) => {
        const trigger = wrapper.querySelector('.define-trigger, .define-math-trigger');
        if (!trigger) {
            unwrapElement(wrapper);
            return;
        }
        while (trigger.firstChild) {
            wrapper.parentNode.insertBefore(trigger.firstChild, wrapper);
        }
        wrapper.remove();
    });

    clone.querySelectorAll('.define-trigger, .define-math-trigger, a').forEach(unwrapElement);

    return clone.innerHTML.replace(/\s+/g, ' ').trim();
}

function slugify(text) {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .replace(/[\s_]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function cleanIdKey(str) {
    return decodeURIComponent(str).replace(/^-+|-+$/g, '');
}

export function initTocAndScroll() {
    const tocContainer = document.getElementById('TableOfContents') || document.getElementById('TableOfContentsMobile') || document.querySelector('.toc-nav');
    if (!tocContainer) return;

    const tocLinks = document.querySelectorAll('#TableOfContents a, #TableOfContentsMobile a, .toc-nav a, .sidebar-toc-nav a, .toc-mobile-nav a');
    if (!tocLinks.length) return;

    const headings = Array.from(document.querySelectorAll('.article h1, .article h2, .article h3, .article h4, .article h5, .article h6'));
    const idToHeaderMap = new Map();

    headings.forEach((h) => {
        const cleanText = getCleanHeadingText(h);
        const canonicalId = slugify(cleanText);
        const oldId = h.id;

        // Sync Goldmark heading IDs that lost inline shortcode content with the full canonical slug
        if (canonicalId && canonicalId !== oldId && (canonicalId.startsWith(oldId) || h.querySelector('.define-wrapper, .define-math-trigger'))) {
            h.id = canonicalId;
            const anchorLink = h.querySelector('.heading-anchor-link');
            if (anchorLink) {
                anchorLink.setAttribute('href', '#' + canonicalId);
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

    const headerToLinksMap = new Map();
    const observedHeadings = [];

    function handleInitialHash() {
        if (!window.location.hash) return;
        const rawId = decodeURIComponent(window.location.hash.substring(1));
        const target = idToHeaderMap.get(rawId) || idToHeaderMap.get(cleanIdKey(rawId)) || idToHeaderMap.get(slugify(rawId));
        if (target) {
            requestAnimationFrame(() => scrollToElement(target, false));
        }
    }

    tocLinks.forEach((link) => {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('#')) return;
        const rawId = decodeURIComponent(href.substring(1));
        const header = idToHeaderMap.get(rawId) || idToHeaderMap.get(cleanIdKey(rawId));

        if (header) {
            const cleanText = getCleanHeadingText(header);
            const cleanTocHtml = getCleanHeadingTocHtml(header);

            if (/hahahugoshortcode/i.test(link.textContent) || header.querySelector('.define-wrapper, .define-math-trigger')) {
                const tocContent = cleanTocHtml || cleanText;
                if (tocContent) {
                    link.innerHTML = tocContent;
                }
            }

            link.setAttribute('href', '#' + header.id);

            if (!headerToLinksMap.has(header)) {
                headerToLinksMap.set(header, []);
                observedHeadings.push(header);
            }
            headerToLinksMap.get(header).push(link);

            link.addEventListener('click', (e) => {
                e.preventDefault();
                history.pushState(null, null, '#' + header.id);

                const mobileToc = link.closest('.toc-mobile');
                if (mobileToc) mobileToc.removeAttribute('open');

                scrollToElement(header, true);
            });
        }
    });

    handleInitialHash();

    if (!observedHeadings.length) return;

    observedHeadings.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

    function scrollTocContainer(activeLink) {
        const tocSidebar = activeLink.closest('.toc-sidebar, .sidebar-toc-section');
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
            tocSidebar.scrollTo({
                top: Math.max(0, targetScrollTop),
                behavior: (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth'
            });
        }
    }

    let lastActiveHeader = null;

    function setActiveHeading(activeHeader) {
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

    const scrollContainer = document.querySelector('.main-content');
    const article = document.querySelector('.article');
    const visibleHeadings = new Set();

    /*
     * Cached vertical offsets of every observed heading in the coordinate
     * space of the active scroll container. They are rebuilt only when the
     * layout can actually move: resize, or the article's own height changing
     * (details/define expansion, lazy image load, late font swap).
     */
    let headingOffsets = [];
    let offsetsSorted = true;

    function computeHeadingOffsets() {
        const isMobile = window.innerWidth <= 1024;

        if (isMobile || !scrollContainer) {
            const scrollY = window.scrollY;
            headingOffsets = observedHeadings.map((h) => h.getBoundingClientRect().top + scrollY);
        } else {
            const containerRect = scrollContainer.getBoundingClientRect();
            const base = containerRect.top - scrollContainer.scrollTop;
            headingOffsets = observedHeadings.map((h) => h.getBoundingClientRect().top - base);
        }

        offsetsSorted = headingOffsets.every((value, index) => index === 0 || value >= headingOffsets[index - 1]);
    }

    /* Index of the last heading at or above the activation line. */
    function findActiveIndex(currentScrollTop) {
        const limit = currentScrollTop + 100;
        const last = headingOffsets.length - 1;
        if (last < 0) return 0;

        if (!offsetsSorted) {
            let linearIndex = 0;
            for (let i = 0; i <= last; i++) {
                if (headingOffsets[i] <= limit) linearIndex = i;
            }
            return linearIndex;
        }

        let low = 0;
        let high = last;
        let result = 0;
        while (low <= high) {
            const mid = (low + high) >> 1;
            if (headingOffsets[mid] <= limit) {
                result = mid;
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        return result;
    }

    function updateActive() {
        const isMobile = window.innerWidth <= 1024;
        const currentScrollTop = (isMobile || !scrollContainer) ? window.scrollY : scrollContainer.scrollTop;

        if (currentScrollTop < 120) {
            setActiveHeading(observedHeadings[0]);
            return;
        }

        if (visibleHeadings.size > 0) {
            for (let i = 0; i < observedHeadings.length; i++) {
                if (visibleHeadings.has(observedHeadings[i])) {
                    setActiveHeading(observedHeadings[i]);
                    return;
                }
            }
        }

        if (headingOffsets.length !== observedHeadings.length) {
            computeHeadingOffsets();
        }

        setActiveHeading(observedHeadings[findActiveIndex(currentScrollTop)]);
    }

    let observer = null;

    function setupObserver() {
        if (observer) {
            observer.disconnect();
            visibleHeadings.clear();
        }

        const isMobile = window.innerWidth <= 1024;
        observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    visibleHeadings.add(entry.target);
                } else {
                    visibleHeadings.delete(entry.target);
                }
            });
            updateActive();
        }, {
            root: isMobile ? null : scrollContainer,
            rootMargin: '-20px 0px -65% 0px',
            threshold: 0
        });

        observedHeadings.forEach((h) => observer.observe(h));
    }

    computeHeadingOffsets();
    setupObserver();
    updateActive();

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            computeHeadingOffsets();
            setupObserver();
            updateActive();
        }, 100);
    }, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
        let layoutResizeTimer;
        const layoutObserver = new ResizeObserver(() => {
            clearTimeout(layoutResizeTimer);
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

    let ticking = false;
    const onScroll = () => {
        if (!ticking) {
            requestAnimationFrame(() => {
                updateActive();
                ticking = false;
            });
            ticking = true;
        }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    if (scrollContainer) {
        scrollContainer.addEventListener('scroll', onScroll, { passive: true });
    }
}
