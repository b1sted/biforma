export function initAboutFilter(): void {
    const toggles = document.querySelectorAll<HTMLInputElement>('.academic-toggle input[type="checkbox"]');
    if (!toggles.length) return;

    toggles.forEach((toggle) => {
        const label = toggle.closest<HTMLElement>('.academic-toggle');
        if (!label) return;

        const targetId = label.dataset.filterTarget || 'projects-showcase';
        const showcase = document.getElementById(targetId);
        if (!showcase) return;
        const showcaseEl = showcase;

        const toggleText = label.querySelector<HTMLElement>('.academic-toggle-text');
        const txtShow = label.dataset.showLabel || window.i18n?.academicToggleShow || 'Show academic';
        const txtHide = label.dataset.hideLabel || window.i18n?.academicToggleHide || 'Hide academic';
        const titleShow = label.dataset.showTitle || window.i18n?.academicToggleTitleShow || 'Show academic projects';
        const titleHide = label.dataset.hideTitle || window.i18n?.academicToggleTitleHide || 'Hide academic projects';
        const toggleLabel = label;

        function applyFilter(): void {
            const showAcademic = Boolean(toggle.checked);

            showcaseEl.classList.toggle('show-academic', showAcademic);

            if (toggleText) toggleText.textContent = showAcademic ? txtHide : txtShow;
            toggleLabel.title = showAcademic ? titleHide : titleShow;
        }

        toggle.addEventListener('change', applyFilter);
        applyFilter();
    });
}
