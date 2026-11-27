import { boot } from '../main.js';
import { initSectionFilter } from '../modules/section-filter.js';
import { initSectionGroups } from '../modules/section-groups.js';
import { initAboutFilter } from '../modules/about-filter.js';
import { initErrorPage } from '../modules/error-page.js';
import { initContent } from './content.js';

// The fallback entry keeps every gate enabled so an unknown page kind never
// loses functionality. The guards are still here for consistency with the
// regular entries and to make the defines explicit.
boot([
    () => { if (__FEAT_SECTION_FILTER__ && document.querySelector('.section-filter-bar')) initSectionFilter(); },
    () => { if (__FEAT_SECTION_GROUPS__ && document.getElementById('section-groups')) initSectionGroups(); },
    () => { if (__FEAT_ABOUT_FILTER__ && document.getElementById('academic-toggle')) initAboutFilter(); },
    initContent,
    () => { if (__FEAT_ERROR_PAGE__) initErrorPage(); }
]);
