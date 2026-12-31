import { registerModal, unregisterModal } from './modal-manager.ts';
import { hydrateContainer } from './hydrate.ts';
import { decodeBase64Utf8 } from './utils.ts';

let modalBackdrop: HTMLElement | null = null;
let modalTitleEl: HTMLElement | null = null;
let modalBodyEl: HTMLElement | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let focusTimer: ReturnType<typeof setTimeout> | null = null;

const MODAL_ANIMATION_DURATION = 200;

function clearFocusTimer(): void {
    if (focusTimer !== null) clearTimeout(focusTimer);
    focusTimer = null;
}

function ensureModal(): void {
    if (modalBackdrop) return;

    modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'define-modal-backdrop';
    modalBackdrop.setAttribute('role', 'dialog');
    modalBackdrop.setAttribute('aria-modal', 'true');
    modalBackdrop.setAttribute('aria-labelledby', 'define-modal-title');

    modalBackdrop.innerHTML = `
        <div class="define-modal-container">
            <div class="define-modal-header">
                <h3 class="define-modal-title" id="define-modal-title"></h3>
                <button type="button" class="define-modal-close" aria-label="${window.i18n?.close || 'Close'}">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
            </div>
            <div class="define-modal-body" id="define-modal-body"></div>
        </div>
    `;

    document.body.appendChild(modalBackdrop);

    modalTitleEl = modalBackdrop.querySelector<HTMLElement>('#define-modal-title');
    modalBodyEl = modalBackdrop.querySelector<HTMLElement>('#define-modal-body');

    const closeBtn = modalBackdrop.querySelector<HTMLElement>('.define-modal-close');
    closeBtn?.addEventListener('click', closeModal);

    modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeModal();
    });
}

function openModal(title: string | null | undefined, htmlContent: string): void {
    ensureModal();
    if (!modalBackdrop || !modalTitleEl || !modalBodyEl) return;
    if (closeTimer !== null) clearTimeout(closeTimer);
    closeTimer = null;
    clearFocusTimer();
    const opener = document.activeElement;

    modalTitleEl.innerHTML = title || '';
    modalBodyEl.innerHTML = htmlContent;
    modalBodyEl.scrollTop = 0;

    modalBackdrop.style.display = 'flex';
    void modalBackdrop.offsetHeight;
    modalBackdrop.classList.add('visible');

    registerModal({
        id: 'define-modal',
        element: modalBackdrop,
        opener,
        onDismiss: closeModal,
    });

    hydrateContainer(modalTitleEl, { tables: false, tabs: false, mermaid: false });
    hydrateContainer(modalBodyEl);

    focusTimer = setTimeout(() => {
        focusTimer = null;
        if (!modalBackdrop?.classList.contains('visible')) return;
        modalBackdrop.querySelector<HTMLElement>('.define-modal-close')?.focus();
    }, 50);
}

function closeModal(): void {
    if (!modalBackdrop) return;
    clearFocusTimer();
    unregisterModal('define-modal');
    if (closeTimer !== null) clearTimeout(closeTimer);
    closeTimer = null;

    modalBackdrop.classList.remove('visible');
    closeTimer = setTimeout(() => {
        if (modalBackdrop) modalBackdrop.style.display = 'none';
        closeTimer = null;
    }, MODAL_ANIMATION_DURATION);
}

function normalizeDefineSpacing(): void {
    document.querySelectorAll('.define-wrapper').forEach((wrapper) => {
        const next = wrapper.nextSibling;
        if (next && next.nodeType === Node.TEXT_NODE && next.nodeValue) {
            if (/^[\p{L}\p{N}]/u.test(next.nodeValue)) {
                next.nodeValue = ' ' + next.nodeValue;
            }
        }
    });
}

function getDefineModalTemplate(trigger: Element): HTMLTemplateElement | null {
    const triggerEl = trigger instanceof HTMLElement ? trigger : null;
    const nested = trigger.querySelector('[data-define]');
    const closest = trigger.closest('[data-define]');
    const id = triggerEl?.dataset.define
        || (nested instanceof HTMLElement ? nested.dataset.define : undefined)
        || (closest instanceof HTMLElement ? closest.dataset.define : undefined);
    if (!id) return null;
    return document.querySelector<HTMLTemplateElement>(`template.define-modal-template[data-define-id="${id}"]`);
}

