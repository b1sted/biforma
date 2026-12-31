import KATEX_CONFIG_RAW from '../config/katex.json';

const KATEX_CONFIG: BiformaKatexConfig = KATEX_CONFIG_RAW;

function buildOptions(): BiformaKatexOptions {
    return {
        output: KATEX_CONFIG.output,
        delimiters: KATEX_CONFIG.delimiters.map((delimiter) => ({ ...delimiter })),
        throwOnError: KATEX_CONFIG.throwOnError,
        trust: (context) => KATEX_CONFIG.trustCommands.includes(context.command),
        strict: (errorCode) => (errorCode === KATEX_CONFIG.strictIgnore ? 'ignore' : KATEX_CONFIG.strictDefault),
    };
}

export function getKatexOptions(): BiformaKatexOptions {
    return buildOptions();
}

export const KATEX_OPTIONS = buildOptions();

export function renderMathIn(container: Element | null): boolean {
    if (!container) return false;
    const fn = typeof window !== 'undefined' ? window.renderMathInElement : undefined;
    if (typeof fn !== 'function') return false;

    try {
        fn(container, KATEX_OPTIONS);
        return true;
    } catch {
        return false;
    }
}
