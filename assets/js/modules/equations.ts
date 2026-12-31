function findById(scope: Document | Element, id: string): Element | null {
    if (!id) return null;

    if (scope instanceof Element) {
        if (scope.id === id) return scope;
        const local = Array.from(scope.querySelectorAll<HTMLElement>('[id]')).find((element) => element.id === id);
        if (local) return local;
    }

    if (typeof document !== 'undefined') {
        return document.getElementById(id);
    }
    return null;
}

/**
 * Resolve `eqref` placeholders against equations in the same dynamic root
 * first (for formulas inside a define modal), then against the page.
 */
export function resolveEquationRefs(root: Document | Element = document): number {
    if (!root || typeof root.querySelectorAll !== 'function') return 0;

    const refs: Element[] = [];
    if (root instanceof Element && root.matches('a.equation-ref[data-eqref-pending]')) {
        refs.push(root);
    }
    refs.push(...root.querySelectorAll('a.equation-ref[data-eqref-pending]'));

    let resolved = 0;
    refs.forEach((el) => {
        const hrefId = (el.getAttribute('href') || '').replace(/^#/, '');
        const target = findById(root, hrefId);
        const numberEl = target ? target.querySelector('.equation-number') : null;

        if (numberEl) {
            el.textContent = numberEl.textContent;
            el.removeAttribute('data-eqref-pending');
            resolved += 1;
            return;
        }

        if (!target) {
            const span = document.createElement('span');
            span.className = 'equation-ref';
            span.textContent = el.textContent;
            el.replaceWith(span);
        }
    });

    return resolved;
}
