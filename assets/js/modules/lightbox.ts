import { decodeDiagram, renderMermaidToSvgString, syncMermaidTriggerLabel } from './mermaid.ts';
import { registerModal, unregisterModal } from './modal-manager.ts';
import { renderMathIn } from './katex-config.ts';

type MediaElement = HTMLElement | SVGElement;
type MediaSize = { width: number; height: number };
type IntrinsicSizeGetter = () => MediaSize;

let lightboxEl: HTMLElement | null = null;
let mediaContainer: HTMLElement | null = null;
let captionEl: HTMLElement | null = null;

let closeTimer: ReturnType<typeof setTimeout> | null = null;

let scale = 1;
let translateX = 0;
let translateY = 0;
let isPanning = false;
let panStartX = 0;
let panStartY = 0;
let pinchStartDistance = 0;
let pinchStartScale = 1;
let lastTapTime = 0;

const MIN_SCALE = 1;
const MAX_SCALE = 10;
const ZOOM_STEP = 0.5;

function escapeHtml(value: string | null | undefined): string {
    const el = document.createElement('div');
    el.textContent = value || '';
    return el.innerHTML;
}

function htmlToText(html: string): string {
    const el = document.createElement('div');
    el.innerHTML = html || '';
    return el.textContent?.trim() ?? '';
}

const ARTICLE_IMAGE_SELECTOR = '.article img, .about-content img, .define-modal-body img';

function isClickableImage(img: Element): boolean {
    return !img.closest('a, .js-lightbox-trigger, .lightbox');
}

function imageCaptionHtml(img: HTMLImageElement): string {
    const figure = img.closest('figure');
    return figure?.querySelector<HTMLElement>('.figure-caption, figcaption')?.innerHTML
        || escapeHtml(img.alt || img.title || '');
}

function openImageElement(img: HTMLImageElement): void {
    // Prefer the full-resolution resource for the lightbox; img.src is only
    // the small fallback used by browsers without srcset support.
    openImage(img.dataset.full || img.currentSrc || img.src, imageCaptionHtml(img));
}

function enhanceMermaidTrigger(el: HTMLElement): void {
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    if (!el.hasAttribute('aria-haspopup')) el.setAttribute('aria-haspopup', 'dialog');
    if (!el.hasAttribute('aria-label') && !el.dataset.openLabel) {
        el.setAttribute('aria-label', window.i18n?.lightboxOpenDiagram || 'Open diagram in viewer');
    }
    syncMermaidTriggerLabel(el);
}

function enhanceImageTrigger(img: HTMLImageElement): void {
    if (!isClickableImage(img)) return;
    if (!img.hasAttribute('role')) img.setAttribute('role', 'button');
    if (!img.hasAttribute('tabindex')) img.setAttribute('tabindex', '0');
    if (!img.hasAttribute('aria-haspopup')) img.setAttribute('aria-haspopup', 'dialog');
    if (!img.hasAttribute('aria-label')) {
        const base = window.i18n?.lightboxOpenImage || 'Open image in viewer';
        const alt = img.alt?.trim();
        img.setAttribute('aria-label', alt ? `${base}: ${alt}` : base);
    }
}

export function enhanceLightboxTriggers(root: ParentNode = document): void {
    if (root instanceof Element) {
        if (root.matches('.mermaid.js-mermaid-lightbox')) enhanceMermaidTrigger(root as HTMLElement);
        if (root instanceof HTMLImageElement && root.matches(ARTICLE_IMAGE_SELECTOR)) enhanceImageTrigger(root);
    }
    if (typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll<HTMLElement>('.mermaid.js-mermaid-lightbox').forEach(enhanceMermaidTrigger);
    root.querySelectorAll<HTMLImageElement>(ARTICLE_IMAGE_SELECTOR).forEach(enhanceImageTrigger);
}

function observeDynamicTriggers(): void {
    if (typeof MutationObserver === 'undefined' || !document.body) return;
    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node instanceof Element) enhanceLightboxTriggers(node);
            }
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

