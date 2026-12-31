export function initEmailProtection(): void {
    if (!document.querySelector('[data-email]')) return;
    document.querySelectorAll<HTMLElement>('[data-email]').forEach((el) => {
        try {
            const encoded = el.getAttribute('data-email');
            if (!encoded) return;
            const email = atob(encoded);
            if (email && el.tagName === 'A') {
                (el as HTMLAnchorElement).href = 'mailto:' + email;
            }
        } catch {
            // Ignore malformed base64 values.
        }
    });
}
