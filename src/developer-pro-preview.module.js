(() => {
  'use strict';

  const SCRIPT_VERSION = '0.1.0';
  const CSS = __DEVELOPER_PRO_PREVIEW_CSS__;
  const PANEL_ID = 'plm-floating-helper';

  let panel = null;

  function getDeveloperActions() {
    if (panel?.dataset.view !== 'about') return null;
    return panel.querySelector('.pfh-developer-mode-card .pfh-about-actions');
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
    const style = document.createElement('style');
    style.textContent = CSS;
    dialog.prepend(style);
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    panel.appendChild(dialog);
    dialog.showModal();
  }

  function syncEntry() {
    const actions = getDeveloperActions();
    if (!actions) {
      panel?.querySelector('[data-pfh-pro-preview]')?.remove();
      const dialog = panel?.querySelector('.pfh-pro-preview[open]');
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
    actions.prepend(entry);
  }

  const panelObserver = new MutationObserver(syncEntry);
  function bindPanel() {
    const next = document.getElementById(PANEL_ID);
    if (panel === next) return;
    panelObserver.disconnect();
    panel = next;
    if (!panel) return;
    panelObserver.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-view'] });
    syncEntry();
  }

  // The floating panel is mounted directly under the document element.
  new MutationObserver(bindPanel).observe(document.documentElement, { childList: true });
  bindPanel();
})();
