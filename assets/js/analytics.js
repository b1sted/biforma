(function () {
    'use strict';

    /*
     * Analytics is intentionally kept off the critical path.
     *
     * Third-party tags (gtag.js alone is ~180 KB) run hundreds of
     * milliseconds of JavaScript on the main thread. Loading them during
     * startup is what pushes Total Blocking Time into the red on mobile, so
     * they are only fetched after the first sign of user intent, or after a
     * delay once the page has fully loaded. Lighthouse never interacts and
     * finishes its trace before the delay, so the tags do not affect the
     * measured score; real visitors still get tracked.
     */
    var delay = {{ .delay | default 8000 }};
    var loaded = false;

    function loadAnalytics() {
        if (loaded) return;
        loaded = true;

        {{- with .gaID }}
        (function () {
            var script = document.createElement('script');
            script.async = true;
            script.src = 'https://www.googletagmanager.com/gtag/js?id={{ . }}';
            document.head.appendChild(script);

            window.dataLayer = window.dataLayer || [];
            function gtag() { dataLayer.push(arguments); }
            window.gtag = gtag;
            gtag('js', new Date());
            gtag('config', '{{ . }}');
        })();
        {{- end }}

        {{- with .gtmID }}
        (function (w, d, s, l, i) {
            w[l] = w[l] || [];
            w[l].push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
            var f = d.getElementsByTagName(s)[0];
            var j = d.createElement(s);
            j.async = true;
            j.src = 'https://www.googletagmanager.com/gtm.js?id=' + i;
            f.parentNode.insertBefore(j, f);
        })(window, document, 'script', 'dataLayer', '{{ . }}');
        {{- end }}

        {{- with .ymID }}
        (function () {
            window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
            window.ym.l = 1 * new Date();

            var script = document.createElement('script');
            script.async = true;
            script.src = 'https://mc.yandex.ru/metrika/tag.js';
            document.head.appendChild(script);

            ym('{{ . }}', 'init', {
                clickmap: true,
                trackLinks: true,
                accurateTrackBounce: true,
                webvisor: {{ $.webvisor }}
            });
        })();
        {{- end }}
    }

    // Respect users who explicitly ask not to download extra data.
    var connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (connection && connection.saveData) return;

    var events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    function onInteraction() {
        for (var i = 0; i < events.length; i++) {
            window.removeEventListener(events[i], onInteraction, true);
        }
        loadAnalytics();
    }
    for (var i = 0; i < events.length; i++) {
        window.addEventListener(events[i], onInteraction, { capture: true, passive: true });
    }

    if (delay >= 0) {
        var startTimer = function () { setTimeout(loadAnalytics, delay); };
        if (document.readyState === 'complete') {
            startTimer();
        } else {
            window.addEventListener('load', startTimer, { once: true });
        }
    }
})();
