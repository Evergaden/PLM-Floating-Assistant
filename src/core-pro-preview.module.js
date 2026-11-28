  const PRO_PRIMARY_FEATURES = [
    ['参数图', '产品尺寸图与英文参数图', '手动试导出一套，自动生成可看样例', '手动生成，或读取 SKU 效果图自动去背并生成双图', '手动参数图试用', '效果图自动生成参数图'],
    ['尺寸图工具', 'SKU 尺寸图与自由尺寸', '样例预览，试导出一次', '纸盒和标签快速标注，自定义尺寸，正式导出', '尺寸图导出试用', '自研尺寸图工具'],
  ];
  const PRO_ADDITIONAL_FEATURES = [
    ['文案 DOCX', '可编辑的双语文案', '样例预览，试生成一份', '按商品资料生成并下载 DOCX'],
    ['魔法上传', '', '预览匹配清单，试处理 1 个 SKU', '自动匹配，批量上传并提审'],
    ['风险筛查、成分表', '', '查看样例与模板，各试用一次', '生成风险筛查对照稿和成分表 PDF'],
    ['噜噜乐园主题', '', '预览主题', '应用并保存主题'],
  ];

  function syncProPlanBadge(panel) {
    const badge = panel.querySelector('.pfh-plan-badge');
    const pro = state.developerInsightsUnlocked && state.proBadgePreview;
    const label = pro ? 'Pro' : 'Free';
    badge.dataset.pfhPlan = pro ? 'pro' : 'free';
    badge.setAttribute('aria-label', label + '，查看套餐对比');
    badge.querySelector('b').textContent = label;
  }

  function proFeatureRowsHtml(features) {
    return features.map(([title, detail, free, pro]) =>
      '<tr><th scope="row">' + title + (detail ? '<small>' + detail + '</small>' : '') + '</th><td>' + free + '</td><td>' + pro + '</td></tr>'
    ).join('');
  }

  function proPlanCardHtml(plan, price, summary) {
    const planId = plan.toLowerCase();
    const paid = planId === 'pro';
    const items = PRO_PRIMARY_FEATURES.map(([, , free, pro, freeLabel, proLabel], index) => {
      const hintId = 'pfh-pro-' + planId + '-hint-' + index;
      const label = paid ? proLabel : freeLabel;
      return '<li>' + iconHtml('check') + '<span>' + label + '</span><span class="pfh-pro-tip">' +
        '<button type="button" data-pro-hint aria-label="' + label + '说明" aria-describedby="' + hintId + '">' +
        '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M6.5 6.2a1.55 1.55 0 1 1 2.34 1.32c-.54.32-.84.61-.84 1.18m0 2.15h.01"/></svg></button>' +
        '<span id="' + hintId + '" role="tooltip">' + (paid ? pro : free) + '</span></span></li>';
    });
    return '<section class="pfh-pro-plan" data-plan="' + planId + '" aria-label="' + plan + ' 方案">' +
      '<div class="pfh-pro-plan-mark" aria-hidden="true">' + (paid ? '<span></span>' : '') + '</div>' +
      '<h3>' + plan + '</h3><p class="pfh-pro-plan-summary">' + summary + '</p>' +
      '<p class="pfh-pro-preview-price"><span class="pfh-pro-plan-currency">¥</span>' +
      '<span class="pfh-pro-plan-amount">' + price + '</span><span>／月</span></p>' +
      '<button type="button" class="pfh-pro-plan-cta" disabled>' + (paid ? '开通 Pro · 暂未开放' : '当前方案') + '</button>' +
      '<ul>' + items.join('') + '</ul></section>';
  }

  function openProUpgradePreview(trigger) {
    const panel = document.getElementById(PANEL_ID);
    if (!panel || !panel.isConnected) return false;
    if (panel.querySelector('.pfh-pro-preview[open]')) return true;

    const dialog = document.createElement('dialog');
    dialog.className = 'pfh-pro-preview';
    dialog.setAttribute('aria-labelledby', 'pfh-pro-preview-title');
    dialog.innerHTML = [
      '<header class="pfh-pro-preview-header">',
      '<form method="dialog"><button type="submit" class="pfh-pro-preview-close" aria-label="关闭升级页" autofocus>',
      '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></form>',
      '<h2 id="pfh-pro-preview-title" tabindex="-1">升级到 Pro</h2>',
      '</header>',
      '<div data-pro-plans><div class="pfh-pro-plan-grid">',
      proPlanCardHtml('Free', '0', '体验两项制图工具') +
      proPlanCardHtml('Pro', '9.9', '自动出图，完整导出'),
      '</div><footer class="pfh-pro-preview-footer"><button type="button" data-pro-details>查看完整权益</button></footer></div>',
      '<div data-pro-comparison hidden>',
      '<div class="pfh-pro-preview-comparison">',
      '<table aria-label="Free 与 Pro 功能对比">',
      '<thead><tr><th scope="col">功能</th><th scope="col"><span class="pfh-pro-plan-name">Free</span><small>免费</small></th>',
      '<th scope="col"><span class="pfh-pro-plan-name">Pro</span><small class="pfh-pro-preview-price"><span class="pfh-pro-plan-amount">¥9.9</span>／月</small></th></tr></thead>',
      '<tbody class="pfh-pro-preview-main">' + proFeatureRowsHtml(PRO_PRIMARY_FEATURES) + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">附加功能</th></tr>',
      proFeatureRowsHtml(PRO_ADDITIONAL_FEATURES) + '</tbody>',
      '</table></div>',
      '<p class="pfh-pro-preview-access-note">已获内测授权的账号可继续手动生成参数图。使用 SKU 效果图自动生成需要 Pro。</p>',
      '<footer class="pfh-pro-preview-footer"><button type="button" data-pro-back>返回方案</button></footer></div>',
    ].join('');
    const title = dialog.querySelector('#pfh-pro-preview-title');
    const plans = dialog.querySelector('[data-pro-plans]');
    const comparison = dialog.querySelector('[data-pro-comparison]');
    const detailsButton = plans.querySelector('[data-pro-details]');
    const backButton = comparison.querySelector('[data-pro-back]');
    const showComparison = (visible) => {
      plans.hidden = visible;
      comparison.hidden = !visible;
      title.textContent = visible ? 'Free 与 Pro 权益对比' : '升级到 Pro';
      if (visible) {
        dialog.scrollTop = 0;
        title.focus({ preventScroll: true });
      } else {
        detailsButton.focus();
      }
    };
    detailsButton.addEventListener('click', () => showComparison(true));
    backButton.addEventListener('click', () => showComparison(false));
    dialog.addEventListener('cancel', (event) => {
      if (comparison.hidden) return;
      event.preventDefault();
      showComparison(false);
    });
    dialog.addEventListener('click', (event) => {
      event.stopPropagation();
      event.target.closest('[data-pro-hint]')?.focus({ preventScroll: true });
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      const focusTarget = trigger?.isConnected ? trigger : panel.querySelector('.pfh-plan-badge');
      focusTarget?.focus({ preventScroll: true });
    }, { once: true });
    panel.appendChild(dialog);
    dialog.showModal();
    return true;
  }
