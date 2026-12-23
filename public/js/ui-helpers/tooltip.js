// Shared themed hover tooltips, with optional tap access for informational details.

let initialized = false;
let dismissCurrent;
const contentRenderers = new WeakMap();
export function dismissTooltip() {
  dismissCurrent?.();
}
export function setTooltipContent(element, render) {
  contentRenderers.set(element, render);
}
export function feedPreviewWidth() {
  const thumb = document.querySelector('#covers-grid .cover-thumb');
  const width = Math.round(thumb?.getBoundingClientRect?.().width || 0);
  return width > 0 ? width : 90;
}
export function initTooltip() {
  if (initialized) return;
  initialized = true;
  const tip = document.getElementById('app-tooltip') || document.body.appendChild(Object.assign(document.createElement('div'), {id:'app-tooltip'}));
  let lastMoveAt    = 0;
  let lastDismissAt = -1;
  let tapTarget = null;
  let focusTarget = null;
  let hoverTarget = null;
  let hoverWidth = 0;
  let hoverHeight = 0;
  let portraitShown = false;
  function hideHover() {
    hoverTarget = null;
    tip.style.display = 'none';
    if (portraitShown) {
      tip.replaceChildren();
      portraitShown = false;
    }
  }
  function dismiss() {
    lastDismissAt = Date.now();
    tapTarget?.setAttribute('aria-expanded', 'false');
    tapTarget = null;
    focusTarget = null;
    tip.classList.remove('tip-interactive');
    hideHover();
  }
  dismissCurrent = dismiss;
  function show(el) {
    const host = el.closest('dialog[open]') || document.body;
    if (tip.parentElement !== host) host.append(tip);
    const render = contentRenderers.get(el);
    portraitShown = !!el.dataset.authorPortrait;
    const feedPortrait = portraitShown && !!el.closest('#feed-content');
    if (portraitShown) {
      const image = document.createElement('img');
      image.className = 'tooltip-author-portrait';
      image.alt = el.dataset.tooltip;
      image.decoding = 'async';
      image.addEventListener('error', () => { if (tip.contains(image)) hideHover(); }, { once: true });
      image.src = el.dataset.authorPortrait;
      tip.replaceChildren(image);
    } else if (render) { tip.replaceChildren(); render(tip); }
    else tip.textContent = el.dataset.tooltip;
    tip.classList.toggle('tip-author-portrait', portraitShown);
    tip.classList.toggle('tip-feed-author-portrait', feedPortrait);
    tip.style.width = feedPortrait ? `${feedPreviewWidth()}px` : '';
    tip.classList.toggle('tip-wrap', !!el.dataset.tooltipWrap);
    tip.classList.toggle('tip-wrap-wide', el.dataset.tooltipWrap === 'wide');
    tip.classList.toggle('tip-age-rating', el.matches('.book-age-tag[data-age]'));
    tip.style.display = 'block';
  }
  function anchorTo(el) {
    const rect = el.getBoundingClientRect();
    const x = Math.max(8, Math.min(rect.left, window.innerWidth - tip.offsetWidth - 8));
    const below = rect.bottom + 8;
    const y = below + tip.offsetHeight <= window.innerHeight - 8 ? below
      : Math.max(8, rect.top - tip.offsetHeight - 8);
    tip.style.transform = `translate(${x}px, ${y}px)`;
  }
  function measureHover() {
    hoverWidth = tip.offsetWidth;
    hoverHeight = tip.offsetHeight;
  }
  function moveHover(e) {
    const x = Math.min(e.clientX + 14, window.innerWidth - hoverWidth - 8);
    const y = Math.min(e.clientY + 18, window.innerHeight - hoverHeight - 8);
    tip.style.transform = `translate(${x}px, ${y}px)`;
  }
  document.addEventListener('mouseover', e => {
    if (tapTarget || focusTarget) return;
    const el = e.target.closest('[data-tooltip]');
    if (el === hoverTarget) return;
    // Require pointer movement after dismissal so synthetic mouseovers cannot reopen the tooltip.
    if (!el || lastMoveAt <= lastDismissAt) { hideHover(); return; }
    hoverTarget = el;
    show(el);
    measureHover();
    moveHover(e);
  });
  document.addEventListener('mousemove', e => {
    lastMoveAt = Date.now();
    if (!tapTarget && !focusTarget && hoverTarget) moveHover(e);
  });
  window.addEventListener('resize', () => {
    if (tapTarget || focusTarget) anchorTo(tapTarget || focusTarget);
    else if (hoverTarget) measureHover();
  });
  document.addEventListener('mouseleave', () => { if (!tapTarget && !focusTarget && hoverTarget) hideHover(); });
  document.addEventListener('focusin', e => {
    if (tapTarget || !e.target.matches?.(':focus-visible')) return;
    const selector = '[data-tooltip-focus][data-tooltip]';
    const el = e.target.matches(selector) ? e.target : e.target.querySelector(`:scope > ${selector}`);
    if (!el) return;
    focusTarget = e.target;
    show(el);
    anchorTo(el);
  });
  document.addEventListener('focusout', e => {
    if (e.target === focusTarget) dismiss();
  });
  document.addEventListener('click', e => {
    if (tapTarget && tip.contains(e?.target)) return;
    const el = e?.target?.closest?.('[data-tooltip-tap]');
    if (!el || tapTarget === el) { dismiss(); return; }
    dismiss();
    tapTarget = el;
    tip.classList.add('tip-interactive');
    show(el);
    el.setAttribute('aria-expanded', 'true');
    anchorTo(el);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (tapTarget || focusTarget)) { dismiss(); e.preventDefault(); e.stopPropagation(); }
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('[data-tooltip-tap]')) {
      e.preventDefault(); e.target.closest('[data-tooltip-tap]').click();
    }
  }, true);
  document.addEventListener('scroll', e => {
    if ((tapTarget || focusTarget) && !tip.contains(e.target)) dismiss();
  }, true);
  document.addEventListener('close', event => {
    if (event.target.matches?.('dialog') && !event.target.open && event.target.contains(tip)) {
      dismiss(); document.body.append(tip);
    }
  }, true);
}
