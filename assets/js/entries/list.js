import { boot } from '../main.js';
import { initSectionFilter } from '../modules/section-filter.js';
import { initSectionGroups } from '../modules/section-groups.js';
import { initContent } from './content.js';

boot([
    () => { if (__FEAT_SECTION_FILTER__ && document.querySelector('.section-filter-bar')) initSectionFilter(); },
    () => { if (__FEAT_SECTION_GROUPS__ && document.getElementById('section-groups')) initSectionGroups(); },
    initContent
]);
