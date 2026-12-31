import { initTheme } from './modules/theme.ts';
import { initSidebar } from './modules/sidebar.ts';
import { initEmailProtection } from './modules/email-protection.ts';
import { initSearch } from './modules/search.ts';
import { initModalAnchors } from './modules/modal-anchors.ts';
import { initServiceWorker } from './modules/service-worker.ts';
import { initPrefetch } from './modules/prefetch.ts';
import { initLazyLoading } from './modules/lazy-loading.ts';
import { initScrollTop } from './modules/scroll-top.ts';
import { initPrintLayout } from './modules/print.ts';
import { initTocAndScroll, initHeadingAnchors, initContentAnchors } from './modules/toc.ts';
import { initCompareBlocks } from './modules/compare.ts';
import { initCopyButtons } from './modules/code-copy.ts';
import { initSectionFilter } from './modules/section-filter.ts';
import { initSectionGroups } from './modules/section-groups.ts';
import { initSectionNavbox } from './modules/section-navbox.ts';
import { initAboutFilter } from './modules/about-filter.ts';
import { initErrorPage } from './modules/error-page.ts';
import { hydrateContainer } from './modules/hydrate.ts';

function initTaskCheckboxA11y(): void {
    const checkboxes = document.querySelectorAll<HTMLInputElement>('.main-content input[type="checkbox"]');
    if (!checkboxes.length) return;

    const defaultLabel = window.i18n?.ariaTaskCheckbox || 'Task checkbox';
    checkboxes.forEach((checkbox) => {
        if (!checkbox.hasAttribute('aria-label')) {
            const parentLi = checkbox.closest('li');
            const labelText = parentLi?.textContent?.trim() || defaultLabel;
            checkbox.setAttribute('aria-label', labelText);
        }
    });
}

function trackLastPage(): void {
    if (document.querySelector('.error-page-wrapper')) return;
    try {
        sessionStorage.setItem('last_valid_page', window.location.href);
        sessionStorage.setItem('biforma_base_path', document.documentElement.dataset.baseUrl || '/');
    } catch {
        // Storage can be unavailable in private or sandboxed contexts.
    }
}

function run(): void {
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
    initCompareBlocks();
    initCopyButtons();
    hydrateContainer(document);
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
