export function initEmailProtection() {
    if (!document.querySelector('[data-email]')) return;
    document.querySelectorAll('[data-email]').forEach((el) => {
        try {
            const email = atob(el.getAttribute('data-email'));
            if (email && el.tagName === 'A') {
                el.href = 'mailto:' + email;
            }
        } catch (e) {}
    });
}
