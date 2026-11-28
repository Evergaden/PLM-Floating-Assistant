(() => {
  'use strict';

  const SCRIPT_VERSION = '0.2.1';
  const CSS = __DEVELOPER_PRO_PREVIEW_CSS__;
  const PANEL_ID = 'plm-floating-helper';

  let panel = null;
  let proBadgePreview = false;

  function getDeveloperActions() {
    if (panel?.dataset.view !== 'about') return null;
    return panel.querySelector('.pfh-developer-mode-card .pfh-about-actions');
  }

  function syncBadge() {
    const badge = panel.querySelector('.pfh-edition-badge');
    const label = badge?.querySelector('b');
    if (!label) return;

    const plan = proBadgePreview ? 'pro' : 'free';
    const name = proBadgePreview ? 'Pro' : 'Free';
    if (badge.dataset.pfhPreviewPlan !== plan) badge.dataset.pfhPreviewPlan = plan;
    if (label.textContent !== name) label.textContent = name;
  }

  function openPreview(trigger) {
    if (!getDeveloperActions()?.contains(trigger) || panel.querySelector('.pfh-pro-preview')) return;

    const dialog = document.createElement('dialog');
    dialog.className = 'pfh-pro-preview';
    dialog.setAttribute('aria-labelledby', 'pfh-pro-preview-title');
    dialog.innerHTML = [
      '<header class="pfh-pro-preview-header">',
      '<h2 id="pfh-pro-preview-title">升级到 Pro</h2>',
      '<form method="dialog"><button type="submit" class="pfh-pro-preview-close" autofocus>关闭</button></form>',
      '</header>',
      '<section class="pfh-pro-preview-plan" aria-label="Pro 套餐">',
      '<h3>Pro</h3>',
      '<p class="pfh-pro-preview-price"><strong>¥9.9</strong><span> / 月</span></p>',
      '<ul class="pfh-pro-preview-benefits"><li>不限次数使用当前受限功能</li></ul>',
      '<button type="button" class="pfh-pro-preview-cta" disabled aria-describedby="pfh-pro-preview-note">升级到 Pro</button>',
      '<p id="pfh-pro-preview-note" class="pfh-pro-preview-note">开发者预览 · 暂不开放订阅</p>',
      '</section>',
    ].join('');
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    panel.appendChild(dialog);
    dialog.showModal();
  }

  function openPreviewFromFeature() {
    if (!panel) return false;
    if (panel.dataset.view !== 'about') panel.querySelector('[data-action="about"]')?.click();
    let actions = getDeveloperActions();
    if (!actions) {
      const toggle = panel.querySelector('[data-action="developer-mode-toggle"]');
      if (toggle && toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
    }
    syncPreview();
    actions = getDeveloperActions();
    const trigger = actions?.querySelector('[data-pfh-pro-preview]');
    if (!trigger) return false;
    openPreview(trigger);
    return Boolean(panel.querySelector('.pfh-pro-preview[open]'));
  }

  document.addEventListener('pfh-open-pro-upgrade-preview', () => {
    const opened = openPreviewFromFeature();
    if (panel) panel.dataset.pfhProPreviewRequest = opened ? 'opened' : 'unavailable';
  });

  function syncPreview() {
    if (!panel) return;
    if (!panel.querySelector('style[data-pfh-pro-preview-style]')) {
      const style = document.createElement('style');
      style.setAttribute('data-pfh-pro-preview-style', '');
      style.textContent = CSS;
      panel.prepend(style);
    }
    syncBadge();

    const actions = getDeveloperActions();
    if (!actions) {
      panel.querySelector('[data-pfh-pro-preview]')?.remove();
      panel.querySelector('[data-pfh-pro-badge-toggle]')?.remove();
      const dialog = panel.querySelector('.pfh-pro-preview[open]');
      if (dialog) dialog.close();
      return;
    }
    if (actions.querySelector('[data-pfh-pro-preview]')) return;

    const entry = document.createElement('button');
    entry.type = 'button';
    entry.dataset.pfhProPreview = SCRIPT_VERSION;
    entry.textContent = '预览 Pro 升级页';
    entry.addEventListener('click', (event) => {
      event.stopPropagation();
      openPreview(entry);
    });

    const badgeToggle = document.createElement('button');
    badgeToggle.type = 'button';
    badgeToggle.setAttribute('data-pfh-pro-badge-toggle', '');
    badgeToggle.setAttribute('aria-pressed', String(proBadgePreview));
    badgeToggle.textContent = '预览 Pro 徽章';
    badgeToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!getDeveloperActions()?.contains(badgeToggle)) return;
      proBadgePreview = !proBadgePreview;
      badgeToggle.setAttribute('aria-pressed', String(proBadgePreview));
      syncBadge();
    });
    actions.prepend(entry, badgeToggle);
  }

  const panelObserver = new MutationObserver(syncPreview);
  function bindPanel() {
    const next = document.getElementById(PANEL_ID);
    if (panel === next) return;
    panelObserver.disconnect();
    panel = next;
    if (!panel) {
      delete document.documentElement.dataset.pfhProPreviewAvailable;
      return;
    }
    panelObserver.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-view'] });
    document.documentElement.dataset.pfhProPreviewAvailable = 'true';
    syncPreview();
  }

  // The floating panel is mounted directly under the document element.
  new MutationObserver(bindPanel).observe(document.documentElement, { childList: true });
  bindPanel();
})();
