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

  const PRO_PLAN_MARK_ROOT = CLOUD_BACKUP_API_BASE + '/assets/v15/';

  function proPlanMarkHtml(planId) {
    if (planId === 'free') {
      return '<img class="pfh-pro-plan-mark pfh-pro-plan-mark--free" src="' + PRO_PLAN_MARK_ROOT +
        'plan-mark-free-v1.svg" alt="" aria-hidden="true" decoding="async">';
    }
    const dotUrl = PRO_PLAN_MARK_ROOT + 'plan-mark-pro-dot-v1.svg';
    return '<span class="pfh-pro-plan-mark pfh-pro-plan-mark--pro" aria-hidden="true">' +
      ['top', 'left', 'right', 'bottom'].map((position) =>
        '<img data-position="' + position + '" src="' + dotUrl + '" alt="" decoding="async">'
      ).join('') + '</span>';
  }

  function syncProPlanBadge(panel) {
    const badge = panel.querySelector('.pfh-plan-badge');
    const previewPro = state.developerInsightsUnlocked && state.proBadgePreview;
    const status = state.userPlanStatus;
    const tier = previewPro ? 'pro' : String(status && status.tier || 'free');
    const label = tier === 'cbt' ? 'CBT' : tier === 'pro' ? 'Pro' : 'Free';
    const planName = tier === 'pro' ? 'Pro' : tier === 'cbt' ? 'CBT 内测' : 'Free';
    const expiry = status && status.expiresAt ? formatProPlanExpiryDate(status.expiresAt) : '';
    badge.dataset.pfhPlan = tier;
    badge.setAttribute('aria-label', planName + (tier === 'pro' && expiry ? '，有效至 ' + expiry : '') + '，查看套餐对比');
    badge.title = tier === 'pro' && expiry ? 'Pro 有效至 ' + expiry : planName + ' 方案 · 查看权益与期限';
    badge.querySelector('b').textContent = label;
  }

  function formatProPlanExpiryDate(value) {
    const date = new Date(value || '');
    if (!Number.isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  function proPlanRestoreDescription(status) {
    if (status && status.fallbackTier === 'cbt') {
      const count = Number(status.cbtFeatureCount);
      return '内测方案当前开放的' + (Number.isFinite(count) ? count + ' 项' : '') + '功能';
    }
    return 'Free 基础功能';
  }

  function proPlanStatusHtml() {
    const status = state.userPlanStatus;
    if (!status) return '<div class="pfh-pro-plan-status is-loading" data-pro-plan-status><span>正在读取当前方案与权限期限…</span></div>';
    const tier = String(status.tier || 'free');
    const tierLabel = tier === 'cbt' ? 'CBT 内测' : tier === 'pro' ? 'Pro' : 'Free';
    const expiry = formatProPlanExpiryDate(status.expiresAt);
    let copy = 'Free 基础功能可继续使用；升级不会自动续费。';
    let tone = 'is-free';
    if (status.expired) {
      copy = 'Pro 已于 ' + (expiry || '到期') + ' 到期，现在继续使用' + proPlanRestoreDescription(status) + '。续费由你决定，不会自动扣款。';
      tone = 'is-expired';
    } else if (tier === 'cbt') {
      const count = Number(status.cbtFeatureCount);
      copy = '当前内测方案为你开放' + (Number.isFinite(count) ? ' ' + count + ' 项' : '的') + '功能，具体内容按账号设置。';
      tone = 'is-cbt';
    } else if (tier === 'pro') {
      copy = expiry
        ? 'Pro 有效至 ' + expiry + (Number.isFinite(Number(status.daysRemaining)) ? ' · 剩余 ' + status.daysRemaining + ' 天' : '') + '。到期后继续使用' + proPlanRestoreDescription(status) + '；不会自动续费。'
        : 'Pro 历史授权，当前未设置到期时间。';
      tone = Number(status.daysRemaining) > 0 && Number(status.daysRemaining) <= 7 ? 'is-expiring' : 'is-pro';
    }
    return '<div class="pfh-pro-plan-status ' + tone + '" data-pro-plan-status><span class="pfh-pro-plan-status-tier">' + escapeHtml(tierLabel) + '</span><span>' + escapeHtml(copy) + '</span></div>';
  }

  function updateProPlanStatusCard(panel) {
    if (!panel) return;
    const status = panel.querySelector('.pfh-pro-preview [data-pro-plan-status]');
    if (status) status.outerHTML = proPlanStatusHtml();
    syncProPlanCards(panel);
  }

  function proPlanCtaLabel(planId) {
    const status = state.userPlanStatus;
    const loading = !status || state.userPlanStatusLoading || status.name !== state.userPlanStatusName;
    if (loading) return '正在读取方案…';
    const tier = String(status.tier || 'free');
    if (tier === planId) return '当前方案';
    if (planId === 'free' && tier === 'pro') return 'Pro 已包含 Free 基础功能';
    if (planId === 'free' && tier === 'cbt') return 'Free 基础功能';
    return planId === 'pro' ? '开通 Pro · 暂未开放' : 'Free 基础功能';
  }

  function syncProPlanCards(panel) {
    const status = state.userPlanStatus;
    const loading = !status || state.userPlanStatusLoading || status.name !== state.userPlanStatusName;
    if (!panel) return;
    panel.querySelectorAll('.pfh-pro-preview .pfh-pro-plan').forEach((card) => {
      const planId = String(card.dataset.plan || 'free');
      const current = !loading && String(status.tier || 'free') === planId;
      card.dataset.currentPlan = current ? 'true' : 'false';
      const button = card.querySelector('.pfh-pro-plan-cta');
      if (!button) return;
      button.textContent = proPlanCtaLabel(planId);
      button.disabled = true;
    });
  }

  function proFeatureRowsHtml(features) {
    return features.map(([title, detail, free, pro]) =>
      '<tr><th scope="row">' + title + (detail ? '<small>' + detail + '</small>' : '') + '</th><td>' + free + '</td><td>' + pro + '</td></tr>'
    ).join('');
  }

  function proPlanCardHtml(plan, price, summary) {
    const planId = plan.toLowerCase();
    const paid = planId === 'pro';
    const items = paid ? PRO_PRIMARY_FEATURES.map((feature, index) => {
      const hintId = 'pfh-pro-' + planId + '-hint-' + index;
      const { label, description, details } = feature[planId];
      return '<li>' + iconHtml('check') + '<div><div class="pfh-pro-feature-title"><span>' + label + '</span><span class="pfh-pro-tip">' +
        '<button type="button" data-pro-hint aria-label="' + label + '说明" aria-describedby="' + hintId + '">' +
        '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M6.5 6.2a1.55 1.55 0 1 1 2.34 1.32c-.54.32-.84.61-.84 1.18m0 2.15h.01"/></svg></button>' +
        '<span id="' + hintId + '" role="tooltip">' + details + '</span></span></div>' +
        '<p class="pfh-pro-feature-description">' + description + '</p></div></li>';
    }) : PRO_FREE_FEATURES.map(([label, description]) =>
      '<li>' + iconHtml('check') + '<div><div class="pfh-pro-feature-title"><span>' + label + '</span></div>' +
      '<p class="pfh-pro-feature-description">' + description + '</p></div></li>'
    );
    const benefitsHtml = paid
      ? '<p class="pfh-pro-basics-heading">基础功能</p><ul class="pfh-pro-basics"><li>' + iconHtml('check') + '<span>包含 Free 的全部基础功能</span></li></ul>'
      : '<p class="pfh-pro-trial-note"><span>附带试用</span><span>手动参数图与尺寸图各可试用一次</span></p>';
    return '<section class="pfh-pro-plan" data-plan="' + planId + '" aria-label="' + plan + ' 方案">' +
      proPlanMarkHtml(planId) +
      '<h3>' + plan + '</h3><p class="pfh-pro-plan-summary">' + summary + '</p>' +
      '<p class="pfh-pro-preview-price"><span class="pfh-pro-plan-currency">¥</span>' +
      '<span class="pfh-pro-plan-amount">' + price + '</span><span>／月</span></p>' +
      '<button type="button" class="pfh-pro-plan-cta" disabled>' + escapeHtml(proPlanCtaLabel(planId)) + '</button>' +
      '<ul>' + items.join('') + '</ul>' + benefitsHtml + '</section>';
  }

  function syncSizeImageTrialPreview(dialog) {
    const section = dialog && dialog.querySelector('[data-size-image-trial]');
    if (!section) return;
    const status = section.querySelector('[data-size-image-trial-status]');
    const start = section.querySelector('[data-action="size-image-trial-start"]');
    const refresh = section.querySelector('[data-action="size-image-trial-refresh"]');
    const upgrade = section.querySelector('[data-action="size-image-trial-upgrade"]');
    if (!status || !start || !refresh || !upgrade) return;

    section.dataset.trialState = state.sizeImageTrialLoading ? 'loading'
      : state.sizeImageTrialError ? 'error'
        : !state.sizeImageTrialEligible ? 'unavailable'
          : Number(state.sizeImageTrialRemaining) > 0 ? 'available' : 'exhausted';
    start.disabled = state.sizeImageTrialLoading || Boolean(state.sizeImageTrialError) || !state.sizeImageTrialEligible || !(Number(state.sizeImageTrialRemaining) > 0);
    refresh.hidden = !state.sizeImageTrialError;
    upgrade.disabled = state.sizeImageTrialLoading;
    upgrade.textContent = state.sizeImageTrialEligible && Number(state.sizeImageTrialRemaining) > 0 ? '了解 Pro 方案' : '去升级 Pro';

    if (state.sizeImageTrialLoading) status.textContent = '正在读取剩余体验次数…';
    else if (state.sizeImageTrialError) status.textContent = state.sizeImageTrialError;
    else if (!state.sizeImageTrialEligible) status.textContent = '尺寸图试用面向 Free 用户开放；当前方案可查看 Pro 权益。';
    else if (Number(state.sizeImageTrialRemaining) > 0) status.textContent = '还可体验 ' + Number(state.sizeImageTrialRemaining) + ' 次，共 ' + Number(state.sizeImageTrialLimit || 3) + ' 次。';
    else status.textContent = '3 次免费体验已用完，升级 Pro 可继续使用尺寸图工具。';
  }

  async function refreshSizeImageTrialPreview(dialog) {
    state.sizeImageTrialLoading = true;
    state.sizeImageTrialError = '';
    syncSizeImageTrialPreview(dialog);
    try {
      const response = await fetchSizeImageTrialStatus();
      state.sizeImageTrialEligible = response.eligible;
      state.sizeImageTrialRemaining = Number(response.remaining);
      state.sizeImageTrialLimit = Number(response.limit) || 3;
      if (response.hasAccess) {
        state.sizeImageAccessEnabled = true;
        if (dialog.open) dialog.close();
        openSizeImageFromHome(state.sizeImageTrialAction);
      }
    } catch (error) {
      state.sizeImageTrialError = '暂时无法读取试用次数，请重试。';
      console.warn('VelvetFloat size image trial status failed:', error);
    } finally {
      state.sizeImageTrialLoading = false;
      syncSizeImageTrialPreview(dialog);
    }
  }

  function ensureProUpgradeDialog(panel) {
    const cachedDialog = panel.querySelector('.pfh-pro-preview');
    if (cachedDialog) return cachedDialog;

    const dialog = document.createElement('dialog');
    dialog.className = 'pfh-pro-preview';
    dialog.setAttribute('aria-labelledby', 'pfh-pro-preview-title');
    dialog.innerHTML = [
      '<header class="pfh-pro-preview-header">',
      '<form method="dialog"><button type="submit" class="pfh-modal-close pfh-pro-preview-close" aria-label="关闭弹窗" autofocus>',
      modalCloseIconHtml() + '</button></form>',
      '<h2 id="pfh-pro-preview-title" tabindex="-1">升级到 Pro</h2>',
      '</header>',
      proPlanStatusHtml(),
      '<div data-pro-plans><div class="pfh-pro-plan-grid">',
      proPlanCardHtml('Free', '0', '表格、玩具标签等基础功能免费使用') +
      proPlanCardHtml('Pro', '9.9', '自动出图，完整导出'),
      '</div><footer class="pfh-pro-preview-footer"><button type="button" data-pro-details>查看完整权益</button></footer></div>',
      '<div data-pro-comparison hidden>',
      '<div class="pfh-pro-preview-comparison">',
      '<table aria-label="Free 与 Pro 功能对比">',
      '<thead><tr><th scope="col">功能</th><th scope="col"><span class="pfh-pro-plan-name">Free</span><small>免费</small></th>',
      '<th scope="col"><span class="pfh-pro-plan-name">Pro</span><small class="pfh-pro-preview-price"><span class="pfh-pro-plan-amount">¥9.9</span>／月</small></th></tr></thead>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">基础功能</th></tr>',
      proFeatureRowsHtml(PRO_FREE_FEATURES.map(([title, detail]) => [title, detail, '免费使用', '包含'])) + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">主要功能与试用</th></tr>',
      proFeatureRowsHtml(PRO_PRIMARY_FEATURES.map(({ title, detail, free, pro }) => [title, detail, free.details, pro.details])) + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">附加功能</th></tr>',
      proFeatureRowsHtml(PRO_ADDITIONAL_FEATURES) + '</tbody>',
      '</table></div>',
      '<p class="pfh-pro-preview-access-note">已获内测授权的账号可继续手动生成参数图。使用 SKU 效果图自动生成需要 Pro。</p>',
      '<footer class="pfh-pro-preview-footer"><button type="button" data-pro-back>返回方案</button></footer></div>',
      '<section class="pfh-size-image-trial" data-size-image-trial hidden>',
      '<p class="pfh-size-image-trial-intro">将纸盒、标签和印刷图稿转换为带尺寸标注的 JPG；SKU 模式自动读取尺寸，也可使用自由尺寸。</p>',
      '<div class="pfh-size-image-trial-columns">',
      '<section><h3>目前支持生成</h3><ul>',
      '<li>纸盒刀模尺寸图</li><li>标签尺寸图，含软管标签</li><li>印刷尺寸图，含印刷袋版面</li>',
      '<li>多页、多尺寸的分别匹配与导出</li><li>正反标签合成并排尺寸图</li>',
      '</ul></section>',
      '<section><h3>简易教程</h3><ol>',
      '<li>选择 SKU 自动读取尺寸，或打开自由尺寸填写纸盒与平面图尺寸。</li>',
      '<li>上传、拖入或粘贴图稿；纸盒使用透明 PNG，标签和印刷支持 PNG、JPG。</li>',
      '<li>确认图稿对应的类型与尺寸，查看标注效果后另存 JPG。</li>',
      '</ol></section></div>',
      '<p class="pfh-size-image-trial-status" data-size-image-trial-status role="status" aria-live="polite">正在读取剩余体验次数…</p>',
      '<div class="pfh-size-image-trial-actions">',
      '<button type="button" class="pfh-pro-plan-cta" data-action="size-image-trial-start" disabled>开始体验</button>',
      '<button type="button" data-action="size-image-trial-refresh" hidden>重试读取</button>',
      '<button type="button" data-action="size-image-trial-upgrade">去升级 Pro</button>',
      '</div>',
      '<p class="pfh-size-image-trial-footnote">首次成功生成后才计 1 次；生成失败或没有生成不会扣次数。本轮可继续处理当前尺寸图任务。</p>',
      '</section>',
    ].join('');
    const title = dialog.querySelector('#pfh-pro-preview-title');
    const plans = dialog.querySelector('[data-pro-plans]');
    const comparison = dialog.querySelector('[data-pro-comparison]');
    const trial = dialog.querySelector('[data-size-image-trial]');
    const detailsButton = plans.querySelector('[data-pro-details]');
    const backButton = comparison.querySelector('[data-pro-back]');
    const trialStartButton = trial.querySelector('[data-action="size-image-trial-start"]');
    const trialRefreshButton = trial.querySelector('[data-action="size-image-trial-refresh"]');
    const trialUpgradeButton = trial.querySelector('[data-action="size-image-trial-upgrade"]');
    dialog._pfhSetView = (view) => {
      const nextView = ['comparison', 'size-image-trial'].includes(view) ? view : 'plans';
      plans.hidden = nextView !== 'plans';
      comparison.hidden = nextView !== 'comparison';
      trial.hidden = nextView !== 'size-image-trial';
      title.textContent = nextView === 'comparison' ? 'Free 与 Pro 权益对比'
        : nextView === 'size-image-trial' ? '尺寸图工具 · 免费体验' : '升级到 Pro';
      if (nextView !== 'plans') {
        dialog.scrollTop = 0;
        title.focus({ preventScroll: true });
      } else if (dialog.open) {
        detailsButton.focus({ preventScroll: true });
      }
      dialog._pfhView = nextView;
      if (nextView === 'size-image-trial') syncSizeImageTrialPreview(dialog);
    };
    detailsButton.addEventListener('click', () => dialog._pfhSetView('comparison'));
    backButton.addEventListener('click', () => dialog._pfhSetView('plans'));
    trialStartButton.addEventListener('click', () => startSizeImageTrial());
    trialRefreshButton.addEventListener('click', () => refreshSizeImageTrialPreview(dialog));
    trialUpgradeButton.addEventListener('click', () => openProUpgradePreview(trialUpgradeButton));
    dialog.addEventListener('cancel', (event) => {
      if (dialog._pfhView !== 'comparison') return;
      event.preventDefault();
      dialog._pfhSetView('plans');
    });
    dialog.addEventListener('click', (event) => {
      event.stopPropagation();
      event.target.closest('[data-pro-hint]')?.focus({ preventScroll: true });
    });
    dialog.addEventListener('close', () => {
      const focusTarget = dialog._pfhFocusTarget?.isConnected ? dialog._pfhFocusTarget : panel.querySelector('.pfh-plan-badge');
      focusTarget?.focus({ preventScroll: true });
    });
    panel.appendChild(dialog);
    return dialog;
  }

  function openProUpgradePreview(trigger) {
    const panel = document.getElementById(PANEL_ID);
    if (!panel || !panel.isConnected) return false;
    const dialog = ensureProUpgradeDialog(panel);
    if (!dialog.contains(trigger)) dialog._pfhFocusTarget = trigger;
    syncProPlanCards(panel);
    dialog._pfhSetView('plans');
    if (!dialog.open) dialog.showModal();
    return true;
  }

  function openSizeImageTrialPreview(trigger, action) {
    const panel = document.getElementById(PANEL_ID);
    if (!panel || !panel.isConnected) return false;
    const dialog = ensureProUpgradeDialog(panel);
    dialog._pfhFocusTarget = trigger;
    state.sizeImageTrialAction = action === 'home-free-size-image' ? action : 'home-size-image';
    if (!dialog.open) dialog.showModal();
    dialog._pfhSetView('size-image-trial');
    if (!state.sizeImageTrialLoading) refreshSizeImageTrialPreview(dialog);
    return true;
  }
