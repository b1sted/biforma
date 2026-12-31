import { setupLightboxTriggers } from '../modules/lightbox.ts';
import { initMermaid } from '../modules/mermaid.ts';

function run() {
    setupLightboxTriggers();
    initMermaid();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
} else {
    run();
}
