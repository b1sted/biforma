export function initResponsiveTables() {
    if (!document.querySelector('.article table, .about-content table, .about-bio table, .project-showcase-desc table, .define-modal-body table')) return;
    document.querySelectorAll('.article table, .about-content table, .about-bio table, .project-showcase-desc table, .define-modal-body table').forEach((table) => {
        if (table.parentElement && table.parentElement.classList.contains('table-scroll-wrapper')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-scroll-wrapper';
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
    });
}
