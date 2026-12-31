/**
 * Global browser contracts shared by the Biforma client modules.
 *
 * Keep these declarations free of `any`: runtime data from Hugo templates,
 * JSON files and third-party globals is narrowed at the module boundary.
 */

interface BiformaI18n {
    copyText: string;
    copiedText: string;
    doneText: string;
    donateCopied: string;
    searchNoResults: string;
    searchIndexMissing: string;
    lightboxTitle: string;
    lightboxOpenImage: string;
    lightboxOpenDiagram: string;
    close: string;
    lightboxZoomIn: string;
    lightboxZoomOut: string;
    lightboxZoomReset: string;
    lightboxRendering: string;
    lightboxLoadError: string;
    lightboxRenderError: string;
    permCan: string;
    permCannot: string;
    permMust: string;
    academicToggleShow: string;
    academicToggleHide: string;
    academicToggleTitleShow: string;
    academicToggleTitleHide: string;
    sectionExpandAll: string;
    sectionCollapseAll: string;
    ariaTaskCheckbox: string;
    licenseLoadError: string;
    licenseTextUnavailable: string;
    licenseNoPermissions: string;
}

interface BiformaKatexDelimiter {
    left: string;
    right: string;
    display: boolean;
}

/** Shape of assets/js/config/katex.json. */
interface BiformaKatexConfig {
    output: string;
    delimiters: BiformaKatexDelimiter[];
    throwOnError: boolean;
    trustCommands: string[];
    strictIgnore: string;
    strictDefault: string;
}

/** Shape of assets/js/config/mermaid.json. */
interface BiformaMermaidConfig {
    fontFamily: string;
    themeNames: {
        light: string;
        dark: string;
    };
    themes: {
        light: Record<string, string>;
        dark: Record<string, string>;
    };
    options: Record<string, unknown>;
}

interface BiformaKatexOptions {
    output: string;
    delimiters: Array<{ left: string; right: string; display?: boolean }>;
    throwOnError: boolean;
    trust: (context: { command: string }) => boolean;
    strict: (errorCode: string) => string;
}

interface BiformaMermaidRenderResult {
    svg: string;
    bindFunctions?: (element: Element) => void;
}

interface BiformaMermaidApi {
    initialize(config: Record<string, unknown>): void;
    render(id: string, text: string): Promise<BiformaMermaidRenderResult>;
    registerLayoutLoaders?(loaders: unknown): void;
}

interface BiformaRenderMathInElement {
    (element: Element, options?: BiformaKatexOptions): void;
}

/** Normalized donation config returned by layouts/partials/donation-data.html. */
interface DonationNetwork {
    id: string;
    name: string;
    short: string;
    warning: string;
    assets: string[];
    assetsLabel: string;
}

interface DonationWallet {
    id: string;
    label: string;
    assets: string[];
    assetsLabel: string;
    address: string;
    uri: string;
    memo: string;
    qr: string;
    networks: DonationNetwork[];
    shared: boolean;
}

interface DonationCardItem {
    id: string;
    url: string;
    title: string;
    description: string;
    button: string;
}

interface DonationCard {
    url: string;
    title: string;
    description: string;
    button: string;
    items: DonationCardItem[];
    count: number;
    multiple: boolean;
}

interface DonationCrypto {
    enabled: boolean;
    title: string;
    note: string;
    wallets: DonationWallet[];
}

interface DonationData {
    enabled: boolean;
    modal: boolean;
    modalContent: {
        title: string;
        eyebrow: string;
    };
    card: DonationCard;
    crypto: DonationCrypto;
}

/** Permissions stored per language as `<name>_<lang>` string arrays. */
interface LicensePermissions {
    can_en?: string[];
    can_ru?: string[];
    cannot_en?: string[];
    cannot_ru?: string[];
    must_en?: string[];
    must_ru?: string[];
    [key: string]: string[] | undefined;
}

interface LicenseEntry {
    title?: string;
    permissions?: LicensePermissions;
    [key: string]: unknown;
}

/** Shape of the generated /licenses.<hash>.json catalogue. */
interface LicenseCatalog {
    [key: string]: LicenseEntry;
}

interface PagefindResultData {
    url: string;
    excerpt: string;
    meta: {
        title?: string;
        [key: string]: string | undefined;
    };
    [key: string]: unknown;
}

interface PagefindSearchResult {
    data(): Promise<PagefindResultData>;
}

interface PagefindSearchResponse {
    results: PagefindSearchResult[];
}

interface PagefindSearchOptions {
    filters?: Record<string, string>;
}

interface PagefindModule {
    init?(): void | Promise<void>;
    search(query: string, options?: PagefindSearchOptions): Promise<PagefindSearchResponse>;
}

interface ModalHandle {
    id: string;
    element: HTMLElement;
    opener?: Element | null;
    shouldRestoreFocus?: boolean;
    trapFocus?: boolean;
    onDismiss?: () => void;
}

interface ModalManager {
    registerModal(entry: ModalHandle): ModalHandle | null;
    unregisterModal(idOrEntry: string | ModalHandle): boolean;
    isModalOpen(id: string): boolean;
    getTopModal(): ModalHandle | null;
    getModalStack(): string[];
    getFocusableElements(root: Element | null): HTMLElement[];
}

interface HydrateOptions {
    tables?: boolean;
    tabs?: boolean;
    math?: boolean;
    equations?: boolean;
    mermaid?: boolean;
}

interface BiformaNetworkInformation {
    saveData?: boolean;
    effectiveType?: string;
}

interface Navigator {
    connection?: BiformaNetworkInformation;
}

interface Window {
    i18n?: BiformaI18n;
    searchLimit?: number;
    enableServiceWorker?: boolean;
    mermaid?: BiformaMermaidApi;
    mermaidLayoutElk?: unknown;
    renderMathInElement?: BiformaRenderMathInElement;
    closeLightbox?: () => void;
    licenseDataUrl?: string;
    __biformaMathFallbackDone?: boolean;
}

declare var __biformaModalManager: ModalManager | undefined;
