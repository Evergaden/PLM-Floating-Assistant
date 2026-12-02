  const SKU_DIMENSION_BACKFILL_INTERVAL_MS = 3000;
  const SKU_DIMENSION_BACKFILL_RETRY_MS = 30 * 60 * 1000;
  const skuDimensionBackfill = { list: null, timer: 0, running: false, resumeAt: 0, attempts: new Map() };

  function hasCachedSkuDimensions(data) {
    if (!data) return false;
    const sizes = [data.productNums, data.plmProductNums, data.bottleNums];
    if (!data.materialDimensionUnitIssues?.package) sizes.push(data.packageNums);
    if (sizes.some((size) => Array.isArray(size) && size.length >= 2 && size.every((axis) => Number.isFinite(Number(axis)) && Number(axis) > 0))) {
      return true;
    }
    const textSizes = [
      data.materialDimensionUnitIssues?.package ? '' : data.packageSizeText,
      data.materialDimensionUnitIssues?.print ? '' : data.printSizeText,
    ];
    return textSizes.some((size) => String(size || '').split(/[;；]/).some((part) => {
      const axes = part.match(/\d+(?:\.\d+)?\s*(?:cm|mm)?(?:\s*[x×＊*]\s*\d+(?:\.\d+)?\s*(?:cm|mm)?)+/i)?.[0];
      return axes && axes.match(/\d+(?:\.\d+)?/g).every((axis) => Number(axis) > 0);
    }));
  }

  function getSkuDimensionBackfillSeed(sku) {
    const indexed = state.index.find((item) => item && item.sku === sku);
    const taskItem = state.homePlmTaskSearch?.items.get(sku);
    const cached = loadData(sku);
    const name = [cached?.name, taskItem?.name, indexed?.name].map(normalizeProductNameValue)
      .find((value) => value && value.toUpperCase() !== sku && value !== '未命名产品');
    if (!name || [cached, taskItem, indexed].some(hasCachedSkuDimensions)) return null;
    return { ...indexed, ...taskItem, ...cached, sku, name,
      projectRowId: cached?.projectRowId || taskItem?.projectRowId || indexed?.projectRowId || '' };
  }

  function canBackfillSkuDimensions() {
    return state.expanded && ['detail', 'parameterImage', 'sizeImage'].includes(state.view)
      && state.settings.collectionEnabled && location.hostname === 'plm.westmonth.com'
      && !isWestmonthLoginPage() && hasCurrentPrivacyConsent() && !document.hidden && navigator.onLine !== false
      && skuDimensionBackfill.list?.isConnected;
  }

  function scheduleSkuDimensionBackfill(list) {
    if (!skuDimensionBackfill.list) {
      document.addEventListener('visibilitychange', () => scheduleSkuDimensionBackfill());
      window.addEventListener('online', () => scheduleSkuDimensionBackfill());
    }
    if (list) skuDimensionBackfill.list = list;
    if (!canBackfillSkuDimensions() || skuDimensionBackfill.running || skuDimensionBackfill.timer) return;
    const delay = Math.max(650, skuDimensionBackfill.resumeAt - Date.now());
    skuDimensionBackfill.timer = window.setTimeout(runSkuDimensionBackfill, delay);
  }

  async function runSkuDimensionBackfill() {
    skuDimensionBackfill.timer = 0;
    if (!canBackfillSkuDimensions()) return;
    const now = Date.now();
    const list = skuDimensionBackfill.list;
    const skus = new Set([...list.querySelectorAll('.pfh-sku-scroll button[data-sku]')].map((button) => button.dataset.sku));
    const orderedSkus = skus.delete(state.selectedSku) ? [state.selectedSku, ...skus] : skus;
    for (const [sku, retryAt] of skuDimensionBackfill.attempts) {
      if (retryAt <= now) skuDimensionBackfill.attempts.delete(sku);
    }
    let seed = null;
    for (const sku of orderedSkus) {
      if (skuDimensionBackfill.attempts.has(sku)) continue;
      seed = getSkuDimensionBackfillSeed(sku);
      if (seed) break;
    }
    if (!seed) return;
    if (state.catalogSyncRunning || state.scanRunning || materialApiRefreshTasks.size || state.skuEditMode
      || state.homePlmTaskSearch?.status === 'loading') {
      skuDimensionBackfill.resumeAt = now + SKU_DIMENSION_BACKFILL_INTERVAL_MS;
      scheduleSkuDimensionBackfill();
      return;
    }
    skuDimensionBackfill.running = true;
    const generation = state.skuResultGeneration?.[seed.sku];
    try {
      const dimensions = await fetchSkuBackfillDimensions(seed);
      const latest = getSkuDimensionBackfillSeed(seed.sku);
      if (latest && dimensions && generation === state.skuResultGeneration?.[seed.sku]
        && state.settings.collectionEnabled && hasCurrentPrivacyConsent() && !materialApiRefreshTasks.has(seed.sku)) {
        saveData(seed.sku, { ...latest, ...dimensions, updatedAt: '', updatedAtMs: 0 }, {
          preserveSelection: true,
          suppressChangeTracking: true,
          suppressDataQuality: true,
        });
        const panel = skuDimensionBackfill.list.closest('#' + PANEL_ID);
        if (panel && canBackfillSkuDimensions() && state.selectedSku === seed.sku && state.view === 'detail'
          && !state.copywritingMode && !state.skuEditMode && !state.scanRunning && !state.openingProjectDetail) {
          renderDetail(panel);
        }
      }
      skuDimensionBackfill.attempts.set(seed.sku, Date.now() + SKU_DIMENSION_BACKFILL_RETRY_MS);
    } catch (error) {
      if (error.name !== 'AbortError') {
        skuDimensionBackfill.attempts.set(seed.sku, Date.now() + SKU_DIMENSION_BACKFILL_RETRY_MS);
        if ([401, 403, 429].includes(error.status)) skuDimensionBackfill.resumeAt = Date.now() + 5 * 60 * 1000;
      }
    } finally {
      skuDimensionBackfill.running = false;
      skuDimensionBackfill.resumeAt = Math.max(skuDimensionBackfill.resumeAt, Date.now() + SKU_DIMENSION_BACKFILL_INTERVAL_MS);
      scheduleSkuDimensionBackfill();
    }
  }

  async function fetchSkuBackfillDimensions(seed) {
    const { sku } = seed;
    const options = {
      background: true,
      beforeRead() {
        if (!canBackfillSkuDimensions() || state.catalogSyncRunning || state.scanRunning || materialApiRefreshTasks.size
          || state.homePlmTaskSearch?.status === 'loading') {
          const error = new Error('SKU dimension backfill paused');
          error.name = 'AbortError';
          throw error;
        }
      },
    };
    let projectId = getProjectIdForMaterialApi(seed);
    let projectRow;
    if (!projectId) {
      projectRow = await fetchPlmSkuProjectRow(sku, '/api/ChemicalNewAll/GetList', options);
      projectId = getPlmSkuProjectRowId(projectRow);
    }
    let project = projectRow;
    if (/^\d+$/.test(projectId)) {
      const payload = await fetchPlmSkuProjectDetail(projectId, options);
      const detail = getApiPayloadDataObject(payload);
      project = detail.project || projectRow;
      const packaging = extractApiMaterialPackaging(payload);
      if (hasCachedSkuDimensions(packaging)) {
        const { packageSizeText, packageSizeLabel, packageCode, packageNums, printSizeText, printSizeLabel,
          printCode, printRawText, isPrintedBagOuterPackage, hasInnerCard, isTubePrintMaterial, tubeSegmentText,
          tubeTailSealLengthValue, tailSealLengthValue, tubeDiameter, tubeBody, tubeSpecKey,
          materialDimensionUnitIssues, apiMaterialSource } = packaging;
        return { projectRowId: projectId, packageSizeText, packageSizeLabel, packageCode: packageCode || seed.packageCode, packageNums,
          printSizeText, printSizeLabel, printCode: printCode || seed.printCode, printRawText, isPrintedBagOuterPackage,
          hasInnerCard, isTubePrintMaterial, tubeSegmentText, tubeTailSealLengthValue, tailSealLengthValue,
          tubeDiameter, tubeBody, tubeSpecKey, materialDimensionUnitIssues, apiMaterialSource,
          packageSource: resolveApiMaterialPackageSource(seed, packaging) };
      }
    }
    const reference = getPlmProjectProductReference(project);
    const linkedContent = await readPlmSkuProductContent(reference, options)?.catch((error) => {
      if (Number(error.status) !== 404) throw error;
      return null;
    });
    if (linkedContent) {
      const linkedDimensions = getSkuBackfillProductDimensions(
        extractApiProductSnapshot({ ...project, ...reference }, null, linkedContent), seed,
      );
      if (hasCachedSkuDimensions(linkedDimensions)) return { ...linkedDimensions, projectRowId: projectId };
    }
    const product = await fetchPlmSkuProductRow(sku, options);
    if (!product) return null;
    const productId = product.product_id || product.id;
    const versionId = product.product_version_id || product.product_main_id;
    let snapshot = extractApiProductSnapshot(product, null, null);
    if (productId && versionId) {
      const content = await readPlmSkuProductContent(product, options);
      snapshot = extractApiProductSnapshot(product, null, content);
      if (!snapshot.productNums && !snapshot.outerPackageNums) {
        const info = await fetchPlmSkuProductInfo(productId, versionId, options);
        snapshot = extractApiProductSnapshot(product, info, content);
      }
    }
    const dimensions = getSkuBackfillProductDimensions(snapshot, seed);
    return hasCachedSkuDimensions(dimensions) ? { ...dimensions, projectRowId: projectId || seed.projectRowId } : null;
  }

  function getSkuBackfillProductDimensions(snapshot, seed) {
    const dimensions = { plmProductNums: snapshot.productNums };
    if (isApiSingleBottleProduct(snapshot, seed)) {
      Object.assign(dimensions, { singleBottle: true, bottleNums: snapshot.outerPackageNums });
    } else if (snapshot.outerPackageNums && isToyDimensionProduct({ ...seed, plmCategory: snapshot.plmCategory || seed.plmCategory })) {
      Object.assign(dimensions, { packageNums: snapshot.outerPackageNums, packageSizeText: snapshot.outerPackageSizeText, packageSource: 'plm-product-detail' });
    }
    return dimensions;
  }
