import { isFocusVisible } from './focus.ts';
import { copyText, flashCopiedState } from './clipboard.ts';
import { registerModal, unregisterModal } from './modal-manager.ts';

let initialized = false;

function nextIndex(index: number, length: number, delta: number): number {
    return (index + delta + length) % length;
}

export function initDonation(): void {
    if (initialized) return;
    const modalCandidate = document.getElementById('donation-modal');
    if (!(modalCandidate instanceof HTMLDialogElement) || typeof modalCandidate.showModal !== 'function') return;
    const modal: HTMLDialogElement = modalCandidate;
    initialized = true;

    const tabs = Array.from(modal.querySelectorAll<HTMLElement>('[data-donation-tab]'));
    const tablist = modal.querySelector<HTMLElement>('[data-donation-tabs]');
    const panels = Array.from(modal.querySelectorAll<HTMLElement>('[data-donation-panel]'));
    const walletTabs = Array.from(modal.querySelectorAll<HTMLElement>('[data-donation-wallet]'));
    const walletPanels = Array.from(modal.querySelectorAll<HTMLElement>('[data-donation-wallet-panel]'));
    const status = modal.querySelector<HTMLElement>('[data-donation-status]');

    /*
     * "all" shows the Card/Crypto switcher, "card" and "crypto" open the modal
     * focused on a single method: a trigger that already names the method must
     * not offer a way to switch to the other one.
     */
    function setMode(mode: string): void {
        const single = mode === 'card' || mode === 'crypto';
        modal.dataset.donationMode = single ? mode : 'all';
        if (tablist) tablist.hidden = single;
    }

    function setTab(name: string | undefined): void {
        tabs.forEach((tab) => {
            const active = tab.dataset.donationTab === name;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
        });
        panels.forEach((panel) => {
            panel.hidden = panel.dataset.donationPanel !== name;
        });
    }

    function selectNetwork(button: Element | null | undefined): void {
        if (!button) return;
        const panel = button.closest<HTMLElement>('[data-donation-wallet-panel]');
        if (!panel) return;

        panel.querySelectorAll<HTMLElement>('[data-donation-network]').forEach((network) => {
            const active = network === button;
            network.setAttribute('aria-checked', String(active));
            network.tabIndex = active ? 0 : -1;
        });

        const nameEl = panel.querySelector<HTMLElement>('[data-donation-network-name]');
        const shortEl = panel.querySelector<HTMLElement>('[data-donation-network-short]');
        const warningEl = panel.querySelector<HTMLElement>('[data-donation-warning]');
        const dataset = button instanceof HTMLElement ? button.dataset : null;

        if (nameEl) nameEl.textContent = dataset?.networkName || '';
        if (shortEl) {
            const short = dataset?.networkShort || '';
            shortEl.textContent = short;
            shortEl.hidden = !short;
        }
        if (warningEl) warningEl.textContent = dataset?.networkWarning || '';
    }

    function setWallet(id: string | undefined, focusTab = false): void {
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

    function open(requestedMode: string): void {
        const mode = requestedMode === 'card' || requestedMode === 'crypto' ? requestedMode : 'all';
        setMode(mode);

        if (modal.open) {
            const current = modal.querySelector<HTMLElement>('[data-donation-tab][aria-selected="true"]');
            const targetTab = tabs.find((tab) => tab.dataset.donationTab === mode)?.dataset.donationTab
                || current?.dataset.donationTab
                || tabs[0]?.dataset.donationTab;
            if (targetTab) setTab(targetTab);
            return;
        }

        const opener = document.activeElement;
        const shouldRestoreFocus = isFocusVisible(opener);
        modal.showModal();
        document.body.classList.add('donation-modal-open');
        registerModal({
            id: 'donation-modal',
            element: modal,
            opener,
            shouldRestoreFocus,
            onDismiss: close,
        });

        const requested = tabs.find((tab) => tab.dataset.donationTab === mode);
        const targetTab = requested ? requested.dataset.donationTab : (tabs[0]?.dataset.donationTab || '');
        if (targetTab) setTab(targetTab);

        if (walletTabs.length) {
            const activeWallet = walletTabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || walletTabs[0];
            if (activeWallet) setWallet(activeWallet.dataset.donationWallet);
        }

        requestAnimationFrame(() => {
            const activeTab = tablist && !tablist.hidden
                ? modal.querySelector<HTMLElement>('[data-donation-tab][aria-selected="true"]')
                : null;
            (activeTab || modal.querySelector<HTMLElement>('[data-donation-close]'))?.focus();
        });
    }

    function close(): void {
        unregisterModal('donation-modal');
        if (modal.open) modal.close();
    }

    modal.addEventListener('cancel', (event) => {
        event.preventDefault();
        close();
    });

    modal.addEventListener('close', () => {
        unregisterModal('donation-modal');
        document.body.classList.remove('donation-modal-open');
    });

    modal.addEventListener('click', (event) => {
        if (event.target === modal) close();
    });

    modal.querySelectorAll('[data-donation-close]').forEach((button) => {
        button.addEventListener('click', close);
    });

    /*
     * Triggers are anchors so they keep working without JS. Once the modal is
     * available, drop the navigation target so the browser does not advertise
     * the payment URL in the status bar on hover. The trigger becomes a button
     * and opens the dialog through the delegated click/keyboard handlers below.
     */
    document.querySelectorAll<HTMLAnchorElement>('a[data-donation-open][href]').forEach((trigger) => {
        trigger.removeAttribute('href');
        trigger.removeAttribute('target');
        trigger.removeAttribute('rel');
        trigger.setAttribute('role', 'button');
        trigger.tabIndex = 0;
    });

    document.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!(event.target instanceof Element)) return;

        const trigger = event.target.closest<HTMLElement>('[data-donation-open]');
        if (!trigger) return;

        event.preventDefault();
        open(trigger.dataset.donationOpen || 'card');
    });

    document.addEventListener('keydown', (event) => {
        if (event.defaultPrevented) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (!(event.target instanceof Element)) return;

        const trigger = event.target.closest<HTMLElement>('[data-donation-open]');
        if (!trigger || trigger instanceof HTMLButtonElement) return;

        event.preventDefault();
        open(trigger.dataset.donationOpen || 'card');
    });

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => setTab(tab.dataset.donationTab));
        tab.addEventListener('keydown', (event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const next = tabs[nextIndex(index, tabs.length, event.key === 'ArrowRight' ? 1 : -1)];
            if (!next) return;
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
            if (!next) return;
            setWallet(next.dataset.donationWallet, true);
        });
    });

    modal.querySelectorAll<HTMLElement>('[data-donation-network]').forEach((button) => {
        button.addEventListener('click', () => selectNetwork(button));
        button.addEventListener('keydown', (event) => {
            const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
            if (!keys.includes(event.key)) return;

            const panel = button.closest<HTMLElement>('[data-donation-wallet-panel]');
            if (!panel) return;
            const buttons = Array.from(panel.querySelectorAll<HTMLElement>('[data-donation-network]'));
            const index = buttons.indexOf(button);
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
            const next = buttons[nextIndex(index, buttons.length, delta)];
            if (!next) return;

            event.preventDefault();
            selectNetwork(next);
            next.focus();
        });
    });

    modal.addEventListener('click', async (event) => {
        if (!(event.target instanceof Element)) return;
        const button = event.target.closest<HTMLElement>('[data-donation-copy]');
        if (!button) return;

        const text = button.dataset.donationCopy || '';
        if (!text) return;

        try {
            await copyText(text);
            const label = button.querySelector<HTMLElement>('[data-donation-copy-label]');
            const copied = window.i18n?.donateCopied || 'Copied';
            if (status) status.textContent = copied;
            flashCopiedState(button, {
                labelElement: label,
                label: copied,
                duration: 1500,
                swapIcon: false,
                onReset: () => {
                    if (status) status.textContent = '';
                },
            });
        } catch (error) {
            console.error('Failed to copy donation address', error);
        }
    });
}
