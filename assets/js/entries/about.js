import { boot } from '../main.js';
import { initAboutFilter } from '../modules/about-filter.js';
import { initContent } from './content.js';

boot([
    initContent,
    () => { if (__FEAT_ABOUT_FILTER__ && document.getElementById('academic-toggle')) initAboutFilter(); }
]);
