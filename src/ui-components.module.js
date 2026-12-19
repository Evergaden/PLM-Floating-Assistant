  // Shared controls used by the userscript and docs/previews/components.html.
  function escapeHtml(text) {
    return String(text || '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  function featureIntroHtml({ titleId, title, description, icon, chip, steps, detailHtml, statusHtml, actionsHtml, noteHtml = '' }) {
    const stepColors = ['violet', 'cyan', 'coral'];
    const stepsHtml = steps.map(([label, copy], index) =>
      '<article><span class="pfh-effect-intro-step-number is-' + stepColors[index] + '">0' + (index + 1) +
      '</span><span class="pfh-effect-intro-step-title">' + escapeHtml(label) +
      '</span><span class="pfh-effect-intro-step-copy">' + escapeHtml(copy) + '</span></article>'
    ).join('');
    return '<section class="pfh-effect-intro-card" role="document">' +
      '<header class="pfh-effect-intro-hero"><button type="button" class="pfh-modal-close pfh-effect-intro-close" data-effect-intro-close aria-label="关闭介绍">' +
      modalCloseIconHtml() + '</button><div class="pfh-effect-intro-hero-icon" aria-hidden="true">' + iconHtml(icon) +
      '</div><h2 id="' + escapeHtml(titleId) + '">' + escapeHtml(title) + '</h2><p>' + escapeHtml(description) +
      '</p><span class="pfh-effect-intro-hero-chip">' + escapeHtml(chip) + '</span></header>' +
      '<div class="pfh-effect-intro-body"><div class="pfh-effect-intro-steps">' + stepsHtml + '</div>' + detailHtml +
      '<footer class="pfh-effect-intro-footer">' + statusHtml + '<div class="pfh-effect-intro-actions">' +
      '<button type="button" class="pfh-effect-intro-secondary" data-effect-intro-close>稍后</button>' +
      actionsHtml + '</div></footer>' + noteHtml + '</div></section>';
  }

  function uiHintHtml(id, label, description) {
    const target = escapeHtml(id);
    return '<span class="pfh-ui-hint"><button type="button" data-ui-hint popovertarget="' + target +
      '" popovertargetaction="show" aria-label="' + escapeHtml(label + '说明') + '" aria-describedby="' + target +
      '"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M6.5 6.2a1.55 1.55 0 1 1 2.34 1.32c-.54.32-.84.61-.84 1.18m0 2.15h.01"/></svg></button>' +
      '<span popover="auto" role="tooltip" id="' + target + '">' + escapeHtml(description) + '</span></span>';
  }

  function bindUiHints(root) {
    let timer;
    const place = (popup) => {
      const anchor = popup.previousElementSibling.getBoundingClientRect();
      const left = Math.min(anchor.left, document.documentElement.clientWidth - popup.offsetWidth - 8);
      const below = anchor.bottom + 5;
      popup.style.left = Math.max(8, left) + 'px';
      popup.style.top = Math.max(8, below + popup.offsetHeight <= window.innerHeight - 8 ? below : anchor.top - popup.offsetHeight - 5) + 'px';
    };
    const open = (event) => {
      const button = event.target.closest('[data-ui-hint]');
      if (!button || event.pointerType === 'touch') return;
      clearTimeout(timer);
      const popup = button.nextElementSibling;
      popup.showPopover();
      place(popup);
    };
    const leave = (event) => {
      const hint = event.target.closest('.pfh-ui-hint');
      if (!hint || hint.contains(event.relatedTarget)) return;
      const popup = hint.lastElementChild;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (popup.isConnected && !hint.matches(':hover, :focus-within') && popup.matches(':popover-open')) popup.hidePopover();
      }, 150);
    };
    root.addEventListener('pointerover', open);
    root.addEventListener('focusin', open);
    root.addEventListener('pointerout', leave);
    root.addEventListener('focusout', leave);
    root.addEventListener('toggle', (event) => {
      if (event.newState !== 'open' || !event.target.matches('.pfh-ui-hint > [popover]')) return;
      const popup = event.target;
      place(popup);
      const reposition = () => place(popup);
      const cleanup = new AbortController();
      window.addEventListener('resize', reposition, { signal: cleanup.signal });
      window.addEventListener('scroll', reposition, { capture: true, signal: cleanup.signal });
      popup.addEventListener('beforetoggle', () => cleanup.abort(), { once: true });
    }, true);
  }

  function uiSegmentsHtml(label, items, selected, classes = {}) {
    return '<div role="group" aria-label="' + escapeHtml(label) + '" class="pfh-ui-segments ' + escapeHtml(classes.group) +
      '" data-active-tab="' + escapeHtml(selected) + '"><span class="pfh-ui-indicator ' + escapeHtml(classes.indicator) +
      '" aria-hidden="true"></span>' + items.map(({ value, label: text, action }) => {
        const active = value === selected;
        return '<button type="button" data-segment="' + escapeHtml(value) + '" class="' + (active ? 'is-active active' : '') +
          '" aria-pressed="' + active + '"' + (action ? ' data-action="' + escapeHtml(action) + '"' : '') + '>' + escapeHtml(text) + '</button>';
      }).join('') + '</div>';
  }

  function alignUiSegment(tabs, indicator, button) {
    if (!tabs || !indicator || !button) return;
    indicator.style.setProperty('left', (button.offsetLeft - tabs.clientLeft) + 'px', 'important');
    indicator.style.setProperty('width', button.offsetWidth + 'px', 'important');
  }

  function bindUiSegments(tabs) {
    if (!tabs) return null;
    const buttons = Array.from(tabs.querySelectorAll('button[data-segment]'));
    const indicator = tabs.querySelector('.pfh-ui-indicator');
    if (!indicator || !buttons.length) return null;
    const events = new AbortController();
    const options = { signal: events.signal };
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    indicator.style.setProperty('transition', reduced ? 'none' : 'left .6s cubic-bezier(.25,1.2,.35,1),width .6s cubic-bezier(.25,1.2,.35,1)', 'important');
    const align = () => alignUiSegment(tabs, indicator, tabs.querySelector('button.is-active') || buttons[0]);
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => {
        tabs.dataset.activeTab = button.dataset.segment;
        for (const item of buttons) {
          item.classList.toggle('is-active', item === button);
          item.classList.toggle('active', item === button);
          item.setAttribute('aria-pressed', String(item === button));
        }
        alignUiSegment(tabs, indicator, button);
      }, options);
      button.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const next = buttons[(index + (event.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length];
        next.focus();
        next.click();
      }, options);
      button.addEventListener('mousemove', (event) => {
        const rect = button.getBoundingClientRect();
        if (rect.width && rect.height) {
          button.style.setProperty('--mx', ((event.clientX - rect.left) / rect.width * 100) + '%');
          button.style.setProperty('--my', ((event.clientY - rect.top) / rect.height * 100) + '%');
        }
      }, options);
    });
    align();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(align) : null;
    if (observer) [tabs, ...buttons].forEach((node) => observer.observe(node));
    return { disconnect() { events.abort(); observer?.disconnect(); } };
  }

  function uiParseDimension(value) {
    const text = String(value ?? '').trim();
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return NaN;
    const number = Number(text);
    return Number.isFinite(number) && number > 0 ? number : NaN;
  }

  function uiDimensionText(values) {
    const numbers = values.map((value) => typeof value === 'number' ? value : uiParseDimension(value));
    if (!numbers.length || !numbers.every((value) => Number.isFinite(value) && value > 0)) return null;
    return numbers.map((n) => Number(n.toFixed(2)) || n).join('x') + 'cm';
  }

  function uiDimensionInputHtml(label, value, dataKey, field) {
    if (!/^data-[a-z][a-z0-9-]*$/.test(dataKey)) throw new Error('Invalid dimension field attribute');
    return '<span class="pfh-material-dimension-control"><input type="number" class="pfh-material-dimension-input" ' +
      dataKey + '="' + escapeHtml(field) + '" value="' + escapeHtml(String(value ?? '')) + '" min="0" step="any" inputmode="decimal" aria-label="' +
      escapeHtml(label) + '（厘米）" placeholder="0"><span>cm</span></span>';
  }
