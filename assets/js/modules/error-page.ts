export function initErrorPage(): void {
    const btn = document.getElementById('btn-go-back');
    if (!btn) return;

    btn.addEventListener('click', (e) => {
        e.preventDefault();
        let lastPage: string | null = null;
        try {
            lastPage = sessionStorage.getItem('last_valid_page');
        } catch {
            lastPage = null;
        }

        if (lastPage && lastPage !== window.location.href) {
            window.location.href = lastPage;
        } else if (document.referrer && document.referrer.startsWith(window.location.origin) && document.referrer !== window.location.href) {
            window.location.href = document.referrer;
        } else {
            window.location.href = btn.dataset.homeUrl || '/';
        }
    });
}
