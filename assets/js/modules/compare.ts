import { copyText, flashCopiedState } from './clipboard.ts';
import { extractCleanCode } from './utils.ts';

export function initCompareBlocks(): void {
    if (!document.querySelector('.code-compare-header .copy-code-button')) return;

    const copiedText = window.i18n?.copiedText || 'Copied!';

    document.addEventListener('click', async (e) => {
        const target = e.target instanceof Element ? e.target : null;
        const btn = target?.closest<HTMLElement>('.code-compare-header .copy-code-button');
        if (!btn || btn.classList.contains('copied')) return;

        const compareBlock = btn.closest('.code-compare-left, .code-compare-right');
        if (!compareBlock) return;

        const content = compareBlock.querySelector<HTMLElement>('.code-compare-content');
        if (!content) return;
        const codeElement = content.querySelector('pre code, .chroma code');
        const textToCopy = codeElement ? extractCleanCode(codeElement) : content.innerText.trim();
        if (!textToCopy) return;

        try {
            await copyText(textToCopy);
            const labelElement = btn.querySelector<HTMLElement>('.copy-text') || btn.querySelector<HTMLElement>('span:last-child');
            flashCopiedState(btn, {
                labelElement,
                label: copiedText,
                duration: 1500,
                swapIcon: true,
            });
        } catch (err) {
            console.error('Failed to copy code:', err);
        }
    });
}
