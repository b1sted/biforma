const MODAL_SELECTOR = '[role="dialog"], .modal-container, .define-modal-container';

function findModalForLink(link) {
    return link.closest(MODAL_SELECTOR);
}

function findTargetById(container, id) {
    return Array.from(container.querySelectorAll('[id]')).find((element) => element.id === id) || null;
}

function decodeFragment(hash) {
    const raw = hash.slice(1);
    try {
        return decodeURIComponent(raw);
    } catch (error) {
        return raw;
    }
}

function handleAnchorClick(event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;

    const link = event.target.closest('a[href^="#"]');
    if (!link) return;

    const modal = findModalForLink(link);
    if (!modal) return;

    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;

    const id = decodeFragment(hash);
    if (!id) return;

    const target = findTargetById(modal, id);
    if (!target) return;

    event.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function initModalAnchors() {
    if (!document.querySelector('.modal-container, .define-modal-container, .define-trigger, #license-modal, #search-modal')) return;
    document.addEventListener('click', handleAnchorClick);
}
