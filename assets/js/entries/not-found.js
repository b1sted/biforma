import { boot } from '../main.js';
import { initContent } from './content.js';
import { initErrorPage } from '../modules/error-page.js';

boot([initContent, initErrorPage]);
