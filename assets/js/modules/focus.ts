export function isFocusVisible(element: Element | null): boolean {
    try {
        return Boolean(element?.matches?.(':focus-visible'));
    } catch {
        // Older browsers without :focus-visible support also lack the focus styles.
        return true;
    }
}

/*
 * Restore focus to the element that opened a modal/overlay only when it was
 * opened from the keyboard. Restoring focus after a pointer open (for example
 * when closing with Escape) makes :focus-visible match the trigger, leaving
 * its focus ring or hover-style hint stuck on screen.
 */
export function restoreFocus(
    previousElement: Element | null | undefined,
    shouldRestore: boolean | undefined,
    container?: Element | null,
): void {
    if (shouldRestore && previousElement instanceof HTMLElement && typeof previousElement.focus === 'function') {
        previousElement.focus();
        return;
    }

    const active: Element | null = document.activeElement;
    if (!active || active === document.body) return;
    const insideContainer = Boolean(container && typeof container.contains === 'function' && container.contains(active));
    if ((insideContainer || active === previousElement) && active instanceof HTMLElement && typeof active.blur === 'function') {
        active.blur();
    }
}
