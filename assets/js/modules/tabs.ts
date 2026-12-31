const TABS_SELECTOR = '.code-tabs, .content-tabs, .about-tabs';

const containerHashHandlers = new WeakMap<HTMLElement, () => void>();
const windowsWithHashListener = new WeakSet<Window>();

function collectContainers(root: Document | Element): HTMLElement[] {
    if (!root) return [];
    const containers: HTMLElement[] = [];
    if (root instanceof HTMLElement && root.matches(TABS_SELECTOR)) containers.push(root);
    if (typeof root.querySelectorAll === 'function') {
        containers.push(...root.querySelectorAll<HTMLElement>(TABS_SELECTOR));
    }
    return Array.from(new Set(containers));
}

function ensureHashChangeListener(doc: Document): void {
    const win = doc.defaultView;
    if (!win || windowsWithHashListener.has(win)) return;
    windowsWithHashListener.add(win);
    win.addEventListener('hashchange', () => {
        doc.querySelectorAll<HTMLElement>(TABS_SELECTOR).forEach((container) => {
            containerHashHandlers.get(container)?.();
        });
    });
}

export function initTabs(root: Document | Element = document): void {
    const containers = collectContainers(root);
    if (!containers.length) return;
    const doc = root instanceof Document ? root : root.ownerDocument;
    ensureHashChangeListener(doc);

    containers.forEach((container) => {
        if (container.dataset.tabsInitialized === 'true') return;

        const content = container.querySelector<HTMLElement>(':scope > .tabs-content');
        if (!content) return;

        const header = container.querySelector<HTMLElement>(':scope > .tabs-header');
        const nav = header?.querySelector<HTMLElement>(':scope > .tabs-nav') ?? null;
        const copyBtn = header?.querySelector<HTMLButtonElement>(':scope > .tab-copy-btn') ?? null;

        const btns = nav
            ? Array.from(nav.querySelectorAll<HTMLButtonElement>(':scope > .tab-btn'))
            : [];
        const panels = Array.from(content.children).filter(
            (el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains('tab-panel'),
        );

        const updateCopyButton = (activePanel?: HTMLElement | null): void => {
            if (!copyBtn) return;
            const panel = activePanel
                ?? panels.find((candidate) => candidate.classList.contains('active'))
                ?? panels[0]
                ?? null;
            copyBtn.hidden = !panel?.querySelector('pre code');
        };

        const activate = (idx: number, focus = false): void => {
            btns.forEach((btn, i) => {
                const selected = i === idx;
                btn.classList.toggle('active', selected);
                btn.setAttribute('aria-selected', String(selected));
                btn.setAttribute('tabindex', selected ? '0' : '-1');
                if (selected && focus) btn.focus();
            });
            panels.forEach((panel, i) => {
                panel.classList.toggle('active', i === idx);
            });
            updateCopyButton(panels[idx] ?? null);
            const activePanelId = btns[idx]?.getAttribute('aria-controls') || '';
            container.querySelectorAll<HTMLElement>(':scope > .tabs-header > .about-tab-controls').forEach((controls) => {
                controls.hidden = controls.dataset.filterFor !== activePanelId;
            });
        };

        const activateForHash = (): void => {
            const hash = window.location.hash;
            if (!hash) return;

            let id = hash.slice(1);
            try {
                id = decodeURIComponent(id);
            } catch {
                // Keep the raw hash fragment when decoding fails.
            }

            const target = document.getElementById(id);
            if (!target) return;

            // A hash can point into a nested tab group. Pick the panel that
            // belongs to this container so every enclosing group opens too.
            const panel = panels.find((candidate) => candidate.contains(target));
            if (!panel) return;

            activate(panels.indexOf(panel));
        };

        container.dataset.tabsInitialized = 'true';
        updateCopyButton();

        if (!nav) return;

        if (btns.length && panels.length) {
            activate(0);
            activateForHash();
        }

        containerHashHandlers.set(container, activateForHash);
        nav.addEventListener('click', (e) => {
            if (!(e.target instanceof Element)) return;
            const btn = e.target.closest<HTMLButtonElement>('.tab-btn');
            if (!btn) return;
            const idx = btns.indexOf(btn);
            if (idx !== -1) activate(idx);
        });

        nav.addEventListener('keydown', (e) => {
            const active = document.activeElement;
            const current = active instanceof HTMLButtonElement ? btns.indexOf(active) : -1;
            if (current === -1) return;

            let next: number | null = null;
            if (e.key === 'ArrowRight') next = (current + 1) % btns.length;
            else if (e.key === 'ArrowLeft') next = (current - 1 + btns.length) % btns.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = btns.length - 1;

            if (next !== null) {
                e.preventDefault();
                activate(next, true);
            }
        });
    });
}
