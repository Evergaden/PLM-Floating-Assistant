  function createLazyParameterImageFeature(context) {
    const cacheKey = 'plm-floating-helper:parameter-image-module-cache:v1';
    let feature = null;
    let loadPromise = null;
    let loadError = '';

    async function verifyModuleSource(source) {
      const text = String(source || '');
      const bytes = new TextEncoder().encode(text);
      if (bytes.byteLength !== PARAMETER_IMAGE_FEATURE_ASSET.bytes) throw new Error('参数图模块大小校验失败');
      if (!window.crypto || !window.crypto.subtle) throw new Error('当前浏览器无法校验参数图模块');
      const digest = await sha256Asset(bytes);
      if (!digest || digest !== PARAMETER_IMAGE_FEATURE_ASSET.sha256) throw new Error('参数图模块完整性校验失败');
      return text;
    }

    async function readCachedModuleSource() {
      try {
        let cached = null;
        if (typeof GM_getValue === 'function') cached = await GM_getValue(cacheKey, null);
        else if (typeof localStorage !== 'undefined') cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
        if (!cached || cached.sha256 !== PARAMETER_IMAGE_FEATURE_ASSET.sha256 || typeof cached.source !== 'string') return '';
        return await verifyModuleSource(cached.source);
      } catch (_) {
        return '';
      }
    }

    async function saveCachedModuleSource(source) {
      const cached = { sha256: PARAMETER_IMAGE_FEATURE_ASSET.sha256, source };
      try {
        if (typeof GM_setValue === 'function') await GM_setValue(cacheKey, cached);
        else if (typeof localStorage !== 'undefined') localStorage.setItem(cacheKey, JSON.stringify(cached));
      } catch (_) {}
    }

    async function fetchModuleSource() {
      const cached = await readCachedModuleSource();
      if (cached) return cached;
      const responseBytes = await fetchCloudAsset(PARAMETER_IMAGE_FEATURE_ASSET, 'arraybuffer');
      if (!(responseBytes instanceof ArrayBuffer)) throw new Error('参数图模块响应格式错误');
      const responseDigest = await sha256Asset(responseBytes);
      if (!responseDigest || responseDigest !== PARAMETER_IMAGE_FEATURE_ASSET.sha256) throw new Error('参数图模块完整性校验失败');
      const source = new TextDecoder('utf-8', { fatal: true }).decode(responseBytes);
      const verified = await verifyModuleSource(source);
      await saveCachedModuleSource(verified);
      return verified;
    }

    function instantiateFeature(source) {
      const bindings = context.moduleBindings || {};
      const names = Object.keys(bindings);
      const values = names.map((name) => bindings[name]);
      const factory = new Function('context', ...names, String(source) + '\nreturn createParameterImageFeature(context);');
      return factory(context, ...values);
    }

    function renderCurrentView() {
      if (typeof context.render === 'function') context.render();
    }

    function load() {
      if (feature) return Promise.resolve(feature);
      if (loadPromise) return loadPromise;
      loadError = '';
      loadPromise = fetchModuleSource()
        .then((source) => {
          feature = instantiateFeature(source);
          if (!feature || typeof feature.viewHtml !== 'function') throw new Error('参数图模块接口不完整');
          renderCurrentView();
          return feature;
        })
        .catch((error) => {
          feature = null;
          loadError = String(error && error.message || error || '未知错误');
          loadPromise = null;
          if (typeof context.addLog === 'function') context.addLog('error', '参数图模块加载失败', loadError);
          if (typeof context.showToast === 'function') context.showToast('参数图工具暂时无法加载，可检查网络后重试。');
          renderCurrentView();
          throw error;
        });
      return loadPromise;
    }

    function callWhenLoaded(method, args, fallback) {
      if (feature && typeof feature[method] === 'function') return feature[method](...args);
      load().then((loaded) => {
        if (typeof loaded[method] === 'function') loaded[method](...args);
      }).catch(() => {});
      return fallback;
    }

    function loadingViewHtml() {
      if (loadError) {
        return '<div class="pfh-status" role="status"><span>参数图模块加载失败。</span> <button type="button" data-action="parameter-image-retry">重试加载</button></div>';
      }
      return '<div class="pfh-status" role="status"><span class="pfh-loading-ring" aria-hidden="true"></span><span>正在加载参数图工具…</span></div>';
    }

    return Object.freeze({
      viewHtml(data) {
        if (feature) return feature.viewHtml(data || {});
        if (!loadError) load().catch(() => {});
        return loadingViewHtml();
      },
      loadRules() {
        return callWhenLoaded('loadRules', [], undefined);
      },
      openEntryIntro(data, trigger) {
        if (feature) return feature.openEntryIntro(data, trigger);
        load().then((loaded) => {
          if (!loaded.openEntryIntro(data, trigger) && typeof context.openParameterImageFallback === 'function') {
            context.openParameterImageFallback(data, trigger);
          }
        }).catch(() => {});
        return true;
      },
      handleAction(action, target, data) {
        if (action === 'parameter-image-retry') {
          load().catch(() => {});
          return true;
        }
        return callWhenLoaded('handleAction', [action, target, data || {}], true);
      },
      handleInput(event, data) {
        return callWhenLoaded('handleInput', [event, data || {}], true);
      },
      handleChange(event, data) {
        return callWhenLoaded('handleChange', [event, data || {}], true);
      },
      handleDrop(files, data, options) {
        return callWhenLoaded('handleDrop', [files, data || {}, options || {}], true);
      },
      generateBridgeAssets(data, imageDataUrl) {
        return load().then((loaded) => loaded.generateBridgeAssets(data, imageDataUrl));
      },
    });
  }
