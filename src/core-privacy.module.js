  const PRIVACY_POLICY_VERSION = '2026-12-04.1';
  const PRIVACY_CONSENT_KEY = 'plm-floating-helper:privacy-consent:v1';
  const PRIVACY_AI_CONSENT_KEY = 'plm-floating-helper:privacy-ai-consent:v1';
  let privacyConsentRecord;
  let privacyConsentLoaded = false;
  let privacyConsentSettingsOnly = false;

  function readPrivacyConsentRecord() {
    if (privacyConsentLoaded) return privacyConsentRecord;
    privacyConsentLoaded = true;
    try {
      const value = typeof GM_getValue === 'function'
        ? GM_getValue(PRIVACY_CONSENT_KEY, null)
        : JSON.parse(localStorage.getItem(PRIVACY_CONSENT_KEY) || 'null');
      privacyConsentRecord = value && typeof value === 'object' ? value : null;
    } catch (_) {
      privacyConsentRecord = null;
    }
    return privacyConsentRecord;
  }

  function hasCurrentPrivacyConsent() {
    const record = readPrivacyConsentRecord();
    return Boolean(record && record.version === PRIVACY_POLICY_VERSION && record.acceptedAt);
  }

  function isPrivacyConsentRequired() {
    return !hasCurrentPrivacyConsent();
  }

  function savePrivacyConsent() {
    const record = {
      version: PRIVACY_POLICY_VERSION,
      acceptedAt: new Date().toISOString(),
      scriptVersion: SCRIPT_VERSION,
    };
    try {
      if (typeof GM_setValue === 'function') GM_setValue(PRIVACY_CONSENT_KEY, record);
      else localStorage.setItem(PRIVACY_CONSENT_KEY, JSON.stringify(record));
      privacyConsentRecord = record;
      privacyConsentLoaded = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  function removePrivacyConsent() {
    try {
      if (typeof GM_deleteValue === 'function') GM_deleteValue(PRIVACY_CONSENT_KEY);
      else localStorage.removeItem(PRIVACY_CONSENT_KEY);
    } catch (_) {
      try {
        if (typeof GM_setValue === 'function') GM_setValue(PRIVACY_CONSENT_KEY, null);
        else localStorage.removeItem(PRIVACY_CONSENT_KEY);
      } catch (_) { /* Consent remains required for this page session. */ }
    }
    privacyConsentRecord = null;
    privacyConsentLoaded = true;
    removePrivacyAiConsent();
  }

  function privacyPolicyHtml() {
    return '<div class="pfh-privacy-policy">' +
      '<p class="pfh-privacy-lead">浮绒（PLM 工作助手）只在 PLM 相关页面运行。使用前请了解它读取哪些工作资料、哪些操作会把资料发送到云端或 PLM，以及如何撤回授权和清理本机数据。</p>' +
      '<section><h3>一、会处理的信息</h3><ul>' +
        '<li><span>本机工作资料：</span>当前 PLM 用户名、你打开或处理的 SKU、产品文字和包装规格、你输入的内容，以及功能运行所需的任务队列、设置、生成结果和本机诊断记录。</li>' +
        '<li><span>权限与运行信息：</span>为核验方案和功能权限，浮绒云端会收到 PLM 用户名、脚本版本、安装实例标识、权限查询与试用次数等必要信息。异常诊断可能包含功能名称、页面路径、SKU 和脱敏后的错误摘要。</li>' +
        '<li><span>登录凭证：</span>使用云端权限或备份时，当前 PLM 登录令牌会经 HTTPS 临时发送到浮绒云端，用于向 PLM 用户信息接口核验账号并换取短时浮绒访问令牌；原 PLM 令牌不会写入浮绒云备份或诊断日志。</li>' +
      '</ul></section>' +
      '<section><h3>二、处理目的与发送范围</h3><ul>' +
        '<li>产品资料默认由当前浏览器中的脚本处理和缓存，用于搜索、整理、生成图表和恢复工作进度。</li>' +
        '<li>只有你设置备份密钥并主动保存时，工作资料才会经客户端加密后上传到浮绒云备份服务；云端保存的是加密备份，直到被后续备份覆盖或由你在设置中主动删除。</li>' +
        '<li>你勾选同意本协议时，也授权主动使用 AI 文案、图片处理或相关分析功能。只有你主动提交 AI 操作时，本次选择的文字、图片和必要产品信息才会发送到浮绒云端，交由当时配置的 AI 服务处理。当前服务支持 ModelScope/Qwen、Gemini 和智谱模型，实际服务商及处理地区以当时配置为准，可能涉及境外服务。你可以随时在设置中单独撤回 AI 授权；撤回后其他非 AI 功能仍可使用。</li>' +
        '<li>只有你主动开始上传或提审时，所选文件和对应 SKU 信息才会发送到 PLM 及其配置的对象存储，用于完成该操作。</li>' +
        '<li>用户脚本管理器会按脚本声明加载运行所需的第三方库和在线界面资源；资源托管服务可能收到普通网络请求信息，这些资源请求不附带你的 PLM 商品资料。</li>' +
      '</ul></section>' +
      '<section><h3>三、保存时间与范围</h3><ul>' +
        '<li>本机缓存和短时浮绒访问令牌保存在 Tampermonkey/Violentmonkey 存储、当前站点本地存储或浏览器数据库中，直到令牌过期、你清理数据或卸载脚本。</li>' +
        '<li>云备份在被覆盖或删除前保留。权限记录用于提供账号权限；诊断与运行日志按服务维护、安全和排障需要保存并定期清理。</li>' +
        '<li>你可以在“设置 → 数据与备份 → 隐私与数据”删除本人云端备份及其分片和对象存储副本。此操作只删除云备份，不删除权限记录、试用次数、诊断记录、已上传至 PLM/对象存储的文件或 PLM 中已保存的资料。</li>' +
        '<li>“清空本机数据”只清理浮绒在本机保存的数据，不会删除云端备份或 PLM 中的资料。删除云备份后，如果自动备份仍开启，之后的备份保存可能重新上传数据。</li>' +
      '</ul></section>' +
      '<section><h3>四、你的选择与权利</h3><ul>' +
        '<li>你可以在“设置 → 数据与备份 → 隐私与数据”随时撤回授权。撤回后浮绒立即锁定，后续功能和云端请求暂停；撤回前已完成的数据处理不会因此自动撤销。</li>' +
        '<li>撤回授权不会自动清除已有本机缓存；你可以在同一设置页清空本机数据。清理时页面会刷新，以释放当前页面内存中的缓存；未提交的 PLM 页面编辑可能丢失。</li>' +
        '<li>你可以随时在“设置 → 数据与备份 → 隐私与数据”删除本人云端备份；删除后，权限记录、试用次数、诊断记录及 PLM 中已保存的资料仍会保留。拒绝本协议时，脚本只开放协议说明和本机清理入口。</li>' +
      '</ul></section>' +
      '<p class="pfh-privacy-contact">提供者：浮绒项目维护者。联系途径：浮绒内“提交反馈”。</p>' +
    '</div>';
  }

  function privacyConsentPageHtml() {
    if (privacyConsentSettingsOnly) {
      return '<section class="pfh-privacy-dialog pfh-privacy-settings-only" role="dialog" aria-modal="true" aria-labelledby="pfh-privacy-title">' +
        '<header><div><span>设置 · 数据与备份</span><h2 id="pfh-privacy-title">隐私与数据</h2></div><span class="pfh-privacy-version">待确认</span></header>' +
        '<p class="pfh-privacy-settings-note">你尚未同意当前隐私协议，浮绒功能仍处于停用状态。这里仅提供协议返回和本机数据清理，不能从设置进入其他功能。</p>' +
        '<div class="pfh-privacy-settings-actions"><button type="button" data-action="privacy-clear-local">清空本机数据</button><button type="button" class="is-primary" data-action="privacy-return-consent">返回隐私协议</button></div>' +
        '<p class="pfh-privacy-settings-footnote">本机清理会刷新 PLM 页面，并再次显示协议；不会删除已上传到 PLM 的文件或云端备份。</p>' +
      '</section>';
    }
    return '<section class="pfh-privacy-dialog pfh-privacy-welcome" role="dialog" aria-modal="true" aria-labelledby="pfh-privacy-title">' +
      '<header><h2 id="pfh-privacy-title">欢迎使用浮绒</h2><span class="pfh-privacy-version">隐私授权 · ' + PRIVACY_POLICY_VERSION + '</span></header>' +
      '<p>浮绒只在 PLM 相关页面运行，帮助你整理商品资料、生成图表和推进工作。</p>' +
      '<p class="pfh-privacy-welcome-note">勾选并同意后即可进入，同时授权你主动使用 AI 文案、图片处理和分析功能。AI 只会处理你主动提交的资料；你可以在设置中随时单独撤回 AI 授权。可查看协议，无需先完整阅读。</p>' +
      '<button type="button" class="pfh-privacy-view-link" data-action="privacy-view-policy">查看隐私协议</button>' +
      '<label class="pfh-privacy-welcome-consent"><input type="checkbox" data-privacy-consent-check><span>我同意《浮绒隐私协议》，并授权按协议处理我主动提交给 AI 的资料</span></label>' +
      '<div class="pfh-privacy-welcome-actions"><button type="button" class="is-primary" data-action="privacy-consent-accept" disabled>同意并进入</button><button type="button" data-action="privacy-welcome-close">想一想，关闭浮绒</button></div>' +
    '</section>';
  }

  function renderPrivacyConsentGate(panel) {
    if (!panel) return;
    closeNetworkDiagnostics(panel);
    panel.dataset.privacyBlocked = 'true';
    panel.dataset.view = 'privacy';
    panel.classList.remove('is-hover-resetting');
    const main = panel.querySelector('.pfh-main');
    const list = panel.querySelector('.pfh-list');
    const detail = panel.querySelector('.pfh-detail');
    if (!main || !detail) return;
    main.classList.remove('is-home');
    main.classList.add('is-full');
    if (list) list.innerHTML = '';
    detail.classList.remove('is-loading');
    detail.innerHTML = '<div class="pfh-detail-scroll pfh-privacy-stage">' + privacyConsentPageHtml() + '</div>';
    (detail.querySelector('[data-privacy-consent-check]') || detail.querySelector('[data-action="privacy-clear-local"]'))?.focus({ preventScroll: true });
  }

  function privacySettingsHtml() {
    const record = readPrivacyConsentRecord();
    const status = hasCurrentPrivacyConsent()
      ? '已同意 · ' + (record && record.acceptedAt ? new Date(record.acceptedAt).toLocaleString('zh-CN') : '时间未记录')
      : '尚未确认当前版本';
    const aiAuthorized = hasPrivacyAiConsent();
    const hasBackupKey = Boolean(typeof getCloudBackupKey === 'function' && getCloudBackupKey());
    const backupDeleteDisabled = !hasBackupKey || Boolean(state.cloudBackupRunning || state.cloudBackupDeletionRunning);
    return settingsCardHtml('隐私与数据', status,
      '<p class="pfh-about-note">AI 处理' + (aiAuthorized ? '已授权。你可以随时单独撤回。' : '未授权。可在这里授权，也可以在首次使用 AI 时确认。') + '</p>' +
      '<div class="pfh-about-actions">' +
        '<button type="button" data-action="privacy-view-policy">查看隐私协议</button>' +
        (aiAuthorized ? '<button type="button" data-action="privacy-ai-revoke">撤回 AI 授权</button>' : '<button type="button" data-action="privacy-ai-grant">授权 AI 处理</button>') +
        '<button type="button" data-action="privacy-revoke"' + (hasCurrentPrivacyConsent() ? '' : ' disabled') + '>撤回授权并停用</button>' +
        '<button type="button" data-action="privacy-clear-local">清空本机数据</button>' +
        '<button type="button" class="is-danger" data-action="privacy-delete-cloud-backup"' + (backupDeleteDisabled ? ' disabled' : '') + '>删除云端备份</button>' +
      '</div>' +
      '<p class="pfh-about-note">协议版本 ' + escapeHtml(PRIVACY_POLICY_VERSION) + '。清空本机会删除脚本缓存、任务暂存文件和本机文件夹授权，并刷新 PLM 页面。删除云备份仅清除本人备份及其副本，不影响试用次数、权限记录、诊断记录或 PLM 资料。自动备份仍开启时，之后保存可能重新上传。' + (hasBackupKey ? '' : '需先在“云备份”设置中配置个人备份密钥，才能定位并删除备份。') + '</p>');
  }

  function privacyCloudBackupDeleteModalHtml() {
    return '<div class="pfh-upload-guide-modal pfh-upload-clear-modal pfh-privacy-cloud-backup-delete-modal"><section role="dialog" aria-modal="true" aria-labelledby="pfh-cloud-backup-delete-title"><header><h3 id="pfh-cloud-backup-delete-title">确认删除云端备份</h3><button type="button" data-action="privacy-cloud-backup-delete-cancel" aria-label="关闭">×</button></header><article><b>将永久删除本账号的云端备份？</b><p>只删除浮绒云备份及其分片和对象存储副本；不会删除试用次数、权限记录、诊断记录、已上传文件或 PLM 已保存资料。此操作无法撤销。自动备份仍开启时，之后保存可能重新上传。</p><p class="pfh-upload-guide-tip" data-cloud-backup-delete-error role="alert" hidden></p><footer><button type="button" data-action="privacy-cloud-backup-delete-cancel">取消</button><button type="button" class="is-danger" data-action="privacy-cloud-backup-delete-confirm">删除备份</button></footer></article></section></div>';
  }

  function openPrivacyCloudBackupDeleteModal() {
    const panel = ensurePanel();
    if (panel.querySelector('.pfh-privacy-cloud-backup-delete-modal')) return;
    panel.insertAdjacentHTML('beforeend', privacyCloudBackupDeleteModalHtml());
    panel.querySelector('[data-action="privacy-cloud-backup-delete-cancel"]')?.focus({ preventScroll: true });
  }

  function handlePrivacyConsentChange(event) {
    const input = event && event.target;
    if (!input || !input.matches || !input.matches('[data-privacy-consent-check]')) return false;
    const accept = ensurePanel().querySelector('[data-action="privacy-consent-accept"]');
    if (accept) accept.disabled = !input.checked;
    return true;
  }

  function savePrivacyAiConsent() {
    const record = { version: PRIVACY_POLICY_VERSION, acceptedAt: new Date().toISOString() };
    try {
      if (typeof GM_setValue === 'function') GM_setValue(PRIVACY_AI_CONSENT_KEY, record);
      else localStorage.setItem(PRIVACY_AI_CONSENT_KEY, JSON.stringify(record));
      return true;
    } catch (_) {
      return false;
    }
  }

  function hasPrivacyAiConsent() {
    if (!hasCurrentPrivacyConsent()) return false;
    try {
      const record = typeof GM_getValue === 'function'
        ? GM_getValue(PRIVACY_AI_CONSENT_KEY, null)
        : JSON.parse(localStorage.getItem(PRIVACY_AI_CONSENT_KEY) || 'null');
      return Boolean(record && record.version === PRIVACY_POLICY_VERSION && record.acceptedAt);
    } catch (_) {
      return false;
    }
  }

  function removePrivacyAiConsent() {
    try {
      if (typeof GM_deleteValue === 'function') GM_deleteValue(PRIVACY_AI_CONSENT_KEY);
      else localStorage.removeItem(PRIVACY_AI_CONSENT_KEY);
    } catch (_) {
      try {
        if (typeof GM_setValue === 'function') GM_setValue(PRIVACY_AI_CONSENT_KEY, null);
        else localStorage.removeItem(PRIVACY_AI_CONSENT_KEY);
      } catch (_) {}
    }
  }

  function isAiProcessingRequest(path) {
    const value = String(path || '');
    return /^\/ai-image\//.test(value)
      || /^\/materials\/accessories\/clean(?:\?|$)/.test(value)
      || /^\/insights\/ai-report(?:\?|$)/.test(value)
      || /^\/insights\/classification-summarize(?:\?|$)/.test(value);
  }

  function requestPrivacyAiConsent() {
    if (!hasCurrentPrivacyConsent()) return false;
    if (hasPrivacyAiConsent()) return true;
    const accepted = window.confirm(
      '授权后，每次主动使用 AI 时，你选择的商品文字、图片或分析资料会发送到浮绒云端，并交由当时配置的模型服务处理（支持 ModelScope/Qwen、Gemini、智谱，可能涉及境外服务）。资料用于完成你提交的 AI 操作。你可以随时在设置的「隐私与数据」中撤回授权。\n\n是否授权 AI 处理？'
    );
    if (!accepted) return false;
    if (savePrivacyAiConsent()) return true;
    showToast('暂时无法保存 AI 授权，请检查用户脚本存储后重试。');
    return false;
  }

  function ensurePrivacyAiConsent(path) {
    return !isAiProcessingRequest(path) || requestPrivacyAiConsent();
  }

  function deletePrivacyDatabase(name) {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined' || typeof indexedDB.deleteDatabase !== 'function') {
        resolve();
        return;
      }
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error || new Error('本机数据库清理失败'));
      request.onblocked = () => reject(new Error('本机数据仍被其他 PLM 标签页占用，请关闭其他 PLM 标签页后重试'));
    });
  }

  async function clearPrivacyLocalData() {
    const failures = [];
    if (typeof closeLocalImageCacheForPrivacyClear === 'function') {
      try { await closeLocalImageCacheForPrivacyClear(); } catch (_) { /* Continue with other local stores. */ }
    }
    if (typeof GM_listValues === 'function' && typeof GM_deleteValue === 'function') {
      try {
        GM_listValues().forEach((key) => {
          try { GM_deleteValue(key); } catch (_) { failures.push('用户脚本存储'); }
        });
      } catch (_) {
        failures.push('用户脚本存储');
      }
    }
    try {
      const localKeys = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key && (/^plm-floating-helper(?::|$)/i.test(key) || /^plmFloatingHelper\./i.test(key) || /^pfh-/i.test(key))) localKeys.push(key);
      }
      localKeys.forEach((key) => localStorage.removeItem(key));
    } catch (_) {
      failures.push('站点本地存储');
    }
    for (const database of ['plm-floating-helper-files', 'plm-floating-helper-barcode-output-v1', 'plm-floating-helper-image-cache-v1']) {
      try { await deletePrivacyDatabase(database); } catch (error) { failures.push(error && error.message || database); }
    }
    if (failures.length) throw new Error('部分数据未能清理：' + Array.from(new Set(failures)).join('、'));
    removePrivacyConsent();
  }

  async function handlePrivacyConsentAction(action) {
    if (action === 'privacy-open-cleanup' || action === 'privacy-policy-open-cleanup') {
      const policyDialog = ensurePanel().querySelector('.pfh-privacy-policy-dialog[open]');
      if (policyDialog) policyDialog.close();
      privacyConsentSettingsOnly = true;
      renderShell();
      return true;
    }
    if (action === 'privacy-return-consent') {
      privacyConsentSettingsOnly = false;
      renderShell();
      return true;
    }
    if (action === 'privacy-welcome-close') {
      collapsePanel(true);
      return true;
    }
    if (action === 'privacy-delete-cloud-backup') {
      if (!getCloudBackupKey()) {
        showToast('请先在“云备份”设置中配置个人备份密钥。');
        return true;
      }
      if (state.cloudBackupRunning || state.cloudBackupDeletionRunning) {
        showToast('云备份正在处理中，请稍后再试。');
        return true;
      }
      openPrivacyCloudBackupDeleteModal();
      return true;
    }
    if (action === 'privacy-cloud-backup-delete-cancel') {
      ensurePanel().querySelector('.pfh-privacy-cloud-backup-delete-modal')?.remove();
      return true;
    }
    if (action === 'privacy-cloud-backup-delete-confirm') {
      const panel = ensurePanel();
      const modal = panel.querySelector('.pfh-privacy-cloud-backup-delete-modal');
      const button = modal && modal.querySelector('[data-action="privacy-cloud-backup-delete-confirm"]');
      const message = modal && modal.querySelector('[data-cloud-backup-delete-error]');
      if (!modal || !button) return true;
      modal.querySelectorAll('button').forEach((item) => { item.disabled = true; });
      button.textContent = '正在删除…';
      if (message) { message.textContent = ''; message.hidden = true; }
      try {
        const result = await deleteCloudBackupData();
        modal.remove();
        renderShell();
        showToast(result.deleted ? '云端备份已删除；试用次数和权限记录保留。' : '没有找到可删除的云端备份。');
      } catch (error) {
        if (message) {
          message.textContent = '删除未完成：' + (formatErrorMessage(error) || '请稍后重试。');
          message.hidden = false;
        }
        modal.querySelectorAll('button').forEach((item) => { item.disabled = false; });
        button.textContent = '重试删除';
      }
      return true;
    }
    if (action === 'privacy-view-policy') {
      const panel = ensurePanel();
      const dialog = document.createElement('dialog');
      dialog.className = 'pfh-privacy-policy-dialog';
      dialog.setAttribute('aria-labelledby', 'pfh-privacy-policy-title');
      const showCleanup = isPrivacyConsentRequired();
      dialog.innerHTML = '<header><h2 id="pfh-privacy-policy-title">浮绒隐私协议</h2><button type="button" data-action="privacy-policy-close" aria-label="关闭">关闭</button></header>' +
        '<div class="pfh-privacy-scroll">' + privacyPolicyHtml() + '</div>' +
        '<footer class="pfh-privacy-policy-actions">' +
          (showCleanup ? '<button type="button" data-action="privacy-policy-open-cleanup">前往设置清空数据</button>' : '') +
          '<button type="button" class="is-primary" data-action="privacy-policy-close">' + (showCleanup ? '返回欢迎页' : '完成') + '</button>' +
        '</footer>';
      panel.appendChild(dialog);
      dialog.addEventListener('click', (event) => {
        if (event.target.closest('[data-action="privacy-policy-close"]')) dialog.close();
      });
      dialog.addEventListener('close', () => dialog.remove());
      dialog.showModal();
      return true;
    }
    if (action === 'privacy-consent-accept') {
      const checkbox = ensurePanel().querySelector('[data-privacy-consent-check]');
      if (!checkbox || !checkbox.checked) return true;
      if (!savePrivacyAiConsent()) {
        showToast('暂时无法保存 AI 授权，请检查用户脚本存储权限后重试。');
        return true;
      }
      if (!savePrivacyConsent()) {
        removePrivacyAiConsent();
        showToast('暂时无法保存授权记录，请检查用户脚本存储权限后重试。');
        return true;
      }
      privacyConsentSettingsOnly = false;
      state.view = 'home';
      renderShell(L.noDrawer);
      if (privacyStartupStarted) scheduleLuluThemeAccessRefresh(0);
      startUserscriptAfterConsent();
      showToast('已确认隐私协议，浮绒可以开始使用。');
      return true;
    }
    if (action === 'privacy-revoke') {
      if (!hasCurrentPrivacyConsent()) return true;
      if (!window.confirm('撤回后浮绒会立即停用，AI 授权也会一并撤回。再次使用时需重新同意隐私协议。本机缓存会保留，已完成的数据处理不会自动撤销。确认撤回吗？')) return true;
      removePrivacyConsent();
      privacyConsentSettingsOnly = false;
      renderShell();
      return true;
    }
    if (action === 'privacy-ai-grant') {
      if (requestPrivacyAiConsent()) {
        renderShell();
        showToast('已授权 AI 处理，可随时在此撤回。');
      }
      return true;
    }
    if (action === 'privacy-ai-revoke') {
      if (!hasPrivacyAiConsent()) return true;
      if (!window.confirm('撤回后，使用 AI 文案、图片处理或分析前会再次单独征求同意。其他已授权功能继续可用。确认撤回 AI 授权吗？')) return true;
      removePrivacyAiConsent();
      renderShell();
      showToast('已撤回 AI 处理授权。');
      return true;
    }
    if (action === 'privacy-clear-local') {
      if (!window.confirm('将清除浮绒保存在本机的脚本数据、队列暂存文件、图片缓存和文件夹授权，并刷新当前 PLM 页面。未提交的 PLM 页面编辑可能丢失；已上传文件、PLM 资料和云端备份不会删除。继续清理吗？')) return true;
      try {
        await clearPrivacyLocalData();
        window.location.reload();
      } catch (error) {
        showToast(formatErrorMessage(error) || '本机数据清理未完成，请关闭其他 PLM 标签页后重试。');
      }
      return true;
    }
    return false;
  }

  function handlePrivacyConsentKeydown(event) {
    if (!isPrivacyConsentRequired()) return false;
    const panel = document.getElementById(PANEL_ID);
    if (panel && panel.querySelector('.pfh-privacy-policy-dialog[open]')) return false;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    }
    if (event.key === 'Tab') {
      const candidates = panel ? Array.from(panel.querySelectorAll('.pfh-privacy-dialog button:not(:disabled), .pfh-privacy-dialog input:not(:disabled), .pfh-privacy-dialog [tabindex="0"]')).filter((item) => item.offsetParent !== null) : [];
      if (!candidates.length) return true;
      const first = candidates[0];
      const last = candidates[candidates.length - 1];
      if (event.shiftKey && (event.target === first || !panel.contains(event.target))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (event.target === last || !panel.contains(event.target))) {
        event.preventDefault();
        first.focus();
      }
    }
    return true;
  }
