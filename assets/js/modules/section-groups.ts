import { isBoolean, isBooleanRecord, storage } from './storage.ts';

const STATE_KEY = 'section-groups-state';
const EXPAND_ALL_KEY = 'section-expand-all';

export function initSectionGroups(): void {
    const container = document.getElementById('section-groups');
    if (!container) return;

    const groups = Array.from(container.querySelectorAll<HTMLElement>('.section-group-block'));
    if (!groups.length) return;

    const toggleAllButton = document.getElementById('section-toggle-all');
    const toggleAllIcon = document.getElementById('section-toggle-all-icon');
    const toggleAllText = document.getElementById('section-toggle-all-text');

    const expandText = window.i18n?.sectionExpandAll || 'Expand all';
    const collapseText = window.i18n?.sectionCollapseAll || 'Collapse all';

    const savedState: Record<number, boolean> = storage.get<Record<number, boolean>>(STATE_KEY, {}, isBooleanRecord) || {};
    const expandAllByDefault = storage.get<boolean>(EXPAND_ALL_KEY, true, isBoolean) !== false;

    function setExpanded(group: HTMLElement, expanded: boolean): void {
        group.classList.toggle('expanded', expanded);
        const control = group.querySelector<HTMLElement>('.section-group-toggle')
            || group.querySelector<HTMLElement>('.section-group-header');
        if (control) control.setAttribute('aria-expanded', String(expanded));
    }

    function areAllExpanded(): boolean {
        return groups.every((group) => group.classList.contains('expanded'));
    }

    function setToggleIcon(expanded: boolean): void {
        if (!toggleAllIcon) return;
        const use = toggleAllIcon.querySelector<SVGUseElement>('use');
        if (!use) return;
        const href = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
        const prefix = href.split('#')[0] ?? '';
        use.setAttribute('href', `${prefix}#icon-${expanded ? 'chevron-up' : 'chevron-down'}`);
    }

    function updateToggleAll(): void {
        if (!toggleAllButton) return;
        const allExpanded = areAllExpanded();
        setToggleIcon(allExpanded);
        if (toggleAllText) toggleAllText.textContent = allExpanded ? collapseText : expandText;
        toggleAllButton.setAttribute('aria-expanded', String(allExpanded));
        toggleAllButton.setAttribute('aria-label', allExpanded ? collapseText : expandText);
    }

    function toggleGroup(group: HTMLElement, index: number): void {
        const expanded = !group.classList.contains('expanded');
        setExpanded(group, expanded);
        savedState[index] = expanded;
        storage.set(STATE_KEY, savedState);
        updateToggleAll();
    }

    groups.forEach((group, index) => {
        const header = group.querySelector<HTMLElement>('.section-group-header');
        const toggle = group.querySelector<HTMLElement>('.section-group-toggle');
        if (!header && !toggle) return;

        const stored = savedState[index];
        const shouldExpand = stored !== undefined ? stored : expandAllByDefault;
        setExpanded(group, shouldExpand);

        if (toggle) {
            toggle.addEventListener('click', () => toggleGroup(group, index));
        }
        if (header) {
            header.addEventListener('click', (event) => {
                const target = event.target as Element | null;
                if (target && typeof target.closest === 'function' && target.closest('a, .section-group-toggle')) return;
                toggleGroup(group, index);
            });
            if (!toggle) {
                header.addEventListener('keydown', (event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    toggleGroup(group, index);
                });
            }
        }
    });

    if (toggleAllButton) {
        toggleAllButton.addEventListener('click', () => {
            const expanded = !areAllExpanded();
            groups.forEach((group, index) => {
                setExpanded(group, expanded);
                savedState[index] = expanded;
            });
            storage.set(STATE_KEY, savedState);
            storage.set(EXPAND_ALL_KEY, expanded);
            updateToggleAll();
        });
    }

    updateToggleAll();
}
