  const UI_STYLE_ID = 'pfh-ui-styles';
  const PRIVACY_GATE_STYLE_ID = 'pfh-privacy-gate-styles';
  const cloudUiModuleStyles = new Map();
  // Normal installs load versioned cloud CSS. Layout previews carry a snapshot for use before publication.
  let uiFallbackNoticeTimer = 0;
  let uiAssetRetryTimer = 0;
  let uiAssetRetryCount = 0;
  let uiAssetRecoveryBound = false;
  const LOCAL_UI_FALLBACK_CSS = `
    #${PANEL_ID} {
      position:fixed;right:18px;bottom:78px;z-index:2147483647;width:${DEFAULT_PANEL_WIDTH}px;height:min(${DEFAULT_PANEL_HEIGHT}px,96vh);min-width:520px;min-height:520px;
      overflow:hidden;border:1px solid var(--pfh-theme-border,#d8deea);border-radius:16px;background:var(--pfh-theme-page,#f8f9fd);
      box-shadow:0 22px 70px rgba(31,25,55,.20);color:var(--pfh-theme-text,#1f2937);font:13px/1.5 "Microsoft YaHei",sans-serif;
    }
    #${PANEL_ID},#${PANEL_ID} *{box-sizing:border-box}
    #${PANEL_ID}.is-collapsed{display:none!important}
    html.pfh-ui-fallback #${PANEL_ID}>:not(.pfh-ui-skeleton){visibility:hidden!important;opacity:0!important;pointer-events:none!important}
    #${PANEL_ID} .pfh-ui-skeleton{
      position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;overflow:hidden;border-radius:inherit;
      background:var(--pfh-theme-page,#f8f9fd);container-type:inline-size;
    }
    #${PANEL_ID} .pfh-sk-header{height:68px;flex:none;display:flex;align-items:center;gap:12px;padding:0 20px;background:var(--pfh-theme-surface,#fff);border-bottom:1px solid var(--pfh-theme-border,#e1e5f1)}
    #${PANEL_ID} .pfh-sk-avatar{width:38px;height:38px;flex:none;border-radius:50%}
    #${PANEL_ID} .pfh-sk-brand{width:68px;display:grid;gap:7px;flex:none}
    #${PANEL_ID} .pfh-sk-search{height:40px;flex:1;min-width:40px;border-radius:12px}
    #${PANEL_ID} .pfh-sk-actions{display:flex;gap:12px;flex:none}
    #${PANEL_ID} .pfh-sk-actions i{width:26px;height:26px;border-radius:8px}
    #${PANEL_ID} .pfh-sk-content{position:relative;flex:1;overflow:hidden;padding:16px 20px 72px}
    #${PANEL_ID} .pfh-sk-home{width:min(100%,1050px);margin:0 auto}
    #${PANEL_ID} .pfh-sk-welcome{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:72px;margin-bottom:12px}
    #${PANEL_ID} .pfh-sk-welcome-copy{display:grid;gap:9px;width:min(42%,270px)}
    #${PANEL_ID} .pfh-sk-switch{width:155px;height:37px;flex:none;border-radius:12px}
    #${PANEL_ID} .pfh-sk-analytics{display:grid;grid-template-columns:280px minmax(0,1fr);gap:12px}
    #${PANEL_ID} .pfh-sk-card{min-width:0;min-height:202px;padding:18px;border:1px solid var(--pfh-theme-border,#e0e5f2);border-radius:17px;background:var(--pfh-theme-surface,#fff)}
    #${PANEL_ID} .pfh-sk-metric{display:flex;flex-direction:column;gap:15px}
    #${PANEL_ID} .pfh-sk-chart{display:flex;flex-direction:column;gap:14px}
    #${PANEL_ID} .pfh-sk-chart-body{height:108px;margin-top:auto}
    #${PANEL_ID} .pfh-sk-chart-body svg{display:block;width:100%;height:100%;fill:none;stroke:var(--pfh-theme-border,#e9e7f1);stroke-width:2;vector-effect:non-scaling-stroke}
    #${PANEL_ID} .pfh-sk-chart-body path{stroke:var(--pfh-theme-border-strong,#dcd6ee);stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
    #${PANEL_ID} .pfh-sk-section-head{display:flex;justify-content:space-between;align-items:center;margin:20px 0 10px}
    #${PANEL_ID} .pfh-sk-features{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    #${PANEL_ID} .pfh-sk-feature{min-height:150px;padding:16px;display:flex;flex-direction:column;gap:10px;border:1px solid var(--pfh-theme-border,#e0e5f2);border-radius:15px;background:var(--pfh-theme-surface,#fff)}
    #${PANEL_ID} .pfh-sk-feature:first-child{background:var(--pfh-theme-primary-soft,#f1ecff)}
    #${PANEL_ID} .pfh-sk-feature-icon{width:36px;height:36px;border-radius:11px;margin-bottom:6px}
    #${PANEL_ID} .pfh-sk-line,#${PANEL_ID} .pfh-sk-block{
      display:block;flex:none;background:linear-gradient(105deg,#e9e9f2 25%,#f5f3fb 43%,#e9e9f2 61%);background-size:230% 100%;animation:pfh-ui-skeleton-sweep 2.1s ease-in-out infinite;
    }
    #${PANEL_ID} .pfh-sk-line{border-radius:6px}
    #${PANEL_ID} .pfh-sk-search{flex:1}
    #${PANEL_ID} .pfh-sk-status{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);max-width:calc(100% - 32px);padding:8px 14px;border:1px solid var(--pfh-theme-border,#ded8f1);border-radius:999px;background:var(--pfh-theme-surface,#fff);box-shadow:0 5px 18px rgba(43,35,79,.08);color:var(--pfh-theme-muted,#66578f);font-size:12px;line-height:1.4;text-align:center;white-space:nowrap}
    #${PANEL_ID} .pfh-sk-status:before{content:"";display:inline-block;width:7px;height:7px;margin-right:8px;border-radius:50%;background:#9b7ee7;vertical-align:1px}
    #${LAUNCHER_ID}{position:fixed;z-index:2147483647;display:inline-flex;width:86px;height:34px;align-items:center;justify-content:center;gap:5px;border:1px solid var(--pfh-theme-border,#d8deea);border-radius:10px;background:var(--pfh-theme-surface,#fff);box-shadow:0 8px 24px rgba(35,25,70,.14);color:var(--pfh-theme-primary-hover,#5b2bc4);cursor:pointer;font:600 13px/1 "Microsoft YaHei",sans-serif}
    #${LAUNCHER_ID} svg{width:16px;height:16px;flex:none;fill:currentColor}
    @keyframes pfh-ui-skeleton-sweep{from{background-position:100% 0}to{background-position:-100% 0}}
    @container (max-width:620px){
      #${PANEL_ID} .pfh-sk-header{padding:0 14px;gap:8px}
      #${PANEL_ID} .pfh-sk-actions{gap:5px}
      #${PANEL_ID} .pfh-sk-actions i{width:22px;height:22px}
      #${PANEL_ID} .pfh-sk-content{padding:12px 14px 64px}
      #${PANEL_ID} .pfh-sk-analytics{grid-template-columns:1fr}
      #${PANEL_ID} .pfh-sk-features{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @media(prefers-reduced-motion:reduce){#${PANEL_ID} .pfh-sk-line,#${PANEL_ID} .pfh-sk-block{animation:none}}
  `;


  const THEME_RESOURCE_STYLE_ID = 'pfh-theme-resource-styles';
  const THEME_RESOURCE_CSS = `
    #${PANEL_ID}[data-pfh-theme] .pfh-theme-option-lulu {
      min-height: 74px !important;
      border-color: #edc47e !important;
      background: linear-gradient(135deg, #fff8d9, #ffe8bd) !important;
    }
    #${PANEL_ID}[data-pfh-theme="night"] .pfh-theme-option-lulu .pfh-theme-option-label {
      color: #5b4634;
    }
    #${PANEL_ID}[data-pfh-theme] .pfh-theme-option-lulu:hover {
      border-color: #dfa052 !important;
      background: linear-gradient(135deg, #fff1b9, #ffd9a5) !important;
    }
    #${PANEL_ID}[data-pfh-theme] .pfh-theme-option-lulu .pfh-theme-option-download {
      display: block;
      margin-top: auto;
      color: #bd6a20 !important;
      font-size: 10px;
      font-weight: 800;
      line-height: 1.2;
    }
    #${PANEL_ID}[data-pfh-theme] .pfh-theme-option-lulu.is-selected .pfh-theme-option-download {
      color: #a85b16 !important;
    }
  `;

  function setThemeResourceStyle() {
    let style = document.getElementById(THEME_RESOURCE_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = THEME_RESOURCE_STYLE_ID;
      document.documentElement.appendChild(style);
    }
    if (style.textContent !== THEME_RESOURCE_CSS) style.textContent = THEME_RESOURCE_CSS;
    style.dataset.version = SCRIPT_VERSION;
  }

  function getCloudUiStyleText() {
    return typeof getCachedCloudUiStyles === 'function' ? getCachedCloudUiStyles() : '';
  }

  function getBundledUiStyleText() {
    if (!BUNDLED_UI_CSS_GZIP) return '';
    const codec = (typeof fflate !== 'undefined' && fflate) || (typeof unsafeWindow !== 'undefined' && unsafeWindow.fflate);
    try {
      const bytes = Uint8Array.from(atob(BUNDLED_UI_CSS_GZIP), (value) => value.charCodeAt(0));
      return codec.strFromU8(codec.gunzipSync(bytes));
    } catch {
      return '';
    }
  }

  function getStaleCloudUiStyleText() {
    const css = cloudAssetCache && cloudAssetCache.uiCss;
    return typeof css === 'string' && css.length > 10000 && css.includes('#' + PANEL_ID) ? css : '';
  }

  function uiFallbackMessage(state) {
    if (state === 'waiting') return '网络较慢，正在加载界面…';
    if (state === 'error') return '界面暂未加载成功，正在重试…';
    if (state === 'offline') return '当前网络不可用，联网后自动恢复';
    return '正在加载界面…';
  }

  function ensureUiFallbackSkeleton(panel) {
    if (!panel) return;
    let skeleton = panel.querySelector('.pfh-ui-skeleton');
    const showing = document.documentElement.classList.contains('pfh-ui-fallback');
    if (!skeleton && !showing) return;
    if (!skeleton) {
      skeleton = document.createElement('div');
      skeleton.className = 'pfh-ui-skeleton';
      skeleton.innerHTML = '<div class="pfh-sk-header" aria-hidden="true">' +
        '<i class="pfh-sk-block pfh-sk-avatar"></i><div class="pfh-sk-brand"><i class="pfh-sk-line" style="width:54px;height:13px"></i><i class="pfh-sk-line" style="width:40px;height:8px"></i></div>' +
        '<i class="pfh-sk-block pfh-sk-search"></i><div class="pfh-sk-actions"><i class="pfh-sk-block"></i><i class="pfh-sk-block"></i><i class="pfh-sk-block"></i><i class="pfh-sk-block"></i></div></div>' +
        '<div class="pfh-sk-content"><div class="pfh-sk-home" aria-hidden="true">' +
        '<div class="pfh-sk-welcome"><div class="pfh-sk-welcome-copy"><i class="pfh-sk-line" style="width:68%;height:18px"></i><i class="pfh-sk-line" style="width:92%;height:9px"></i><i class="pfh-sk-line" style="width:55%;height:20px"></i></div><i class="pfh-sk-block pfh-sk-switch"></i></div>' +
        '<div class="pfh-sk-analytics"><div class="pfh-sk-card pfh-sk-metric"><i class="pfh-sk-line" style="width:40%;height:10px"></i><i class="pfh-sk-line" style="width:32%;height:32px"></i><i class="pfh-sk-line" style="width:62%;height:10px"></i><i class="pfh-sk-line" style="width:90%;height:28px;margin-top:auto"></i></div>' +
        '<div class="pfh-sk-card pfh-sk-chart"><i class="pfh-sk-line" style="width:24%;height:12px"></i><i class="pfh-sk-line" style="width:42%;height:9px"></i><div class="pfh-sk-chart-body"><svg viewBox="0 0 620 130" preserveAspectRatio="none"><line x1="0" y1="26" x2="620" y2="26"></line><line x1="0" y1="68" x2="620" y2="68"></line><line x1="0" y1="110" x2="620" y2="110"></line><path d="M0 94 L100 78 L205 84 L310 48 L415 62 L520 36 L620 45"></path></svg></div></div></div>' +
        '<div class="pfh-sk-section-head"><i class="pfh-sk-line" style="width:88px;height:14px"></i><i class="pfh-sk-line" style="width:48px;height:24px"></i></div>' +
        '<div class="pfh-sk-features">' + Array.from({ length: 3 }, () => '<div class="pfh-sk-feature"><i class="pfh-sk-block pfh-sk-feature-icon"></i><i class="pfh-sk-line" style="width:48%;height:12px"></i><i class="pfh-sk-line" style="width:75%;height:9px"></i><i class="pfh-sk-line" style="width:55%;height:9px"></i></div>').join('') + '</div>' +
        '<div class="pfh-sk-section-head"><i class="pfh-sk-line" style="width:65px;height:10px"></i></div><div class="pfh-sk-features">' + Array.from({ length: 3 }, () => '<i class="pfh-sk-block" style="height:48px;border-radius:12px"></i>').join('') + '</div></div></div>' +
        '<div class="pfh-sk-status" role="status" aria-live="polite"></div>';
      panel.appendChild(skeleton);
    }
    skeleton.hidden = !showing;
    skeleton.style.display = showing ? '' : 'none';
    const fallbackState = document.documentElement.classList.contains('pfh-ui-offline') ? 'offline'
      : document.documentElement.classList.contains('pfh-ui-error') ? 'error'
      : document.documentElement.classList.contains('pfh-ui-waiting') ? 'waiting' : 'loading';
    skeleton.querySelector('.pfh-sk-status').textContent = uiFallbackMessage(fallbackState);
  }

  function updateUiFallbackState(state) {
    const root = document.documentElement;
    root.classList.toggle('pfh-ui-fallback', state !== 'ready');
    root.classList.toggle('pfh-ui-waiting', state === 'waiting');
    root.classList.toggle('pfh-ui-error', state === 'error');
    root.classList.toggle('pfh-ui-offline', state === 'offline');
    ensureUiFallbackSkeleton(document.getElementById(PANEL_ID));
  }

  function scheduleUiFallbackNotice() {
    window.clearTimeout(uiFallbackNoticeTimer);
    if (navigator && navigator.onLine === false) {
      updateUiFallbackState('offline');
      return;
    }
    uiFallbackNoticeTimer = window.setTimeout(() => {
      if (document.documentElement.classList.contains('pfh-ui-fallback')) updateUiFallbackState('waiting');
    }, 4500);
  }

  function showUiOfflineFallback() {
    if (!document.documentElement.classList.contains('pfh-ui-fallback')) return;
    window.clearTimeout(uiFallbackNoticeTimer);
    const offline = navigator && navigator.onLine === false;
    updateUiFallbackState(offline ? 'offline' : 'error');
    if (!offline) scheduleUiAssetRetry();
  }

  function scheduleUiAssetRetry() {
    window.clearTimeout(uiAssetRetryTimer);
    if (!document.documentElement.classList.contains('pfh-ui-fallback') || (navigator && navigator.onLine === false)) return;
    const delays = [3000, 8000, 20000, 60000];
    const delay = delays[Math.min(uiAssetRetryCount, delays.length - 1)];
    uiAssetRetryCount += 1;
    uiAssetRetryTimer = window.setTimeout(() => {
      if (!document.documentElement.classList.contains('pfh-ui-fallback')) return;
      updateUiFallbackState('loading');
      scheduleUiFallbackNotice();
      refreshCloudAssets(true).catch(showUiOfflineFallback);
    }, delay);
  }

  function bindUiAssetRecovery() {
    if (uiAssetRecoveryBound) return;
    uiAssetRecoveryBound = true;
    window.addEventListener('offline', showUiOfflineFallback);
    window.addEventListener('online', () => {
      if (!document.documentElement.classList.contains('pfh-ui-fallback')) return;
      window.clearTimeout(uiAssetRetryTimer);
      updateUiFallbackState('loading');
      scheduleUiFallbackNotice();
      refreshCloudAssets(true).catch(showUiOfflineFallback);
    });
  }

  function extractUiSourceModule(css, path) {
    const marker = '/* source: ' + path + ' (module) */';
    const start = String(css || '').indexOf(marker);
    if (start < 0) return '';
    const contentStart = start + marker.length;
    const end = css.indexOf('\n/* source: ', contentStart);
    return css.slice(contentStart, end < 0 ? undefined : end).trim();
  }

  function getMigratedUiFallbackText() {
    if (!MIGRATED_UI_MODULES_GZIP) return getBundledUiStyleText();
    if (getMigratedUiFallbackText.cache) return getMigratedUiFallbackText.cache;
    const codec = (typeof fflate !== 'undefined' && fflate) || (typeof unsafeWindow !== 'undefined' && unsafeWindow.fflate);
    try {
      const bytes = Uint8Array.from(atob(MIGRATED_UI_MODULES_GZIP), (value) => value.charCodeAt(0));
      return (getMigratedUiFallbackText.cache = codec.strFromU8(codec.gunzipSync(bytes)));
    } catch {
      return '';
    }
  }

  function refreshCloudUiModuleStyle(style, paths, css) {
    let fallback;
    const text = paths.map((path) => {
      const hosted = extractUiSourceModule(css, path);
      if (hosted) return hosted;
      if (fallback === undefined) fallback = getMigratedUiFallbackText();
      return extractUiSourceModule(fallback, path);
    }).join('\n');
    if (style.textContent !== text) style.textContent = text;
  }

  function ensureCloudUiModuleStyle(id, paths) {
    let style = document.getElementById(id);
    if (!style) {
      style = document.createElement('style');
      style.id = id;
      document.documentElement.appendChild(style);
    }
    cloudUiModuleStyles.set(style, paths);
    const hosted = document.getElementById(UI_STYLE_ID);
    refreshCloudUiModuleStyle(style, paths, hosted ? hosted.textContent : '');
  }

  function ensurePrivacyGateFallbackStyle() {
    const bundledCss = typeof PRIVACY_GATE_FALLBACK_CSS === 'string' ? PRIVACY_GATE_FALLBACK_CSS.trim() : '';
    const css = bundledCss || extractUiSourceModule(getMigratedUiFallbackText(), 'modules/privacy-consent.css');
    if (!css) return false;
    let style = document.getElementById(PRIVACY_GATE_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = PRIVACY_GATE_STYLE_ID;
      document.documentElement.appendChild(style);
    }
    if (style.textContent !== css) style.textContent = css;
    style.dataset.source = 'bundled-privacy-consent';
    style.dataset.version = SCRIPT_VERSION;
    return true;
  }

  function setUiStyleText(cssText, source) {
    let text = String(cssText || '');
    if (!text.trim()) return false;
    for (const path of ['modules/night-theme.css', 'modules/home-task-counts.css']) {
      if (extractUiSourceModule(text, path)) continue;
      const fallback = extractUiSourceModule(getMigratedUiFallbackText(), path);
      if (fallback) text += '\n/* source: ' + path + ' (module) */\n' + fallback;
    }
    let style = document.getElementById(UI_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = UI_STYLE_ID;
      document.documentElement.appendChild(style);
    }
    if (style.textContent !== text) style.textContent = text;
    style.dataset.source = source || 'fallback';
    style.dataset.version = SCRIPT_VERSION;
    cloudUiModuleStyles.forEach((paths, moduleStyle) => refreshCloudUiModuleStyle(moduleStyle, paths, text));
    return true;
  }

  function normalizeThemeId(value) {
    const id = String(value || '').trim();
    return THEME_BY_ID[id] ? id : DEFAULT_THEME_ID;
  }

  function getActiveTheme() {
    const configuredId = typeof state !== 'undefined' && state.settings ? state.settings.theme : DEFAULT_THEME_ID;
    return THEME_BY_ID[normalizeThemeId(configuredId)] || THEME_BY_ID[DEFAULT_THEME_ID];
  }

  function applyThemeToElement(element, theme = getActiveTheme()) {
    if (!element) return;
    const variables = {
      '--pfh-theme-primary': theme.primary,
      '--pfh-theme-primary-hover': theme.primaryHover,
      '--pfh-theme-primary-soft': theme.primarySoft,
      '--pfh-theme-secondary': theme.secondary,
      '--pfh-theme-secondary-soft': theme.secondarySoft,
      '--pfh-theme-page': theme.page,
      '--pfh-theme-surface': theme.surface,
      '--pfh-theme-surface-alt': theme.surfaceAlt,
      '--pfh-theme-border': theme.border,
      '--pfh-theme-border-strong': theme.borderStrong,
      '--pfh-theme-text': theme.text,
      '--pfh-theme-muted': theme.muted,
      '--pfh-theme-header': theme.header,
    };
    element.dataset.pfhTheme = theme.id;
    for (const [name, value] of Object.entries(variables)) element.style.setProperty(name, value);
  }

  function applyThemeToPortal(element) {
    element.classList.add('pfh-theme-portal');
    applyThemeToElement(element);
  }

  function applyThemeToView() {
    const theme = getActiveTheme();
    const roots = [PANEL_ID, LAUNCHER_ID, PANEL_ID + '-upload-progress', PANEL_ID + '-parameter-editor-overlay'];
    roots.forEach((id) => applyThemeToElement(document.getElementById(id), theme));
    document.querySelectorAll('.pfh-theme-portal').forEach((element) => applyThemeToElement(element, theme));
  }

  function selectPanelTheme(button) {
    const id = normalizeThemeId(button.getAttribute('data-theme-id'));
    if (id === getActiveTheme().id) return;
    state.settings.theme = id;
    saveSettings(state.settings);
    applyThemeToView();

    const theme = getActiveTheme();
    const card = button.closest('.pfh-theme-settings-card');
    if (card) {
      card.querySelectorAll('.pfh-theme-option').forEach((option) => {
        const selected = option.getAttribute('data-theme-id') === theme.id;
        option.classList.toggle('is-selected', selected);
        option.setAttribute('aria-pressed', String(selected));
      });
      const name = card.querySelector('[data-active-theme-name]');
      if (name) name.textContent = theme.name;
    }
    showToast('主题已切换为 ' + theme.name);
  }

  async function loadLuluThemeResource() {
    const pageWindow = typeof unsafeWindow !== 'undefined' && unsafeWindow ? unsafeWindow : window;
    const runtime = pageWindow.__PFH_LULU_THEME_RESOURCE__;
    if (runtime && runtime.version === LULU_THEME_RESOURCE_VERSION && typeof runtime.refresh === 'function') {
      runtime.refresh();
      addLog('success', '噜噜乐园皮肤已启用', LULU_THEME_RESOURCE_PATH);
      showToast('噜噜乐园已启用');
      return;
    }
    showToast('噜噜配色已启用，正在加载皮肤彩蛋…');
    try {
      const code = await cloudAssetRequest(LULU_THEME_RESOURCE_PATH, 'text');
      if (typeof code !== 'string' || code.length < 1000 || !code.includes('pfh-lulu-theme-resource-styles')) {
        throw new Error('噜噜资源代码内容不完整');
      }
      const script = typeof GM_addElement === 'function'
        ? GM_addElement(document.head || document.documentElement, 'script', { textContent: code })
        : (() => {
          const element = document.createElement('script');
          element.type = 'text/javascript';
          element.textContent = code;
          (document.head || document.documentElement).appendChild(element);
          return element;
        })();
      if (script && script.parentNode) script.remove();
      addLog('success', '噜噜乐园皮肤已加载', LULU_THEME_RESOURCE_PATH);
      showToast('噜噜乐园已启用，无需下载或安装');
    } catch (error) {
      addLog('warn', '噜噜乐园皮肤加载失败', error && error.message ? error.message : String(error));
      showToast('已切换噜噜配色，但皮肤彩蛋加载失败，请稍后重试');
    }
  }

  function applyCloudUiStyles(cssText, source = 'cloud-cache') {
    const text = String(cssText || '');
    if (text.length < 10000 || !text.includes('#' + PANEL_ID)) return false;
    const legacy = document.getElementById('pfh-parameter-image-styles');
    if (legacy) legacy.remove();
    window.clearTimeout(uiFallbackNoticeTimer);
    window.clearTimeout(uiAssetRetryTimer);
    uiAssetRetryCount = 0;
    if (!setUiStyleText(text, source)) return false;
    updateUiFallbackState('ready');
    return true;
  }

  function injectStyle() {
    bindUiAssetRecovery();
    if (!applyCloudUiStyles(getCloudUiStyleText()) && !applyCloudUiStyles(getBundledUiStyleText(), 'bundled-preview')) {
      // Keep the last complete stylesheet usable while the newly versioned
      // stylesheet is downloaded in the background.
      const staleCached = getStaleCloudUiStyleText();
      if (applyCloudUiStyles(staleCached)) {
        applyThemeToView();
        setThemeResourceStyle();
        return;
      }
      setUiStyleText(LOCAL_UI_FALLBACK_CSS, 'local-placeholder');
      updateUiFallbackState(navigator && navigator.onLine === false ? 'offline' : 'loading');
      scheduleUiFallbackNotice();
    }
    applyThemeToView();
    setThemeResourceStyle();
    ensurePrivacyGateFallbackStyle();
  }
