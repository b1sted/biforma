(function () {
    var stored = null;

    try {
        stored = localStorage.getItem('theme');
    } catch (error) {
        // Storage can be blocked by privacy settings or sandboxed iframes.
        stored = null;
    }

    if (stored !== 'light' && stored !== 'dark') {
        stored = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }

    document.documentElement.setAttribute('data-theme', stored);
})();