export function setupLightboxTriggers(): void {
    enhanceLightboxTriggers(document);
    observeDynamicTriggers();

    document.addEventListener('click', (e) => {
        if (!(e.target instanceof Element)) return;
        const target = e.target;
        const trigger = target.closest<HTMLElement>('.js-lightbox-trigger');

        // Ignore clicks on captions, links, buttons and other interactive
        // elements. A `role="button"` element is only ignored when it is not
        // the lightbox trigger itself, so accessible triggers keep working.
        const interactive = target.closest('figcaption, .figure-caption, a, button, .define-trigger, [role="button"]');
        if (trigger) {
            if (interactive && interactive !== trigger) {
                return;
            }
            e.preventDefault();
            openTrigger(trigger);
            return;
        }

        // Enhanced image/diagram triggers carry role="button" themselves, so
        // handle them before the generic interactive-element guard.
        const mermaidTarget = target.closest<HTMLElement>('.mermaid.js-mermaid-lightbox');
        if (mermaidTarget) {
            if (target.closest('a, button, figcaption, .figure-caption, .define-trigger')) return;
            e.preventDefault();
            openMermaid(mermaidTarget);
            return;
        }

        const img = target.closest<HTMLImageElement>(ARTICLE_IMAGE_SELECTOR);
        if (img && isClickableImage(img)) {
            if (target.closest('a, button, figcaption, .figure-caption, .define-trigger')) return;
            e.preventDefault();
            openImageElement(img);
            return;
        }

        if (interactive) return;
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (!(e.target instanceof Element)) return;
        if (e.target.closest('a, button')) return;

        const trigger = e.target.closest<HTMLElement>('.js-lightbox-trigger[role="button"], .js-lightbox-trigger[tabindex]');
        if (trigger) {
            e.preventDefault();
            openTrigger(trigger);
            return;
        }

        const mermaidTarget = e.target.closest<HTMLElement>('.mermaid.js-mermaid-lightbox');
        if (mermaidTarget) {
            e.preventDefault();
            openMermaid(mermaidTarget);
            return;
        }

        const img = e.target.closest<HTMLImageElement>(ARTICLE_IMAGE_SELECTOR);
        if (img && isClickableImage(img)) {
            e.preventDefault();
            openImageElement(img);
        }
    });

    window.closeLightbox = close;
}

function openTrigger(trigger: HTMLElement): void {
    if (trigger.dataset.image) {
        const captionHtml = trigger.dataset.captionHtml || escapeHtml(trigger.dataset.caption || '');
        openImage(trigger.dataset.image, captionHtml);
        return;
    }

    const mermaidTarget = trigger.matches('.mermaid.js-mermaid-lightbox')
        ? trigger
        : trigger.querySelector<HTMLElement>('.mermaid.js-mermaid-lightbox');
    if (mermaidTarget) {
        openMermaid(mermaidTarget);
    }
}

function openImage(src: string | undefined, captionHtml: string): void {
    if (!src) return;

    const img = new Image();
    img.className = 'lightbox-image';
    img.decoding = 'async';
    img.alt = htmlToText(captionHtml);
    img.src = src;

    img.addEventListener('load', fitCurrentMedia, { once: true });

    show(img, captionHtml, () => ({ width: img.naturalWidth, height: img.naturalHeight }));

    if (img.complete && img.naturalWidth > 0) {
        fitCurrentMedia();
    }
}

