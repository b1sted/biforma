import { initDonation } from '../modules/donation.js';

function run() {
    initDonation();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
} else {
    run();
}
