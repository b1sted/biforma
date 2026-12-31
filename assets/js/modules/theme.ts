function notifyThemeChange(theme: string): void {
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
}

function updateToggleState(toggleBtn: Element): void {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    toggleBtn.setAttribute('aria-pressed', String(isLight));
}

function getStoredTheme(): string | null {
    try {
        return localStorage.getItem('theme');
    } catch {
        // Storage can be blocked by privacy settings or sandboxed iframes.
        return null;
    }
}

function storeTheme(theme: string): void {
    try {
        localStorage.setItem('theme', theme);
    } catch {
        // Keep the theme for the current page even when persistence is blocked.
    }
}

export function initTheme(): void {
    const toggleBtn = document.querySelector('.theme-toggle');
    if (!toggleBtn) return;

    updateToggleState(toggleBtn);

    toggleBtn.addEventListener('click', () => {
        const html = document.documentElement;
        const current = html.getAttribute('data-theme') || 'dark';
        const next = current === 'dark' ? 'light' : 'dark';

        html.classList.add('theme-transition');
        html.setAttribute('data-theme', next);
        storeTheme(next);
        updateToggleState(toggleBtn);
        notifyThemeChange(next);

        setTimeout(() => {
            html.classList.remove('theme-transition');
        }, 150);
    });

    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (!getStoredTheme()) {
            const newTheme = e.matches ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', newTheme);
            updateToggleState(toggleBtn);
            notifyThemeChange(newTheme);
        }
    });
}
