  const PRO_PRIMARY_FEATURES = [
    {
      title: '参数图',
      detail: '产品尺寸图与英文参数图',
      free: {
        label: '手动参数图试用',
        description: '导入自己的图片，手动填写尺寸，体验 3 个 SKU；每个 SKU 最多成功保存 3 次。',
        details: '手动制作可试用 3 个 SKU，每个 SKU 最多成功保存 3 次。',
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
        description: '体验 3 个不同 SKU；同一 SKU 可重复生成和导出。',
        details: '可试用 3 个 SKU。首次成功生成计入额度，同一 SKU 可重复导出。',
      },
      pro: {
        label: '自研尺寸图工具',
        description: '使用 SKU 尺寸或自行填写纸盒、标签尺寸，调整标注后导出成图。',
        details: '支持按 SKU 制作，也支持无 SKU 的自由尺寸。',
      },
    },
  ];
  const PRO_ADDITIONAL_FEATURES = [
    ['AI 生成文案', '可编辑的双语文案', '样例预览，试生成一份', '按商品资料生成并下载 DOCX'],
    ['魔法上传', '', '预览匹配清单，试处理 1 个 SKU', '自动匹配，批量上传并提审'],
    ['风险筛查、成分表', '', '查看样例与模板，各试用一次', '生成风险筛查对照稿和成分表 PDF'],
  ];
  const PRO_FREE_FEATURES = [
    ['批量生成 Excel', '输入多个 SKU，分别下载或合并成表。'],
    ['批量上传图包', '批量添加 ZIP 图包，提交提审后可在队列中跟踪处理状态。'],
    ['玩具标签制作', '用 SKU 效果图和条码生成可打印的玩具标签。'],
    ['厘米换算英寸', '支持一次输入多组尺寸，逐行复制结果。'],
  ];
  const PRO_CARD_PRO_FEATURES = PRO_PRIMARY_FEATURES.map((feature) => ({
    label: feature.pro.label,
    description: feature.pro.description,
  })).concat([
    { label: PRO_ADDITIONAL_FEATURES[1][0], description: '自动识别图包中的 SKU，批量上传文件并提审。' },
    { label: PRO_ADDITIONAL_FEATURES[0][0], description: '按商品资料生成可编辑的双语文案，并下载 DOCX。' },
  ]);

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
    return planId === 'pro' ? '开通 Pro · 暂未开放' : '基础方案';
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

  function proFeatureRowHeadingHtml(title, detail) {
    return '<th scope="row">' + title + (detail ? '<small>' + detail + '</small>' : '') + '</th>';
  }

  function proFeatureRowsHtml(features) {
    return features.map(([title, detail, free, pro]) =>
      '<tr>' + proFeatureRowHeadingHtml(title, detail) + '<td>' + free + '</td><td>' + pro + '</td></tr>'
    ).join('');
  }

  function proPlanTipHtml(id, label, description) {
    const accessibleLabel = String(label || '方案说明').trim() + '说明';
    return '<span class="pfh-pro-tip"><button type="button" data-pro-hint aria-label="' + escapeHtml(accessibleLabel) + '" aria-describedby="' + escapeHtml(id) + '">' +
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M6.5 6.2a1.55 1.55 0 1 1 2.34 1.32c-.54.32-.84.61-.84 1.18m0 2.15h.01"/></svg></button>' +
      '<span id="' + escapeHtml(id) + '" role="tooltip">' + escapeHtml(description) + '</span></span>';
  }

  function proPlanFeatureHtml(label, description, hintId) {
    return '<li>' + iconHtml('check') + '<div><div class="pfh-pro-feature-title"><span>' + escapeHtml(label) + '</span>' +
      proPlanTipHtml(hintId, label, description) + '</div></div></li>';
  }

  function proPlanCardHtml(plan, price, summary) {
    const planId = plan.toLowerCase();
    const paid = planId === 'pro';
    const features = paid
      ? PRO_CARD_PRO_FEATURES
      : PRO_FREE_FEATURES.map(([label, description]) => ({ label, description }));
    const items = features.map((feature, index) => proPlanFeatureHtml(
      feature.label,
      feature.description,
      'pfh-pro-' + planId + '-feature-' + index + '-hint'
    ));
    const summaryHint = proPlanTipHtml('pfh-pro-' + planId + '-summary-hint', plan + '方案', summary);
    const benefitsHtml = paid
      ? '<p class="pfh-pro-basics-heading">共用基础功能</p><ul class="pfh-pro-basics"><li>' + iconHtml('check') + '<span class="pfh-pro-basics-text">表格、玩具标签和单位换算' + proPlanTipHtml('pfh-pro-pro-basics-hint', '共用基础功能', 'Free 和 Pro 均可直接使用。') + '</span></li></ul>'
      : '<p class="pfh-pro-trial-note"><span>附带体验</span>' + proPlanTipHtml('pfh-pro-free-trial-hint', '附带体验', '参数图与尺寸图各 3 个 SKU。') + '</p>';
    return '<section class="pfh-pro-plan" data-plan="' + planId + '" aria-label="' + plan + ' 方案">' +
      proPlanMarkHtml(planId) +
      '<div class="pfh-pro-plan-heading"><h3>' + escapeHtml(plan) + '</h3>' + summaryHint + '</div>' +
      '<p class="pfh-pro-preview-price"><span class="pfh-pro-plan-currency">¥</span>' +
      '<span class="pfh-pro-plan-amount">' + price + '</span><span>／月</span></p>' +
      '<button type="button" class="pfh-pro-plan-cta" disabled>' + escapeHtml(proPlanCtaLabel(planId)) + '</button>' +
      '<ul>' + items.join('') + '</ul>' + benefitsHtml + '</section>';
  }

  function proUpgradeCelebrationKey(name) {
    return 'plm-floating-helper:pro-upgrade-celebration:v1:' + String(name || '').trim().toLowerCase();
  }

  function hasSeenProUpgradeCelebration(name) {
    try {
      const key = proUpgradeCelebrationKey(name);
      return (typeof GM_getValue === 'function' ? GM_getValue(key, false) : localStorage.getItem(key)) === true
        || (typeof GM_getValue !== 'function' && localStorage.getItem(key) === '1');
    } catch (_) { return false; }
  }

  function markProUpgradeCelebrationSeen(name) {
    try {
      const key = proUpgradeCelebrationKey(name);
      if (typeof GM_setValue === 'function') GM_setValue(key, true);
      else localStorage.setItem(key, '1');
    } catch (_) {}
  }

  function playProUpgradeConfetti(dialog) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const bounds = dialog && dialog.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height || !dialog.open) return null;
    const width = bounds.width;
    const height = bounds.height;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = document.createElement('canvas');
    canvas.className = 'pfh-pro-upgrade-confetti';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    canvas.style.left = '0px';
    canvas.style.top = '0px';
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.scale(pixelRatio, pixelRatio);
    dialog.appendChild(canvas);

    const colors = ['#6d35e8', '#9b6bfa', '#c7a7ff', '#f6be48', '#f77f9d', '#43bfd2'];
    const scale = Math.min(width / 620, 1.2);
    const particles = Array.from({ length: 96 }, (_, index) => {
      const side = index < 48 ? 0 : 1;
      const direction = side === 0 ? 1 : -1;
      return {
        originX: side === 0 ? 12 : width - 12,
        originY: height - 18,
        delay: Math.random() * 280,
        velocityX: direction * (.1 + Math.random() * .25) * scale,
        velocityY: -(.48 + Math.random() * .42),
        gravity: .00042 + Math.random() * .0001,
        width: 3 + Math.random() * 4,
        height: 7 + Math.random() * 8,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - .5) * .018,
        color: colors[Math.floor(Math.random() * colors.length)],
      };
    });
    const startedAt = performance.now();
    let frameId = 0;
    const cleanup = () => {
      window.cancelAnimationFrame(frameId);
      canvas.remove();
      if (dialog._pfhConfettiCleanup === cleanup) dialog._pfhConfettiCleanup = null;
    };
    dialog._pfhConfettiCleanup = cleanup;
    const draw = (now) => {
      if (!dialog.isConnected || !dialog.open) { cleanup(); return; }
      const elapsed = now - startedAt;
      if (elapsed >= 2200) { cleanup(); return; }
      context.clearRect(0, 0, width, height);
      [12, width - 12].forEach((x, index) => {
        const age = elapsed - index * 90;
        if (age < 0 || age > 430) return;
        context.beginPath();
        context.globalAlpha = Math.max(0, 1 - age / 430);
        context.lineWidth = 2;
        context.strokeStyle = index ? '#f6be48' : '#9b6bfa';
        context.arc(x, height - 18, 6 + age * .045, 0, Math.PI * 2);
        context.stroke();
      });
      particles.forEach((particle) => {
        const age = elapsed - particle.delay;
        if (age < 0) return;
        const x = particle.originX + particle.velocityX * age;
        const y = particle.originY + particle.velocityY * age + particle.gravity * age * age / 2;
        context.save();
        context.globalAlpha = Math.max(0, Math.min(1, age / 100, (2000 - age) / 520));
        context.translate(x, y);
        context.rotate(particle.rotation + particle.spin * age);
        context.fillStyle = particle.color;
        context.fillRect(-particle.width / 2, -particle.height / 2, particle.width, particle.height);
        context.restore();
      });
      frameId = window.requestAnimationFrame(draw);
    };
    frameId = window.requestAnimationFrame(draw);
    return cleanup;
  }

  function maybePlayProUpgradeConfetti() {
    const panel = document.getElementById(PANEL_ID);
    const dialog = panel && panel.querySelector('.pfh-pro-preview');
    const name = String(findCurrentPlmUserName() || '').trim();
    const status = state.userPlanStatus;
    if (!dialog || !dialog.open || dialog._pfhConfettiPlayedFor === name || !name
      || state.userPlanStatusLoading || state.userPlanStatusName !== name
      || !status || status.name !== name || status.expired === true
      || String(status.assignedTier || status.tier || 'free') !== 'free'
      || String(status.tier || 'free') !== 'free'
      || hasSeenProUpgradeCelebration(name)) return;
    const cleanup = playProUpgradeConfetti(dialog);
    if (!cleanup) return;
    dialog._pfhConfettiPlayedFor = name;
    markProUpgradeCelebrationSeen(name);
  }

  function sizeImageGuideCountKey() {
    const name = String(findCurrentPlmUserName() || '').trim().toLowerCase();
    return 'plm-floating-helper:size-image-guide-count:v1:' + (name || 'anonymous');
  }

  function sizeImageGuideCount() {
    try {
      const key = sizeImageGuideCountKey();
      return Math.max(0, Number(typeof GM_getValue === 'function' ? GM_getValue(key, 0) : localStorage.getItem(key)) || 0);
    } catch (_) { return 0; }
  }

  function markSizeImageGuideShown() {
    try {
      const key = sizeImageGuideCountKey();
      const next = sizeImageGuideCount() + 1;
      if (typeof GM_setValue === 'function') GM_setValue(key, next);
      else localStorage.setItem(key, String(next));
    } catch (_) {}
  }

  function syncSizeImageTrialPreview(dialog) {
    const status = dialog.querySelector('[data-size-image-trial-status]');
    const start = dialog.querySelector('[data-action="size-image-trial-start"]');
    const retry = dialog.querySelector('[data-action="size-image-trial-refresh"]');
    const upgrade = dialog.querySelector('[data-action="size-image-trial-upgrade"]');
    const note = dialog.querySelector('[data-size-image-trial-note]');
    const loading = state.sizeImageTrialLoading;
    const error = !loading && state.sizeImageTrialError;
    const remaining = Number(state.sizeImageTrialRemaining) || 0;
    const hasAccess = Boolean(state.sizeImageTrialHasAccess);
    const available = hasAccess || (state.sizeImageTrialEligible && state.sizeImageTrialCanUseSku);
    const needsUpgrade = !loading && !error && !hasAccess && !available;
    start.hidden = !loading && (!available || Boolean(error));
    start.disabled = loading;
    start.textContent = loading ? '正在确认…' : hasAccess ? '进入尺寸图' : '开始体验';
    retry.hidden = !error;
    upgrade.hidden = !needsUpgrade;

    status.classList.toggle('is-loading', loading);
    status.classList.toggle('is-error', Boolean(error));
    status.classList.toggle('is-ready', !loading && !error && available);
    status.classList.toggle('is-pro', needsUpgrade);
    const message = status.querySelector('span');
    if (loading) message.textContent = '正在读取当前方案与 SKU 额度…';
    else if (error) message.textContent = error;
    else if (hasAccess) message.textContent = '当前账号已开通尺寸图权限，可直接进入使用。';
    else if (available && state.sizeImageTrialCanUseSku && state.sizeImageTrialSkuKnown) message.textContent = '当前 SKU 已在体验范围内，可重复生成和导出；还可体验 ' + remaining + ' 个新 SKU。';
    else if (available) message.textContent = '还可体验 ' + remaining + ' 个新 SKU；同一 SKU 后续可重复导出。';
    else if (state.sizeImageTrialEligible) message.textContent = '可体验的新 SKU 已用完，升级 Pro 后可继续使用。';
    else message.textContent = '当前方案未开放尺寸图体验，可查看 Pro 方案。';
    if (note) note.textContent = hasAccess
      ? '从 SKU 读取尺寸或手动输入尺寸，生成后可继续检查和导出。'
      : 'Free 体验按不同 SKU 计算：首次成功生成计入 1 个 SKU，同一 SKU 可重复生成和导出；生成失败不计入。';
  }

  async function refreshSizeImageTrialPreview(dialog) {
    state.sizeImageTrialLoading = true;
    state.sizeImageTrialError = '';
    syncSizeImageTrialPreview(dialog);
    try {
      const action = state.sizeImageTrialAction;
      const sku = getSizeImageTrialSkuForAction(action);
      const response = await fetchFeatureTrialStatus('size-image', sku);
      state.sizeImageTrialEligible = response.eligible;
      state.sizeImageTrialHasAccess = Boolean(response.hasAccess);
      state.sizeImageTrialCanUseSku = Boolean(response.canUseSku);
      state.sizeImageTrialSkuKnown = Boolean(response.skuKnown);
      state.sizeImageTrialRemaining = Number(response.remainingSkuCount);
      state.sizeImageTrialLimit = Number(response.limit) || 3;
      if (response.hasAccess && dialog.open) {
        if (sizeImageGuideCount() >= 3 && !dialog._pfhAuthorizedVisitMarked) {
          dialog.close();
          openSizeImageFromHome(action, false);
          return;
        }
        if (!dialog._pfhAuthorizedVisitMarked) {
          markSizeImageGuideShown();
          dialog._pfhAuthorizedVisitMarked = true;
        }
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
      proPlanCardHtml('Free', '0', '日常工具与制图体验') +
      proPlanCardHtml('Pro', '9.9', '自动出图，完整导出'),
      '</div><footer class="pfh-pro-preview-footer"><button type="button" data-pro-details>查看完整权益</button></footer></div>',
      '<div data-pro-comparison hidden>',
      '<div class="pfh-pro-preview-comparison">',
      '<table aria-label="Free 与 Pro 功能对比">',
      '<thead><tr><th scope="col">功能</th><th scope="col"><span class="pfh-pro-plan-name">Free</span><small>免费</small></th>',
      '<th scope="col"><span class="pfh-pro-plan-name">Pro</span><small class="pfh-pro-preview-price"><span class="pfh-pro-plan-amount">¥9.9</span>／月</small></th></tr></thead>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">基础功能</th></tr>',
      PRO_FREE_FEATURES.map(([title, detail], index) => '<tr>' + proFeatureRowHeadingHtml(title, detail) +
        (index === 0 ? '<td colspan="2" rowspan="' + PRO_FREE_FEATURES.length + '">Free 和 Pro 均可直接使用</td>' : '') + '</tr>').join('') + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">主要功能与试用</th></tr>',
      proFeatureRowsHtml(PRO_PRIMARY_FEATURES.map(({ title, detail, free, pro }) => [title, detail, free.details, pro.details])) + '</tbody>',
      '<tbody><tr class="pfh-pro-preview-extra"><th colspan="3" scope="rowgroup">附加功能</th></tr>',
      proFeatureRowsHtml(PRO_ADDITIONAL_FEATURES) + '</tbody>',
      '</table></div>',
      '<p class="pfh-pro-preview-access-note">内测提醒：开发功能仍在内测，功能极不稳定，请谨慎使用；遇到问题请通过“提交反馈”告诉我们。噜噜乐园主题为单独内测功能，不属于 Pro 权益。已获内测授权的账号可继续手动生成参数图；使用 SKU 效果图自动生成需要 Pro。</p>',
      '<footer class="pfh-pro-preview-footer"><button type="button" data-pro-back>返回方案</button></footer></div>',
    ].join('');
    const title = dialog.querySelector('#pfh-pro-preview-title');
    const plans = dialog.querySelector('[data-pro-plans]');
    const comparison = dialog.querySelector('[data-pro-comparison]');
    const detailsButton = plans.querySelector('[data-pro-details]');
    const backButton = comparison.querySelector('[data-pro-back]');
    dialog._pfhSetView = (view) => {
      const nextView = view === 'comparison' ? view : 'plans';
      plans.hidden = nextView !== 'plans';
      comparison.hidden = nextView !== 'comparison';
      title.textContent = nextView === 'comparison' ? 'Free 与 Pro 权益对比' : '升级到 Pro';
      if (nextView !== 'plans') {
        dialog.scrollTop = 0;
        title.focus({ preventScroll: true });
      } else if (dialog.open) {
        detailsButton.focus({ preventScroll: true });
      }
      dialog._pfhView = nextView;
    };
    detailsButton.addEventListener('click', () => dialog._pfhSetView('comparison'));
    backButton.addEventListener('click', () => dialog._pfhSetView('plans'));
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
      if (dialog._pfhConfettiCleanup) dialog._pfhConfettiCleanup();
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
    maybePlayProUpgradeConfetti();
    return true;
  }

  function ensureSizeImageTrialDialog() {
    const existing = document.querySelector('dialog[data-size-image-trial]');
    if (existing) return existing;
    ensureCloudUiModuleStyle(PANEL_ID + '-feature-intro-style', ['modules/parameter-image-layout.css']);
    const dialog = document.createElement('dialog');
    dialog.className = 'pfh-parameter-effect-intro';
    dialog.dataset.sizeImageTrial = '';
    dialog.setAttribute('aria-labelledby', 'pfh-size-image-trial-title');
    dialog.innerHTML = featureIntroHtml({
      titleId: 'pfh-size-image-trial-title',
      title: '从包装图稿，快速生成尺寸图',
      description: '导入包装平面展开图，读取 SKU 规格或手动填写尺寸，再生成带标注的 JPG。',
      icon: 'box',
      chip: '浮绒自研 · SKU / 自由尺寸',
      steps: [
        ['选 SKU 或填尺寸', '从 SKU 读取纸盒和标签规格，或进入自由尺寸手动填写。'],
        ['导入平面展开图', '先从设计软件导出包装平面稿，再上传、拖入或粘贴。'],
        ['生成并检查标注', '确认图稿类型和尺寸，生成后检查标注，需要时另存为 JPG。'],
      ],
      detailHtml: sizeImageArtworkExampleHtml() +
        '<aside class="pfh-effect-intro-cache"><span class="pfh-effect-intro-cache-icon" aria-hidden="true">' + iconHtml('image') +
        '</span><div><span class="pfh-effect-intro-cache-title">目前支持生成</span><p>纸盒刀模、普通标签、软管标签、印刷版面、印刷袋版面。支持多页分别匹配尺寸及导出，也可把正反标签合成并排尺寸图。</p></div></aside>',
      statusHtml: '<span class="pfh-effect-intro-status is-loading" data-size-image-trial-status role="status"><i aria-hidden="true"></i><span>正在读取当前方案与 SKU 额度…</span></span>',
      actionsHtml: '<button type="button" class="pfh-effect-intro-primary" data-action="size-image-trial-start" disabled>正在确认…</button>' +
        '<button type="button" class="pfh-effect-intro-primary" data-action="size-image-trial-refresh" hidden>重试读取</button>' +
        '<button type="button" class="pfh-effect-intro-primary is-upgrade" data-action="size-image-trial-upgrade" hidden>去升级 Pro</button>',
      noteHtml: '<small class="pfh-effect-intro-pro-note" data-size-image-trial-note>Free 体验按不同 SKU 计算：首次成功生成计入 1 个 SKU，同一 SKU 可重复生成和导出；生成失败不计入。</small>',
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog || event.target.closest('[data-effect-intro-close]')) {
        dialog.close();
        return;
      }
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action === 'size-image-trial-start') startSizeImageTrial(dialog);
      if (action === 'size-image-trial-refresh') refreshSizeImageTrialPreview(dialog);
      if (action === 'size-image-trial-upgrade' && openProUpgradePreview(dialog._pfhFocusTarget)) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (!dialog.open && !document.querySelector('.pfh-pro-preview[open]') && dialog._pfhFocusTarget?.isConnected) {
        dialog._pfhFocusTarget.focus({ preventScroll: true });
      }
    });
    applyThemeToPortal(dialog);
    document.body.appendChild(dialog);
    return dialog;
  }

  function openSizeImageTrialPreview(trigger, action) {
    const panel = document.getElementById(PANEL_ID);
    if (!panel || !panel.isConnected) return false;
    if (isFeatureAccessGranted('size-image') && sizeImageGuideCount() >= 3) {
      state.sizeImageTrialAction = action === 'home-free-size-image' ? action : 'home-size-image';
      openSizeImageFromHome(state.sizeImageTrialAction, false);
      return true;
    }
    const dialog = ensureSizeImageTrialDialog();
    dialog._pfhFocusTarget = trigger;
    dialog._pfhAuthorizedVisitMarked = false;
    state.sizeImageTrialAction = action === 'home-free-size-image' ? action : 'home-size-image';
    if (!dialog.open) {
      dialog._pfhTrialVisit = (dialog._pfhTrialVisit || 0) + 1;
      dialog.querySelector('.pfh-effect-intro-card').scrollTop = 0;
      dialog.showModal();
    }
    syncSizeImageTrialPreview(dialog);
    if (!state.sizeImageTrialLoading) refreshSizeImageTrialPreview(dialog);
    return true;
  }