function findActiveMermaidSvg(targetEl: Element): SVGElement | null {
    const container = targetEl.closest('.mermaid, .mermaid-wrapper') || targetEl;
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';

    // Prioritize the theme-matching SVG to prevent selecting hidden theme variants
    const themeSpecificSvg = container.querySelector<SVGElement>(isLight ? '.mermaid-svg-light svg' : '.mermaid-svg-dark svg');
    if (themeSpecificSvg) {
        return themeSpecificSvg;
    }

    const directSvg = targetEl.tagName?.toLowerCase() === 'svg'
        ? (targetEl instanceof SVGElement ? targetEl : null)
        : targetEl.closest<SVGElement>('svg');
    if (directSvg) {
        return directSvg;
    }

    const svgs = container.querySelectorAll<SVGElement>('svg');
    for (const s of svgs) {
        const parent = s.parentElement;
        if (parent && window.getComputedStyle(parent).display !== 'none') {
            return s;
        }
    }
    return svgs[0] || null;
}

function openMermaid(targetEl: Element): void {
    const figure = targetEl.closest('.mermaid-wrapper, figure');
    const captionHtml = figure?.querySelector<HTMLElement>('.figure-caption, figcaption')?.innerHTML || '';

    const activeSvg = findActiveMermaidSvg(targetEl);
    if (activeSvg) {
        const clone = activeSvg.cloneNode(true);
        if (clone instanceof SVGElement) {
            // Keep the class so .mermaid-diagram-svg rules (and the wrapping
            // overrides in mermaid.css) still apply after the clone leaves the
            // .mermaid wrapper and lands in #lightbox-media.
            clone.classList.add('mermaid-diagram-svg');
            show(clone, captionHtml, () => svgIntrinsicSize(clone));
            return;
        }
    }

    const container = targetEl.closest<HTMLElement>('.mermaid') || (targetEl instanceof HTMLElement ? targetEl : null);
    if (container) openMermaidFallback(container, captionHtml);
}

async function openMermaidFallback(mermaidEl: HTMLElement, captionHtml: string): Promise<void> {
    const placeholder = document.createElement('div');
    placeholder.className = 'lightbox-status';
    placeholder.textContent = window.i18n?.lightboxRendering || 'Rendering diagram…';
    show(placeholder, captionHtml, () => ({ width: 0, height: 0 }));

    const encoded = mermaidEl.dataset.diagram;
    if (!encoded) {
        placeholder.textContent = window.i18n?.lightboxLoadError || 'Failed to load diagram.';
        console.error('Lightbox: Missing SVG and data-diagram on .mermaid element.');
        return;
    }

    try {
        const svgString = await renderMermaidToSvgString(decodeDiagram(encoded));
        const wrapper = document.createElement('div');
        wrapper.innerHTML = svgString;
        const svgEl = wrapper.querySelector('svg');
        if (!(svgEl instanceof SVGElement)) throw new Error('mermaid.render() did not return an SVG element.');

        svgEl.classList.add('mermaid-diagram-svg');
        replaceMedia(svgEl, () => svgIntrinsicSize(svgEl));
    } catch (err) {
        console.error('Failed to render fallback diagram for lightbox:', err);
        placeholder.textContent = window.i18n?.lightboxRenderError || 'Failed to render diagram.';
    }
}

function svgIntrinsicSize(svgEl: SVGElement): MediaSize {
    const viewBox = svgEl.getAttribute('viewBox');
    const parts = viewBox ? viewBox.trim().split(/\s+/).map(Number) : null;
    if (parts && parts.length === 4) {
        const width = parts[2] ?? 0;
        const height = parts[3] ?? 0;
        if (width > 0 && height > 0) {
            return { width, height };
        }
    }
    return { width: 0, height: 0 };
}

