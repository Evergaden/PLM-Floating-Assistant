function createChatFeature(ctx) {
  const PANEL_ID = ctx.PANEL_ID;
  const iconHtml = ctx.iconHtml;
  const ensureCloudAuthToken = ctx.ensureCloudAuthToken;
  const cloudApiBase = ctx.cloudApiBase;
  const CLOUD_BACKUP_API_BASE = ctx.CLOUD_BACKUP_API_BASE;
  const showToast = ctx.showToast;
  const formatErrorMessage = ctx.formatErrorMessage;
  const isWestmonthLoginPage = ctx.isWestmonthLoginPage;
  const hasCurrentPrivacyConsent = ctx.hasCurrentPrivacyConsent;
  const CHAT_STYLE_ID = 'plm-floating-helper-chat-style';
  const CHAT_CHANNEL_NAME = 'plm-floating-helper-chat-v1';
  const CHAT_LEADER_KEY = 'plm-floating-helper:chat-leader:v1';
  const CHAT_API_BASE_KEY = 'plm-floating-helper:cloud-api-base';
  const CHAT_HISTORY_PAGE = 30;
  let chatState = {
    enabled: false,
    ready: false,
    accountId: '',
    displayName: '',
    unread: 0,
    pendingRequests: 0,
    conversations: [],
    incoming: [],
    outgoing: [],
    open: false,
    view: 'list',
    activeConversationId: '',
    messages: [],
    historyLoaded: false,
    historyHasMore: false,
    historyLoading: false,
    draft: '',
    preview: null,
    sending: false,
    code: '',
    codeExpiresAt: 0,
    addCode: '',
    previewPeer: null,
    lightboxUrl: '',
    error: '',
    socket: null,
    reconnectTimer: 0,
    pingTimer: 0,
    leader: false,
    lastSeqByConversation: Object.create(null),
  };
  let chatChannel = null;
  let chatLeaderTimer = 0;
  let chatImageObserver = null;
  const chatImageUrls = Object.create(null);

  function chatApiBase() {
    return cloudApiBase || CLOUD_BACKUP_API_BASE;
  }

  function chatEscape(value) {
    return String(value || '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  function injectChatStyle() {
    if (document.getElementById(CHAT_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = CHAT_STYLE_ID;
    style.textContent = [
      '#plm-floating-helper .pfh-chat-badge{position:absolute;top:4px;right:4px;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:#d9486f;color:#fff;font-size:10px;line-height:16px;text-align:center;}',
      '#plm-floating-helper [data-action="chat-open"]{position:relative;}',
      '#plm-floating-helper .pfh-chat-layer{position:absolute;inset:0;z-index:40;display:flex;align-items:stretch;justify-content:flex-end;background:rgba(28,22,42,.28);}',
      '#plm-floating-helper .pfh-chat-panel{display:flex;flex-direction:column;width:min(420px,100%);height:100%;background:var(--pfh-theme-surface,#fff);color:var(--pfh-theme-text,#252037);border-left:1px solid var(--pfh-theme-border,#e6e0f0);box-shadow:-12px 0 32px rgba(34,24,59,.12);}',
      '#plm-floating-helper .pfh-chat-panel header,#plm-floating-helper .pfh-chat-toolbar,#plm-floating-helper .pfh-chat-compose{display:flex;align-items:center;gap:8px;padding:12px;border-bottom:1px solid var(--pfh-theme-border,#e6e0f0);}',
      '#plm-floating-helper .pfh-chat-compose{border-bottom:0;border-top:1px solid var(--pfh-theme-border,#e6e0f0);align-items:flex-end;}',
      '#plm-floating-helper .pfh-chat-panel h2{margin:0;font-size:16px;font-weight:600;flex:1;}',
      '#plm-floating-helper .pfh-chat-body{flex:1;min-height:0;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px;}',
      '#plm-floating-helper .pfh-chat-item,#plm-floating-helper .pfh-chat-request{display:flex;justify-content:space-between;gap:8px;padding:10px;border:1px solid var(--pfh-theme-border,#e6e0f0);border-radius:12px;background:var(--pfh-theme-control-surface,#fff);cursor:pointer;}',
      '#plm-floating-helper .pfh-chat-item small,#plm-floating-helper .pfh-chat-empty{color:var(--pfh-theme-muted,#625870);font-size:12px;}',
      '#plm-floating-helper .pfh-chat-unread{min-width:18px;height:18px;border-radius:999px;background:#d9486f;color:#fff;font-size:11px;line-height:18px;text-align:center;}',
      '#plm-floating-helper .pfh-chat-msg{max-width:82%;padding:8px 10px;border-radius:12px;background:var(--pfh-theme-primary-soft,#efe8ff);align-self:flex-start;}',
      '#plm-floating-helper .pfh-chat-msg.is-mine{align-self:flex-end;background:var(--pfh-theme-primary,#6c49ab);color:#fff;}',
      '#plm-floating-helper .pfh-chat-msg img{display:block;max-width:220px;max-height:180px;border-radius:8px;cursor:zoom-in;background:#f4f1fa;}',
      '#plm-floating-helper .pfh-chat-compose textarea{flex:1;min-height:40px;max-height:96px;resize:none;padding:8px;border:1px solid var(--pfh-theme-border,#e6e0f0);border-radius:10px;font:inherit;}',
      '#plm-floating-helper .pfh-chat-preview{display:flex;align-items:center;gap:8px;padding:8px 12px;}',
      '#plm-floating-helper .pfh-chat-preview img{width:56px;height:56px;object-fit:cover;border-radius:8px;}',
      '#plm-floating-helper .pfh-chat-lightbox{position:absolute;inset:0;z-index:50;display:grid;place-items:center;background:rgba(16,12,24,.72);}',
      '#plm-floating-helper .pfh-chat-lightbox img{max-width:92%;max-height:92%;border-radius:12px;}',
      '#plm-floating-helper .pfh-chat-panel button,#plm-floating-helper .pfh-chat-compose button{min-height:32px;padding:6px 10px;border:1px solid var(--pfh-theme-border,#e6e0f0);border-radius:8px;background:var(--pfh-theme-control-surface,#fff);color:inherit;font:inherit;cursor:pointer;}',
      '#plm-floating-helper .pfh-chat-panel button.is-primary{background:var(--pfh-theme-primary,#6c49ab);border-color:var(--pfh-theme-primary,#6c49ab);color:#fff;}',
      '#plm-floating-helper .pfh-chat-code{font-size:22px;letter-spacing:.12em;font-weight:700;}',
    ].join('');
    document.documentElement.appendChild(style);
  }

  function ensureChatHeaderButton(panel) {
    if (!panel) return;
    const actions = panel.querySelector('.pfh-header .pfh-actions');
    if (!actions || actions.querySelector('[data-action="chat-open"]')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = 'chat-open';
    button.hidden = !chatState.enabled;
    button.setAttribute('aria-label', '聊天');
    button.setAttribute('data-tooltip', '聊天');
    button.innerHTML = iconHtml('notification') + '<span>聊天</span><i class="pfh-chat-badge" hidden></i>';
    const notice = actions.querySelector('[data-action="notifications"]');
    if (notice) notice.after(button);
    else actions.prepend(button);
  }

  function updateChatBadge(panel) {
    const root = panel || document.getElementById(PANEL_ID);
    if (!root) return;
    ensureChatHeaderButton(root);
    const button = root.querySelector('[data-action="chat-open"]');
    if (!button) return;
    button.hidden = !chatState.enabled;
    const badge = button.querySelector('.pfh-chat-badge');
    const count = (Number(chatState.unread) || 0) + (Number(chatState.pendingRequests) || 0);
    if (badge) {
      badge.hidden = count <= 0;
      badge.textContent = count > 99 ? '99+' : String(count);
    }
  }

  async function chatRequest(path, options) {
    const requestOptions = options || {};
    const token = await ensureCloudAuthToken(Boolean(requestOptions.forceAuth));
    const headers = {
      Authorization: 'Bearer ' + token,
      ...(requestOptions.headers || {}),
    };
    if (!requestOptions.rawBody && !headers['content-type'] && requestOptions.body) headers['content-type'] = 'application/json';
    const url = chatApiBase() + path;
    const method = requestOptions.method || 'GET';
    const body = requestOptions.rawBody || (requestOptions.body ? JSON.stringify(requestOptions.body) : undefined);
    if (typeof GM_xmlhttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method,
          url,
          headers,
          data: body,
          responseType: requestOptions.rawResponse ? 'blob' : 'text',
          timeout: 30000,
          onload: (response) => {
            if (requestOptions.rawResponse) {
              if (response.status < 200 || response.status >= 300) {
                const error = new Error('chat image http ' + response.status);
                error.status = response.status;
                reject(error);
                return;
              }
              resolve({
                blob: async () => response.response,
                ok: true,
                status: response.status,
              });
              return;
            }
            let data = {};
            try { data = response.responseText ? JSON.parse(response.responseText) : {}; } catch (_) { data = {}; }
            if (response.status < 200 || response.status >= 300) {
              const error = new Error(data.error || ('HTTP ' + response.status));
              error.status = response.status;
              error.cloudData = data;
              reject(error);
              return;
            }
            resolve(data);
          },
          onerror: () => reject(new Error('chat network unavailable')),
          ontimeout: () => reject(new Error('timeout')),
        });
      });
    }
    const response = await fetch(url, { method, headers, body });
    if (requestOptions.rawResponse) {
      if (!response.ok) {
        const error = new Error('chat image http ' + response.status);
        error.status = response.status;
        throw error;
      }
      return response;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || ('HTTP ' + response.status));
      error.status = response.status;
      error.cloudData = data;
      throw error;
    }
    return data;
  }

  function chatBroadcast(event) {
    try { chatChannel && chatChannel.postMessage(event); } catch (_) { /* ignore */ }
  }

  function becomeChatLeader() {
    const now = Date.now();
    let current = null;
    try { current = JSON.parse(localStorage.getItem(CHAT_LEADER_KEY) || 'null'); } catch (_) { current = null; }
    if (current && current.id !== chatTabId && now - Number(current.at || 0) < 8000) {
      chatState.leader = false;
      return false;
    }
    localStorage.setItem(CHAT_LEADER_KEY, JSON.stringify({ id: chatTabId, at: now }));
    chatState.leader = true;
    return true;
  }

  const chatTabId = 'tab_' + Math.random().toString(36).slice(2);

  function startChatLeaderLoop() {
    if (chatLeaderTimer) return;
    const tick = () => {
      const wasLeader = chatState.leader;
      const isLeader = becomeChatLeader();
      if (isLeader && !wasLeader) connectChatSocket();
      if (!isLeader && chatState.socket) closeChatSocket();
    };
    tick();
    chatLeaderTimer = window.setInterval(tick, 3000);
  }

  function closeChatSocket() {
    if (chatState.pingTimer) window.clearInterval(chatState.pingTimer);
    chatState.pingTimer = 0;
    if (chatState.reconnectTimer) window.clearTimeout(chatState.reconnectTimer);
    chatState.reconnectTimer = 0;
    if (chatState.socket) {
      try { chatState.socket.close(); } catch (_) { /* ignore */ }
    }
    chatState.socket = null;
  }

  async function connectChatSocket() {
    if (!chatState.enabled || !chatState.leader || chatState.socket) return;
    try {
      const ticket = await chatRequest('/chat/ws-ticket', { method: 'POST', body: {} });
      const base = chatApiBase().replace(/^http/, 'ws');
      const socket = new WebSocket(base + '/chat/ws?ticket=' + encodeURIComponent(ticket.ticket));
      chatState.socket = socket;
      socket.addEventListener('open', () => {
        chatState.pingTimer = window.setInterval(() => {
          if (socket.readyState === 1) socket.send('ping');
        }, 25000);
        catchUpChat().catch(() => {});
      });
      socket.addEventListener('message', (event) => {
        if (event.data === 'pong') return;
        let payload = null;
        try { payload = JSON.parse(event.data); } catch (_) { return; }
        handleChatRealtime(payload);
        chatBroadcast({ type: 'realtime', payload });
      });
      socket.addEventListener('close', () => {
        chatState.socket = null;
        if (chatState.pingTimer) window.clearInterval(chatState.pingTimer);
        chatState.pingTimer = 0;
        if (chatState.enabled && chatState.leader) {
          chatState.reconnectTimer = window.setTimeout(() => connectChatSocket(), 1500);
        }
      });
    } catch (_) {
      chatState.reconnectTimer = window.setTimeout(() => connectChatSocket(), 2500);
    }
  }

  async function catchUpChat() {
    if (!chatState.enabled) return;
    const active = chatState.open && chatState.activeConversationId ? chatState.activeConversationId : '';
    const afterSeq = active ? Number(chatState.lastSeqByConversation[active] || 0) : 0;
    const query = active
      ? '/chat/sync?conversationId=' + encodeURIComponent(active) + '&afterSeq=' + encodeURIComponent(afterSeq)
      : '/chat/sync';
    const data = await chatRequest(query, { method: 'GET' });
    chatState.conversations = data.conversations || [];
    chatState.incoming = data.incoming || [];
    chatState.unread = chatState.conversations.reduce((sum, item) => sum + (Number(item.unread) || 0), 0);
    chatState.pendingRequests = chatState.incoming.length;
    if (active && Array.isArray(data.messages) && data.messages.length) {
      mergeChatMessages(data.messages);
    }
    updateChatBadge();
    if (chatState.open) renderChatPanel();
  }

  function mergeChatMessages(messages) {
    const seen = new Set(chatState.messages.map((item) => item.messageId || item.clientMessageId));
    messages.forEach((item) => {
      const key = item.messageId || item.clientMessageId;
      if (!key || seen.has(key)) return;
      seen.add(key);
      chatState.messages.push(item);
      chatState.lastSeqByConversation[item.conversationId] = Math.max(Number(chatState.lastSeqByConversation[item.conversationId] || 0), Number(item.seq) || 0);
    });
    chatState.messages.sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0));
  }

  function handleChatRealtime(payload) {
    if (!payload || !payload.type) return;
    if (payload.type === 'friend-request' || payload.type === 'friend-accepted' || payload.type === 'friend-request-rejected') {
      refreshChatInbox().catch(() => {});
      return;
    }
    if (payload.type === 'message' && payload.message) {
      const message = payload.message;
      const conversation = chatState.conversations.find((item) => item.conversationId === message.conversationId);
      if (conversation) {
        conversation.lastSeq = Math.max(Number(conversation.lastSeq) || 0, Number(message.seq) || 0);
        conversation.lastPreview = message.kind === 'image' ? '[图片]' : (message.body || '');
        conversation.lastMessageAt = message.createdAt;
        if (!(chatState.open && chatState.activeConversationId === message.conversationId && message.senderId !== chatState.accountId)) {
          if (message.senderId !== chatState.accountId) conversation.unread = (Number(conversation.unread) || 0) + 1;
        }
      } else {
        refreshChatInbox().catch(() => {});
      }
      chatState.unread = chatState.conversations.reduce((sum, item) => sum + (Number(item.unread) || 0), 0);
      if (chatState.open && chatState.activeConversationId === message.conversationId) {
        mergeChatMessages([message]);
        markChatRead(message.conversationId, message.seq).catch(() => {});
        renderChatPanel();
      } else {
        updateChatBadge();
        if (chatState.open && chatState.view === 'list') renderChatPanel();
      }
    }
  }

  async function refreshChatInbox() {
    const [conversations, requests, status] = await Promise.all([
      chatRequest('/chat/conversations', { method: 'GET' }),
      chatRequest('/chat/requests', { method: 'GET' }),
      chatRequest('/chat/status', { method: 'GET' }),
    ]);
    chatState.conversations = conversations.conversations || [];
    chatState.incoming = requests.incoming || [];
    chatState.outgoing = requests.outgoing || [];
    chatState.unread = Number(status.unread) || 0;
    chatState.pendingRequests = Number(status.pendingRequests) || 0;
    updateChatBadge();
    if (chatState.open) renderChatPanel();
  }

  async function markChatRead(conversationId, seq) {
    await chatRequest('/chat/conversations/' + encodeURIComponent(conversationId) + '/read', { method: 'POST', body: { seq } });
    const conversation = chatState.conversations.find((item) => item.conversationId === conversationId);
    if (conversation) conversation.unread = 0;
    chatState.unread = chatState.conversations.reduce((sum, item) => sum + (Number(item.unread) || 0), 0);
    updateChatBadge();
  }

  function renderChatPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    let layer = panel.querySelector('.pfh-chat-layer');
    if (!chatState.open) {
      if (layer) layer.remove();
      return;
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'pfh-chat-layer';
      panel.querySelector('.pfh-full').appendChild(layer);
    }
    layer.innerHTML = chatPanelHtml() + (chatState.lightboxUrl ? '<div class="pfh-chat-lightbox" data-action="chat-lightbox-close"><img alt="大图" src="' + chatEscape(chatState.lightboxUrl) + '"></div>' : '');
    bindChatImageLoading(layer);
    const body = layer.querySelector('.pfh-chat-body');
    if (body && chatState.view === 'thread') body.scrollTop = body.scrollHeight;
  }

  function chatPanelHtml() {
    if (chatState.view === 'code') {
      return '<section class="pfh-chat-panel"><header><button type="button" data-action="chat-back">返回</button><h2>我的口令</h2><button type="button" data-action="chat-close">关闭</button></header><div class="pfh-chat-body"><p>口令 24 小时内有效，成功提交一次申请后失效。</p><div class="pfh-chat-code">' + chatEscape(chatState.code || '尚未生成') + '</div><button type="button" class="is-primary" data-action="chat-code-create">生成新口令</button></div></section>';
    }
    if (chatState.view === 'add') {
      const preview = chatState.previewPeer
        ? '<p>对方：' + chatEscape(chatState.previewPeer.displayName) + '</p><button type="button" class="is-primary" data-action="chat-request-send">确认发送申请</button>'
        : '';
      return '<section class="pfh-chat-panel"><header><button type="button" data-action="chat-back">返回</button><h2>添加好友</h2><button type="button" data-action="chat-close">关闭</button></header><div class="pfh-chat-body"><input class="pfh-chat-code-input" data-chat-field="addCode" value="' + chatEscape(chatState.addCode) + '" placeholder="输入对方口令"><button type="button" data-action="chat-code-preview">查看对方</button>' + preview + (chatState.error ? '<p>' + chatEscape(chatState.error) + '</p>' : '') + '</div></section>';
    }
    if (chatState.view === 'thread') {
      const conversation = chatState.conversations.find((item) => item.conversationId === chatState.activeConversationId);
      const messages = chatState.messages.map((item) => {
        const mine = item.senderId === chatState.accountId ? ' is-mine' : '';
        const content = item.kind === 'image'
          ? '<img data-chat-image="' + chatEscape(item.imageId) + '" alt="聊天图片">'
          : chatEscape(item.body);
        return '<div class="pfh-chat-msg' + mine + '">' + content + '</div>';
      }).join('') || '<p class="pfh-chat-empty">还没有消息</p>';
      const preview = chatState.preview
        ? '<div class="pfh-chat-preview"><img alt="预览" src="' + chatEscape(chatState.preview.url) + '"><button type="button" data-action="chat-preview-cancel">取消</button>' + (chatState.preview.failed ? '<button type="button" data-action="chat-image-retry">重试</button>' : '') + '</div>'
        : '';
      return '<section class="pfh-chat-panel"><header><button type="button" data-action="chat-back">返回</button><h2>' + chatEscape(conversation && conversation.peerDisplayName || '私聊') + '</h2><button type="button" data-action="chat-close">关闭</button></header><div class="pfh-chat-toolbar"><button type="button" data-action="chat-history-more"' + (chatState.historyHasMore ? '' : ' hidden') + '>加载更早消息</button></div><div class="pfh-chat-body">' + messages + '</div>' + preview + '<div class="pfh-chat-compose"><button type="button" data-action="chat-image-pick">图片</button><input type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden class="pfh-chat-file"><textarea data-chat-field="draft" placeholder="输入文字，或粘贴截图">' + chatEscape(chatState.draft) + '</textarea><button type="button" class="is-primary" data-action="chat-send"' + (chatState.sending ? ' disabled' : '') + '>发送</button></div></section>';
    }
    const requests = (chatState.incoming || []).map((item) => '<div class="pfh-chat-request"><div><strong>' + chatEscape(item.displayName) + '</strong><small>好友申请</small></div><div><button type="button" class="is-primary" data-action="chat-request-accept" data-request-id="' + chatEscape(item.requestId) + '">同意</button><button type="button" data-action="chat-request-reject" data-request-id="' + chatEscape(item.requestId) + '">拒绝</button></div></div>').join('');
    const conversations = (chatState.conversations || []).map((item) => '<div class="pfh-chat-item" data-action="chat-thread-open" data-conversation-id="' + chatEscape(item.conversationId) + '"><div><strong>' + chatEscape(item.peerDisplayName) + '</strong><small>' + chatEscape(item.lastPreview || '开始聊天') + '</small></div>' + (item.unread ? '<span class="pfh-chat-unread">' + item.unread + '</span>' : '') + '</div>').join('') || '<p class="pfh-chat-empty">还没有会话</p>';
    return '<section class="pfh-chat-panel"><header><h2>聊天</h2><button type="button" data-action="chat-close">关闭</button></header><div class="pfh-chat-toolbar"><button type="button" data-action="chat-code-open">我的口令</button><button type="button" data-action="chat-add-open">添加好友</button></div><div class="pfh-chat-body">' + requests + conversations + '</div></section>';
  }

  function bindChatImageLoading(root) {
    if (chatImageObserver) chatImageObserver.disconnect();
    chatImageObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const img = entry.target;
        const imageId = img.getAttribute('data-chat-image');
        if (!imageId || img.dataset.loaded === '1') return;
        loadChatImage(imageId).then((url) => {
          img.src = url;
          img.dataset.loaded = '1';
        }).catch(() => {});
        chatImageObserver.unobserve(img);
      });
    }, { root: root.querySelector('.pfh-chat-body'), rootMargin: '80px' });
    root.querySelectorAll('img[data-chat-image]').forEach((img) => chatImageObserver.observe(img));
    root.querySelectorAll('img[data-chat-image]').forEach((img) => {
      img.addEventListener('click', async () => {
        const imageId = img.getAttribute('data-chat-image');
        chatState.lightboxUrl = await loadChatImage(imageId);
        renderChatPanel();
      });
    });
  }

  async function loadChatImage(imageId) {
    if (chatImageUrls[imageId]) return chatImageUrls[imageId];
    const response = await chatRequest('/chat/images/' + encodeURIComponent(imageId), { method: 'GET', rawResponse: true });
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    chatImageUrls[imageId] = url;
    return url;
  }

  async function openChatPanel() {
    if (!chatState.enabled) return;
    chatState.open = true;
    chatState.view = 'list';
    chatState.error = '';
    await refreshChatInbox();
    renderChatPanel();
  }

  async function openChatThread(conversationId) {
    chatState.view = 'thread';
    chatState.activeConversationId = conversationId;
    chatState.messages = [];
    chatState.historyLoaded = false;
    chatState.historyHasMore = false;
    chatState.preview = null;
    renderChatPanel();
    await loadChatHistory(true);
  }

  async function loadChatHistory(reset) {
    if (!chatState.activeConversationId || chatState.historyLoading) return;
    chatState.historyLoading = true;
    try {
      const beforeSeq = reset ? 0 : (chatState.messages[0] && chatState.messages[0].seq) || 0;
      const path = '/chat/conversations/' + encodeURIComponent(chatState.activeConversationId) + '/messages?limit=' + CHAT_HISTORY_PAGE + (beforeSeq ? '&beforeSeq=' + beforeSeq : '');
      const data = await chatRequest(path, { method: 'GET' });
      if (reset) chatState.messages = [];
      const incoming = data.messages || [];
      chatState.messages = incoming.concat(chatState.messages.filter((item) => !incoming.some((row) => row.messageId === item.messageId)));
      chatState.historyHasMore = Boolean(data.hasMore);
      chatState.historyLoaded = true;
      const last = chatState.messages[chatState.messages.length - 1];
      if (last) {
        chatState.lastSeqByConversation[chatState.activeConversationId] = Number(last.seq) || 0;
        await markChatRead(chatState.activeConversationId, last.seq);
      }
      renderChatPanel();
    } finally {
      chatState.historyLoading = false;
    }
  }

  function stageChatImage(file) {
    if (!file) return;
    if (chatState.preview && chatState.preview.url) URL.revokeObjectURL(chatState.preview.url);
    chatState.preview = {
      file,
      url: URL.createObjectURL(file),
      clientMessageId: 'cmsg_' + crypto.randomUUID(),
      imageId: '',
      failed: false,
    };
    renderChatPanel();
  }

  async function sendChatMessage() {
    if (chatState.sending || !chatState.activeConversationId) return;
    const preview = chatState.preview;
    const text = String(chatState.draft || '').trim();
    if (!preview && !text) return;
    chatState.sending = true;
    renderChatPanel();
    const clientMessageId = preview ? preview.clientMessageId : ('cmsg_' + crypto.randomUUID());
    try {
      if (preview) {
        if (!preview.imageId) {
          const uploaded = await chatRequest('/chat/images?conversationId=' + encodeURIComponent(chatState.activeConversationId), {
            method: 'POST',
            rawBody: preview.file,
            headers: {
              'content-type': preview.file.type || 'application/octet-stream',
              'x-chat-conversation-id': chatState.activeConversationId,
            },
          });
          preview.imageId = uploaded.imageId;
        }
        const saved = await chatRequest('/chat/conversations/' + encodeURIComponent(chatState.activeConversationId) + '/messages', {
          method: 'POST',
          body: { clientMessageId, kind: 'image', imageId: preview.imageId },
        });
        mergeChatMessages([saved.message]);
        if (chatState.preview && chatState.preview.url) URL.revokeObjectURL(chatState.preview.url);
        chatState.preview = null;
      } else {
        const saved = await chatRequest('/chat/conversations/' + encodeURIComponent(chatState.activeConversationId) + '/messages', {
          method: 'POST',
          body: { clientMessageId: chatState.pendingTextId || clientMessageId, kind: 'text', body: text },
        });
        chatState.pendingTextId = '';
        chatState.draft = '';
        mergeChatMessages([saved.message]);
      }
      await refreshChatInbox();
    } catch (error) {
      if (preview) preview.failed = true;
      else chatState.pendingTextId = clientMessageId;
      chatState.error = formatErrorMessage(error);
      showToast('发送失败，可重试');
    } finally {
      chatState.sending = false;
      renderChatPanel();
    }
  }

  async function handleChatAction(action, actionTarget) {
    if (action === 'chat-open') { await openChatPanel(); return true; }
    if (action === 'chat-close') { chatState.open = false; chatState.lightboxUrl = ''; renderChatPanel(); return true; }
    if (action === 'chat-back') { chatState.view = 'list'; chatState.previewPeer = null; chatState.error = ''; renderChatPanel(); return true; }
    if (action === 'chat-code-open') {
      const data = await chatRequest('/chat/code', { method: 'GET' });
      chatState.code = data.code || '';
      chatState.codeExpiresAt = data.expiresAt || 0;
      chatState.view = 'code';
      renderChatPanel();
      return true;
    }
    if (action === 'chat-code-create') {
      const data = await chatRequest('/chat/code', { method: 'POST', body: {} });
      chatState.code = data.code || '';
      chatState.codeExpiresAt = data.expiresAt || 0;
      renderChatPanel();
      return true;
    }
    if (action === 'chat-add-open') { chatState.view = 'add'; chatState.previewPeer = null; chatState.error = ''; renderChatPanel(); return true; }
    if (action === 'chat-code-preview') {
      try {
        chatState.previewPeer = await chatRequest('/chat/code/preview', { method: 'POST', body: { code: chatState.addCode } });
        chatState.error = '';
      } catch (error) {
        chatState.previewPeer = null;
        chatState.error = formatErrorMessage(error);
      }
      renderChatPanel();
      return true;
    }
    if (action === 'chat-request-send') {
      try {
        await chatRequest('/chat/requests', { method: 'POST', body: { code: chatState.addCode } });
        chatState.view = 'list';
        chatState.addCode = '';
        chatState.previewPeer = null;
        await refreshChatInbox();
        showToast('好友申请已发送');
      } catch (error) {
        chatState.error = formatErrorMessage(error);
        renderChatPanel();
      }
      return true;
    }
    if (action === 'chat-request-accept' || action === 'chat-request-reject') {
      const requestId = actionTarget.getAttribute('data-request-id');
      await chatRequest(action === 'chat-request-accept' ? '/chat/requests/accept' : '/chat/requests/reject', { method: 'POST', body: { requestId } });
      await refreshChatInbox();
      return true;
    }
    if (action === 'chat-thread-open') { await openChatThread(actionTarget.getAttribute('data-conversation-id')); return true; }
    if (action === 'chat-history-more') { await loadChatHistory(false); return true; }
    if (action === 'chat-image-pick') {
      const input = document.querySelector('.pfh-chat-file');
      if (input) input.click();
      return true;
    }
    if (action === 'chat-preview-cancel') {
      if (chatState.preview && chatState.preview.url) URL.revokeObjectURL(chatState.preview.url);
      chatState.preview = null;
      renderChatPanel();
      return true;
    }
    if (action === 'chat-send' || action === 'chat-image-retry') { await sendChatMessage(); return true; }
    if (action === 'chat-lightbox-close') { chatState.lightboxUrl = ''; renderChatPanel(); return true; }
    return false;
  }

  function handleChatPanelInput(event) {
    const field = event.target && event.target.getAttribute && event.target.getAttribute('data-chat-field');
    if (!field) return false;
    chatState[field] = event.target.value;
    return true;
  }

  function handleChatPanelChange(event) {
    if (!(event.target && event.target.classList && event.target.classList.contains('pfh-chat-file'))) return false;
    const file = event.target.files && event.target.files[0];
    if (file) stageChatImage(file);
    event.target.value = '';
    return true;
  }

  function handleChatPaste(event) {
    if (!chatState.open || chatState.view !== 'thread') return false;
    const items = event.clipboardData && event.clipboardData.items;
    if (!items) return false;
    for (const item of items) {
      if (item && item.type && item.type.indexOf('image/') === 0) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          event.stopPropagation();
          stageChatImage(file);
          return true;
        }
      }
    }
    return false;
  }

  async function scheduleChatBootstrap() {
    if (chatState.ready || isWestmonthLoginPage() || !hasCurrentPrivacyConsent()) return;
    const home = document.querySelector('#plm-floating-helper .pfh-main.is-home, #plm-floating-helper .pfh-detail');
    if (!home) {
      window.setTimeout(() => scheduleChatBootstrap(), 400);
      return;
    }
    chatState.ready = true;
    injectChatStyle();
    try {
      const status = await chatRequest('/chat/status', { method: 'GET' });
      chatState.enabled = Boolean(status && status.enabled);
      chatState.accountId = status.accountId || '';
      chatState.displayName = status.displayName || '';
      chatState.unread = Number(status.unread) || 0;
      chatState.pendingRequests = Number(status.pendingRequests) || 0;
    } catch (_) {
      chatState.enabled = false;
    }
    updateChatBadge();
    if (!chatState.enabled) return;
    if (!chatChannel && typeof BroadcastChannel === 'function') {
      chatChannel = new BroadcastChannel(CHAT_CHANNEL_NAME);
      chatChannel.addEventListener('message', (event) => {
        const data = event.data || {};
        if (data.type === 'realtime') handleChatRealtime(data.payload);
      });
    }
    startChatLeaderLoop();
    window.addEventListener('online', () => { catchUpChat().catch(() => {}); if (chatState.leader) connectChatSocket(); });
  }

  return {
    scheduleChatBootstrap,
    updateChatBadge,
    handleChatAction,
    handleChatPanelInput,
    handleChatPanelChange,
    handleChatPaste,
  };
}
