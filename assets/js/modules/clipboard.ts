const COPY_ICON_IDS = { copy: 'icon-copy', check: 'icon-check' } as const;

interface CopiedState {
    timer: ReturnType<typeof setTimeout>;
    labelElement: HTMLElement | null;
    originalLabel: string;
    restoreIcon: (() => void) | null;
    onReset: (() => void) | null;
}

interface FlashCopiedOptions {
    labelElement?: HTMLElement | null;
    label?: string;
    duration?: number;
    swapIcon?: boolean;
    onReset?: (() => void) | null;
}

const copiedState = new WeakMap<HTMLElement, CopiedState>();

function iconPrefix(): string {
    const basePath = document.documentElement.dataset.baseUrl || '/';
    return `${basePath.endsWith('/') ? basePath : basePath + '/'}icons.svg`;
}

export async function copyText(text: unknown): Promise<boolean> {
    const value = String(text ?? '');

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(value);
            return true;
        } catch {
            // Fall through to the legacy path when clipboard permission is denied.
        }
    }

    if (typeof document === 'undefined' || !document.body) return false;

    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
        ok = document.execCommand('copy');
    } finally {
        textarea.remove();
    }
    if (!ok) throw new Error('Copy command was rejected by the browser.');
    return true;
}

export function swapCopyIcon(button: HTMLElement | null, iconName: 'copy' | 'check'): () => void {
    if (!button) return () => {};
    let use = button.querySelector<SVGUseElement>('svg use');

    if (!use) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'ui-icon');
        svg.setAttribute('width', '14');
        svg.setAttribute('height', '14');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', `${iconPrefix()}#${COPY_ICON_IDS.copy}`);
        svg.appendChild(use);
        button.insertBefore(svg, button.firstChild);
    }

    const original = use.getAttribute('href') || use.getAttribute('xlink:href') || `${iconPrefix()}#${COPY_ICON_IDS.copy}`;
    const prefix = original.split('#')[0] || iconPrefix();
    use.setAttribute('href', `${prefix}#${COPY_ICON_IDS[iconName]}`);

    return () => {
        use.setAttribute('href', original);
    };
}

export function resetCopiedState(button: HTMLElement | null): void {
    if (!button) return;
    const state = copiedState.get(button);
    if (!state) return;

    clearTimeout(state.timer);
    button.classList.remove('copied');
    if (state.labelElement) state.labelElement.textContent = state.originalLabel;
    if (state.restoreIcon) state.restoreIcon();
    state.onReset?.();
    copiedState.delete(button);
}

export function flashCopiedState(button: HTMLElement | null, options: FlashCopiedOptions = {}): void {
    if (!button) return;

    resetCopiedState(button);
    const {
        labelElement = null,
        label = '',
        duration = 1500,
        swapIcon = true,
        onReset = null,
    } = options;

    const originalLabel = labelElement ? labelElement.textContent ?? '' : '';
    const restoreIcon = swapIcon ? swapCopyIcon(button, 'check') : null;

    button.classList.add('copied');
    if (labelElement && label) labelElement.textContent = label;

    const timer = setTimeout(() => {
        button.classList.remove('copied');
        if (labelElement) labelElement.textContent = originalLabel;
        if (restoreIcon) restoreIcon();
        copiedState.delete(button);
        onReset?.();
    }, duration);

    copiedState.set(button, {
        timer,
        labelElement,
        originalLabel,
        restoreIcon,
        onReset,
    });
}
