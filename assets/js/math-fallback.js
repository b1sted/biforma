(function () {
    if (typeof renderMathInElement !== 'function') return;
    renderMathInElement(document.querySelector('.main-content-body') || document.querySelector('.main-content') || document.body, {
        delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false },
            { left: '\\[', right: '\\]', display: true }
        ],
        throwOnError: false,
        trust: (context) => context.command === '\\htmlData' || context.command === '\\htmlClass',
        strict: (errorCode) => (errorCode === 'htmlExtension' ? 'ignore' : 'warn')
    });
})();
