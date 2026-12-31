import { initResponsiveTables } from './tables.ts';
import { initTabs } from './tabs.ts';
import { hydrateMermaid } from './mermaid.ts';
import { renderMathIn } from './katex-config.ts';
import { resolveEquationRefs } from './equations.ts';

function mathTarget(root: Document | Element): Element | null {
    if (root === document) {
        return document.querySelector('.main-content-body')
            || document.querySelector('.main-content')
            || document.body;
    }
    return root instanceof Element ? root : null;
}

/**
 * Single hydration entry point for page content on load and for dynamic
 * containers such as an opened `.define-modal-body`.
 */
export function hydrateContainer(root: Document | Element = document, options: HydrateOptions = {}): void {
    if (!root) return;
    const {
        tables = true,
        tabs = true,
        math = true,
        equations = true,
        mermaid = true,
    } = options;

    if (tables) initResponsiveTables(root);
    if (tabs) initTabs(root);

    if (math || equations) {
        const target = mathTarget(root);
        if (target) {
            const skipPageMath = root === document
                && typeof window !== 'undefined'
                && window.__biformaMathFallbackDone === true;
            if (math && !skipPageMath) {
                renderMathIn(target);
            }
            if (equations) resolveEquationRefs(target);
        }
    }

    if (mermaid) hydrateMermaid(root);
}

export function resolveEquationRefsIn(root: Document | Element = document): number {
    return resolveEquationRefs(root);
}
