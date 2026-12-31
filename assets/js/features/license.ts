import { initLicenseModal } from '../modules/license.ts';

function run() {
    initLicenseModal();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
} else {
    run();
}
