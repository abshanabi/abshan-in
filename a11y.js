// Keyboard and screen-reader support for the 3D portfolio.
// Runs alongside index.js without changing how anything looks for mouse and touch users.

const BUTTONS = {
    '#sound-button': 'Toggle sound',
    '#menu-button': 'Open or close the menu',
    '#logo-click-container': 'Home',
    '#landing-cta-button': null,
    '.menu-item': null,
    '#work-back-button': 'Previous project',
    '#work-next-button': 'Next project',
    '#contact-submit-button': null,
    '#contact-result-button': null,
    '.work-item-gray-button': 'Source code',
    '.work-item-orange-button': null
};

const exp = () => window.portfolioExperience;
const ui = () => exp() && exp().ui;

function makeButton(el, label) {
    if (el.dataset.a11y) return;
    // the grey "Work in progress" bar is a label, not a button
    if (el.classList.contains('work-item-gray-button') && !el.querySelector('svg')) return;
    el.dataset.a11y = '1';
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    if (label && !el.textContent.trim()) el.setAttribute('aria-label', label);
    el.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            el.click();
        }
    });
}

function upgradeButtons(root = document) {
    for (const [selector, label] of Object.entries(BUTTONS)) {
        root.querySelectorAll(selector).forEach(el => makeButton(el, label));
    }
}

// Keep keyboard focus out of the menu while it is closed (it sits off screen).
function syncMenu() {
    const u = ui();
    if (!u || !u.menu || !u.menu.main) return;
    const open = !!u.menu.main.visible;
    const menu = document.getElementById('menu-container');
    if (menu && menu.inert === open) menu.inert = !open;
    const button = document.getElementById('menu-button');
    if (button && button.getAttribute('aria-expanded') !== String(open)) button.setAttribute('aria-expanded', String(open));
}

// When a keyboard user tabs into another section, move there the same way the menu does.
const SECTION_FOR = [
    ['#landing-page', 0],
    ['#about-section', 1],
    ['#work-section', 2],
    ['#contact-section', 3]
];

function sectionInView(sectionEl) {
    const r = sectionEl.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
}

let lastPointer = 0;
window.addEventListener('pointerdown', () => lastPointer = Date.now(), { capture: true, passive: true });

function followFocus(target) {
    // only for keyboard focus; mouse and touch already go through the app's own handlers
    if (Date.now() - lastPointer < 800) return;
    // the browser may nudge the page while focusing something off screen; undo it
    if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0;
    if (document.body.scrollTop) document.body.scrollTop = 0;
    const u = ui();
    if (!u || !u.menu || !u.menu.items || (u.menu.main && u.menu.main.visible)) return;
    for (const [selector, index] of SECTION_FOR) {
        const section = document.querySelector(selector);
        if (section && section.contains(target) && !sectionInView(section)) {
            u.menu.items.openItem(u.menu.items.items[index]);
            break;
        }
    }
}

function init() {
    upgradeButtons();
    syncMenu();
    setInterval(syncMenu, 200);

    const work = document.getElementById('work-render-container');
    if (work) new MutationObserver(() => upgradeButtons(work)).observe(work, { childList: true, subtree: true });

    document.addEventListener('focusin', event => followFocus(event.target));

    // Escape closes the menu
    window.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const u = ui();
        if (u && u.menu && u.menu.main && u.menu.main.visible) document.getElementById('menu-button').click();
    });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
