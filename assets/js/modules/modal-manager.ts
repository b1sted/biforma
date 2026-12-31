import { isFocusVisible, restoreFocus } from './focus.ts';
import { FOCUSABLE_SELECTOR } from './utils.ts';

const BACKGROUND_SELECTOR = '.header, .docs-wrapper, .scroll-top-btn';

interface InertSnapshot {
    element: HTMLElement;
    inert: boolean;
}

function setInert(element: HTMLElement, inert: boolean): void {
    if (inert) element.setAttribute('inert', '');
    else element.removeAttribute('inert');
    element.inert = inert;
}

function createModalManager(): ModalManager {
    const stack: ModalHandle[] = [];
    let scrollLockCount = 0;
    let previousOverflow: string | null = null;
    let listenersAttached = false;
    let backgroundSnapshots: InertSnapshot[] | null = null;

    function isolateBackground(): void {
        if (backgroundSnapshots) return;
        backgroundSnapshots = [];
        document.querySelectorAll<HTMLElement>(BACKGROUND_SELECTOR).forEach((element) => {
            backgroundSnapshots?.push({
                element,
                inert: element.hasAttribute('inert') || element.inert === true,
            });
            setInert(element, true);
        });
    }

    function restoreBackground(): void {
        if (!backgroundSnapshots) return;
        backgroundSnapshots.forEach(({ element, inert }) => setInert(element, inert));
        backgroundSnapshots = null;
    }

    function isVisible(element: Element | null): boolean {
        if (!element) return false;
        if (element.hasAttribute('hidden')) return false;
        const style = window.getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (element instanceof HTMLElement) {
            if (element.offsetWidth > 0 || element.offsetHeight > 0) return true;
        }
        return element.getClientRects().length > 0;
    }

    function getFocusableElements(root: Element | null): HTMLElement[] {
        if (!root) return [];
        return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
            .filter((element) => !element.hasAttribute('disabled') && isVisible(element));
    }

    function lockScroll(): void {
        if (scrollLockCount === 0) {
            previousOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        scrollLockCount += 1;
    }

    function unlockScroll(): void {
        scrollLockCount = Math.max(0, scrollLockCount - 1);
        if (scrollLockCount === 0) {
            document.body.style.overflow = previousOverflow || '';
            previousOverflow = null;
        }
    }

    function handleKeydown(event: KeyboardEvent): void {
        if (!stack.length) return;
        const top = stack[stack.length - 1];
        if (!top) return;

        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            top.onDismiss?.();
            return;
        }

        if (event.key !== 'Tab' || top.trapFocus === false) return;

        const focusables = getFocusableElements(top.element);
        if (!focusables.length) {
            event.preventDefault();
            return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) {
            event.preventDefault();
            return;
        }
        const active = document.activeElement;

        if (!top.element.contains(active)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
            return;
        }

        if (event.shiftKey && active === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
        }
    }

    function attachListeners(): void {
        if (listenersAttached) return;
        listenersAttached = true;
        document.addEventListener('keydown', handleKeydown, true);
    }

    function registerModal(entry: ModalHandle): ModalHandle | null {
        if (!entry || !entry.id) return null;

        const wasEmpty = stack.length === 0;
        const existingIndex = stack.findIndex((item) => item.id === entry.id);
        let previous: ModalHandle | null = null;
        if (existingIndex !== -1) {
            previous = stack.splice(existingIndex, 1)[0] ?? null;
        }

        if (!Object.prototype.hasOwnProperty.call(entry, 'opener')) {
            if (previous && previous.opener !== undefined) entry.opener = previous.opener;
            else entry.opener = document.activeElement;
        }
        if (entry.shouldRestoreFocus === undefined) {
            if (previous && previous.shouldRestoreFocus !== undefined) entry.shouldRestoreFocus = previous.shouldRestoreFocus;
            else entry.shouldRestoreFocus = isFocusVisible(entry.opener ?? null);
        }
        if (entry.trapFocus === undefined) entry.trapFocus = true;

        stack.push(entry);
        if (wasEmpty) isolateBackground();
        if (!previous) lockScroll();
        attachListeners();
        return entry;
    }

    function unregisterModal(idOrEntry: string | ModalHandle): boolean {
        const id = typeof idOrEntry === 'object' ? idOrEntry.id : idOrEntry;
        const index = stack.findIndex((item) => item === idOrEntry || item.id === id);
        if (index === -1) return false;

        const wasTop = index === stack.length - 1;
        const [entry] = stack.splice(index, 1);
        if (!entry) return false;
        unlockScroll();
        if (stack.length === 0) restoreBackground();

        if (wasTop) {
            const next = stack[stack.length - 1];
            if (next) {
                const opener = entry.opener;
                if (entry.shouldRestoreFocus && opener instanceof HTMLElement && opener.isConnected && next.element.contains(opener)) {
                    opener.focus({ preventScroll: true });
                } else if (!next.element.contains(document.activeElement)) {
                    const focusables = getFocusableElements(next.element);
                    const target = focusables[0] || next.element;
                    if (target && typeof target.focus === 'function') {
                        if (!target.hasAttribute('tabindex') && target === next.element) {
                            target.setAttribute('tabindex', '-1');
                        }
                        target.focus({ preventScroll: true });
                    }
                }
            } else {
                restoreFocus(entry.opener, entry.shouldRestoreFocus, entry.element);
            }
        }

        return true;
    }

    function isModalOpen(id: string): boolean {
        return stack.some((item) => item.id === id);
    }

    function getTopModal(): ModalHandle | null {
        return stack[stack.length - 1] || null;
    }

    function getModalStack(): string[] {
        return stack.map((item) => item.id);
    }

    return {
        registerModal,
        unregisterModal,
        isModalOpen,
        getTopModal,
        getModalStack,
        getFocusableElements,
    };
}

function getManager(): ModalManager {
    if (!globalThis.__biformaModalManager) {
        globalThis.__biformaModalManager = createModalManager();
    }
    return globalThis.__biformaModalManager;
}

export function registerModal(entry: ModalHandle): ModalHandle | null {
    return getManager().registerModal(entry);
}

export function unregisterModal(idOrEntry: string | ModalHandle): boolean {
    return getManager().unregisterModal(idOrEntry);
}

export function isModalOpen(id: string): boolean {
    return getManager().isModalOpen(id);
}

export function getTopModal(): ModalHandle | null {
    return getManager().getTopModal();
}

export function getModalStack(): string[] {
    return getManager().getModalStack();
}

export function getFocusableElementsOf(root: Element | null): HTMLElement[] {
    return getManager().getFocusableElements(root);
}