function ensureLightbox(): void {
    if (lightboxEl) return;

    lightboxEl = document.createElement('div');
    lightboxEl.id = 'lightbox';
    lightboxEl.className = 'lightbox';
    lightboxEl.setAttribute('role', 'dialog');
    lightboxEl.setAttribute('aria-modal', 'true');
    lightboxEl.setAttribute('aria-label', window.i18n?.lightboxTitle || 'Image Viewer');

    lightboxEl.innerHTML = `
        <div class="lightbox-content">
            <div class="lightbox-media" id="lightbox-media"></div>
            <div class="lightbox-caption" id="lightbox-caption"></div>
        </div>
        <button class="lightbox-close" type="button" aria-label="${window.i18n?.close || 'Close'}">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
        </button>
        <div class="lightbox-toolbar">
            <button class="lightbox-btn zoom-out" type="button" aria-label="${window.i18n?.lightboxZoomOut || 'Zoom out'}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
            </button>
            <span class="lightbox-scale" id="lightbox-scale">100%</span>
            <button class="lightbox-btn zoom-in" type="button" aria-label="${window.i18n?.lightboxZoomIn || 'Zoom in'}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
            </button>
            <button class="lightbox-btn zoom-reset" type="button" aria-label="${window.i18n?.lightboxZoomReset || 'Reset zoom'}">1:1</button>
        </div>
    `;
    document.body.appendChild(lightboxEl);

    const media = lightboxEl.querySelector<HTMLElement>('#lightbox-media');
    const caption = lightboxEl.querySelector<HTMLElement>('#lightbox-caption');
    if (!media || !caption) return;
    mediaContainer = media;
    captionEl = caption;

    lightboxEl.querySelector('.lightbox-close')?.addEventListener('click', close);

    // Close when clicking backdrop or empty space outside media
    lightboxEl.addEventListener('click', (e) => {
        if (!(e.target instanceof Element)) return;
        // Links and definitions inside the caption keep the viewer open.
        if (e.target.closest('#lightbox-caption a, #lightbox-caption .define-trigger')) {
            return;
        }
        if (e.target.closest('.lightbox-toolbar, .lightbox-close, .lightbox-caption, #lightbox-media')) {
            return;
        }
        close();
    });

    // Handle clicks inside mediaContainer: zoom if clicked on media (img/svg), close if clicked on empty space around it
    media.addEventListener('click', (e) => {
        if (isPanning) return;
        if (!(e.target instanceof Element)) return;

        const isDirectMedia = e.target.closest('img, svg') !== null;
        if (isDirectMedia) {
            e.stopPropagation();
            scale <= MIN_SCALE ? zoomTo(2.5, { x: e.clientX, y: e.clientY }) : resetZoom();
        } else {
            close();
        }
    });

    lightboxEl.querySelector('.zoom-in')?.addEventListener('click', (e) => {
        e.stopPropagation();
        zoomTo(Math.min(MAX_SCALE, scale + ZOOM_STEP), viewportCenter());
    });
    lightboxEl.querySelector('.zoom-out')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const next = Math.max(MIN_SCALE, scale - ZOOM_STEP);
        next <= MIN_SCALE ? resetZoom() : zoomTo(next, viewportCenter());
    });
    lightboxEl.querySelector('.zoom-reset')?.addEventListener('click', (e) => {
        e.stopPropagation();
        resetZoom();
    });

    media.addEventListener('wheel', (e) => {
        e.preventDefault();
        const direction = e.deltaY < 0 ? 1 : -1;
        const next = Math.min(Math.max(MIN_SCALE, scale + scale * 0.15 * direction), MAX_SCALE);
        next <= MIN_SCALE ? resetZoom() : zoomTo(next, { x: e.clientX, y: e.clientY });
    }, { passive: false });

    media.addEventListener('mousedown', (e) => {
        if (scale <= MIN_SCALE) return;
        e.preventDefault();
        panStartX = e.clientX - translateX;
        panStartY = e.clientY - translateY;

        const onMove = (moveEvent: MouseEvent): void => {
            isPanning = true;
            translateX = moveEvent.clientX - panStartX;
            translateY = moveEvent.clientY - panStartY;
            requestAnimationFrame(applyTransform);
        };
        const onUp = (): void => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            setTimeout(() => { isPanning = false; }, 50);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    });

    media.addEventListener('touchstart', handleTouchStart, { passive: false });
    media.addEventListener('touchmove', handleTouchMove, { passive: false });
    media.addEventListener('touchend', handleTouchEnd, { passive: true });

    window.addEventListener('resize', () => {
        if (lightboxEl?.classList.contains('active')) fitCurrentMedia();
    });
}

