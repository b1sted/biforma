import { initDefine } from '../modules/define.ts';

function run() {
    initDefine();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
} else {
    run();
}
