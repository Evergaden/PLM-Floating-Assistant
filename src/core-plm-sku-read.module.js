  const plmSkuReadCache = new Map();
  const PLM_SKU_READ_CACHE_MS = 30 * 1000;
  const PLM_SKU_READ_CACHE_LIMIT = 40;
  let plmSkuReadSession = '';

  async function readPlmSkuApi(url, options = {}) {
    options.beforeRead?.();
    if (isWestmonthLoginPage() || !hasCurrentPrivacyConsent()) {
      plmSkuReadCache.clear();
      throw new Error('PLM 商品数据读取已暂停');
    }
    const session = getPlmBearerToken();
    if (plmSkuReadSession !== session) {
      plmSkuReadCache.clear();
      plmSkuReadSession = session;
    }
    const cached = plmSkuReadCache.get(url);
    if (cached?.pending && (!options.force || cached.force)) {
      if (options.background || !cached.background) return cached.pending;
      return cached.pending.catch((error) => {
        if (Number(error.status) === 429) throw error;
        return readPlmSkuApi(url, options);
      });
    }
    if (!options.force && cached?.expiresAt > Date.now()) return cached.value;
    plmSkuReadCache.delete(url);
    const entry = { force: Boolean(options.force), background: Boolean(options.background) };
    const requestOptions = options.force ? { cache: 'no-store' } : {};
    const read = options.background
      ? fetchPlmJsonRequest(url, { ...requestOptions, singleAttempt: true })
      : fetchPlmJson(url, requestOptions);
    entry.pending = read.then((payload) => {
      const status = [payload?.code, payload?.status].map(Number).find((value) => value >= 400 && value <= 599);
      if (!payload || payload.success === false || status) {
        const error = new Error(formatPlmApiMessage(payload?.msg || payload?.message) || 'PLM 商品数据请求失败');
        error.status = status;
        throw error;
      }
      if (plmSkuReadCache.get(url) === entry) {
        entry.value = payload;
        entry.expiresAt = Date.now() + PLM_SKU_READ_CACHE_MS;
        delete entry.pending;
        if (plmSkuReadCache.size > PLM_SKU_READ_CACHE_LIMIT) {
          for (const [key, value] of plmSkuReadCache) {
            if (!value.pending) plmSkuReadCache.delete(key);
            if (plmSkuReadCache.size <= PLM_SKU_READ_CACHE_LIMIT) break;
          }
        }
      }
      return payload;
    }).catch((error) => {
      if (plmSkuReadCache.get(url) === entry) plmSkuReadCache.delete(url);
      throw error;
    });
    plmSkuReadCache.set(url, entry);
    return entry.pending;
  }

  function findPlmSkuRow(rows, sku) {
    return rows.find((row) => String(row?.product_code || row?.productCode || row?.sku || row?.sku_code || row?.skuCode || row?.code || '')
      .trim().toUpperCase() === sku);
  }

  async function fetchPlmSkuProjectRow(sku, endpoint, options) {
    const payload = await readPlmSkuApi(endpoint + '?page=1&pageSize=20&product_codes=' + encodeURIComponent(sku), options);
    return findPlmSkuRow(getApiListItems(payload), sku);
  }

  function getPlmSkuProjectRowId(row) {
    return String(row?.id || row?.project_id || row?.chemical_id || row?.project_row_id || row?.projectRowId || '').trim();
  }

  function fetchPlmSkuProjectDetail(projectId, options) {
    return readPlmSkuApi('/api/ChemicalNew/GetProjectDetail?id=' + encodeURIComponent(projectId), options);
  }

  async function fetchPlmSkuProductRow(sku, options) {
    const key = String(sku || '').trim().toUpperCase();
    if (!key) return null;
    const payload = await readPlmSkuApi('/api/Product/GetProductList?page=1&pageSize=20&codes=' + encodeURIComponent(key), options);
    return findPlmSkuRow(getApiProductListItems(payload), key) || null;
  }

  function fetchPlmSkuProductContent(productId, versionId, categoryId, options) {
    return readPlmSkuApi('/api/Product/GetDetailContent?is_edit=false&product_id=' + encodeURIComponent(productId)
      + '&product_version_id=' + encodeURIComponent(versionId) + '&category_id=' + encodeURIComponent(categoryId), options);
  }

  function fetchPlmSkuProductInfo(productId, versionId, options) {
    return readPlmSkuApi('/api/Product/GetDetailInfo?product_id=' + encodeURIComponent(productId)
      + '&product_version_id=' + encodeURIComponent(versionId), options);
  }

  function getPlmProjectProductReference(project) {
    return {
      product_id: project?.product_id || project?.productId || '',
      product_version_id: project?.product_main_id || project?.product_version_id || project?.productVersionId || '',
      category_id: project?.category_id || project?.categoryId || '',
    };
  }

  function readPlmSkuProductContent(product, options) {
    const id = product?.product_id || product?.id;
    const version = product?.product_version_id || product?.product_main_id;
    if (!id || !version || !product.category_id) return null;
    return fetchPlmSkuProductContent(id, version, product.category_id, options);
  }
