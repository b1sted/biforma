import { renderMathIn } from './modules/katex-config.ts';
import { resolveEquationRefs } from './modules/equations.ts';

export function initMathFallback(root: Document | Element = document): boolean {
    if (!root) return false;
    const target: Element | null = root === document
        ? (document.querySelector('.main-content-body') || document.querySelector('.main-content') || document.body)
        : (root instanceof Element ? root : null);
    if (!target) return false;

    const rendered = renderMathIn(target);
    resolveEquationRefs(target);
    if (root === document) window.__biformaMathFallbackDone = true;
    return rendered;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const run = () => initMathFallback(document);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
        run();
    }
}