let currentGetIntrinsicSize: IntrinsicSizeGetter = () => ({ width: 0, height: 0 });

function setCaption(captionHtml: string): void {
    if (!captionEl) return;
    captionEl.innerHTML = captionHtml || '';
    const hasCaption = Boolean(captionHtml && captionEl.textContent?.trim());
    captionEl.style.display = hasCaption ? 'block' : 'none';

    if (hasCaption) renderMathIn(captionEl);
}

function show(el: MediaElement, captionHtml: string, getIntrinsicSize: IntrinsicSizeGetter): void {
    ensureLightbox();
    if (!lightboxEl || !mediaContainer) return;
    if (closeTimer !== null) clearTimeout(closeTimer);
    closeTimer = null;
    const opener = document.activeElement;

    setCaption(captionHtml);

    replaceMedia(el, getIntrinsicSize);

    lightboxEl.classList.add('active');
    registerModal({
        id: 'lightbox',
        element: lightboxEl,
        opener,
        onDismiss: close,
    });

    setTimeout(() => lightboxEl?.querySelector<HTMLElement>('.lightbox-close')?.focus(), 50);
}

function replaceMedia(el: MediaElement, getIntrinsicSize: IntrinsicSizeGetter): void {
    if (!mediaContainer) return;
    currentGetIntrinsicSize = getIntrinsicSize;
    mediaContainer.innerHTML = '';
    mediaContainer.appendChild(el);
    resetZoom();
    fitCurrentMedia();
}

function firstMediaElement(): MediaElement | null {
    const el = mediaContainer?.firstElementChild;
    if (el instanceof HTMLElement || el instanceof SVGElement) return el;
    return null;
}

