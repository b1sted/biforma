import { setupLightboxTriggers } from '../modules/lightbox.js';
import { initMermaid } from '../modules/mermaid.js';

function run() {
    setupLightboxTriggers();
    initMermaid();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
} else {
    run();
}
