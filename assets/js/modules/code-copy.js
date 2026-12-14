
async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text);
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
        document.execCommand('copy');
    } finally {
        textarea.remove();
    }
}

function extractCleanCode(codeElement) {
    if (!codeElement) return '';
    const clone = codeElement.cloneNode(true);
    clone.querySelectorAll('.lnt, .ln, .lntd:first-child').forEach((el) => el.remove());
    return clone.innerText.replace(/^\n+|\n+$/g, '');
}

export function initCopyButtons() {
    if (!document.querySelector('.copy-code-button, .tab-copy-btn, .rss-copy-btn')) return;
    const defaultDone = window.i18n?.doneText || 'Done!';
    const defaultCopy = window.i18n?.copyText || 'Copy';

    document.addEventListener('click', async (e) => {
        const btn = e.target.closest('.copy-code-button, .tab-copy-btn, .rss-copy-btn');
        if (!btn || btn.closest('.code-compare-header') || btn.classList.contains('copied')) return;

        let text = '';
        if (btn.closest('.rss-feed-card')) {
            text = btn.closest('.rss-feed-card').dataset.rssUrl;
        } else {
            const wrapper = btn.closest('.code-block-wrapper, .code-tabs, .content-tabs');
            const activePanel = wrapper?.querySelector(':scope > .tabs-content > .tab-panel.active');
            const scope = activePanel || wrapper;
            const code = scope ? (scope.querySelector('pre code') || scope.querySelector('code')) : null;
            text = extractCleanCode(code);
        }

        if (text) {
            try {
                await copyText(text);
                btn.classList.add('copied');
                const doneLabel = btn.classList.contains('rss-copy-btn')
                    ? (window.i18n?.copiedText || 'Copied!')
                    : defaultDone;
                const span = btn.querySelector('.copy-text') || btn.querySelector('span:last-child');
                const iconSpan = btn.classList.contains('rss-copy-btn') ? null : btn.querySelector('span:first-child');
                const old = span ? span.textContent : '';
                const oldIcon = iconSpan && iconSpan !== span ? iconSpan.textContent : '';
                if (span) span.textContent = doneLabel;
                if (iconSpan && iconSpan !== span) iconSpan.textContent = '✓';
                setTimeout(() => {
                    btn.classList.remove('copied');
                    if (span) span.textContent = old === doneLabel ? defaultCopy : old;
                    if (iconSpan && iconSpan !== span) iconSpan.textContent = oldIcon;
                }, 1200);
            } catch (err) {
                console.error('Failed to copy text:', err);
            }
        }
    });
}
