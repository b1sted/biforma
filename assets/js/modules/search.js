import { isFocusVisible, restoreFocus } from './focus.js';

function escapeHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function sanitizeTitle(str) {
    if (!str) return '';
    const txt = document.createElement('textarea');
    txt.innerHTML = str;
    return escapeHTML(txt.value);
}

const SEARCH_MATH_SYMBOLS = {
    cdot: '·',
    times: '×',
    le: '≤',
    leq: '≤',
    ge: '≥',
    geq: '≥',
    neq: '≠',
    ne: '≠',
    approx: '≈',
    to: '→',
    rightarrow: '→',
    longrightarrow: '→',
    leftarrow: '←',
    longleftarrow: '←',
    pm: '±',
    mp: '∓',
    infty: '∞',
    ldots: '…',
    dots: '…',
    sum: '∑',
    prod: '∏',
    int: '∫',
    partial: '∂',
    sqrt: '√',
    left: '',
    right: '',
};

function looksLikeInlineMath(tex) {
    const text = String(tex).trim();
    if (!text) return false;
    if (/[\\^_{}=+*/|<>()]/.test(text)) return true;
    return /^[A-Za-z][A-Za-z0-9]{0,7}$/.test(text);
}

function formatMathFragment(tex) {
    let out = String(tex);

    // Unwrap text-like commands, including nested forms such as \text{a \textbf{b}}.
    const wrapperRe = /\\(?:text|textrm|textbf|textit|mathrm|mathbf|mathit|mathsf|mathtt|operatorname)\s*\{([^{}]*)\}/g;
    let previous;
    do {
        previous = out;
        out = out.replace(wrapperRe, '$1');
    } while (out !== previous);

    out = out.replace(/\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');

    out = out
        .replace(/\\[\,\;\:]/g, ' ')
        .replace(/\\!/g, '')
        .replace(/\\?\{\s*,\s*\\?\}/g, ',');

    out = out.replace(/\\([a-zA-Z]+)/g, (match, name) => (
        Object.prototype.hasOwnProperty.call(SEARCH_MATH_SYMBOLS, name) ? SEARCH_MATH_SYMBOLS[name] : name
    ));

    out = out
        .replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>')
        .replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>')
        .replace(/\^([A-Za-z0-9+\-*]+)/g, '<sup>$1</sup>')
        .replace(/_([A-Za-z0-9+\-*]+)/g, '<sub>$1</sub>')
        .replace(/[{}]/g, '')
        .replace(/\\/g, '')
        .replace(/[ \t]+/g, ' ')
        .trim();

    return out;
}

/**
 * Pagefind excerpts are built from the indexed HTML. When the site is built
 * without scripts/render-math.js, raw TeX delimiters survive, and fenced code
 * can leak syntax noise into the snippet. Turn the formulas into readable
 * text while keeping Pagefind's <mark> tags intact.
 */
export function formatSearchExcerpt(html) {
    if (!html) return '';

    const tags = [];
    const protectedHtml = String(html).replace(/<[^>]+>/g, (tag) => {
        const token = `\u0000${tags.length}\u0000`;
        tags.push(tag);
        return token;
    });

    let out = protectedHtml.replace(
        /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g,
        (match, display, bracket, paren, inline) => {
            if (inline !== undefined && !looksLikeInlineMath(inline)) return match;
            return formatMathFragment(display ?? bracket ?? paren ?? inline ?? '');
        }
    );

    // Remove delimiters left behind by excerpts that were cut mid-formula.
    out = out
        .replace(/\$\$/g, ' ')
        .replace(/\\[\(\)\[\]]/g, ' ')
        .replace(/\$(?=[A-Za-z\\{])/g, ' ')
        .replace(/\$\s*$/, '')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();

    out = out.replace(/\u0000(\d+)\u0000/g, (match, index) => tags[Number(index)] ?? '');
    return out;
}

export function initSearch() {
    const modal = document.getElementById('search-modal');
    if (!modal) return;
    const searchTrigger = document.querySelector('.search-trigger');
    const input = document.getElementById('search-input');
    const resultsContainer = document.getElementById('search-results');
    const closeBtn = document.querySelector('.search-modal-close');
    const backdrop = document.querySelector('.search-modal-backdrop');

    let pagefind = null;
    let timeoutId = null;
    let currentSearchId = 0;
    let previousActiveElement = null;
    let shouldRestoreFocus = false;

    const noResultsText = window.i18n?.searchNoResults || 'No results found';
    const indexMissingText = window.i18n?.searchIndexMissing || 'Error: search index not found.<br>Run: <code>npx pagefind --site public</code>';
    const hasLanguageFilter = Boolean(document.querySelector('[data-pagefind-filter="language"]'));

    const loadPagefind = async () => {
        if (pagefind) return;
        try {
            const basePath = document.documentElement.dataset.baseUrl || '/';
            const pagefindUrl = `${basePath.endsWith('/') ? basePath : basePath + '/'}pagefind/pagefind.js`;
            pagefind = await import(pagefindUrl);
            if (pagefind.init) await pagefind.init();
        } catch (e) {
            console.error('Pagefind failed to load:', e);
            if (resultsContainer) {
                resultsContainer.innerHTML = `<div class="search-hint">${indexMissingText}</div>`;
            }
        }
    };

    const closeSidebar = () => {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('overlay');
        sidebar?.classList.remove('open');
        overlay?.classList.remove('show');
        if (sidebar) sidebar.inert = window.innerWidth <= 1024;
        document.querySelector('.menu-toggle')?.setAttribute('aria-expanded', 'false');
    };

    const openModal = async (openedByKeyboard = false) => {
        if (!modal) return;
        previousActiveElement = document.activeElement;
        shouldRestoreFocus = openedByKeyboard || isFocusVisible(previousActiveElement);
        closeSidebar();
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        setTimeout(() => { if (input) input.focus(); }, 50);
        await loadPagefind();
    };

    const closeModal = () => {
        if (!modal) return;
        clearTimeout(timeoutId);
        modal.classList.remove('active');
        if (!document.getElementById('sidebar')?.classList.contains('open')) {
            document.body.style.overflow = '';
        }
        if (input) input.value = '';
        if (resultsContainer) resultsContainer.innerHTML = '';
        currentSearchId++;
        restoreFocus(previousActiveElement, shouldRestoreFocus, modal);
        shouldRestoreFocus = false;
    };

    const renderResults = async (searchResult, searchId) => {
        if (searchId !== currentSearchId) return;

        if (!searchResult.results.length) {
            resultsContainer.innerHTML = `<div class="search-no-results"><div class="search-no-results-icon">😕</div><div class="search-no-results-text">${noResultsText}</div></div>`;
            return;
        }

        const topResults = searchResult.results.slice(0, window.searchLimit || 10);
        const data = await Promise.all(topResults.map((r) => r.data()));
        if (searchId !== currentSearchId) return;

        resultsContainer.innerHTML = data.map((item) => `
            <a href="${item.url}" class="search-result-item">
                <div class="search-result-header">
                    <div class="search-result-icon">📄</div>
                    <div class="search-result-title">${sanitizeTitle(item.meta.title)}</div>
                </div>
                <div class="search-result-preview">${formatSearchExcerpt(item.excerpt)}</div>
            </a>
        `).join('');
    };

    const handleInput = (e) => {
        const query = e.target.value.trim();
        clearTimeout(timeoutId);

        if (!query) {
            currentSearchId++;
            resultsContainer.innerHTML = '';
            return;
        }

        timeoutId = setTimeout(async () => {
            const searchId = ++currentSearchId;
            if (!pagefind) await loadPagefind();
            if (pagefind) {
                const cleanQuery = query.replace(/^[<(\[{'"`\\/]+|[>)}\]'"`\\/]+$/g, '').trim() || query;
                const lang = (document.documentElement.lang || 'ru').split('-')[0];
                const options = hasLanguageFilter ? { filters: { language: lang } } : undefined;
                const search = await pagefind.search(cleanQuery, options);
                if (searchId === currentSearchId && search) {
                    renderResults(search, searchId);
                }
            }
        }, 150);
    };

    searchTrigger?.addEventListener('click', (e) => {
        e.preventDefault();
        openModal();
    });

    document.querySelector('.search-trigger-mobile')?.addEventListener('click', (e) => {
        e.preventDefault();
        openModal();
    });

    input?.addEventListener('input', handleInput);
    closeBtn?.addEventListener('click', closeModal);
    backdrop?.addEventListener('click', closeModal);

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
            e.preventDefault();
            modal?.classList.contains('active') ? closeModal() : openModal(true);
            return;
        }

        if (!modal?.classList.contains('active')) return;

        if (e.key === 'Escape') {
            closeModal();
            return;
        }

        if (e.key === 'Tab') {
            const focusables = modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])');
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
