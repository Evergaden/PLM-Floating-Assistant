(() => {
  'use strict';

  const SCRIPT_VERSION = '0.3.0';
  const CSS = __DEVELOPER_PRO_PREVIEW_CSS__;
  const PANEL_ID = 'plm-floating-helper';
  const PRIMARY_FEATURES = [
    ['尺寸图工具', 'SKU 尺寸图与自由尺寸', '样例预览，试导出一次', '纸盒和标签快速标注，自定义尺寸，正式导出'],
    ['文案 DOCX', '可编辑的双语文案', '样例预览，试生成一份', '按商品资料生成并下载 DOCX'],
    ['参数图', '产品尺寸图与英文参数图', '手动试导出一套，自动生成可看样例', '手动生成，或读取 SKU 效果图自动去背并生成双图'],
  ];
  const ADDITIONAL_FEATURES = [
    ['魔法上传', '', '预览匹配清单，试处理 1 个 SKU', '自动匹配，批量上传并提审'],
    ['风险筛查、成分表', '', '查看样例与模板，各试用一次', '生成风险筛查对照稿和成分表 PDF'],
    ['噜噜乐园主题', '', '预览主题', '应用并保存主题'],
  ];

  let panel = null;
  let proBadgePreview = false;

  function syncBadge() {
    let badge = panel.querySelector('.pfh-heading .pfh-edition-badge');
    if (!badge?.querySelector('b')) return null;

    if (!badge.hasAttribute('data-pfh-preview-plan')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = badge.className;
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        openPreview(button);
      });
      button.append(...badge.childNodes);
      badge.replaceWith(button);
      badge = button;
    }

    const plan = proBadgePreview ? 'pro' : 'free';
    const name = proBadgePreview ? 'Pro' : 'Free';
    const label = badge.querySelector('b');
    if (badge.dataset.pfhPreviewPlan !== plan) {
      badge.dataset.pfhPreviewPlan = plan;
      badge.setAttribute('aria-label', name + '，查看套餐对比');
      badge.title = '查看 Free 与 Pro 权益';
    }
    if (label.textContent !== name) label.textContent = name;
    return badge;
  }

  function featureRowsHtml(features) {
    return features.map(([title, detail, free, pro]) =>
      '<tr><th scope="row">' + title + (detail ? '<small>' + detail + '</small>' : '') + '</th><td>' + free + '</td><td>' + pro + '</td></tr>'
    ).join('');
  }

  function openPreview(trigger) {
    const currentPanel = panel;
    if (!currentPanel) return false;
    if (currentPanel.querySelector('.pfh-pro-preview[open]')) return true;

    const dialog = document.createElement('dialog');
    dialog.className = 'pfh-pro-preview';
    dialog.setAttribute('aria-labelledby', 'pfh-pro-preview-title');
    dialog.innerHTML = [
      '<header class="pfh-pro-preview-header">',
      '<form method="dialog"><button type="submit" class="pfh-pro-preview-close" aria-label="关闭套餐对比" autofocus>',
      '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></form>',
      '<h2 id="pfh-pro-preview-title">浮绒 Pro</h2>',
      '<p>用浮绒自研尺寸图工具，快速标完纸盒和标签尺寸。</p>',
      '</header>',
      '<div class="pfh-pro-preview-comparison">',
      '<table aria-label="Free 与 Pro 功能对比">',
      '<thead><tr><th scope="col">功能</th><th scope="col"><b>Free</b><small>免费</small></th>',
      '<th scope="col"><b>Pro</b><small class="pfh-pro-preview-price"><strong>¥9.9</strong>／月</small></th></tr></thead>',
      '<tbody class="pfh-pro-preview-main">' + featureRowsHtml(PRIMARY_FEATURES) + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">附加功能</th></tr>',
      featureRowsHtml(ADDITIONAL_FEATURES) + '</tbody>',
      '</table></div>',
      '<p class="pfh-pro-preview-access-note">已获内测授权的账号可继续手动生成参数图。使用 SKU 效果图自动生成需要 Pro。</p>',
      '<footer class="pfh-pro-preview-footer">',
      '<p id="pfh-pro-preview-note">方案预览 · 暂未开放购买</p>',
      '<button type="button" class="pfh-pro-preview-cta" disabled aria-describedby="pfh-pro-preview-note">开通 Pro</button>',
      '</footer>',
    ].join('');
    dialog.addEventListener('close', () => {
      dialog.remove();
      const focusTarget = trigger?.isConnected ? trigger : currentPanel.querySelector('.pfh-edition-badge[data-pfh-preview-plan]');
      focusTarget?.focus({ preventScroll: true });
    }, { once: true });
    currentPanel.appendChild(dialog);
    dialog.showModal();
    return true;
  }

  document.addEventListener('pfh-open-pro-upgrade-preview', () => {
    if (!panel) return;
    const trigger = panel.contains(document.activeElement) ? document.activeElement : syncBadge();
    panel.dataset.pfhProPreviewRequest = openPreview(trigger) ? 'opened' : 'unavailable';
  });

  function syncPreview() {
    if (!panel) return;
    if (!panel.querySelector('style[data-pfh-pro-preview-style]')) {
      const style = document.createElement('style');
      style.dataset.pfhProPreviewStyle = SCRIPT_VERSION;
      style.textContent = CSS;
      panel.prepend(style);
    }
    syncBadge();

    const actions = panel.dataset.view === 'about' && panel.querySelector('.pfh-developer-mode-card .pfh-about-actions');
    if (!actions || actions.querySelector('[data-pfh-pro-badge-toggle]')) return;

    const badgeToggle = document.createElement('button');
    badgeToggle.type = 'button';
    badgeToggle.setAttribute('data-pfh-pro-badge-toggle', '');
    badgeToggle.setAttribute('aria-pressed', String(proBadgePreview));
    badgeToggle.textContent = '预览 Pro 徽章';
    badgeToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      proBadgePreview = !proBadgePreview;
      badgeToggle.setAttribute('aria-pressed', String(proBadgePreview));
      syncBadge();
    });
    actions.prepend(badgeToggle);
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
