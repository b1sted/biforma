export function initAboutFilter() {
    const toggle = document.getElementById('academic-toggle');
    const showcase = document.getElementById('projects-showcase');
    const label = document.getElementById('academic-toggle-label');
    const toggleText = document.getElementById('academic-toggle-text');

    if (!toggle || !showcase) return;

    const txtShow = label?.dataset.showLabel || window.i18n?.academicToggleShow || 'Show academic';
    const txtHide = label?.dataset.hideLabel || window.i18n?.academicToggleHide || 'Hide academic';
    const titleShow = label?.dataset.showTitle || window.i18n?.academicToggleTitleShow || 'Show academic projects';
    const titleHide = label?.dataset.hideTitle || window.i18n?.academicToggleTitleHide || 'Hide academic projects';

    function applyFilter() {
        const showAcademic = Boolean(toggle.checked);

        showcase.classList.toggle('show-academic', showAcademic);

        if (toggleText) toggleText.textContent = showAcademic ? txtHide : txtShow;
        if (label) label.title = showAcademic ? titleHide : titleShow;
    }

    toggle.addEventListener('change', applyFilter);
    applyFilter();
}
