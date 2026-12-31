/** Shared DOM and data helpers used across Biforma client modules. */

/** Selector matching all keyboard-focusable elements inside a container. */
export const FOCUSABLE_SELECTOR = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'iframe',
    'summary',
    '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Strip line-number cells and surrounding blank lines from highlighted code. */
export function extractCleanCode(codeElement: Element | null): string {
    if (!(codeElement instanceof HTMLElement)) return '';
    const clone = codeElement.cloneNode(true);
    if (!(clone instanceof HTMLElement)) return '';
    clone.querySelectorAll('.lnt, .ln, .lntd:first-child').forEach((el) => el.remove());
    return clone.innerText.replace(/^\n+|\n+$/g, '');
}

/** Decode a base64 payload as UTF-8, returning an empty string on failure. */
export function decodeBase64Utf8(base64Str: string): string {
    try {
        const bin = atob(base64Str);
        const bytes = Uint8Array.from(bin, (char) => char.codePointAt(0) ?? 0);
        return new TextDecoder().decode(bytes);
    } catch {
        return '';
    }
}

/** Escape text for safe interpolation into HTML markup. */
export function escapeHTML(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/** decodeURIComponent that keeps malformed percent-escapes intact. */
export function decodeURIComponentSafe(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

/** Safely decode the fragment portion of a `#hash` URL. */
export function decodeHashFragment(hash: string): string {
    return decodeURIComponentSafe(hash.slice(1));
}
