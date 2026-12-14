import { initTheme } from './modules/theme.js';
import { initSidebar } from './modules/sidebar.js';
import { initEmailProtection } from './modules/email-protection.js';
import { initSearch } from './modules/search.js';
import { initModalAnchors } from './modules/modal-anchors.js';
import { initServiceWorker } from './modules/service-worker.js';
import { initPrefetch } from './modules/prefetch.js';
import { initLazyLoading } from './modules/lazy-loading.js';
import { initScrollTop } from './modules/scroll-top.js';
import { initPrintLayout } from './modules/print.js';
import { initTocAndScroll, initHeadingAnchors, initContentAnchors } from './modules/toc.js';
import { initTabs } from './modules/tabs.js';
import { initCompareBlocks } from './modules/compare.js';
import { initCopyButtons } from './modules/code-copy.js';
import { initResponsiveTables } from './modules/tables.js';
import { initSectionFilter } from './modules/section-filter.js';
import { initSectionGroups } from './modules/section-groups.js';
import { initSectionNavbox } from './modules/section-navbox.js';
import { initAboutFilter } from './modules/about-filter.js';
import { initErrorPage } from './modules/error-page.js';

function initTaskCheckboxA11y() {
    const checkboxes = document.querySelectorAll('.main-content input[type="checkbox"]');
    if (!checkboxes.length) return;

    const defaultLabel = window.i18n?.ariaTaskCheckbox || 'Task checkbox';
    checkboxes.forEach((checkbox) => {
        if (!checkbox.hasAttribute('aria-label')) {
            const parentLi = checkbox.closest('li');
            const labelText = parentLi ? parentLi.textContent.trim() : defaultLabel;
            checkbox.setAttribute('aria-label', labelText);
        }
    });
}

function trackLastPage() {
    if (document.querySelector('.error-page-wrapper')) return;
    try {
        sessionStorage.setItem('last_valid_page', window.location.href);
    } catch (error) {}
}

function run() {
    initTheme();
    initSidebar();
    initEmailProtection();
    initSearch();
    initModalAnchors();
    initServiceWorker();
    initPrefetch();
    initLazyLoading();
    initScrollTop();
    initPrintLayout();
    initTaskCheckboxA11y();
    trackLastPage();
    initTocAndScroll();
    initHeadingAnchors();
    initContentAnchors();
    initTabs();
    initCompareBlocks();
    initCopyButtons();
    initResponsiveTables();
    initSectionFilter();
    initSectionGroups();
    initSectionNavbox();
    initAboutFilter();
    initErrorPage();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
} else {
    run();
}
