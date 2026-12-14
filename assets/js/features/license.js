import { initLicenseModal } from '../modules/license.js';

function run() {
    initLicenseModal();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
} else {
    run();
}
