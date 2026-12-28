export function initSiteNavigation() {
  const desktop = window.matchMedia('(width > 75rem)');
  const hover = window.matchMedia('(any-hover: hover)');

  for (const nav of document.querySelectorAll('.site-nav')) {
    const items = nav.querySelector(':scope > .site-nav__items');
    if (!items || nav.hasAttribute('data-site-nav-ready')) continue;

    const toggle = nav.id ? document.querySelector(`.site-nav__toggle[aria-controls="${CSS.escape(nav.id)}"]`) : null;
    const openedBranch = () => items.querySelector(':scope > li > .site-nav__branch[open]');
    const canHover = event => desktop.matches && hover.matches && event.pointerType === 'mouse';
    let hoverTimer;
    let hoverOpenedBranch;

    function closeBranch(restoreFocus = false) {
      clearTimeout(hoverTimer);
      hoverOpenedBranch = null;
      const branch = openedBranch();
      if (!branch) return false;
      if (restoreFocus) {
        const summary = branch.querySelector(':scope > summary');
        const control = summary.getClientRects().length ? summary : branch.parentElement.querySelector('.site-nav__label');
        control?.focus({ preventScroll: true });
      }
      branch.open = false;
      return true;
    }

    function closeMenu() {
      closeBranch();
      nav.removeAttribute('data-open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    if (toggle) {
      nav.setAttribute('data-site-nav-collapsible', '');
      toggle.setAttribute('data-site-nav-ready', '');
      toggle.addEventListener('click', () => {
        if (nav.hasAttribute('data-open')) {
          closeMenu();
          return;
        }
        nav.setAttribute('data-open', '');
        toggle.setAttribute('aria-expanded', 'true');
        items.querySelector('.site-nav__label')?.focus({ preventScroll: true });
      });
    }
    nav.setAttribute('data-site-nav-ready', '');

    for (const item of items.children) {
      const branch = item.querySelector(':scope > .site-nav__branch');
      const link = item.querySelector(':scope > a.site-nav__label');
      if (branch && link) {
        const updateExpanded = () => link.setAttribute('aria-expanded', String(branch.open));
        branch.addEventListener('toggle', updateExpanded);
        updateExpanded();
      }

      item.addEventListener('pointerenter', event => {
        if (!canHover(event)) return;
        clearTimeout(hoverTimer);
        if (branch?.open) return;
        const previous = openedBranch();
        const switchBranch = () => {
          closeBranch(previous?.querySelector('.site-nav__panel')?.contains(document.activeElement));
          if (branch) {
            branch.open = true;
            hoverOpenedBranch = branch;
          }
        };
        // Give the pointer time to cross a neighbouring item on its way into the panel.
        if (previous) hoverTimer = setTimeout(switchBranch, 120);
        else switchBranch();
      });
    }

    nav.addEventListener('pointerenter', () => clearTimeout(hoverTimer));
    nav.addEventListener('pointerleave', event => {
      if (!canHover(event)) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        if (!nav.querySelector('.site-nav__panel :focus-visible')) {
          closeBranch(!!nav.querySelector('.site-nav__panel :focus'));
        }
      }, 120);
    });

    nav.addEventListener('click', event => {
      const summary = event.target.closest('summary.site-nav__label, summary.site-nav__subtoggle');
      if (!summary) return;
      clearTimeout(hoverTimer);
      const branch = summary.parentElement;
      // The first click after opening on hover keeps the panel open.
      if (branch === hoverOpenedBranch && branch.open && event.detail && (!event.pointerType || event.pointerType === 'mouse')) {
        event.preventDefault();
      }
      hoverOpenedBranch = null;
    });

    nav.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown' || !event.target.matches('.site-nav__label, .site-nav__subtoggle')) return;
      const branch = event.target.closest('.site-nav__item')?.querySelector(':scope > .site-nav__branch');
      if (!branch) return;
      event.preventDefault();
      clearTimeout(hoverTimer);
      hoverOpenedBranch = null;
      branch.open = true;
      branch.querySelector('.site-nav__panel :is(a[href], button:not(:disabled))')?.focus();
    });

    document.addEventListener('click', event => {
      if (!nav.contains(event.target) && !(toggle && toggle.contains(event.target))) closeMenu();
    });
    document.addEventListener('focusin', event => {
      const target = event.target;
      if (!nav.contains(target)) {
        if (!(toggle && toggle.contains(target))) closeMenu();
        return;
      }

      const branch = openedBranch();
      if (branch && !branch.parentElement.contains(target)) closeBranch();
      if (!desktop.matches || !target.matches('a.site-nav__label:focus-visible')) return;
      const linkedBranch = target.parentElement.querySelector(':scope > .site-nav__branch');
      if (linkedBranch && !linkedBranch.querySelector(':scope > summary').getClientRects().length) {
        linkedBranch.open = true;
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const focusInMenu = nav.contains(document.activeElement);
      if (closeBranch(focusInMenu)) {
        if (focusInMenu) event.preventDefault();
      } else if (nav.hasAttribute('data-open')) {
        closeMenu();
        toggle?.focus();
        event.preventDefault();
      }
    });
    desktop.addEventListener('change', closeMenu);
  }
}