function fitCurrentMedia(): void {
    const el = firstMediaElement();
    if (!el) return;

    const { width, height } = currentGetIntrinsicSize();
    const hasCaption = Boolean(captionEl?.textContent?.trim());

    el.style.display = 'block';
    el.style.margin = 'auto';
    el.style.maxWidth = 'none';
    el.style.maxHeight = 'none';
    el.removeAttribute('width');
    el.removeAttribute('height');

    if (width > 0 && height > 0) {
        const maxWidth = window.innerWidth * 0.9;
        // Allocate vertical buffer for caption and toolbar to prevent overlap
        const captionHeight = hasCaption && captionEl ? captionEl.getBoundingClientRect().height : 0;
        const ratioCap = window.innerHeight * (hasCaption ? 0.68 : 0.76);
        const maxHeight = Math.max(160, Math.min(ratioCap, window.innerHeight - captionHeight - 130));
        // Vector media (SVG images and inline diagrams) can be enlarged to fit
        // the viewport without losing sharpness; raster images stay capped at
        // their natural size to avoid blur.
        const isVector = el.tagName?.toLowerCase() === 'svg'
            || (el instanceof HTMLImageElement && /\.svg(?:[?#]|$)/i.test(el.src));
        const fitScale = isVector
            ? Math.min(maxWidth / width, maxHeight / height)
            : Math.min(maxWidth / width, maxHeight / height, 1);
        el.style.width = `${width * fitScale}px`;
        el.style.height = `${height * fitScale}px`;
    } else {
        el.style.width = `${window.innerWidth * 0.9}px`;
        el.style.height = 'auto';
    }
}

function viewportCenter(): { x: number; y: number } {
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

function applyTransform(): void {
    const el = firstMediaElement();
    if (!el) return;
    el.style.transform = scale > MIN_SCALE
        ? `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale})`
        : '';
    const scaleLabel = document.getElementById('lightbox-scale');
    if (scaleLabel) scaleLabel.textContent = `${Math.round(scale * 100)}%`;
}

function zoomTo(targetScale: number, origin: { x: number; y: number }): void {
    if (targetScale <= MIN_SCALE) {
        resetZoom();
        return;
    }

    const el = firstMediaElement();
    if (el) {
        el.classList.remove('zoomable');
        el.classList.add('zoomed');
    }

    const offsetX = origin.x - window.innerWidth / 2;
    const offsetY = origin.y - window.innerHeight / 2;
    const ratio = targetScale / scale;
    translateX = translateX * ratio - offsetX * (ratio - 1);
    translateY = translateY * ratio - offsetY * (ratio - 1);
    scale = targetScale;

    requestAnimationFrame(applyTransform);
}

function resetZoom(): void {
    scale = MIN_SCALE;
    translateX = 0;
    translateY = 0;

    const el = firstMediaElement();
    if (el) {
        el.classList.remove('zoomed');
        el.classList.add('zoomable');
        el.style.transform = '';
    }

    const scaleLabel = document.getElementById('lightbox-scale');
    if (scaleLabel) scaleLabel.textContent = '100%';
}

function handleTouchStart(e: TouchEvent): void {
    const firstTouch = e.touches[0];
    if (e.touches.length === 1 && firstTouch) {
        const now = Date.now();
        if (now - lastTapTime < 300) {
            e.preventDefault();
            scale <= MIN_SCALE ? zoomTo(2.5, { x: firstTouch.clientX, y: firstTouch.clientY }) : resetZoom();
            lastTapTime = 0;
            return;
        }
        lastTapTime = now;

        if (scale > MIN_SCALE) {
            panStartX = firstTouch.clientX - translateX;
            panStartY = firstTouch.clientY - translateY;
        }
    } else if (e.touches.length === 2) {
        isPanning = false;
        pinchStartDistance = touchDistance(e.touches);
        pinchStartScale = scale;
    }
}

function handleTouchMove(e: TouchEvent): void {
    const firstTouch = e.touches[0];
    const secondTouch = e.touches[1];
    if (e.touches.length === 1 && scale > MIN_SCALE && firstTouch) {
        e.preventDefault();
        isPanning = true;
        translateX = firstTouch.clientX - panStartX;
        translateY = firstTouch.clientY - panStartY;
        requestAnimationFrame(applyTransform);
    } else if (e.touches.length === 2 && pinchStartDistance > 0 && firstTouch && secondTouch) {
        e.preventDefault();
        const ratio = touchDistance(e.touches) / pinchStartDistance;
        const targetScale = Math.min(Math.max(MIN_SCALE, pinchStartScale * ratio), MAX_SCALE);
        const mid = {
            x: (firstTouch.clientX + secondTouch.clientX) / 2,
            y: (firstTouch.clientY + secondTouch.clientY) / 2,
        };
        zoomTo(targetScale, mid);
    }
}

function handleTouchEnd(e: TouchEvent): void {
    const firstTouch = e.touches[0];
    if (e.touches.length === 1 && pinchStartDistance > 0 && firstTouch) {
        pinchStartDistance = 0;
        panStartX = firstTouch.clientX - translateX;
        panStartY = firstTouch.clientY - translateY;
    } else if (e.touches.length === 0) {
        setTimeout(() => { isPanning = false; }, 50);
        pinchStartDistance = 0;
    }
}

function touchDistance(touches: TouchList): number {
    const first = touches[0];
    const second = touches[1];
    if (!first || !second) return 0;
    return Math.hypot(
        first.clientX - second.clientX,
        first.clientY - second.clientY
    );
}

function close(): void {
    if (!lightboxEl) return;
    unregisterModal('lightbox');
    if (closeTimer !== null) clearTimeout(closeTimer);
    closeTimer = null;
    lightboxEl.classList.remove('active');
    closeTimer = setTimeout(() => {
        if (mediaContainer) mediaContainer.innerHTML = '';
        resetZoom();
        closeTimer = null;
    }, 250);
}
