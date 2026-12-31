import { isFocusVisible, restoreFocus as restoreFocusTo } from './focus.ts';
import { FOCUSABLE_SELECTOR } from './utils.ts';

const MOBILE_QUERY = '(max-width: 1024px)';

export function initSidebar(): void {
    const sidebarCandidate = document.getElementById('sidebar');
    const overlayCandidate = document.getElementById('overlay');
    const toggleCandidate = document.querySelector<HTMLElement>('.menu-toggle');
    if (!sidebarCandidate || !overlayCandidate || !toggleCandidate) return;
    const sidebar: HTMLElement = sidebarCandidate;
    const overlay: HTMLElement = overlayCandidate;
    const toggle: HTMLElement = toggleCandidate;

    const mobileQuery = window.matchMedia(MOBILE_QUERY);
    let lastFocusedElement: Element | null = null;
    let shouldRestoreFocus = false;

    const isMobile = (): boolean => mobileQuery.matches;
    const isOpen = (): boolean => sidebar.classList.contains('open');

    const getFocusableElements = (): HTMLElement[] =>
        Array.from(sidebar.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
            (element) =>
                !element.hasAttribute('disabled') &&
                (element.offsetWidth > 0 || element.offsetHeight > 0 || element.getClientRects().length > 0)
        );

    /**
     * A closed drawer must not stay in the tab order. `inert` removes the
     * whole navigation from keyboard and assistive-technology access while
     * keeping the slide animation intact.
     */
    function syncDrawerState(): void {
        if (!isMobile()) {
            sidebar.inert = false;
            return;
        }
        sidebar.inert = !isOpen();
    }

    function closeSidebar({ restoreFocus = false }: { restoreFocus?: boolean } = {}): void {
        const wasOpen = isOpen();

        sidebar.classList.remove('open');
        overlay.classList.remove('show');
        toggle.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
        syncDrawerState();

        if (wasOpen && restoreFocus) {
            const target =
                lastFocusedElement && lastFocusedElement.isConnected ? lastFocusedElement : toggle;
            restoreFocusTo(target, shouldRestoreFocus, sidebar);
        }
        if (wasOpen) shouldRestoreFocus = false;
    }

    function openSidebar(): void {
        lastFocusedElement = document.activeElement;
        shouldRestoreFocus = isFocusVisible(lastFocusedElement);
        sidebar.classList.add('open');
        overlay.classList.add('show');
        toggle.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
        syncDrawerState();

        const focusable = getFocusableElements();
        const first = focusable[0] || sidebar;
        first.focus({ preventScroll: true });
    }

    toggle.setAttribute('aria-expanded', 'false');
    syncDrawerState();

    toggle.addEventListener('click', (event) => {
        event.stopPropagation();
        if (isOpen()) {
            closeSidebar({ restoreFocus: true });
        } else {
            openSidebar();
        }
    });

    overlay.addEventListener('click', () => closeSidebar({ restoreFocus: true }));

    const closeButton = sidebar.querySelector('.sidebar-close');
    if (closeButton) {
        closeButton.addEventListener('click', () => closeSidebar({ restoreFocus: true }));
    }

    sidebar.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', (event) => {
            const target = event.target;
            if (target instanceof Element && target.closest('.sidebar-toggle, .sidebar-group-toggle')) return;
            if (isOpen()) closeSidebar();
        });
    });

    document.addEventListener('keydown', (event) => {
        if (!isOpen()) return;

        if (event.key === 'Escape') {
            event.preventDefault();
            closeSidebar({ restoreFocus: true });
            return;
        }

        if (event.key !== 'Tab' || !isMobile()) return;

        const focusable = getFocusableElements();
        if (!focusable.length) {
            event.preventDefault();
            sidebar.focus({ preventScroll: true });
            return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;

        if (!sidebar.contains(document.activeElement)) {
            event.preventDefault();
            first.focus({ preventScroll: true });
        } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus({ preventScroll: true });
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus({ preventScroll: true });
        }
    });

    mobileQuery.addEventListener('change', () => {
        if (!isMobile()) {
            closeSidebar();
        } else {
            syncDrawerState();
        }
    });

    initSidebarToggles(sidebar);
}

function findControls(root: ParentNode, id: string): HTMLElement | null {
    if (typeof (root as Document).getElementById === 'function') {
        const found = (root as Document).getElementById(id);
        if (found) return found;
    }
    const escaped = id.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return root.querySelector<HTMLElement>(`[id="${escaped}"]`);
}

const BRANCH_STATE_PREFIX = 'biforma:sidebar-branch:';

function branchStateKey(controlsId: string): string {
    return `${BRANCH_STATE_PREFIX}${controlsId}`;
}

function readBranchState(controlsId: string): boolean | null {
    try {
        if (typeof window === 'undefined') return null;
        const raw = window.sessionStorage.getItem(branchStateKey(controlsId));
        if (raw === 'true') return true;
        if (raw === 'false') return false;
    } catch {
        // Storage can be unavailable in private or sandboxed contexts.
    }
    return null;
}

function writeBranchState(controlsId: string, expanded: boolean): void {
    try {
        if (typeof window === 'undefined') return;
        window.sessionStorage.setItem(branchStateKey(controlsId), String(expanded));
    } catch {
        // Storage can be unavailable in private or sandboxed contexts.
    }
}

function branchHasActivePage(list: HTMLElement): boolean {
    return list.querySelector('a.active, a[aria-current="page"]') !== null;
}

/**
 * Wire the disclosure buttons rendered by docs-nav-list.html. A click on a
 * split-row chevron or a virtual group row flips aria-expanded and the hidden
 * attribute of its controlled list without navigating or closing the mobile
 * drawer. Manual state is kept in sessionStorage per branch id; the branch
 * that contains the current page always stays expanded.
 */
export function initSidebarToggles(root: ParentNode = document): void {
    const toggles = root.querySelectorAll<HTMLElement>(
        '.sidebar-toggle[aria-controls], .sidebar-group-toggle[aria-controls]'
    );

    toggles.forEach((toggle) => {
        if (toggle.dataset.sidebarToggleBound === 'true') return;
        const controlsId = toggle.getAttribute('aria-controls');
        if (!controlsId) return;
        const list = findControls(root, controlsId);
        if (!list) return;
        toggle.dataset.sidebarToggleBound = 'true';

        const applyExpanded = (expanded: boolean): void => {
            toggle.setAttribute('aria-expanded', String(expanded));
            list.dataset.collapsed = expanded ? 'false' : 'true';
            list.hidden = !expanded;
        };

        const activeBranch = branchHasActivePage(list);
        if (activeBranch) {
            applyExpanded(true);
        } else {
            const stored = readBranchState(controlsId);
            if (stored !== null) {
                applyExpanded(stored);
            } else {
                // Server HTML marks collapsed branches with data-collapsed="true"
                // (no hidden attribute, so no-JS keeps every branch visible).
                const defaultExpanded = !list.hidden && list.dataset.collapsed !== 'true';
                applyExpanded(defaultExpanded);
            }
        }

        toggle.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (branchHasActivePage(list)) {
                applyExpanded(true);
                return;
            }
            const next = toggle.getAttribute('aria-expanded') !== 'true';
            applyExpanded(next);
            writeBranchState(controlsId, next);
        });
    });
}
