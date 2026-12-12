import { initTocAndScroll, initHeadingAnchors, initContentAnchors } from '../modules/toc.js';
import { initTabs } from '../modules/tabs.js';
import { initCompareBlocks } from '../modules/compare.js';
import { initCopyButtons } from '../modules/code-copy.js';
import { initResponsiveTables } from '../modules/tables.js';
import { setupLightboxTriggers } from '../modules/lightbox.js';
import { initMermaid } from '../modules/mermaid.js';
import { initSectionNavbox } from '../modules/section-navbox.js';

export function initContent() {
    if (__FEAT_TOC__ && (document.getElementById('TableOfContents') || document.querySelector('.toc-nav'))) initTocAndScroll();
    if (__FEAT_HEADING_ANCHORS__ && document.querySelector('.heading-anchor-link')) initHeadingAnchors();
    // Plain in-article "#section" links share the ToC scroll path.
    initContentAnchors();
    if (__FEAT_TABS__ && document.querySelector('.code-tabs, .content-tabs')) initTabs();
    if (__FEAT_COMPARE__ && document.querySelector('.code-compare')) initCompareBlocks();
    if (__FEAT_TABLES__ && document.querySelector('.article table, .about-content table')) initResponsiveTables();
    if (__FEAT_COPY__) initCopyButtons();
    if (__FEAT_LIGHTBOX__) setupLightboxTriggers();
    if (__FEAT_MERMAID__ && document.querySelector('.mermaid')) initMermaid();
    if (__FEAT_NAVBOX__ && document.getElementById('section-navbox')) initSectionNavbox();
}
