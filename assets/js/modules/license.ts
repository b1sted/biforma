import { isFocusVisible } from './focus.ts';
import { registerModal, unregisterModal } from './modal-manager.ts';
import { escapeHTML } from './utils.ts';

export { escapeHTML };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLicenseCatalog(value: unknown): value is LicenseCatalog {
    return isRecord(value) && Object.values(value).every((entry) => isRecord(entry));
}

export function initLicenseModal(): void {
    const modalCandidate = document.getElementById('license-modal');
    if (!modalCandidate) return;
    const modal: HTMLElement = modalCandidate;

    const modalBodyCandidate = document.getElementById('modal-body');
    const modalTitleCandidate = document.getElementById('modal-title');
    if (!modalBodyCandidate || !modalTitleCandidate) return;
    const modalBody: HTMLElement = modalBodyCandidate;
    const modalTitle: HTMLElement = modalTitleCandidate;

    const triggers = document.querySelectorAll<HTMLElement>('.js-license-trigger');
    const closeBtn = document.getElementById('modal-close');
    const viewBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.modal-view-btn'));

    let licenseData: LicenseCatalog | null = null;
    let licenseDataPromise: Promise<LicenseCatalog> | null = null;
    let currentLicense: string | undefined;
    const langTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.modal-tab'));
    const availableLangs = langTabs
        .map((tab) => tab.dataset.lang)
        .filter((lang): lang is string => Boolean(lang));
    const docLang = (document.documentElement.lang || '').toLowerCase().split('-')[0] ?? '';
    const defaultLang = modal.dataset.defaultLang || '';
    let currentLang = availableLangs.includes(docLang)
        ? docLang
        : (availableLangs.includes(defaultLang)
            ? defaultLang
            : (availableLangs.includes('en') ? 'en' : (availableLangs[0] || 'en')));
    let currentView = 'permissions';
    let closeTimer: ReturnType<typeof setTimeout> | null = null;

    function setControlsDisabled(disabled: boolean): void {
        langTabs.forEach((tab) => { tab.disabled = disabled; });
        viewBtns.forEach((btn) => { btn.disabled = disabled; });
    }

    function unavailableMessage(loadFailed = false): string {
        return loadFailed
            ? (window.i18n?.licenseLoadError || 'Failed to load license data. Please try again later.')
            : (window.i18n?.licenseTextUnavailable || 'License text is unavailable.');
    }

    function renderUnavailable(message: string): void {
        modalBody.innerHTML = `<p>${escapeHTML(message)}</p>`;
    }

    function languageCandidates(): string[] {
        return Array.from(new Set([currentLang, 'en', defaultLang, ...availableLangs].filter(Boolean)));
    }

    function pickLocalized(data: LicenseEntry, prefix: string): string {
        for (const lang of languageCandidates()) {
            const value = data[`${prefix}_${lang}`];
            if (typeof value === 'string' && value) return value;
        }
        return '';
    }

    async function loadLicenseData(): Promise<LicenseCatalog> {
        if (licenseData) return licenseData;
        if (!licenseDataPromise) {
            const url = modal.dataset.licenseDataUrl || window.licenseDataUrl || '/licenses.json';
            licenseDataPromise = fetch(url)
                .then((res) => {
                    if (!res.ok) throw new Error(`License data: ${res.status}`);
                    return res.json() as Promise<unknown>;
                })
                .then((data) => {
                    if (!isLicenseCatalog(data)) {
                        throw new Error('License data is not a catalog map');
                    }
                    licenseData = data;
                    return data;
                })
                .catch((e: unknown) => {
                    licenseDataPromise = null;
                    throw e;
                });
        }
        return licenseDataPromise;
    }

    async function openModal(licenseKey: string | undefined): Promise<void> {
        if (closeTimer !== null) clearTimeout(closeTimer);
        closeTimer = null;
        const opener = document.activeElement;
        const shouldRestoreFocus = isFocusVisible(opener);
        currentLicense = licenseKey;

        let loadFailed = false;
        try {
            await loadLicenseData();
        } catch (e) {
            console.error('Failed to load license data', e);
            loadFailed = true;
        }

        const currentEntry = currentLicense && licenseData ? licenseData[currentLicense] : undefined;
        if (!loadFailed && currentEntry) {
            setControlsDisabled(false);
            renderContent();
        } else {
            setControlsDisabled(true);
            renderUnavailable(unavailableMessage(loadFailed));
        }

        modal.style.display = 'flex';
        void modal.offsetHeight;
        modal.classList.add('visible');
        registerModal({
            id: 'license-modal',
            element: modal,
            opener,
            shouldRestoreFocus,
            onDismiss: closeModal,
        });

        setTimeout(() => {
            const activeTab = modal.querySelector<HTMLElement>('.modal-tab.active:not([disabled])') || closeBtn;
            activeTab?.focus();
        }, 50);
    }

    function closeModal(): void {
        unregisterModal('license-modal');
        if (closeTimer !== null) clearTimeout(closeTimer);
        closeTimer = null;
        modal.classList.remove('visible');
        closeTimer = setTimeout(() => {
            modal.style.display = 'none';
            closeTimer = null;
        }, 200);
    }

    function renderContent(): void {
        if (!currentLicense || !licenseData) {
            setControlsDisabled(true);
            renderUnavailable(unavailableMessage(false));
            return;
        }
        const data = licenseData[currentLicense];
        if (!data) {
            setControlsDisabled(true);
            renderUnavailable(unavailableMessage(false));
            return;
        }

        modalTitle.textContent = typeof data.title === 'string' ? data.title : '';
        langTabs.forEach(t => t.classList.toggle('active', t.dataset.lang === currentLang));
        viewBtns.forEach(b => b.classList.toggle('active', b.dataset.view === currentView));

        if (currentView === 'permissions') {
            modalBody.innerHTML = renderPermissions(data);
        } else {
            const textHtml = pickLocalized(data, 'html');
            modalBody.innerHTML = textHtml || `<p>${escapeHTML(unavailableMessage(false))}</p>`;
        }
    }

    function renderPermissions(data: LicenseEntry): string {
        if (!data.permissions) return `<p>${escapeHTML(window.i18n?.licenseNoPermissions || '')}</p>`;
        const p = data.permissions;

        function pickPermission(name: string): string[] {
            for (const lang of languageCandidates()) {
                const value = p[`${name}_${lang}`];
                if (Array.isArray(value) && value.length) return value;
            }
            return [];
        }

        const can = pickPermission('can');
        const cannot = pickPermission('cannot');
        const must = pickPermission('must');

        const labels = {
            can: window.i18n?.permCan || 'Can',
            cannot: window.i18n?.permCannot || 'Cannot',
            must: window.i18n?.permMust || 'Must'
        };

        const renderList = (items: string[]): string => items.length
            ? `<ul>${items.map((item) => `<li>${escapeHTML(item)}</li>`).join('')}</ul>`
            : '';

        return `
            <div class="permissions-grid">
                <div class="permission-column perm-can">
                    <h3><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg> ${escapeHTML(labels.can)}</h3>
                    ${renderList(can)}
                </div>
                <div class="permission-column perm-cannot">
                    <h3><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg> ${escapeHTML(labels.cannot)}</h3>
                    ${renderList(cannot)}
                </div>
                <div class="permission-column perm-must">
                    <h3><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg> ${escapeHTML(labels.must)}</h3>
                    ${renderList(must)}
                </div>
            </div>
        `;
    }

    triggers.forEach(trigger => {
        trigger.addEventListener('click', (e) => {
            e.preventDefault();
            void openModal(trigger.dataset.license);
        });
    });

    closeBtn?.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    langTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            if (!licenseData) return;
            const lang = tab.dataset.lang;
            if (!lang) return;
            currentLang = lang;
            renderContent();
        });
    });

    viewBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (!licenseData) return;
            const view = btn.dataset.view;
            if (!view) return;
            currentView = view;
            renderContent();
        });
    });
}
