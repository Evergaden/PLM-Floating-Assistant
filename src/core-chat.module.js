  const CHAT_API_BASE_KEY = 'plm-floating-helper:cloud-api-base';
  let chatFeature = null;
  let chatFeaturePromise = null;
  let chatBootstrapStarted = false;
  let chatEnabled = false;

  function chatApiBase() {
    try {
      const override = typeof GM_getValue === 'function' ? GM_getValue(CHAT_API_BASE_KEY, '') : localStorage.getItem(CHAT_API_BASE_KEY);
      if (override) return String(override).replace(/\/$/, '');
    } catch (_) { /* keep default cloud base */ }
    return cloudApiBase || CLOUD_BACKUP_API_BASE;
  }

  function ensureChatHeaderButton(panel) {
    const root = panel || document.getElementById(PANEL_ID);
    if (!root) return null;
    const actions = root.querySelector('.pfh-header .pfh-actions');
    if (!actions) return null;
    let button = actions.querySelector('[data-action="chat-open"]');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.action = 'chat-open';
      button.setAttribute('aria-label', '聊天');
      button.innerHTML = iconHtml('notification') + '<span>聊天</span><i class="pfh-chat-badge" hidden></i>';
      const notice = actions.querySelector('[data-action="notifications"]');
      if (notice) notice.after(button);
      else actions.appendChild(button);
    }
    button.hidden = !chatEnabled;
    return button;
  }

  function updateChatBadge(panel) {
    ensureChatHeaderButton(panel);
    if (chatFeature && typeof chatFeature.updateChatBadge === 'function') chatFeature.updateChatBadge(panel);
  }

  async function loadChatFeature() {
    if (chatFeature) return chatFeature;
    if (chatFeaturePromise) return chatFeaturePromise;
    chatFeaturePromise = (async () => {
      const descriptor = CHAT_FEATURE_ASSET;
      const url = chatApiBase() + '/assets/' + descriptor.path;
      const response = await fetch(url);
      if (!response.ok) throw new Error('chat module http ' + response.status);
      const source = await response.text();
      const bytes = new TextEncoder().encode(source);
      if (bytes.byteLength !== descriptor.bytes) throw new Error('chat module size mismatch');
      const digest = await sha256Asset(bytes);
      if (digest !== descriptor.sha256) throw new Error('chat module checksum mismatch');
      const factory = new Function(source + '\nreturn createChatFeature;')();
      chatFeature = factory({
        PANEL_ID,
        iconHtml,
        ensureCloudAuthToken,
        cloudApiBase: chatApiBase(),
        CLOUD_BACKUP_API_BASE,
        showToast,
        formatErrorMessage,
        isWestmonthLoginPage,
        hasCurrentPrivacyConsent,
      });
      return chatFeature;
    })().catch((error) => {
      chatFeaturePromise = null;
      throw error;
    });
    return chatFeaturePromise;
  }

  async function handleChatAction(action, actionTarget) {
    const feature = await loadChatFeature();
    return feature.handleChatAction(action, actionTarget);
  }

  function handleChatPanelInput(event) {
    return Boolean(chatFeature && chatFeature.handleChatPanelInput(event));
  }

  function handleChatPanelChange(event) {
    return Boolean(chatFeature && chatFeature.handleChatPanelChange(event));
  }

  function handleChatPaste(event) {
    return Boolean(chatFeature && chatFeature.handleChatPaste(event));
  }

  async function scheduleChatBootstrap() {
    if (chatBootstrapStarted || isWestmonthLoginPage() || !hasCurrentPrivacyConsent()) return;
    const home = document.querySelector('#plm-floating-helper .pfh-detail');
    if (!home) {
      window.setTimeout(() => scheduleChatBootstrap(), 400);
      return;
    }
    chatBootstrapStarted = true;
    try {
      const token = await ensureCloudAuthToken(false);
      const response = await fetch(chatApiBase() + '/chat/status', { headers: { Authorization: 'Bearer ' + token } });
      const status = response.ok ? await response.json() : { enabled: false };
      chatEnabled = Boolean(status && status.enabled);
    } catch (_) {
      chatEnabled = false;
    }
    updateChatBadge();
    if (!chatEnabled) return;
    try {
      const feature = await loadChatFeature();
      await feature.scheduleChatBootstrap();
    } catch (error) {
      addLog('warn', '聊天模块加载失败', formatErrorMessage(error));
    }
  }
