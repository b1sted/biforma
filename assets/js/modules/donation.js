import { isFocusVisible, restoreFocus } from './focus.js';

let initialized = false;

async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text);
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
        document.execCommand('copy');
    } finally {
        textarea.remove();
    }
}

function nextIndex(index, length, delta) {
    return (index + delta + length) % length;
}

export function initDonation() {
    if (initialized) return;
    const modal = document.getElementById('donation-modal');
    if (!modal || typeof modal.showModal !== 'function') return;
    initialized = true;

    const tabs = Array.from(modal.querySelectorAll('[data-donation-tab]'));
    const tablist = modal.querySelector('[data-donation-tabs]');
    const panels = Array.from(modal.querySelectorAll('[data-donation-panel]'));
    const walletTabs = Array.from(modal.querySelectorAll('[data-donation-wallet]'));
    const walletPanels = Array.from(modal.querySelectorAll('[data-donation-wallet-panel]'));
    const status = modal.querySelector('[data-donation-status]');
    let previousActiveElement = null;
    let shouldRestoreFocus = false;
    let copyTimer = null;
    let copiedButton = null;
    let copiedLabel = null;
    let copiedOriginal = '';

    function resetCopyState() {
        clearTimeout(copyTimer);
        copyTimer = null;
        if (copiedButton) copiedButton.classList.remove('copied');
        if (copiedLabel) copiedLabel.textContent = copiedOriginal;
        copiedButton = null;
        copiedLabel = null;
        copiedOriginal = '';
        if (status) status.textContent = '';
    }

    /*
     * "all" shows the Card/Crypto switcher, "card" and "crypto" open the modal
     * focused on a single method: a trigger that already names the method must
     * not offer a way to switch to the other one.
     */
    function setMode(mode) {
        const single = mode === 'card' || mode === 'crypto';
        modal.dataset.donationMode = single ? mode : 'all';
        if (tablist) tablist.hidden = single;
    }

    function setTab(name) {
        tabs.forEach((tab) => {
            const active = tab.dataset.donationTab === name;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
        });
        panels.forEach((panel) => {
            panel.hidden = panel.dataset.donationPanel !== name;
        });
    }

    function selectNetwork(button) {
        if (!button) return;
        const panel = button.closest('[data-donation-wallet-panel]');
        if (!panel) return;

        panel.querySelectorAll('[data-donation-network]').forEach((network) => {
            const active = network === button;
            network.setAttribute('aria-checked', String(active));
            network.tabIndex = active ? 0 : -1;
        });

        const nameEl = panel.querySelector('[data-donation-network-name]');
        const shortEl = panel.querySelector('[data-donation-network-short]');
        const warningEl = panel.querySelector('[data-donation-warning]');

        if (nameEl) nameEl.textContent = button.dataset.networkName || '';
        if (shortEl) {
            const short = button.dataset.networkShort || '';
            shortEl.textContent = short;
            shortEl.hidden = !short;
        }
        if (warningEl) warningEl.textContent = button.dataset.networkWarning || '';
    }

    function setWallet(id, focusTab = false) {
        walletTabs.forEach((tab) => {
            const active = tab.dataset.donationWallet === id;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            if (active && focusTab) tab.focus();
        });
        walletPanels.forEach((panel) => {
            panel.hidden = panel.dataset.donationWalletPanel !== id;
        });

        const panel = walletPanels.find((item) => item.dataset.donationWalletPanel === id);
        if (!panel) return;
        const selected = panel.querySelector('[data-donation-network][aria-checked="true"]');
        selectNetwork(selected || panel.querySelector('[data-donation-network]'));
    }

    function open(requestedMode) {
        const mode = requestedMode === 'card' || requestedMode === 'crypto' ? requestedMode : 'all';
        setMode(mode);

        if (modal.open) {
            const current = modal.querySelector('[data-donation-tab][aria-selected="true"]');
            const targetTab = tabs.find((tab) => tab.dataset.donationTab === mode)?.dataset.donationTab
                || current?.dataset.donationTab
                || tabs[0]?.dataset.donationTab;
            if (targetTab) setTab(targetTab);
            return;
        }

        previousActiveElement = document.activeElement;
        shouldRestoreFocus = isFocusVisible(previousActiveElement);
        modal.showModal();
        document.body.classList.add('donation-modal-open');

        const requested = tabs.find((tab) => tab.dataset.donationTab === mode);
        const targetTab = requested ? requested.dataset.donationTab : (tabs[0]?.dataset.donationTab || '');
        if (targetTab) setTab(targetTab);

        if (walletTabs.length) {
            const activeWallet = walletTabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || walletTabs[0];
            setWallet(activeWallet.dataset.donationWallet);
        }

        requestAnimationFrame(() => {
            const activeTab = tablist && !tablist.hidden
                ? modal.querySelector('[data-donation-tab][aria-selected="true"]')
                : null;
            (activeTab || modal.querySelector('[data-donation-close]'))?.focus();
        });
    }

    function close() {
        if (modal.open) modal.close();
    }

    modal.addEventListener('close', () => {
        if (modal.open) return;
        document.body.classList.remove('donation-modal-open');
        restoreFocus(previousActiveElement, shouldRestoreFocus, modal);
        shouldRestoreFocus = false;
        previousActiveElement = null;
    });

    modal.addEventListener('click', (event) => {
        if (event.target === modal) close();
    });

    modal.querySelectorAll('[data-donation-close]').forEach((button) => {
        button.addEventListener('click', close);
    });

    document.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!(event.target instanceof Element)) return;

        const trigger = event.target.closest('[data-donation-open]');
        if (!trigger) return;

        event.preventDefault();
        open(trigger.dataset.donationOpen || 'card');
    });

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => setTab(tab.dataset.donationTab));
        tab.addEventListener('keydown', (event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const next = tabs[nextIndex(index, tabs.length, event.key === 'ArrowRight' ? 1 : -1)];
            setTab(next.dataset.donationTab);
            next.focus();
        });
    });

    walletTabs.forEach((tab, index) => {
        tab.addEventListener('click', () => setWallet(tab.dataset.donationWallet));
        tab.addEventListener('keydown', (event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const next = walletTabs[nextIndex(index, walletTabs.length, event.key === 'ArrowRight' ? 1 : -1)];
            setWallet(next.dataset.donationWallet, true);
        });
    });

    modal.querySelectorAll('[data-donation-network]').forEach((button) => {
        button.addEventListener('click', () => selectNetwork(button));
        button.addEventListener('keydown', (event) => {
            const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
            if (!keys.includes(event.key)) return;

            const panel = button.closest('[data-donation-wallet-panel]');
            if (!panel) return;
            const buttons = Array.from(panel.querySelectorAll('[data-donation-network]'));
            const index = buttons.indexOf(button);
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
            const next = buttons[nextIndex(index, buttons.length, delta)];

            event.preventDefault();
            selectNetwork(next);
            next.focus();
        });
    });

    modal.addEventListener('click', async (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest('[data-donation-copy]');
        if (!button) return;

        const text = button.dataset.donationCopy || '';
        if (!text) return;

        try {
            await copyText(text);
            resetCopyState();

            const label = button.querySelector('[data-donation-copy-label]');
            const copied = window.i18n?.donateCopied || 'Copied';
            copiedButton = button;
            copiedLabel = label;
            copiedOriginal = label ? label.textContent : '';

            button.classList.add('copied');
            if (label) label.textContent = copied;
            if (status) status.textContent = copied;

            copyTimer = setTimeout(resetCopyState, 1500);
        } catch (error) {
            console.error('Failed to copy donation address', error);
        }
    });
}
