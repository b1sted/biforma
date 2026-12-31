const CONTENT_SCOPE_SELECTOR = '.article, .about-content, .about-bio, .project-showcase-desc, .define-modal-body, .modal-body';
const TABLE_SELECTOR = '.article table, .about-content table, .about-bio table, .project-showcase-desc table, .define-modal-body table, .modal-body table';

function collectTables(root: Document | Element): HTMLTableElement[] {
    if (!root) return [];
    const tables: HTMLTableElement[] = [];
    if (root instanceof Element && root.matches('table') && root instanceof HTMLTableElement) tables.push(root);
    if (typeof root.querySelectorAll !== 'function') return tables;

    if (root === document) {
        tables.push(...root.querySelectorAll<HTMLTableElement>(TABLE_SELECTOR));
    } else if (root instanceof Element && root.matches(CONTENT_SCOPE_SELECTOR)) {
        tables.push(...root.querySelectorAll<HTMLTableElement>('table'));
    } else {
        tables.push(...root.querySelectorAll<HTMLTableElement>(TABLE_SELECTOR));
    }
    return Array.from(new Set(tables));
}

export function initResponsiveTables(root: Document | Element = document): void {
    const tables = collectTables(root);
    if (!tables.length) return;

    tables.forEach((table) => {
        if (table.parentElement && table.parentElement.classList.contains('table-scroll-wrapper')) return;
        if (!table.parentNode) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-scroll-wrapper';
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
    });
}
