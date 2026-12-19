import { isFocusVisible, restoreFocus } from './focus.js';

let modalBackdrop = null;
let modalTitleEl = null;
let modalBodyEl = null;
let previousActiveElement = null;
let shouldRestoreFocus = false;
let closeTimer = null;

const MODAL_ANIMATION_DURATION = 200;

function ensureModal() {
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
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
            </div>
            <div class="define-modal-body" id="define-modal-body"></div>
        </div>
    `;

    document.body.appendChild(modalBackdrop);

    modalTitleEl = modalBackdrop.querySelector('#define-modal-title');
    modalBodyEl = modalBackdrop.querySelector('#define-modal-body');

    const closeBtn = modalBackdrop.querySelector('.define-modal-close');
    closeBtn.addEventListener('click', closeModal);

    modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeModal();
    });

    document.addEventListener('keydown', (e) => {
        if (!modalBackdrop.classList.contains('visible')) return;

        if (e.key === 'Escape') {
            closeModal();
            return;
        }

        if (e.key === 'Tab') {
            const focusables = modalBackdrop.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])');
            if (!focusables.length) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];

            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });
}

function renderMath(container) {
    const mathFn = window.renderMathInElement || (typeof renderMathInElement === 'function' ? renderMathInElement : null);
    if (mathFn) {
        try {
            mathFn(container, {
                delimiters: [
                    { left: '$$', right: '$$', display: true },
                    { left: '$', right: '$', display: false },
                    { left: '\\(', right: '\\)', display: false },
                    { left: '\\[', right: '\\]', display: true }
                ],
                throwOnError: false,
                trust: (context) => context.command === '\\htmlData' || context.command === '\\htmlClass',
                strict: (errorCode) => (errorCode === 'htmlExtension' ? 'ignore' : 'warn')
            });
        } catch (e) {}
    }
}

function decodeBase64Utf8(base64Str) {
    try {
        const bin = atob(base64Str);
        const bytes = Uint8Array.from(bin, (m) => m.codePointAt(0));
        return new TextDecoder().decode(bytes);
    } catch (e) {
        return '';
    }
}

function openModal(title, htmlContent) {
    ensureModal();
    clearTimeout(closeTimer);
    closeTimer = null;
    previousActiveElement = document.activeElement;
    shouldRestoreFocus = isFocusVisible(previousActiveElement);

    modalTitleEl.innerHTML = title || '';
    modalBodyEl.innerHTML = htmlContent;

    modalBodyEl.querySelectorAll('table').forEach((table) => {
        if (table.parentElement?.classList.contains('table-scroll-wrapper')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-scroll-wrapper';
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
    });

    modalBodyEl.querySelectorAll('a[data-eqref-pending]').forEach((el) => {
        const hrefId = (el.getAttribute('href') || '').replace(/^#/, '');
        const target = hrefId ? document.getElementById(hrefId) : null;
        const numberEl = target ? target.querySelector('.equation-number') : null;
        if (numberEl) {
            el.textContent = numberEl.textContent;
            el.removeAttribute('data-eqref-pending');
        } else {
            const span = document.createElement('span');
            span.className = 'equation-ref';
            span.textContent = el.textContent;
            el.replaceWith(span);
        }
    });

    renderMath(modalTitleEl);
    renderMath(modalBodyEl);
    requestAnimationFrame(() => {
        renderMath(modalTitleEl);
        renderMath(modalBodyEl);
    });

    modalBackdrop.style.display = 'flex';
    modalBackdrop.offsetHeight;
    modalBackdrop.classList.add('visible');
    document.body.style.overflow = 'hidden';

    setTimeout(() => {
        modalBackdrop.querySelector('.define-modal-close')?.focus();
    }, 50);
}

function closeModal() {
    if (!modalBackdrop) return;
    clearTimeout(closeTimer);
    closeTimer = null;

    modalBackdrop.classList.remove('visible');
    closeTimer = setTimeout(() => {
        modalBackdrop.style.display = 'none';
        document.body.style.overflow = '';
        restoreFocus(previousActiveElement, shouldRestoreFocus, modalBackdrop);
        shouldRestoreFocus = false;
        closeTimer = null;
    }, MODAL_ANIMATION_DURATION);
}

function normalizeDefineSpacing() {
    document.querySelectorAll('.define-wrapper').forEach((wrapper) => {
        const next = wrapper.nextSibling;
        if (next && next.nodeType === Node.TEXT_NODE) {
            if (/^[\p{L}\p{N}]/u.test(next.nodeValue)) {
                next.nodeValue = ' ' + next.nodeValue;
            }
        }
    });
}

function getDefineModalTemplate(trigger) {
    const id = trigger.dataset.define ||
        trigger.querySelector('[data-define]')?.dataset.define ||
        trigger.closest('[data-define]')?.dataset.define;
    if (!id) return null;
    return document.querySelector(`template.define-modal-template[data-define-id="${id}"]`);
}

function initDefineMathTriggers() {
    const preparedKatex = new Set();

    document.querySelectorAll('.define-math-trigger').forEach((trigger) => {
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

function handleTriggerAction(trigger, e) {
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

    const wrapper = trigger.closest('.define-wrapper');
    if (!wrapper) return;

    const mode = trigger.dataset.defineMode;

    if (mode === 'inline') {
        const inlineContent = wrapper.querySelector('.define-inline-content');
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
            renderMath(inlineContent);
        }
    } else if (mode === 'modal') {
        const tmpl = wrapper.querySelector('.define-modal-template');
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

export function initDefine() {
    if (!document.querySelector('.define-trigger, .define-wrapper, .define-math-templates, template.define-modal-template')) return;
    normalizeDefineSpacing();
    initDefineMathTriggers();

    document.addEventListener('click', (e) => {
        const trigger = e.target.closest('.define-trigger');
        if (trigger) {
            handleTriggerAction(trigger, e);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;

        let trigger = e.target.closest('.define-trigger');
        if (!trigger) {
            const katex = e.target.closest('.katex[role="button"]');
            if (katex) trigger = katex.querySelector('.define-math-trigger');
        }

        if (trigger && (trigger.classList.contains('define-math-trigger') || e.target.classList.contains('define-trigger'))) {
            handleTriggerAction(trigger, e);
        }
    });
}
