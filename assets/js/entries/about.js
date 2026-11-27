import { boot } from '../main.js';
import { initAboutFilter } from '../modules/about-filter.js';
import { initContent } from './content.js';

boot([
    initContent,
    () => { if (document.getElementById('academic-toggle')) initAboutFilter(); }
]);
