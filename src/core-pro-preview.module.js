  const PRO_PRIMARY_FEATURES = [
    ['尺寸图工具', 'SKU 尺寸图与自由尺寸', '样例预览，试导出一次', '纸盒和标签快速标注，自定义尺寸，正式导出'],
    ['文案 DOCX', '可编辑的双语文案', '样例预览，试生成一份', '按商品资料生成并下载 DOCX'],
    ['参数图', '产品尺寸图与英文参数图', '手动试导出一套，自动生成可看样例', '手动生成，或读取 SKU 效果图自动去背并生成双图'],
  ];
  const PRO_ADDITIONAL_FEATURES = [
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

  function openProUpgradePreview(trigger) {
    const panel = document.getElementById(PANEL_ID);
    if (!panel || !panel.isConnected) return false;
    if (panel.querySelector('.pfh-pro-preview[open]')) return true;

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
      '<tbody class="pfh-pro-preview-main">' + proFeatureRowsHtml(PRO_PRIMARY_FEATURES) + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">附加功能</th></tr>',
      proFeatureRowsHtml(PRO_ADDITIONAL_FEATURES) + '</tbody>',
      '</table></div>',
      '<p class="pfh-pro-preview-access-note">已获内测授权的账号可继续手动生成参数图。使用 SKU 效果图自动生成需要 Pro。</p>',
      '<footer class="pfh-pro-preview-footer">',
      '<p id="pfh-pro-preview-note">方案预览 · 暂未开放购买</p>',
      '<button type="button" class="pfh-pro-preview-cta" disabled aria-describedby="pfh-pro-preview-note">开通 Pro</button>',
      '</footer>',
    ].join('');
    dialog.addEventListener('close', () => {
      dialog.remove();
      const focusTarget = trigger?.isConnected ? trigger : panel.querySelector('.pfh-plan-badge');
      focusTarget?.focus({ preventScroll: true });
    }, { once: true });
    panel.appendChild(dialog);
    dialog.showModal();
    return true;
  }
