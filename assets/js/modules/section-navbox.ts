import { isBoolean, storage } from './storage.ts';

const COLLAPSED_KEY = 'section-navbox-collapsed';

export function initSectionNavbox(): void {
    const navboxCandidate = document.getElementById('section-navbox');
    const toggleCandidate = document.getElementById('section-navbox-toggle');
    if (!navboxCandidate || !toggleCandidate) return;
    const navbox: HTMLElement = navboxCandidate;
    const toggle: HTMLElement = toggleCandidate;

    const icon = toggle.querySelector('.section-navbox-toggle-icon');

    function setIcon(collapsed: boolean): void {
        if (!icon) return;
        const use = icon.querySelector<SVGUseElement>('use');
        if (!use) return;
        const href = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
        const prefix = href.split('#')[0] ?? '';
        use.setAttribute('href', `${prefix}#icon-${collapsed ? 'plus' : 'minus'}`);
    }

    function applyState(collapsed: boolean): void {
        navbox.classList.toggle('collapsed', collapsed);
        toggle.setAttribute('aria-expanded', String(!collapsed));
        setIcon(collapsed);
    }

    applyState(storage.get<boolean>(COLLAPSED_KEY, false, isBoolean) === true);

    toggle.addEventListener('click', () => {
        const collapsed = !navbox.classList.contains('collapsed');
        applyState(collapsed);
        storage.set(COLLAPSED_KEY, collapsed);
    });
}
