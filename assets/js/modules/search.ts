import { registerModal, unregisterModal } from './modal-manager.ts';
import { escapeHTML } from './utils.ts';

const NAMED_HTML_ENTITIES: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: '\u00a0',
    copy: '©',
    reg: '®',
    trade: '™',
    ndash: '–',
    mdash: '—',
    hellip: '…',
    laquo: '«',
    raquo: '»',
    lsquo: '‘',
    rsquo: '’',
    ldquo: '“',
    rdquo: '”',
    middot: '·',
    bull: '•',
};

function decodeHtmlEntities(str: string): string {
    return str.replace(
        /&(?:#[xX]([0-9a-fA-F]+)|#([0-9]+)|([a-zA-Z][a-zA-Z0-9]+));/g,
        (match: string, hex: string | undefined, dec: string | undefined, named: string | undefined): string => {
            if (hex !== undefined) {
                const code = Number.parseInt(hex, 16);
                if (code > 0 && code <= 0x10ffff) {
                    try {
                        return String.fromCodePoint(code);
                    } catch {
                        return match;
                    }
                }
                return match;
            }
            if (dec !== undefined) {
                const code = Number.parseInt(dec, 10);
                if (code > 0 && code <= 0x10ffff) {
                    try {
                        return String.fromCodePoint(code);
                    } catch {
                        return match;
                    }
                }
                return match;
            }
            if (named !== undefined) {
                const key = named.toLowerCase();
                if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, key)) {
                    return NAMED_HTML_ENTITIES[key] ?? match;
                }
            }
            return match;
        },
    );
}

export function sanitizeTitle(str: unknown): string {
    if (!str) return '';
    return escapeHTML(decodeHtmlEntities(String(str)));
}

export function sanitizeSearchUrl(str: unknown): string {
    if (!str) return '';
    const value = String(str).trim();
    const normalized = value.replace(/[\u0000-\u0020\u007f-\u009f]+/g, '');
    if (!normalized || /^(?:javascript|data|vbscript):/i.test(normalized)) return '';
    return escapeHTML(value);
}

