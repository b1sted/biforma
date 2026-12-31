import { decodeHashFragment } from './utils.ts';

const MODAL_SELECTOR = '[role="dialog"], .modal-container, .define-modal-container';

function findModalForLink(link: Element): Element | null {
    return link.closest(MODAL_SELECTOR);
}

function findTargetById(container: Element, id: string): Element | null {
    return Array.from(container.querySelectorAll('[id]')).find((element) => element.id === id) || null;
}

function handleAnchorClick(event: MouseEvent): void {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;

    const link = event.target.closest('a[href^="#"]');
    if (!link) return;

    const modal = findModalForLink(link);
    if (!modal) return;

    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;

    const id = decodeHashFragment(hash);
    if (!id) return;

    const target = findTargetById(modal, id);
    if (!target) return;

    event.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function initModalAnchors(): void {
    document.addEventListener('click', handleAnchorClick);
}
