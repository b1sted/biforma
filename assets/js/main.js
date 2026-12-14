import { initTheme } from './modules/theme.js';
import { initSidebar } from './modules/sidebar.js';
import { initEmailProtection } from './modules/email-protection.js';
import { initDefine } from './modules/define.js';
import { initSearch } from './modules/search.js';
import { initLicenseModal } from './modules/license.js';
import { initDonation } from './modules/donation.js';
import { initModalAnchors } from './modules/modal-anchors.js';
import { initServiceWorker } from './modules/service-worker.js';
import { initPrefetch } from './modules/prefetch.js';
import { initLazyLoading } from './modules/lazy-loading.js';
import { initScrollTop } from './modules/scroll-top.js';


function initTaskCheckboxA11y() {
    const defaultLabel = window.i18n?.ariaTaskCheckbox || 'Task checkbox';
    document.querySelectorAll('.main-content input[type="checkbox"]').forEach((checkbox) => {
        if (!checkbox.hasAttribute('aria-label')) {
            const parentLi = checkbox.closest('li');
            const labelText = parentLi ? parentLi.textContent.trim() : defaultLabel;
            checkbox.setAttribute('aria-label', labelText);
        }
    });
}

function trackLastPage() {
    const is404 = document.querySelector('.error-page-wrapper') !== null;
    if (is404) return;

    try {
        sessionStorage.setItem('last_valid_page', window.location.href);
    } catch (error) {}
}

/**
 * Expand collapsed disclosure widgets for print/PDF output, then restore the
 * previous state afterwards. CSS can hide closed <details> content, so this
 * has to happen in JS; no inline handler is involved.
 */
function setupPrintLayout() {
    let openedForPrint = [];

    const expand = () => {
        openedForPrint = Array.from(document.querySelectorAll('details:not([open])'));
        openedForPrint.forEach((details) => {
            details.open = true;
        });
    };

    const restore = () => {
        openedForPrint.forEach((details) => {
            if (details.isConnected) details.open = false;
        });
        openedForPrint = [];
    };

    window.addEventListener('beforeprint', expand);
    window.addEventListener('afterprint', restore);
}

function scheduleTasks(tasks) {
    if (!tasks.length) return;

    const processTaskQueue = () => {
        const task = tasks.shift();
        if (!task) return;
        try {
            task();
        } catch (error) {}
        if (tasks.length) scheduleNext(processTaskQueue);
    };

    scheduleNext(processTaskQueue);
}

function scheduleNext(callback) {
    if ('requestIdleCallback' in window) {
        requestIdleCallback(callback);
    } else {
        setTimeout(callback, 16);
    }
}

export function boot(tasks = []) {
    const run = () => {
        // Core behaviour: always available on every page.
        initTheme();
        initTaskCheckboxA11y();
        initScrollTop();
        initPrefetch();
        initLazyLoading();
        trackLastPage();
        setupPrintLayout();

        // Optional modules: esbuild replaces these identifiers with literals,
        // so the branch and its import disappear when the feature is off.
        if (__FEAT_SIDEBAR__) initSidebar();
        if (__FEAT_EMAIL__) initEmailProtection();
        if (__FEAT_DEFINE__) initDefine();
        if (__FEAT_SEARCH__) initSearch();
        if (__FEAT_LICENSE__) initLicenseModal();
        if (__FEAT_DONATION__) initDonation();
        if (__FEAT_MODAL_ANCHORS__) initModalAnchors();
        if (__FEAT_SW__) initServiceWorker();

        scheduleTasks(tasks);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
        run();
    }
}