const SEARCH_MATH_SYMBOLS: Record<string, string> = {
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

function looksLikeInlineMath(tex: string): boolean {
    const text = String(tex).trim();
    if (!text) return false;
    if (/[\\^_{}=+*/|<>()]/.test(text)) return true;
    return /^[A-Za-z][A-Za-z0-9]{0,7}$/.test(text);
}

function formatMathFragment(tex: string): string {
    let out = String(tex);

    // Unwrap text-like commands, including nested forms such as \text{a \textbf{b}}.
    const wrapperRe = /\\(?:text|textrm|textbf|textit|mathrm|mathbf|mathit|mathsf|mathtt|operatorname)\s*\{([^{}]*)\}/g;
    let previous: string;
    do {
        previous = out;
        out = out.replace(wrapperRe, '$1');
    } while (out !== previous);

    out = out.replace(/\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');

    out = out
        .replace(/\\[\,;\:]/g, ' ')
        .replace(/\\!/g, '')
        .replace(/\\?\{\s*,\s*\\?\}/g, ',');

    out = out.replace(/\\([a-zA-Z]+)/g, (match, name: string) => (
        Object.prototype.hasOwnProperty.call(SEARCH_MATH_SYMBOLS, name) ? (SEARCH_MATH_SYMBOLS[name] ?? name) : name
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

function sanitizeExcerptTags(html: string): string {
    const stack: string[] = [];
    return html.replace(/<[^>]*>?/g, (tag: string) => {
        const match = tag.match(/^<(\/?)(mark|sup|sub)>$/i);
        if (!match) return escapeHTML(tag);
        const closing = match[1] === '/';
        const name = (match[2] ?? '').toLowerCase();
        if (!closing) {
            stack.push(name);
            return tag;
        }
        if (stack[stack.length - 1] === name) {
            stack.pop();
            return tag;
        }
        return escapeHTML(tag);
    });
}

/**
 * Pagefind excerpts are built from the indexed HTML. When the site is built
 * without scripts/render-math.ts, raw TeX delimiters survive, and fenced code
 * can leak syntax noise into the snippet. Turn the formulas into readable
 * text while allowing only Pagefind's plain <mark> tags and the <sup>/<sub>
 * tags generated for formulas; every other tag is escaped as text.
 */
export function formatSearchExcerpt(html: unknown): string {
    if (!html) return '';

    const tags: string[] = [];
    const protectedHtml = String(html).replace(/<[^>]+>/g, (tag: string) => {
        const token = `\u0000${tags.length}\u0000`;
        tags.push(tag);
        return token;
    });

    let out = protectedHtml.replace(
        /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g,
        (
            match: string,
            display: string | undefined,
            bracket: string | undefined,
            paren: string | undefined,
            inline: string | undefined,
        ) => {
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

    out = out.replace(/\u0000(\d+)\u0000/g, (match: string, index: string) => tags[Number(index)] ?? '');
    return sanitizeExcerptTags(out);
}

const SEARCH_ICON_IDS: Record<string, string> = { search: 'icon-search', file: 'icon-file' };

function iconHref(name: string): string {
    const basePath = document.documentElement.dataset.baseUrl || '/';
    const prefix = basePath.endsWith('/') ? basePath : basePath + '/';
    return `${prefix}icons.svg#${SEARCH_ICON_IDS[name] ?? `icon-${name}`}`;
}

function renderIcon(name: string, size = 16): string {
    return `<svg class="ui-icon" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="${iconHref(name)}"></use></svg>`;
}

function createIconElement(name: string, size = 16): SVGSVGElement {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('class', 'ui-icon');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(svgNs, 'use');
    use.setAttribute('href', iconHref(name));
    svg.append(use);
    return svg;
}

function appendSearchMessage(parent: HTMLElement, message: string): void {
    const tokenRe = /<br\s*\/?>|<code>([\s\S]*?)<\/code>/gi;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRe.exec(message)) !== null) {
        if (match.index > lastIndex) {
            parent.append(document.createTextNode(message.slice(lastIndex, match.index)));
        }
        if (/^<br/i.test(match[0])) {
            parent.append(document.createElement('br'));
        } else {
            const code = document.createElement('code');
            code.textContent = match[1] ?? '';
            parent.append(code);
        }
        lastIndex = tokenRe.lastIndex;
    }
    if (lastIndex < message.length) {
        parent.append(document.createTextNode(message.slice(lastIndex)));
    }
}

function isPagefindModule(value: unknown): value is PagefindModule {
    if (typeof value !== 'object' || value === null) return false;
    if (!('search' in value) || typeof value.search !== 'function') return false;
    if ('init' in value && value.init !== undefined && typeof value.init !== 'function') return false;
    return true;
}

export function initSearch(): void {
    const modal = document.getElementById('search-modal');
    if (!modal) return;
    const searchTrigger = document.querySelector('.search-trigger');
    const inputElement = document.getElementById('search-input');
    const input = inputElement instanceof HTMLInputElement ? inputElement : null;
    const resultsElement = document.getElementById('search-results');
    if (!resultsElement) return;
    const resultsContainer: HTMLElement = resultsElement;
    const closeBtn = document.querySelector('.search-modal-close');
    const backdrop = document.querySelector('.search-modal-backdrop');

    let pagefind: PagefindModule | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let currentSearchId = 0;

    const noResultsText = window.i18n?.searchNoResults || 'No results found';
    const indexMissingText = window.i18n?.searchIndexMissing || 'Error: search index not found.<br>Run: <code>npx pagefind --site public</code>';
    const hasLanguageFilter = Boolean(document.querySelector('[data-pagefind-filter="language"]'));

    const renderIndexMissing = (): void => {
        resultsContainer.replaceChildren();
        const hint = document.createElement('div');
        hint.className = 'search-hint';
        appendSearchMessage(hint, indexMissingText);
        resultsContainer.append(hint);
    };

    const renderNoResults = (): void => {
        resultsContainer.replaceChildren();
        const noResults = document.createElement('div');
        noResults.className = 'search-no-results';
        const icon = document.createElement('div');
        icon.className = 'search-no-results-icon';
        icon.append(createIconElement('search', 40));
        const text = document.createElement('div');
        text.className = 'search-no-results-text';
        text.textContent = noResultsText;
        noResults.append(icon, text);
        resultsContainer.append(noResults);
    };

    const loadPagefind = async (): Promise<void> => {
        if (pagefind) return;
        try {
            const basePath = document.documentElement.dataset.baseUrl || '/';
            const pagefindUrl = `${basePath.endsWith('/') ? basePath : basePath + '/'}pagefind/pagefind.js`;
            const loaded: unknown = await import(pagefindUrl);
            if (!isPagefindModule(loaded)) throw new Error('Pagefind module has an unexpected shape.');
            if (loaded.init) await loaded.init();
            pagefind = loaded;
        } catch (e) {
            console.error('Pagefind failed to load:', e);
            renderIndexMissing();
        }
    };

    const getResultItems = (): HTMLElement[] => {
        return Array.from(resultsContainer.querySelectorAll<HTMLElement>('.search-result-item'));
    };

    const setActiveResult = (index: number): void => {
        const items = getResultItems();

        items.forEach((item, itemIndex) => {
            const active = itemIndex === index;
            item.classList.toggle('active', active);
            item.setAttribute('aria-selected', String(active));
        });

        if (!input) return;
        const activeItem = index >= 0 ? items[index] : null;
        if (activeItem) {
            if (!activeItem.id) activeItem.id = `search-result-${index}`;
            input.setAttribute('aria-activedescendant', activeItem.id);
            activeItem.scrollIntoView({ block: 'nearest' });
        } else {
            input.removeAttribute('aria-activedescendant');
        }
    };

    const resetActiveResult = (): void => {
        if (input) input.removeAttribute('aria-activedescendant');
        resultsContainer.querySelectorAll('.search-result-item').forEach((item) => {
            item.classList.remove('active');
            item.setAttribute('aria-selected', 'false');
        });
    };

    const closeSidebar = (): void => {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('overlay');
        sidebar?.classList.remove('open');
        overlay?.classList.remove('show');
        if (sidebar) sidebar.inert = window.innerWidth <= 1024;
        document.querySelector<HTMLElement>('.menu-toggle')?.setAttribute('aria-expanded', 'false');
    };

    const openModal = async (openedByKeyboard = false): Promise<void> => {
        if (!modal) return;
        const opener = document.activeElement;
        closeSidebar();
        modal.classList.add('active');
        input?.setAttribute('aria-expanded', 'true');
        registerModal({
            id: 'search-modal',
            element: modal,
            opener,
            shouldRestoreFocus: openedByKeyboard ? true : undefined,
            onDismiss: closeModal,
        });
        setTimeout(() => { if (input) input.focus(); }, 50);
        await loadPagefind();
    };

    const closeModal = (): void => {
        if (!modal) return;
        unregisterModal('search-modal');
        if (timeoutId !== null) clearTimeout(timeoutId);
        timeoutId = null;
        modal.classList.remove('active');
        input?.setAttribute('aria-expanded', 'false');
        input?.removeAttribute('aria-activedescendant');
        if (input) input.value = '';
        resultsContainer.innerHTML = '';
        resetActiveResult();
        currentSearchId++;
    };

    const renderResults = async (searchResult: PagefindSearchResponse, searchId: number): Promise<void> => {
        if (searchId !== currentSearchId) return;

        if (!searchResult.results.length) {
            renderNoResults();
            resetActiveResult();
            return;
        }

        const topResults = searchResult.results.slice(0, window.searchLimit || 10);
        const data = await Promise.all(topResults.map((r) => r.data()));
        if (searchId !== currentSearchId) return;

        resultsContainer.innerHTML = data.map((item, index) => `
            <a href="${sanitizeSearchUrl(item.url)}" class="search-result-item" id="search-result-${index}" role="option" aria-selected="false">
                <div class="search-result-header">
                    <div class="search-result-icon">${renderIcon('file', 18)}</div>
                    <div class="search-result-title">${sanitizeTitle(item.meta.title)}</div>
                </div>
                <div class="search-result-preview">${formatSearchExcerpt(item.excerpt)}</div>
            </a>
        `).join('');
        resetActiveResult();
    };

    const handleInput = (e: Event): void => {
        if (!(e.target instanceof HTMLInputElement)) return;
        const query = e.target.value.trim();
        if (timeoutId !== null) clearTimeout(timeoutId);
        resetActiveResult();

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
                const lang = (document.documentElement.lang || 'en').split('-')[0] || 'en';
                const options: PagefindSearchOptions | undefined = hasLanguageFilter ? { filters: { language: lang } } : undefined;
                const search = await pagefind.search(cleanQuery, options);
                if (searchId === currentSearchId && search) {
                    await renderResults(search, searchId);
                }
            }
        }, 150);
    };

    searchTrigger?.addEventListener('click', (e) => {
        e.preventDefault();
        void openModal();
    });

    document.querySelector('.search-trigger-mobile')?.addEventListener('click', (e) => {
        e.preventDefault();
        void openModal();
    });

    input?.addEventListener('input', handleInput);
    closeBtn?.addEventListener('click', closeModal);
    backdrop?.addEventListener('click', closeModal);

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
            e.preventDefault();
            modal.classList.contains('active') ? closeModal() : void openModal(true);
            return;
        }

        if (!modal.classList.contains('active')) return;

        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const items = getResultItems();
            if (!items.length) return;
            e.preventDefault();
            const currentIndex = items.findIndex((item) => item.classList.contains('active'));
            let nextIndex: number;
            if (e.key === 'ArrowDown') {
                nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
            } else {
                nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
            }
            setActiveResult(nextIndex);
            return;
        }

        if (e.key === 'Enter') {
            const items = getResultItems();
            if (!items.length) return;
            const currentIndex = items.findIndex((item) => item.classList.contains('active'));
            const target = currentIndex >= 0 ? items[currentIndex] : null;
            if (target) {
                e.preventDefault();
                target.click();
            }
        }
    });

    modal.addEventListener('mousedown', (e) => {
        if (!(e.target instanceof Element)) return;
        const item = e.target.closest<HTMLElement>('.search-result-item');
        if (item) {
            e.preventDefault();
            item.focus?.();
            const items = getResultItems();
            setActiveResult(items.indexOf(item));
        }
    });
}
