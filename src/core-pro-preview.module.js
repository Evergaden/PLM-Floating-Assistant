  const PRO_PRIMARY_FEATURES = [
    {
      title: '参数图',
      detail: '产品尺寸图与英文参数图',
      free: {
        label: '手动参数图试用',
        description: '导入自己的图片，手动填写尺寸，查看产品尺寸图和英文参数图。',
        details: '手动试导出一套，自动生成可看样例。',
      },
      pro: {
        label: '效果图自动生成参数图',
        description: '读取 SKU 效果图，自动去背，一次生成产品尺寸图和英文参数图。',
        details: '支持手动导入图片，也支持从 SKU 效果图自动生成。',
      },
    },
    {
      title: '尺寸图工具',
      detail: 'SKU 尺寸图与自由尺寸',
      free: {
        label: '尺寸图导出试用',
        description: '输入纸盒或标签尺寸，查看标注位置和成图效果。',
        details: '可看样例，试导出一张尺寸图。',
      },
      pro: {
        label: '自研尺寸图工具',
        description: '使用 SKU 尺寸或自行填写纸盒、标签尺寸，调整标注后导出成图。',
        details: '支持按 SKU 制作，也支持无 SKU 的自由尺寸。',
      },
    },
  ];
  const PRO_ADDITIONAL_FEATURES = [
    ['文案 DOCX', '可编辑的双语文案', '样例预览，试生成一份', '按商品资料生成并下载 DOCX'],
    ['魔法上传', '', '预览匹配清单，试处理 1 个 SKU', '自动匹配，批量上传并提审'],
    ['风险筛查、成分表', '', '查看样例与模板，各试用一次', '生成风险筛查对照稿和成分表 PDF'],
    ['噜噜乐园主题', '', '预览主题', '应用并保存主题'],
  ];
  const PRO_FREE_FEATURES = [
    ['批量生成 Excel', '输入多个 SKU，分别下载或合并成表。'],
    ['玩具标签制作', '用 SKU 效果图和条码生成可打印的玩具标签。'],
    ['厘米换算英寸', '支持一次输入多组尺寸，逐行复制结果。'],
  ];

  const PRO_PLAN_MARKS = {
    free: [
      '<defs><linearGradient id="pfh-plan-starlight" x1="0" y1="0" x2=".72" y2="1"><stop offset="0" stop-color="#aeb6fb"/><stop offset=".52" stop-color="#cbd0fc"/><stop offset="1" stop-color="#dfdbff"/></linearGradient></defs>',
      '<path d="M31 5.6Q32 3.4 33 5.6C38.4 17.8 46.5 25.2 58.4 31Q60.6 32 58.4 33C46.5 38.8 38.4 46.2 33 58.4Q32 60.6 31 58.4C25.6 46.2 17.5 38.8 5.6 33Q3.4 32 5.6 31C17.5 25.2 25.6 17.8 31 5.6Z" fill="url(#pfh-plan-starlight)" stroke="#a7afea" stroke-opacity=".52" stroke-width=".8"/>',
      '<path d="M32 9C32.8 20 37 27.4 46 32C37.2 34.6 34.5 40.8 32 49C29.2 40.6 25.2 35 18 32C26.1 26.7 30.4 19.4 32 9Z" fill="#fff" fill-opacity=".23"/>',
    ].join(''),
    pro: [
      '<defs><radialGradient id="pfh-plan-gold-dot" cx=".38" cy=".34" r=".72"><stop offset="0" stop-color="#fff4d3"/><stop offset=".58" stop-color="#f8dea6"/><stop offset="1" stop-color="#eac27b"/></radialGradient></defs>',
      '<g fill="url(#pfh-plan-gold-dot)" stroke="#dfb66e" stroke-opacity=".4" stroke-width=".7">',
      '<circle cx="30" cy="13" r="11"/><circle cx="51" cy="30" r="11"/>',
      '<circle cx="34" cy="51" r="11"/><circle cx="13" cy="34" r="11"/>',
      '</g>',
    ].join(''),
  };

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
    const items = PRO_PRIMARY_FEATURES.map((feature, index) => {
      const hintId = 'pfh-pro-' + planId + '-hint-' + index;
      const { label, description, details } = feature[planId];
      return '<li>' + iconHtml('check') + '<div><div class="pfh-pro-feature-title"><span>' + label + '</span><span class="pfh-pro-tip">' +
        '<button type="button" data-pro-hint aria-label="' + label + '说明" aria-describedby="' + hintId + '">' +
        '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M6.5 6.2a1.55 1.55 0 1 1 2.34 1.32c-.54.32-.84.61-.84 1.18m0 2.15h.01"/></svg></button>' +
        '<span id="' + hintId + '" role="tooltip">' + details + '</span></span></div>' +
        '<p class="pfh-pro-feature-description">' + description + '</p></div></li>';
    });
    const basicItems = paid ? ['包含 Free 的全部基础功能'] : PRO_FREE_FEATURES.map(([label]) => label);
    return '<section class="pfh-pro-plan" data-plan="' + planId + '" aria-label="' + plan + ' 方案">' +
      '<svg class="pfh-pro-plan-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + PRO_PLAN_MARKS[planId] + '</svg>' +
      '<h3>' + plan + '</h3><p class="pfh-pro-plan-summary">' + summary + '</p>' +
      '<p class="pfh-pro-preview-price"><span class="pfh-pro-plan-currency">¥</span>' +
      '<span class="pfh-pro-plan-amount">' + price + '</span><span>／月</span></p>' +
      '<button type="button" class="pfh-pro-plan-cta" disabled>' + (paid ? '开通 Pro · 暂未开放' : '当前方案') + '</button>' +
      '<ul>' + items.join('') + '</ul><p class="pfh-pro-basics-heading">基础功能</p>' +
      '<ul class="pfh-pro-basics">' + basicItems.map((label) => '<li>' + iconHtml('check') + '<span>' + label + '</span></li>').join('') + '</ul></section>';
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
      '<tbody class="pfh-pro-preview-main">' + proFeatureRowsHtml(PRO_PRIMARY_FEATURES.map(({ title, detail, free, pro }) => [title, detail, free.details, pro.details])) + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">基础功能</th></tr>',
      proFeatureRowsHtml(PRO_FREE_FEATURES.map(([title, detail]) => [title, detail, '免费使用', '包含'])) + '</tbody>',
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
