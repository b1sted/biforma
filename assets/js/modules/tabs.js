export function initTabs() {
    const selector = '.code-tabs, .content-tabs, .about-tabs';
    if (!document.querySelector(selector)) return;
    document.querySelectorAll(selector).forEach((container) => {
        const content = container.querySelector(':scope > .tabs-content');
        const nav = container.querySelector(':scope > .tabs-header > .tabs-nav');
        if (!content || !nav) return;

        const btns = Array.from(nav.querySelectorAll(':scope > .tab-btn'));
        const panels = Array.from(content.children).filter((el) => el.classList.contains('tab-panel'));

        const activate = (idx, focus = false) => {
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
            const activePanelId = btns[idx]?.getAttribute('aria-controls') || '';
            container.querySelectorAll(':scope > .tabs-header > .about-tab-controls').forEach((controls) => {
                controls.hidden = controls.dataset.filterFor !== activePanelId;
            });
        };

        const activateForHash = () => {
            const hash = window.location.hash;
            if (!hash) return;

            let id = hash.slice(1);
            try {
                id = decodeURIComponent(id);
            } catch (error) {}

            const target = document.getElementById(id);
            if (!target) return;

            // A hash can point into a nested tab group. Pick the panel that
            // belongs to this container so every enclosing group opens too.
            const panel = panels.find((candidate) => candidate.contains(target));
            if (!panel) return;

            activate(panels.indexOf(panel));
        };

        if (btns.length && panels.length) {
            activate(0);
            activateForHash();
        }

        if (!container.dataset.tabsInitialized) {
            container.dataset.tabsInitialized = 'true';
            window.addEventListener('hashchange', activateForHash);
            nav.addEventListener('click', (e) => {
                const btn = e.target.closest('.tab-btn');
                if (!btn) return;
                const idx = btns.indexOf(btn);
                if (idx !== -1) activate(idx);
            });

            nav.addEventListener('keydown', (e) => {
                const current = btns.indexOf(document.activeElement);
                if (current === -1) return;

                let next = null;
                if (e.key === 'ArrowRight') next = (current + 1) % btns.length;
                else if (e.key === 'ArrowLeft') next = (current - 1 + btns.length) % btns.length;
                else if (e.key === 'Home') next = 0;
                else if (e.key === 'End') next = btns.length - 1;

                if (next !== null) {
                    e.preventDefault();
                    activate(next, true);
                }
            });
        }
    });
}
