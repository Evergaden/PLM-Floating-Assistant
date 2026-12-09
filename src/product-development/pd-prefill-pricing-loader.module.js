  function createLazyProductDevelopmentPrefillPricingModule() {
    const cacheKey = 'plm-floating-helper:product-development-prefill-pricing-module:v1';
    let feature = null;
    let loadPromise = null;
    let loadError = '';

    async function verifySource(source) {
      const text = String(source || '');
      const bytes = new TextEncoder().encode(text);
      if (bytes.byteLength !== PRODUCT_DEVELOPMENT_PREFILL_PRICING_ASSET.bytes) throw new Error('产品开发表单模块大小校验失败');
      if (!window.crypto || !window.crypto.subtle) throw new Error('当前浏览器无法校验产品开发表单模块');
      const digest = await sha256Asset(bytes);
      if (!digest || digest !== PRODUCT_DEVELOPMENT_PREFILL_PRICING_ASSET.sha256) throw new Error('产品开发表单模块完整性校验失败');
      return text;
    }

    async function readCachedSource() {
      try {
        let cached = null;
        if (typeof GM_getValue === 'function') cached = await GM_getValue(cacheKey, null);
        else if (typeof localStorage !== 'undefined') cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
        if (!cached || cached.sha256 !== PRODUCT_DEVELOPMENT_PREFILL_PRICING_ASSET.sha256 || typeof cached.source !== 'string') return '';
        return await verifySource(cached.source);
      } catch (_) {
        return '';
      }
    }

    async function saveCachedSource(source) {
      const cached = { sha256: PRODUCT_DEVELOPMENT_PREFILL_PRICING_ASSET.sha256, source };
      try {
        if (typeof GM_setValue === 'function') await GM_setValue(cacheKey, cached);
        else if (typeof localStorage !== 'undefined') localStorage.setItem(cacheKey, JSON.stringify(cached));
      } catch (_) {}
    }

    async function fetchSource() {
      const cached = await readCachedSource();
      if (cached) return cached;
      const responseBytes = await fetchCloudAsset(PRODUCT_DEVELOPMENT_PREFILL_PRICING_ASSET, 'arraybuffer');
      if (!(responseBytes instanceof ArrayBuffer)) throw new Error('产品开发表单模块响应格式错误');
      const digest = await sha256Asset(responseBytes);
      if (!digest || digest !== PRODUCT_DEVELOPMENT_PREFILL_PRICING_ASSET.sha256) throw new Error('产品开发表单模块完整性校验失败');
      const source = new TextDecoder('utf-8', { fatal: true }).decode(responseBytes);
      const verified = await verifySource(source);
      await saveCachedSource(verified);
      return verified;
    }

    function instantiate(source) {
      const bindings = productDevelopmentPrefillPricingModuleBindings();
      const factory = new Function(...PRODUCT_DEVELOPMENT_PREFILL_PRICING_DEPENDENCIES, 'return ' + String(source) + ';');
      return factory(...bindings);
    }

    function renderCurrentView() {
      if (typeof renderShell === 'function') renderShell();
    }

    function load() {
      if (feature) return Promise.resolve(feature);
      if (loadPromise) return loadPromise;
      loadError = '';
      loadPromise = fetchSource()
        .then((source) => {
          const loaded = instantiate(source);
          if (!loaded || typeof loaded.productDevelopmentPrefillText !== 'function'
            || typeof loaded.productDevelopmentPricingInputForSku !== 'function') {
            throw new Error('产品开发表单模块接口不完整');
          }
          feature = loaded;
          renderCurrentView();
          return feature;
        })
        .catch((error) => {
          feature = null;
          loadError = String(error && error.message || error || '未知错误');
          loadPromise = null;
          if (typeof addLog === 'function') addLog('error', '产品开发表单模块加载失败', loadError);
          renderCurrentView();
          throw error;
        });
      return loadPromise;
    }

    function call(name, args) {
      if (feature && typeof feature[name] === 'function') return feature[name](...args);
      load().then((loaded) => {
        if (typeof loaded[name] === 'function') loaded[name](...args);
      }).catch(() => {});
      return undefined;
    }

    function statusHtml() {
      if (feature) return '';
      if (loadError) {
        return '<section class="pfh-section"><div class="pfh-empty" role="status">产品开发表单模块加载失败，可检查网络后重试。<button type="button" data-action="product-development-drafts-retry">重试加载</button></div></section>';
      }
      return '<section class="pfh-section"><div class="pfh-empty" role="status"><span class="pfh-loading-ring" aria-hidden="true"></span>正在加载产品开发表单…</div></section>';
    }

    return Object.freeze({
      isReady() { return Boolean(feature); },
      load,
      call,
      statusHtml,
    });
  }

  function productDevelopmentPrefillPricingModuleBindings() {
    return [
      PRODUCT_DEVELOPMENT_BOX_QUANTITY_OPTIONS,
      PRODUCT_DEVELOPMENT_MATERIAL_DEFAULTS,
      PRODUCT_DEVELOPMENT_MATERIAL_DRAFT_VERSION,
      PRODUCT_DEVELOPMENT_ORGANIZATION_DEFAULTS,
      PRODUCT_DEVELOPMENT_PREFILL_PAGE1_FIELDS,
      PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS,
      PRODUCT_DEVELOPMENT_PREFILL_PROCUREMENT_FIELDS,
      PRODUCT_DEVELOPMENT_PRICING_DRAFT_KEY,
      PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT,
      calculateLocalPackRecommendation,
      clearProductDevelopmentReadonlyDetailCacheWriteTimer,
      document,
      escapeHtml,
      fetchPlmApiJson,
      fetchPlmJson,
      formatErrorMessage,
      formatPlmApiMessage,
      getProductDevelopmentReviewDraft,
      getProductDevelopmentTaskBySku,
      getProductDevelopmentTaskMeta,
      productDevelopmentCleanText,
      productDevelopmentCloneValue,
      productDevelopmentHandleChange,
      productDevelopmentIsSupplement,
      productDevelopmentNormalizeBrandValue,
      productDevelopmentNormalizeCategoryPathValue,
      productDevelopmentProductFieldCollections,
      productDevelopmentReadonlyAttrValue,
      productDevelopmentReadonlyAttrs,
      productDevelopmentReadonlyBomRow,
      productDevelopmentReadonlyList,
      productDevelopmentReadonlyPayloadData,
      productDevelopmentReferenceLabel,
      productDevelopmentSetProductAttrValue,
      readProductDevelopmentStorage,
      renderShell,
      saveProductDevelopmentReadonlyDetailCache,
      scheduleProductDevelopmentReadonlyDetailCache,
      showToast,
      state,
      window,
      writeProductDevelopmentStorage,
    ];
  }

  const productDevelopmentPrefillPricingModule = createLazyProductDevelopmentPrefillPricingModule();

  function ensureProductDevelopmentPrefillPricingModule() {
    if (productDevelopmentPrefillPricingModule.isReady()) return true;
    productDevelopmentPrefillPricingModule.load().catch(() => {});
    return false;
  }

  function productDevelopmentPrefillPricingModuleStatusHtml() {
    return productDevelopmentPrefillPricingModule.statusHtml();
  }

  function loadProductDevelopmentPrefillPricingModule() {
    return productDevelopmentPrefillPricingModule.load();
  }

  function productDevelopmentPrefillPricingModuleCall(name, args) {
    return productDevelopmentPrefillPricingModule.call(name, args);
  }
