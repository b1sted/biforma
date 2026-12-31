import { copyText, flashCopiedState } from './clipboard.ts';
import { extractCleanCode } from './utils.ts';

export function initCopyButtons(): void {
    if (!document.querySelector('.copy-code-button, .tab-copy-btn, .rss-copy-btn')) return;
    const defaultDone = window.i18n?.doneText || 'Done!';
    const defaultCopy = window.i18n?.copyText || 'Copy';

    document.addEventListener('click', async (e) => {
        const target = e.target instanceof Element ? e.target : null;
        const btn = target?.closest<HTMLElement>('.copy-code-button, .tab-copy-btn, .rss-copy-btn');
        if (!btn || btn.closest('.code-compare-header') || btn.classList.contains('copied')) return;

        let text = '';
        const rssCard = btn.closest<HTMLElement>('.rss-feed-card');
        if (rssCard) {
            text = rssCard.dataset.rssUrl ?? '';
        } else {
            const wrapper = btn.closest<HTMLElement>('.code-block-wrapper, .code-tabs, .content-tabs');
            const activePanel = wrapper?.querySelector<HTMLElement>(':scope > .tabs-content > .tab-panel.active');
            const scope = activePanel || wrapper;
            const code = scope ? (scope.querySelector('pre code') || scope.querySelector('code')) : null;
            text = extractCleanCode(code);
        }

        if (!text) return;
        try {
            await copyText(text);
            const isRss = btn.classList.contains('rss-copy-btn');
            const doneLabel = isRss ? (window.i18n?.copiedText || 'Copied!') : defaultDone;
            const labelElement = btn.querySelector<HTMLElement>('.copy-text') || btn.querySelector<HTMLElement>('span:last-child');
            flashCopiedState(btn, {
                labelElement,
                label: doneLabel,
                duration: 1200,
                swapIcon: !isRss,
                onReset: () => {
                    if (labelElement && labelElement.textContent === defaultCopy && !isRss) {
                        labelElement.textContent = defaultCopy;
                    }
                },
            });
        } catch (err) {
            console.error('Failed to copy text:', err);
        }
    });
}