function initDefineMathTriggers(): void {
    const preparedKatex = new Set<Element>();

    document.querySelectorAll<HTMLElement>('.define-math-trigger').forEach((trigger) => {
        const katex = trigger.closest('.katex');
        const hiddenLayer = trigger.closest('[aria-hidden="true"]');

        /*
         * KaTeX mirrors every formula: MathML for assistive technology and an
         * aria-hidden HTML layer for painting. The visual trigger lives in the
         * hidden layer, so a tabindex there would be a focusable control inside
         * aria-hidden content. Promote the outer .katex node instead.
         */
        if (hiddenLayer) {
            trigger.removeAttribute('role');
            trigger.removeAttribute('tabindex');
            trigger.removeAttribute('aria-haspopup');

            if (katex && !preparedKatex.has(katex)) {
                preparedKatex.add(katex);
                katex.setAttribute('role', 'button');
                katex.setAttribute('tabindex', '0');
                katex.setAttribute('aria-haspopup', 'dialog');

                const template = getDefineModalTemplate(trigger);
                const label = (template?.dataset.title || trigger.textContent || '')
                    .replace(/\$/g, '')
                    .replace(/\\/g, '')
                    .replace(/\s+/g, ' ')
                    .trim();
                if (label) katex.setAttribute('aria-label', label);
            }
            return;
        }

        if (!trigger.hasAttribute('role')) trigger.setAttribute('role', 'button');
        if (!trigger.hasAttribute('tabindex')) trigger.setAttribute('tabindex', '0');
        if (!trigger.hasAttribute('aria-haspopup')) trigger.setAttribute('aria-haspopup', 'dialog');
    });
}

function handleTriggerAction(trigger: HTMLElement, e?: Event): void {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }

    if (trigger.classList.contains('define-math-trigger') || !trigger.dataset.defineMode) {
        const tmpl = getDefineModalTemplate(trigger);
        if (!tmpl) return;

        const htmlContent = tmpl.dataset.content ? decodeBase64Utf8(tmpl.dataset.content) : tmpl.innerHTML;
        openModal(tmpl.dataset.title, htmlContent);
        return;
    }

    const wrapper = trigger.closest<HTMLElement>('.define-wrapper');
    if (!wrapper) return;

    const mode = trigger.dataset.defineMode;

    if (mode === 'inline') {
        const inlineContent = wrapper.querySelector<HTMLElement>('.define-inline-content');
        if (!inlineContent) return;

        const isOpen = inlineContent.classList.contains('is-open');
        if (isOpen) {
            inlineContent.classList.remove('is-open');
            trigger.setAttribute('aria-expanded', 'false');
            inlineContent.setAttribute('aria-hidden', 'true');
        } else {
            inlineContent.classList.add('is-open');
            trigger.setAttribute('aria-expanded', 'true');
            inlineContent.setAttribute('aria-hidden', 'false');
            hydrateContainer(inlineContent);
        }
    } else if (mode === 'modal') {
        const tmpl = wrapper.querySelector<HTMLTemplateElement>('.define-modal-template');
        if (!tmpl) return;

        let htmlContent = '';
        if (tmpl.dataset.content) {
            htmlContent = decodeBase64Utf8(tmpl.dataset.content);
        } else {
            htmlContent = tmpl.innerHTML;
        }

        openModal(tmpl.dataset.title, htmlContent);
    }
}

export function initDefine(): void {
    if (!document.querySelector('.define-trigger, .define-wrapper, .define-math-templates, template.define-modal-template')) return;
    normalizeDefineSpacing();
    initDefineMathTriggers();

    document.addEventListener('click', (e) => {
        if (!(e.target instanceof Element)) return;
        const trigger = e.target.closest<HTMLElement>('.define-trigger');
        if (trigger) {
            handleTriggerAction(trigger, e);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (!(e.target instanceof Element)) return;

        let trigger = e.target.closest<HTMLElement>('.define-trigger');
        if (!trigger) {
            const katex = e.target.closest<HTMLElement>('.katex[role="button"]');
            if (katex) trigger = katex.querySelector<HTMLElement>('.define-math-trigger');
        }

        if (trigger && (trigger.classList.contains('define-math-trigger') || e.target.classList.contains('define-trigger'))) {
            handleTriggerAction(trigger, e);
        }
    });
}
