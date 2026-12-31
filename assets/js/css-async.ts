document.querySelectorAll<HTMLLinkElement>('link[data-deferred-style]').forEach((link) => {
    link.rel = 'stylesheet';
    link.removeAttribute('data-deferred-style');
});
