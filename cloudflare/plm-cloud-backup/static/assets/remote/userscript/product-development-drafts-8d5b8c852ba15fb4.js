(() => {

  function productDevelopmentPrefillHasValue(source, key) {
    return Boolean(source && typeof source === 'object' && Object.prototype.hasOwnProperty.call(source, key));
  }

  function productDevelopmentPrefillText(value, maxLength) {
    if (Array.isArray(value)) value = value.map((item) => productDevelopmentPrefillText(item, maxLength)).filter(Boolean).join(' / ');
    else if (value && typeof value === 'object') {
      if (productDevelopmentPrefillHasValue(value, 'displayValue')) value = value.displayValue;
      else if (productDevelopmentPrefillHasValue(value, 'label')) value = value.label;
      else if (productDevelopmentPrefillHasValue(value, 'value')) value = value.value;
    }
    return String(value === null || value === undefined ? '' : value)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .trim()
      .slice(0, maxLength || 12000);
  }

  function productDevelopmentPrefillLocalAttrValue(detail, definition) {
    const attrId = Number(definition && definition.attrId);
    const localValues = detail && detail.productDetailLocalValues && typeof detail.productDetailLocalValues === 'object'
      ? detail.productDetailLocalValues
      : {};
    const entry = Number.isFinite(attrId) && attrId > 0 ? localValues[attrId + '@1'] : null;
    if (entry && typeof entry === 'object') return productDevelopmentPrefillHasValue(entry, 'displayValue') && productDevelopmentPrefillText(entry.displayValue) ? entry.displayValue : entry.value;
    return undefined;
  }

  function productDevelopmentPrefillProductFieldValue(detail, definition) {
    if (definition && definition.key === 'specification') productDevelopmentSyncSpecificationFromCopy(detail);
    if (definition && ['firstPrice', 'secondPrice', 'thirdPrice'].includes(definition.key)) productDevelopmentSyncCostTierPrices(detail);
    if (definition && ['procurementPrice', 'costPrice'].includes(definition.key)) productDevelopmentSyncProcurementPrice(detail);
    if (definition && ['outerLength', 'outerWidth', 'outerHeight', 'outerVolume', 'standardPackingQuantity'].includes(definition.key)) {
      productDevelopmentSyncReworkOuterDimensions(detail);
      productDevelopmentRefreshDerivedDimensions(detail);
    }
    const localValue = productDevelopmentPrefillLocalAttrValue(detail, definition);
    if (localValue !== undefined) return localValue;
    const fields = productDevelopmentProductFieldCollections(detail);
    const attrId = Number(definition && definition.attrId);
    const field = fields.find((item) => item && (
      Number.isFinite(attrId) && attrId > 0 && Number(item.attrId) === attrId
      || String(item.key || '') === String(definition && definition.key || '')
    ));
    if (!field) return '';
    if (productDevelopmentPrefillText(field.displayValue)) return field.displayValue;
    return field.value === undefined ? '' : field.value;
  }

  function productDevelopmentSyncSpecificationFromCopy(detail) {
    if (!detail || !detail.sku) return;
    const sku = String(detail.sku).trim().toUpperCase();
    const review = typeof state !== 'undefined' && state.productDevelopmentReview && state.productDevelopmentReview.sku === sku
      ? state.productDevelopmentReview
      : typeof getProductDevelopmentReviewDraft === 'function' ? getProductDevelopmentReviewDraft(sku) : null;
    if (!review || String(review.sku || '').toUpperCase() !== sku) return;
    const text = review.editorDocument && typeof review.editorDocument.replacementEn === 'string'
      ? review.editorDocument.replacementEn
      : review.plainTextCopy || review.approvedPlainText || review.finalCopy || (review.items || []).map((item) => item.replacementEn || item.sourceText || '').join('\n');
    const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const amount = '(\\d+(?:\\.\\d+)?)\\s*(ml|kg|g|l|capsules?|tablets?|gummies|patch(?:es)?|pieces?|pcs?)\\b';
    const marked = lines.flatMap((line, index) => /\bnet\s*(?:content|contents|wt\.?|weight)\b|净含量/i.test(line) ? [line + ' ' + (lines[index + 1] || '')] : []);
    const candidates = marked.length ? marked : lines.filter((line) => new RegExp('^(?:NET\\s*(?:WT\\.?|CONTENTS?)\\s*[:：]?\\s*)?' + amount, 'i').test(line));
    const matches = candidates.map((line) => line.match(new RegExp('(?:^|[^a-z0-9.])' + amount, 'i'))).filter(Boolean).filter((match) => Number(match[1]) > 0);
    const contents = Array.from(new Set(matches.map((match) => {
      const unit = match[2].toLowerCase();
      const normalizedUnit = ['patch', 'patches', 'piece', 'pieces', 'pc', 'pcs'].includes(unit)
        ? 'PCS'
        : ({ l: 'L', capsules: '粒', capsule: '粒', tablets: '片', tablet: '片', gummies: '粒' }[unit] || unit);
      return Number(match[1]) + normalizedUnit;
    })));
    const fields = productDevelopmentProductFieldCollections(detail);
    const definition = { attrId: 119 };
    const previous = productDevelopmentPrefillLocalAttrValue(detail, definition);
    // A cleared/ambiguous source must not silently retain a previously derived value.
    const derivedBefore = detail.productDetailLocalValues && detail.productDetailLocalValues['119@1']?.source === '当前英文文案';
    if (contents.length !== 1 && !derivedBefore) return;
    const field = fields.find((item) => item.key === 'specification' || Number(item.attrId) === 119);
    const old = String(previous !== undefined ? previous : field && (field.displayValue || field.value) || '');
    const box = detail.materialDrafts && detail.materialDrafts.box;
    const hasBox = box && box.enabled !== false || (detail.bomRows || []).some((row) => /纸盒/.test(String(row.name || '') + ' ' + String(row.category || '')));
    const unit = hasBox ? '盒' : (old.match(/\/\s*(盒|瓶|袋|支|罐|包|套|个)/) || [])[1];
    const specification = contents.length === 1 ? contents[0] + (unit ? '/' + unit : '') : '';
    productDevelopmentRememberLocalProductField(detail, definition, specification, specification, '当前英文文案');
    fields.filter((item) => item.key === 'specification' || Number(item.attrId) === 119).forEach((item) => { item.value = specification; item.displayValue = specification; item.source = '当前英文文案'; });
  }

  function productDevelopmentSyncCostTierPrices(detail, scope) {
    if (!detail) return;
    const fields = productDevelopmentProductFieldCollections(detail);
    const costField = fields.find((field) => Number(field.attrId) === 153 || field.key === 'costPrice');
    const local = productDevelopmentPrefillLocalAttrValue(detail, { attrId: 153 });
    const raw = productDevelopmentPrefillText(local !== undefined ? local : costField && (costField.displayValue || costField.value)).replace(/,/g, '');
    const cost = raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0 ? Number(raw) : null;
    for (const [key, attrId, increase] of [['thirdPrice',156,2], ['secondPrice',155,3], ['firstPrice',154,4]]) {
      const value = cost === null ? '' : productDevelopmentRoundUnitPrice(cost + increase);
      productDevelopmentRememberLocalProductField(detail, { attrId }, value, value, '成本价自动计算');
      fields.filter((field) => Number(field.attrId) === attrId).forEach((field) => { field.value = value; field.displayValue = value; });
      if (scope) scope.querySelectorAll('[data-form-group="prefill"][data-form-key="' + key + '"]').forEach((input) => { input.value = value; input.closest('label')?.classList.toggle('is-missing', value === ''); });
    }
  }

  function productDevelopmentSyncProcurementPrice(detail, scope) {
    productDevelopmentApplyBomUnitPrice(detail);
    if (!detail) return;
    if (detail.productDetailProcurementPriceSource === 'manual') {
      productDevelopmentSyncDefaultCostPrice(detail, productDevelopmentPrefillLocalAttrValue(detail, { attrId: 152 }), scope);
      return;
    }
    const raw = productDevelopmentPrefillText(productDevelopmentProcurementFieldValue(detail, 'materialPrice')).replace(/,/g, '');
    if (raw === '' && !productDevelopmentPrefillHasValue(detail.productDetailLocalProcurement, 'materialPrice')) return;
    const unitPrice = productDevelopmentRoundUnitPrice(raw);
    const price = unitPrice !== '' ? (Number(unitPrice) + 0.5).toFixed(2) : '';
    const definition = { attrId: 152 };
    if (String(productDevelopmentPrefillLocalAttrValue(detail, definition) ?? '') !== price) {
      productDevelopmentRememberLocalProductField(detail, definition, price, price, '采购单价 + 0.5');
      productDevelopmentProductFieldCollections(detail).filter((field) => Number(field.attrId) === 152).forEach((field) => { field.value = price; field.displayValue = price; });
    }
    if (scope) scope.querySelectorAll('[data-form-group="prefill"][data-form-key="procurementPrice"]').forEach((input) => { input.value = price; });
    productDevelopmentSyncDefaultCostPrice(detail, price, scope);
  }

  function productDevelopmentSyncDefaultCostPrice(detail, price, scope) {
    const raw = productDevelopmentPrefillText(price).replace(/,/g, '');
    if (!detail || !raw || !Number.isFinite(Number(raw)) || Number(raw) < 0 || Number(raw) > 2.35) return;
    const existing = detail.productDetailLocalValues && detail.productDetailLocalValues['153@1'];
    if (existing && (!existing.source || existing.source === '手动成本价')) return;
    const definition = { attrId: 153 };
    if (String(productDevelopmentPrefillLocalAttrValue(detail, definition) ?? '') !== '4') {
      productDevelopmentRememberLocalProductField(detail, definition, '4', '4', '采购价默认成本');
      productDevelopmentProductFieldCollections(detail).filter((field) => Number(field.attrId) === 153 || field.key === 'costPrice').forEach((field) => { field.value = '4'; field.displayValue = '4'; });
    }
    if (scope) scope.querySelectorAll('[data-form-group="prefill"][data-form-key="costPrice"]').forEach((input) => { input.value = '4'; input.closest('label')?.classList.remove('is-missing'); });
    productDevelopmentSyncCostTierPrices(detail, scope);
  }

  function productDevelopmentIsEntryProductName(value) {
    return /[（(]\s*入口\s*[）)]/i.test(productDevelopmentPrefillText(value, 300));
  }

  function productDevelopmentEntryEnglishProductName(detail, task, meta) {
    const localPage1 = detail && detail.productDetailLocalPage1 && typeof detail.productDetailLocalPage1 === 'object'
      ? detail.productDetailLocalPage1
      : {};
    const localNames = detail && detail.productDetailLocalNames && typeof detail.productDetailLocalNames === 'object'
      ? detail.productDetailLocalNames
      : {};
    const names = [
      detail && detail.name,
      detail && detail.productNameCn,
      detail && detail.productNameEn,
      task && task.name,
      task && task.productName,
      task && task.productNameCn,
      task && task.productNameEn,
      meta && meta.productNameCn,
      meta && meta.productNameEn,
      localPage1.productNameCn,
      localPage1.productNameEn,
      localNames.productNameCn,
      localNames.productNameEn,
    ];
    return names.some(productDevelopmentIsEntryProductName) ? 'Dietary Supplement' : '';
  }

  function productDevelopmentPage1FieldValue(detail, key) {
    const localPage1 = detail && detail.productDetailLocalPage1 && typeof detail.productDetailLocalPage1 === 'object'
      ? detail.productDetailLocalPage1
      : {};
    const task = getProductDevelopmentTaskBySku(detail && detail.sku) || state.productDevelopmentSelectedTask || {};
    const meta = getProductDevelopmentTaskMeta(task, detail);
    const entryEnglishProductName = productDevelopmentEntryEnglishProductName(detail, task, meta);
    // The local product fields above the form are the visible source of these values.
    // Old page-1 edits can remain in cache, but must not mask newer local changes.
    if (['productNameCn', 'productNameEn', 'brand'].includes(key) && productDevelopmentPrefillHasValue(meta, key)) {
      if (key === 'brand') return productDevelopmentNormalizeBrandValue(meta[key]);
      return key === 'productNameEn' && entryEnglishProductName ? entryEnglishProductName : meta[key];
    }
    if (productDevelopmentPrefillHasValue(localPage1, key)) {
      if (key === 'categoryPath') return productDevelopmentNormalizeCategoryPathValue(localPage1[key]);
      if (key === 'brand') return productDevelopmentNormalizeBrandValue(localPage1[key]);
      if (key === 'productNameEn' && entryEnglishProductName) return entryEnglishProductName;
      return localPage1[key];
    }
    const info = detail && detail.productInfo && typeof detail.productInfo === 'object' ? detail.productInfo : {};
    const group = info.product_group && typeof info.product_group === 'object' ? info.product_group : {};
    if (key === 'categoryPath') return productDevelopmentNormalizeCategoryPathValue(detail && (detail.categoryName || info.category_name || task.plmCategory) || '');
    if (key === 'productNameCn') return detail && detail.productDetailLocalNames && productDevelopmentPrefillHasValue(detail.productDetailLocalNames, key)
      ? detail.productDetailLocalNames[key]
      : meta.productNameCn || detail && detail.productNameCn || '';
    if (key === 'productNameEn') return detail && detail.productDetailLocalNames && productDevelopmentPrefillHasValue(detail.productDetailLocalNames, key)
      ? entryEnglishProductName || detail.productDetailLocalNames[key]
      : entryEnglishProductName || meta.productNameEn || detail && detail.productNameEn || '';
    if (key === 'brand') return productDevelopmentNormalizeBrandValue(meta.brand || detail && detail.brand || info.brand_name || info.brandName || '');
    if (key === 'productGroupPath') return info.product_group_path || info.product_group_full_name || info.product_group_name || group.path || group.full_name || group.name || detail && detail.productGroupName || '';
    return '';
  }

  function productDevelopmentProcurementRow(detail) {
    const info = detail && detail.productInfo && typeof detail.productInfo === 'object' ? detail.productInfo : {};
    const candidates = [
      info.product_procure_infos,
      info.productProcureInfos,
      detail && detail.productProcureInfos,
      detail && detail.productProcureInfo,
    ];
    const row = candidates.find((value) => Array.isArray(value) && value.length) || candidates.find((value) => value && typeof value === 'object' && !Array.isArray(value));
    return Array.isArray(row) ? row[0] || {} : row && typeof row === 'object' ? row : {};
  }

  function productDevelopmentProcurementFieldValue(detail, key) {
    if (key === 'materialPrice') productDevelopmentApplyBomUnitPrice(detail);
    const local = detail && detail.productDetailLocalProcurement && typeof detail.productDetailLocalProcurement === 'object'
      ? detail.productDetailLocalProcurement
      : {};
    if (productDevelopmentPrefillHasValue(local, key)) {
      if (key === 'processType' && (!productDevelopmentPrefillText(local[key]) || (local[key] === '直采' && detail.productDetailProcurementProcessTypeSource !== 'manual'))) return PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT.processType;
      const legacyDefault = key === 'quantity' && String(local[key]) === '100'
        && detail.productDetailProcurementQuantitySource !== 'manual'
        && (detail.productDetailProcurementQuantitySource === 'default' || detail.productDevelopmentReworkLookup);
      return legacyDefault ? PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT.quantity : key === 'materialPrice' ? productDevelopmentRoundUnitPrice(local[key]) : local[key];
    }
    if (key === 'processType') return PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT.processType;
    if (key === 'quantity') return PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT.quantity;
    const row = productDevelopmentProcurementRow(detail);
    const candidates = {
      supplier: ['company_supplier_name', 'companySupplierName', 'supplier_name', 'supplierName', 'supplier', 'company_supplier_id'],
      processType: ['process_type_name', 'processTypeName', 'process_type', 'processType'],
      processFee: ['process_fee', 'processFee'],
      taxRate: ['tax_rate_name', 'taxRateName', 'tax_rate', 'taxRate', 'tax_rate_id'],
      quantity: ['quantity', 'purchase_quantity', 'purchaseQuantity'],
      materialPrice: ['material_price', 'materialPrice', 'unit_price', 'unitPrice'],
    }[key] || [];
    const sourceKey = candidates.find((candidate) => row[candidate] !== undefined && row[candidate] !== null && row[candidate] !== '');
    return sourceKey ? (key === 'materialPrice' ? productDevelopmentRoundUnitPrice(row[sourceKey]) : row[sourceKey]) : (PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT[key] || '');
  }

  function productDevelopmentRoundUnitPrice(value) {
    const text = String(value ?? '').trim().replace(/,/g, '');
    const number = Number(text);
    if (!text || !Number.isFinite(number) || number < 0) return '';
    return (Math.round((number + Number.EPSILON * Math.max(1, number)) * 100) / 100).toFixed(2);
  }

  function productDevelopmentApplyBomUnitPrice(detail) {
    const lookup = detail && detail.productDevelopmentReworkLookup;
    const referenceCode = productDevelopmentNormalizeReworkProductCode(lookup && lookup.code);
    const activeReferenceCode = productDevelopmentNormalizeReworkProductCode(detail && detail.reworkProductCode);
    if (detail && detail.productDetailProcurementPriceSource === 'reference'
      && lookup && lookup.status === 'ready'
      && referenceCode && referenceCode === activeReferenceCode
      && productDevelopmentReworkLookupNumber(lookup.data && lookup.data.procurementPrice) !== null) return;
    const rows = detail && Array.isArray(detail.bomRows) ? detail.bomRows : [];
    const materials = rows.filter((row) => Number(row.typeValue) === 2 && row.isPricing !== false && row.isPricing !== 0);
    if (!materials.length) return;
    let total = 0;
    for (const row of materials) {
      const price = String(row.price ?? '').trim();
      const usage = String(row.usage ?? '').trim();
      if (!price || !usage || !Number.isFinite(Number(price)) || !Number.isFinite(Number(usage)) || Number(price) < 0 || Number(usage) < 0) return;
      total += Number(price) * Number(usage);
    }
    const signature = JSON.stringify(materials.map((row) => [row.joinId, row.code, row.price, row.usage]));
    if (detail.productDetailBomPriceSignature === signature) return;
    detail.productDetailBomPriceSignature = signature;
    if (!detail.productDetailLocalProcurement) detail.productDetailLocalProcurement = {};
    const price = productDevelopmentRoundUnitPrice(total);
    if (String(detail.productDetailLocalProcurement.materialPrice ?? '') !== price) detail.productDetailProcurementPriceSource = 'default';
    detail.productDetailLocalProcurement.materialPrice = price;
  }

  // Fixed lists observed in the logged-in PLM drawer on 2026-11-13. Supplier choices use its live search API.
  function productDevelopmentPrefillOptions(field, detail) {
    const fixed = {
      processType: ['直采', '来料加工', '仅加工'],
      taxRate: ['不含税', '0.00%', '1.00%', '1.50%', '2.00%', '3.00%', '4.00%', '5.00%', '6.00%', '6.50%', '7.00%', '7.50%', '8.00%', '8.50%', '9.00%', '10.00%', '11.00%', '12.00%', '13.00%'],
      productProductionLine: ['软管', '针管', '牙胶', '膏霜灌装', '水类灌装', '粉末类', '蜡基类', '其他手工', '鼻通', '粉底'],
    };
    const fromPlm = detail && detail.prefillOptions && detail.prefillOptions[field.attrId];
    return Array.isArray(fromPlm) && fromPlm.length ? fromPlm : (fixed[field.key] || []).map((label) => ({ label, value: label }));
  }

  function productDevelopmentAttributeOptions(attr) {
    const list = (value) => { if (Array.isArray(value)) return value; try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch (_) { return []; } };
    return list(attr.option_list_json).concat(list(attr.multi_attr_value_options_json).flatMap((group) => list(group.options))).map((option) => ({
      value: option.value === undefined ? option.id : option.value,
      label: String((option.option_label_list || []).find((item) => Number(item.language_id) === 1)?.label || (option.option_label_list || [])[0]?.label || option.mult_attr_value_name || option.label || option.value || ''),
    })).filter((option) => option.value !== undefined && option.label);
  }

  function productDevelopmentSearchSuppliers(input) {
    window.clearTimeout(input.pfhSupplierTimer);
    const query = String(input.value || '').trim();
    const sku = input.getAttribute('data-form-sku');
    const detail = state.productDevelopmentTaskFormData && state.productDevelopmentTaskFormData[sku];
    if (!detail) return;
    input.pfhSupplierQuery = query;
    input.pfhSupplierTimer = window.setTimeout(async () => {
      try {
        input.setAttribute('aria-busy', 'true');
        const payload = await fetchPlmJson('/api/ProjectFormData/GetSrmSupplierDataSourceList?page=1&pageSize=20&status=1&name=' + encodeURIComponent(query));
        if (payload && payload.success === false) throw new Error('供应商查询失败');
        if (!input.isConnected || input.pfhSupplierQuery !== query || state.productDevelopmentTaskFormData[sku] !== detail) return;
        const list = payload && payload.data && payload.data.list;
        detail.productDevelopmentSupplierOptions = (Array.isArray(list) ? list : []).map((item) => ({ label: String(item.company_supplier_name || ''), value: item.company_supplier_id })).filter((item) => item.label && item.value);
        const datalist = document.getElementById(input.getAttribute('list'));
        if (datalist) datalist.innerHTML = detail.productDevelopmentSupplierOptions.map((item) => '<option value="' + escapeHtml(item.label) + '"></option>').join('');
        input.title = detail.productDevelopmentSupplierOptions.length ? '请从候选供应商中选择' : '没有匹配的供应商';
        if (detail.productDevelopmentSupplierOptions.some((item) => item.label === input.value)) productDevelopmentHandleChange({ target: input });
      } catch (_) {
        if (input.isConnected && input.pfhSupplierQuery === query) input.title = '供应商查询失败，请重新输入后重试';
      } finally { if (input.pfhSupplierQuery === query) input.removeAttribute('aria-busy'); }
    }, 250);
  }

  function productDevelopmentApplyProductDetailLocalValues(detail) {
    if (!detail || typeof detail !== 'object') return detail;
    productDevelopmentSyncReworkOuterDimensions(detail);
    productDevelopmentRefreshDerivedDimensions(detail);
    productDevelopmentSyncSpecificationFromCopy(detail);
    const localValues = detail.productDetailLocalValues && typeof detail.productDetailLocalValues === 'object'
      ? detail.productDetailLocalValues
      : {};
    Object.keys(localValues).forEach((key) => {
      const item = localValues[key];
      if (!item || typeof item !== 'object') return;
      const match = key.match(/^(\d+)@(\d+)$/);
      if (!match) return;
      const attrId = Number(match[1]);
      const languageId = Number(match[2]);
      productDevelopmentSetProductAttrValue(detail, attrId, languageId, item.value);
      productDevelopmentProductFieldCollections(detail).filter((field) => Number(field && field.attrId) === attrId).forEach((field) => {
        field.value = productDevelopmentCloneValue(item.value);
        field.displayValue = productDevelopmentCleanText(item.displayValue !== undefined ? item.displayValue : item.value, 800);
        field.status = field.displayValue ? '已填写（本地）' : '待补充';
        field.source = field.displayValue ? '本地人工填写（未写入）' : '待人工补充';
      });
    });
    return detail;
  }

  function productDevelopmentRememberLocalProductField(detail, field, value, displayValue, source) {
    const attrId = Number(field && field.attrId);
    if (!detail || !Number.isFinite(attrId) || attrId <= 0) return false;
    const languageId = 1;
    if (!detail.productDetailLocalValues || typeof detail.productDetailLocalValues !== 'object') detail.productDetailLocalValues = Object.create(null);
    detail.productDetailLocalValues[attrId + '@' + languageId] = {
      value: productDevelopmentCloneValue(value),
      displayValue: productDevelopmentCleanText(displayValue !== undefined ? displayValue : value, 800),
      source: productDevelopmentCleanText(source, 80),
    };
    productDevelopmentSetProductAttrValue(detail, attrId, languageId, value);
    return true;
  }

  function productDevelopmentReworkLookupState(detail) {
    const source = detail && detail.productDevelopmentReworkLookup && typeof detail.productDevelopmentReworkLookup === 'object'
      ? detail.productDevelopmentReworkLookup
      : {};
    const data = source.data && typeof source.data === 'object'
      ? source.data
      : (source.procurementPrice !== undefined ? source : null);
    return {
      status: ['loading', 'ready', 'error'].includes(String(source.status || '')) ? String(source.status) : 'idle',
      code: productDevelopmentNormalizeReworkProductCode(source.code),
      message: productDevelopmentPrefillText(source.message, 800),
      updatedAt: Number(source.updatedAt) || 0,
      data,
    };
  }


  function productDevelopmentClearReworkLocalProductFields(detail) {
    if (!detail || !detail.productDetailLocalValues || typeof detail.productDetailLocalValues !== 'object') return;
    const attrIds = PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS.map((definition) => Number(definition.attrId))
      .concat([301, 457, 522, 587, 652, 717, 1183]);
    Array.from(new Set(attrIds)).forEach((attrId) => {
      const key = attrId + '@1';
      const entry = detail.productDetailLocalValues[key];
      if (entry && ['返工编码 API', '对标编码 API'].includes(entry.source)) delete detail.productDetailLocalValues[key];
    });
  }

  function productDevelopmentApplyReworkProductLookup(detail, lookup) {
    if (!detail || !lookup || typeof lookup !== 'object') return null;
    const referenceLabel = productDevelopmentReferenceLabel(detail);
    const packing = productDevelopmentReworkLookupPacking(detail, lookup);
    const enriched = {
      ...productDevelopmentCloneValue(lookup),
      standardPackingQuantity: packing.quantity,
      standardPackingSource: packing.source,
      unitDimensions: packing.unitDimensions,
    };
    productDevelopmentClearReworkLocalProductFields(detail);
    const preserveManualPrice = detail.productDetailProcurementPriceSource === 'manual';
    const setField = (key, value, displayValue) => {
      if (!productDevelopmentReworkLookupValuePresent(value) && !productDevelopmentReworkLookupValuePresent(displayValue)) return false;
      const definition = PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS.find((item) => item.key === key);
      if (!definition) return false;
      const rawValue = productDevelopmentReworkLookupValuePresent(value) ? value : displayValue;
      const textValue = productDevelopmentPrefillText(productDevelopmentReworkLookupValuePresent(displayValue) ? displayValue : rawValue, 800);
      productDevelopmentRememberLocalProductField(detail, definition, rawValue, textValue, referenceLabel + '编码 API');
      productDevelopmentProductFieldCollections(detail).filter((field) => Number(field && field.attrId) === Number(definition.attrId)).forEach((field) => {
        field.value = productDevelopmentCloneValue(rawValue);
        field.displayValue = textValue;
        field.status = '已预填（' + referenceLabel + '编码）';
        field.source = referenceLabel + '编码 API';
      });
      return true;
    };
    setField('specification', enriched.specification, enriched.specification);
    setField('roughWeight', enriched.roughWeight, enriched.roughWeight);
    setField('outerLength', enriched.outerLength, enriched.outerLength);
    setField('outerWidth', enriched.outerWidth, enriched.outerWidth);
    setField('outerHeight', enriched.outerHeight, enriched.outerHeight);
    setField('outerVolume', enriched.outerVolume, enriched.outerVolume);
    productDevelopmentSyncReworkOuterDimensions(detail, enriched);
    setField('productProductionLine', enriched.productLineValue, enriched.productLine);
    setField('minimumOrderQuantity', '1000', '1000');
    if (!preserveManualPrice) setField('procurementPrice', enriched.procurementPrice, enriched.procurementPrice);
    setField('costPrice', enriched.costPrice, enriched.costPrice);
    setField('firstPrice', enriched.firstPrice, enriched.firstPrice);
    setField('secondPrice', enriched.secondPrice, enriched.secondPrice);
    setField('thirdPrice', enriched.thirdPrice, enriched.thirdPrice);
    setField('standardPackingQuantity', enriched.standardPackingQuantity, enriched.standardPackingQuantity);
    if (!detail.productDetailLocalProcurement || typeof detail.productDetailLocalProcurement !== 'object') detail.productDetailLocalProcurement = Object.create(null);
    const quantity = productDevelopmentProcurementFieldValue(detail, 'quantity');
    Object.assign(detail.productDetailLocalProcurement, {
      ...PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT,
      quantity,
      materialPrice: preserveManualPrice
        ? productDevelopmentProcurementFieldValue(detail, 'materialPrice')
        : enriched.procurementPrice,
    });
    if (detail.productDetailProcurementQuantitySource !== 'manual') detail.productDetailProcurementQuantitySource = 'default';
    detail.reworkProductCode = enriched.code;
    detail.productDevelopmentReworkLookup = {
      ...(detail.productDevelopmentReworkLookup || {}),
      status: 'ready',
      code: enriched.code,
      updatedAt: Date.now(),
      data: productDevelopmentCloneValue(enriched),
    };
    if (!preserveManualPrice) detail.productDetailProcurementPriceSource = 'reference';
    if (Array.isArray(detail.bomRows) && detail.bomRows.length) {
      delete detail.productDetailBomPriceSignature;
      productDevelopmentSyncProcurementPrice(detail);
    }
    productDevelopmentMarkProductDetailDirty(detail);
    return enriched;
  }

  function productDevelopmentRememberLocalProductName(detail, key, value) {
    if (!detail || !['productNameCn', 'productNameEn'].includes(key)) return false;
    if (!detail.productDetailLocalNames || typeof detail.productDetailLocalNames !== 'object') detail.productDetailLocalNames = {};
    detail.productDetailLocalNames[key] = productDevelopmentCleanText(value, 180);
    const languageId = key === 'productNameEn' ? 2 : 1;
    const languageConfig = Array.isArray(detail.productInfo && detail.productInfo.language_config)
      ? detail.productInfo.language_config
      : [];
    let language = languageConfig.find((item) => Number(item && item.language_id) === languageId);
    if (!language) {
      language = { language_id: languageId, product_name: '', product_remark: null };
      languageConfig.push(language);
    }
    language.product_name = detail.productDetailLocalNames[key];
    detail.productInfo = detail.productInfo && typeof detail.productInfo === 'object' ? detail.productInfo : {};
    detail.productInfo.language_config = languageConfig;
    return true;
  }

  function productDevelopmentMarkProductDetailDirty(detail) {
    if (!detail) return;
    detail.productDetailDraftDirty = true;
    detail.productDetailSaveState = 'dirty';
    detail.productDetailPlmSaveState = '';
    detail.productDetailPlmSaveMessage = '';
    detail.cacheSource = 'local-cache';
  }

  function productDevelopmentReadonlyOptionLabel(attr, rawValue) {
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    const labels = [];
    const options = Array.isArray(attr && attr.option_list_json) ? attr.option_list_json : [];
    const multiGroups = Array.isArray(attr && attr.multi_attr_value_options_json) ? attr.multi_attr_value_options_json : [];
    const multiOptions = multiGroups.flatMap((group) => Array.isArray(group && group.options) ? group.options : []);
    values.forEach((value) => {
      const key = String(value);
      const option = options.find((item) => String(item && item.value) === key);
      const multi = multiOptions.find((item) => String(item && (item.id !== undefined ? item.id : item.value)) === key);
      const optionLabel = option && Array.isArray(option.option_label_list) && option.option_label_list[0] && option.option_label_list[0].label;
      labels.push(String(optionLabel || multi && multi.mult_attr_value_name || value || '').trim());
    });
    return labels.filter(Boolean).join('、');
  }

  function productDevelopmentOrganizationDefaultForDefinition(definition, attr) {
    const key = String(definition && definition.key || '').trim();
    const fallback = PRODUCT_DEVELOPMENT_ORGANIZATION_DEFAULTS[key]
      || Object.values(PRODUCT_DEVELOPMENT_ORGANIZATION_DEFAULTS).find((item) => Number(item.attrId) === Number(definition && definition.attrId)
        || item.label === String(definition && definition.label || '').trim());
    if (!fallback) return null;
    let options = attr && attr.option_list_json;
    if (typeof options === 'string') {
      try { options = JSON.parse(options); } catch (error) { options = []; }
    }
    const defaultOption = (Array.isArray(options) ? options : []).find((option) => option && (
      option.is_def === true || option.is_default === true || option.isDefault === true
    ));
    const rawValue = defaultOption && defaultOption.value !== undefined ? defaultOption.value : fallback.value;
    const optionLabel = defaultOption && Array.isArray(defaultOption.option_label_list)
      ? defaultOption.option_label_list.find((item) => Number(item && item.language_id || 1) === 1) || defaultOption.option_label_list[0]
      : null;
    return {
      ...fallback,
      value: Array.isArray(rawValue) ? rawValue.slice() : [rawValue],
      displayValue: productDevelopmentCleanText(optionLabel && optionLabel.label || fallback.displayValue, 100),
      source: defaultOption ? 'PLM 默认选项' : 'HAR 默认选项',
    };
  }


  function productDevelopmentOrganizationDefaults(attrs) {
    return Object.keys(PRODUCT_DEVELOPMENT_ORGANIZATION_DEFAULTS).map((key) => {
      const definition = PRODUCT_DEVELOPMENT_ORGANIZATION_DEFAULTS[key];
      const attr = (Array.isArray(attrs) ? attrs : []).find((item) => Number(item && item.attr_id) === Number(definition.attrId)
        || String(item && item.variable_name || '') === key);
      return productDevelopmentOrganizationDefaultForDefinition(definition, attr);
    }).filter(Boolean);
  }

  function productDevelopmentReadonlyValueText(value, attr) {
    if (value === null || value === undefined || value === '') return '';
    if (Array.isArray(value)) {
      const label = productDevelopmentReadonlyOptionLabel(attr, value);
      return label || value.map((item) => productDevelopmentReadonlyValueText(item, attr)).filter(Boolean).join('、');
    }
    if (typeof value === 'object') {
      const fileName = value.file_name || value.fileName || value.original_file_name || value.originalFileName;
      if (fileName) return String(fileName);
      return Object.values(value).map((item) => productDevelopmentReadonlyValueText(item, attr)).filter(Boolean).join('、');
    }
    const text = String(value).replace(/\r\n?/g, '\n').trim();
    if (!text || text === '[]' || text === '{}') return '';
    return text.length > 800 ? text.slice(0, 800) + '…' : text;
  }

  function productDevelopmentReadonlyDimensionText(value) {
    const text = productDevelopmentCleanText(value, 200);
    const match = text.match(/(\d+(?:\.\d+)?)\s*(?:x|×|\*)\s*(\d+(?:\.\d+)?)\s*(?:x|×|\*)\s*(\d+(?:\.\d+)?)/i);
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
  }

  function productDevelopmentNormalizeReworkProductCode(value) {
    return String(value || '').trim().toUpperCase();
  }

  function productDevelopmentReworkLookupValuePresent(value) {
    return value !== null && value !== undefined && value !== '' && Boolean(productDevelopmentPrefillText(value));
  }

  function productDevelopmentReworkLookupNumber(value) {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    const number = Number(String(value).replace(/,/g, '').trim());
    return Number.isFinite(number) ? number : null;
  }

  function productDevelopmentReworkLookupValue(source, keys) {
    if (!source || typeof source !== 'object') return undefined;
    const candidates = Array.isArray(keys) ? keys : [keys];
    for (const key of candidates) {
      const name = String(key || '').trim();
      if (!name || !Object.prototype.hasOwnProperty.call(source, name)) continue;
      const value = source[name];
      if (productDevelopmentReworkLookupValuePresent(value)) return value;
    }
    return undefined;
  }

  function productDevelopmentReworkLookupAttr(attrs, attrId, key) {
    return (Array.isArray(attrs) ? attrs : []).find((item) => Number(item && item.attr_id) === Number(attrId)
      || String(item && item.variable_name || '') === String(key || '')) || null;
  }

  function productDevelopmentReworkLookupField(attrs, source, attrId, key, fallbackKeys) {
    const attr = productDevelopmentReworkLookupAttr(attrs, attrId, key);
    let raw = attr ? productDevelopmentReadonlyAttrValue(attr, 1) : undefined;
    if (!productDevelopmentReworkLookupValuePresent(raw)) raw = productDevelopmentReworkLookupValue(source, fallbackKeys || [key]);
    const displayValue = attr
      ? productDevelopmentReadonlyValueText(raw, attr)
      : productDevelopmentPrefillText(raw, 800);
    return {
      attr,
      value: productDevelopmentCloneValue(raw),
      displayValue,
    };
  }

  function productDevelopmentReworkLookupDimensions(value) {
    if (Array.isArray(value)) {
      const direct = value.slice(0, 3).map(productDevelopmentReworkLookupNumber);
      if (direct.length === 3 && direct.every((item) => item !== null && item > 0)) return direct;
    } else if (value && typeof value === 'object') {
      const direct = ['length', 'width', 'height'].map((key) => productDevelopmentReworkLookupNumber(value[key]));
      if (direct.every((item) => item !== null && item > 0)) return direct;
    }
    const parsed = productDevelopmentReadonlyDimensionText(productDevelopmentPrefillText(value, 240));
    return parsed && parsed.every((item) => Number.isFinite(item) && item > 0) ? parsed : null;
  }

  function productDevelopmentReworkLookupObjectDimensions(source, keyGroups) {
    const values = (Array.isArray(keyGroups) ? keyGroups : []).map((keys) => productDevelopmentReworkLookupValue(source, keys));
    const dimensions = values.map(productDevelopmentReworkLookupNumber);
    return dimensions.length === 3 && dimensions.every((item) => item !== null && item > 0) ? dimensions : null;
  }

  function productDevelopmentReworkLookupPackagingType(specification) {
    const text = String(specification || '').replace(/\s+/g, '');
    if (/(?:\/|／)盒/.test(text)) return 'box';
    if (/(?:\/|／)瓶/.test(text)) return 'bottle';
    return '';
  }

  function productDevelopmentReworkLookupPaperBoxDimensions(detail) {
    const draft = detail && detail.materialDrafts && detail.materialDrafts.box;
    if (draft && draft.enabled !== false) {
      const dimensions = productDevelopmentReworkLookupObjectDimensions(draft, [
        ['length'], ['width'], ['height'],
      ]) || productDevelopmentReworkLookupDimensions(draft.specification);
      if (dimensions) return dimensions;
    }
    const rows = detail && Array.isArray(detail.bomRows) ? detail.bomRows : [];
    for (const row of rows) {
      if (!row || !(/纸盒/.test(String((row.name || '') + (row.category || '') + (row.specification || '')))
        || productDevelopmentMaterialRowKind(row) === 'box')) continue;
      const dimensions = productDevelopmentReworkLookupObjectDimensions(row, [
        ['length', 'material_length', 'materialLength'],
        ['width', 'material_width', 'materialWidth'],
        ['height', 'material_height', 'materialHeight'],
      ]) || productDevelopmentReworkLookupDimensions(row.specification);
      if (dimensions) return dimensions;
    }
    return null;
  }

  function productDevelopmentSyncReworkOuterDimensions(detail, lookupOverride, scope) {
    if (!detail) return false;
    const lookup = lookupOverride || productDevelopmentReworkLookupState(detail).data;
    const draft = detail.materialDrafts && detail.materialDrafts.box;
    const draftDimensions = draft && draft.enabled !== false
      ? ['length', 'width', 'height'].map((key) => productDevelopmentReworkLookupNumber(draft[key])) : null;
    const hasPartialDraft = draftDimensions && draftDimensions.some((value) => value !== null && value > 0)
      && !draftDimensions.every((value) => value !== null && value > 0);
    const dimensions = hasPartialDraft ? draftDimensions : productDevelopmentReworkLookupPaperBoxDimensions(detail);
    if (!dimensions && !lookup) return false;
    const keys = ['outerLength', 'outerWidth', 'outerHeight', 'outerVolume'];
    const complete = dimensions && dimensions.every((value) => value !== null && value > 0);
    const values = dimensions ? dimensions.concat(complete ? Number((dimensions[0] * dimensions[1] * dimensions[2]).toFixed(2)) : null) : keys.map((key) => lookup[key]);
    const referenceLabel = productDevelopmentReferenceLabel(detail);
    const source = dimensions ? 'BOM 纸盒尺寸' : referenceLabel + '编码 API';
    let changed = false;
    keys.forEach((key, index) => {
      const value = values[index];
      if (!productDevelopmentReworkLookupValuePresent(value)) return;
      const definition = PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS.find((item) => item.key === key);
      if (!definition) return;
      const entry = detail.productDetailLocalValues && detail.productDetailLocalValues[definition.attrId + '@1'];
      if (entry && (!entry.source || /manual|人工/.test(entry.source))) return;
      // Without a box, preserve manual outer dimensions; only undo our own override.
      if (!dimensions && (!entry || entry.source !== 'BOM 纸盒尺寸')) return;
      if (entry && entry.source === source && String(entry.value) === String(value)) return;
      const text = productDevelopmentPrefillText(value, 800);
      productDevelopmentRememberLocalProductField(detail, definition, value, text, source);
      productDevelopmentProductFieldCollections(detail).filter((field) => Number(field && field.attrId) === Number(definition.attrId)).forEach((field) => {
        field.value = productDevelopmentCloneValue(value);
        field.displayValue = text;
        field.status = dimensions ? '已预填（BOM 纸盒）' : '已预填（' + referenceLabel + '编码）';
        field.source = source;
      });
      if (scope && scope.querySelectorAll) scope.querySelectorAll('[data-form-group="prefill"][data-form-key="' + key + '"]').forEach((input) => {
        input.value = text;
        const label = input.closest('.pfh-product-development-form-field');
        if (label) label.classList.toggle('is-missing', !text);
      });
      changed = true;
    });
    if (changed) productDevelopmentMarkProductDetailDirty(detail);
    return changed;
  }

  function productDevelopmentRefreshDerivedDimensions(detail, scope) {
    if (!detail) return;
    const fields = productDevelopmentProductFieldCollections(detail);
    const dimensions = ['outerLength', 'outerWidth', 'outerHeight'].map((key) => {
      const definition = PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS.find((item) => item.key === key);
      const local = productDevelopmentPrefillLocalAttrValue(detail, definition);
      const field = fields.find((item) => item.key === key || definition && Number(item.attrId) === Number(definition.attrId));
      return productDevelopmentReworkLookupNumber(local !== undefined ? local : field && (field.value === undefined ? field.displayValue : field.value));
    });
    const complete = dimensions.every((value) => value !== null && value > 0);
    const recommendation = complete ? calculateLocalPackRecommendation(dimensions.join('x')) : null;
    const values = {
      outerVolume: complete ? Number((dimensions[0] * dimensions[1] * dimensions[2]).toFixed(2)) : '',
      standardPackingQuantity: complete ? recommendation && recommendation.packCount || 0 : '',
    };
    Object.entries(values).forEach(([key, value]) => {
      const definition = PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS.find((item) => item.key === key);
      if (!definition) return;
      productDevelopmentRememberLocalProductField(detail, definition, value, String(value), '长宽高实时计算');
      fields.filter((item) => Number(item.attrId) === Number(definition.attrId)).forEach((item) => {
        item.value = value; item.displayValue = String(value); item.source = '长宽高实时计算';
      });
      if (scope && scope.querySelectorAll) scope.querySelectorAll('[data-form-group="prefill"][data-form-key="' + key + '"]').forEach((input) => {
        input.value = String(value);
        const label = input.closest('.pfh-product-development-form-field');
        if (label) label.classList.toggle('is-missing', value === '');
      });
    });
  }

  function productDevelopmentReworkLookupUnitDimensions(detail, lookup) {
    const paperBoxDimensions = productDevelopmentReworkLookupPaperBoxDimensions(detail);
    if (paperBoxDimensions && lookup && lookup.packagingType !== 'bottle') {
      return { dimensions: paperBoxDimensions, source: '纸盒尺寸' };
    }
    return {
      dimensions: lookup && Array.isArray(lookup.outerDimensions) ? lookup.outerDimensions.slice() : null,
      source: productDevelopmentReferenceLabel(detail) + '产品外长宽高',
    };
  }

  function productDevelopmentReworkLookupPackingCount(cartonDimensions, unitDimensions) {
    if (!Array.isArray(cartonDimensions) || cartonDimensions.length !== 3 || !Array.isArray(unitDimensions) || unitDimensions.length !== 3) return null;
    if (!cartonDimensions.every((item) => Number.isFinite(Number(item)) && Number(item) > 0)
      || !unitDimensions.every((item) => Number.isFinite(Number(item)) && Number(item) > 0)) return null;
    const permutations = [
      [0, 1, 2], [0, 2, 1], [1, 0, 2],
      [1, 2, 0], [2, 0, 1], [2, 1, 0],
    ];
    let maximum = 0;
    permutations.forEach((permutation) => {
      const count = cartonDimensions.reduce((total, carton, index) => total * Math.floor(Number(carton) / Number(unitDimensions[permutation[index]])), 1);
      if (Number.isFinite(count) && count > maximum) maximum = count;
    });
    return maximum > 0 ? maximum : null;
  }

  function productDevelopmentReworkLookupPacking(detail, lookup) {
    const unit = productDevelopmentReworkLookupUnitDimensions(detail, lookup);
    const calculated = productDevelopmentReworkLookupPackingCount(lookup && lookup.cartonDimensions, unit.dimensions);
    if (calculated) return { quantity: calculated, source: unit.source + ' × 箱规', unitDimensions: unit.dimensions };
    const fallback = productDevelopmentReworkLookupNumber(lookup && lookup.sourceStandardPackingQuantity);
    return {
      quantity: fallback && fallback > 0 ? fallback : '',
      source: fallback && fallback > 0 ? productDevelopmentReferenceLabel(detail) + '产品原标准装箱数（未取得可计算尺寸）' : '待补充箱规或尺寸',
      unitDimensions: unit.dimensions,
    };
  }

  function productDevelopmentReworkLookupCheckPayload(payload, label) {
    if (payload && payload.success === false) {
      const message = typeof formatPlmApiMessage === 'function'
        ? formatPlmApiMessage(payload.msg) || formatPlmApiMessage(payload.message)
        : String(payload.msg || payload.message || '');
      throw new Error(message || label + '接口返回失败');
    }
    return payload;
  }

  async function productDevelopmentFetchReworkProductData(code, detail, task) {
    const normalizedCode = productDevelopmentNormalizeReworkProductCode(code);
    const referenceLabel = productDevelopmentReferenceLabel(detail, task);
    if (!normalizedCode) throw new Error('请先填写' + referenceLabel + '产品编码');
    const listPayload = productDevelopmentReworkLookupCheckPayload(
      await fetchPlmJson('/api/Product/GetProductList?page=1&pageSize=20&codes=' + encodeURIComponent(normalizedCode)),
      referenceLabel + '产品查询',
    );
    const list = productDevelopmentReadonlyList(listPayload);
    const exactProduct = (Array.isArray(list) ? list : []).find((item) => [
      item && item.code,
      item && item.style_code,
      item && item.product_code,
      item && item.jst_old_code,
    ].some((value) => productDevelopmentNormalizeReworkProductCode(value) === normalizedCode));
    const product = exactProduct || (Array.isArray(list) && list.length === 1 ? list[0] : null);
    if (!product) throw new Error('PLM 中没有找到' + referenceLabel + '产品编码“' + normalizedCode + '”');
    const productId = String(productDevelopmentReworkLookupValue(product, ['product_id', 'productId', 'product_main_id', 'productMainId']) || '').trim();
    const productVersionId = String(productDevelopmentReworkLookupValue(product, ['product_version_id', 'productVersionId', 'version_id', 'versionId']) || '').trim();
    const categoryId = String(productDevelopmentReworkLookupValue(product, ['category_id', 'categoryId']) || '').trim();
    if (!/^\d+$/.test(productId) || !/^\d+$/.test(productVersionId) || !/^\d+$/.test(categoryId)) {
      throw new Error(referenceLabel + '产品“' + normalizedCode + '”缺少产品版本或类目 ID');
    }
    const referenceProjectId = String(productDevelopmentReworkLookupValue(product, ['project_id', 'projectId']) || '').trim();
    const readReferenceBom = !productDevelopmentIsSupplement(detail, task) && /^\d+$/.test(referenceProjectId)
      ? productDevelopmentReadBomRows(referenceProjectId).then((rows) => ({ rows, status: 'ready' })).catch(() => ({ rows: [], status: 'error' }))
      : Promise.resolve({ rows: [], status: 'unavailable' });
    const [pricePayload, contentPayload, referenceBom] = await Promise.all([
      fetchPlmJson('/api/Product/GetProductPriceInfo?type=1&product_version_id=' + encodeURIComponent(productVersionId))
        .then((payload) => productDevelopmentReworkLookupCheckPayload(payload, referenceLabel + '采购价查询')),
      fetchPlmJson('/api/Product/GetDetailContent?is_edit=true&product_id=' + encodeURIComponent(productId) + '&category_id=' + encodeURIComponent(categoryId) + '&product_version_id=' + encodeURIComponent(productVersionId))
        .then((payload) => productDevelopmentReworkLookupCheckPayload(payload, referenceLabel + '产品详情查询')),
      readReferenceBom,
    ]);
    const attrs = productDevelopmentReadonlyAttrs(contentPayload);
    if (!attrs.length) throw new Error(referenceLabel + '产品“' + normalizedCode + '”没有读取到建品详情字段');
    const priceData = productDevelopmentReadonlyPayloadData(pricePayload) || {};
    const priceFromApi = productDevelopmentReworkLookupValue(priceData, ['procurement_price', 'procurementPrice', 'purchase_price', 'purchasePrice']);
    const priceFromProduct = productDevelopmentReworkLookupValue(product, ['procurement_price', 'procurementPrice', 'purchase_price', 'purchasePrice']);
    const procurementPrice = productDevelopmentReworkLookupNumber(priceFromApi) !== null
      ? productDevelopmentReworkLookupNumber(priceFromApi)
      : productDevelopmentReworkLookupNumber(priceFromProduct);
    if (procurementPrice === null) throw new Error(referenceLabel + '产品“' + normalizedCode + '”没有可用采购价');
    const specification = productDevelopmentReworkLookupField(attrs, product, 119, 'specification', ['spec_model', 'specification']);
    const roughWeight = productDevelopmentReworkLookupField(attrs, product, 122, 'rough_weight', ['rough_weight', 'roughWeight']);
    const outerLength = productDevelopmentReworkLookupField(attrs, product, 133, 'long_outer_packaging', ['long_outer_packaging', 'outer_length', 'outerLength']);
    const outerWidth = productDevelopmentReworkLookupField(attrs, product, 134, 'wide_outer_packaging', ['wide_outer_packaging', 'outer_width', 'outerWidth']);
    const outerHeight = productDevelopmentReworkLookupField(attrs, product, 135, 'high_outer_packaging', ['high_outer_packaging', 'outer_height', 'outerHeight']);
    const outerVolume = productDevelopmentReworkLookupField(attrs, product, 136, 'volume_outer_packaging', ['volume_outer_packaging', 'outer_volume', 'outerVolume']);
    const productLine = productDevelopmentReworkLookupField(attrs, product, 131, 'product_production_line', ['product_production_line', 'productProductionLine', 'production_line', 'productionLine', 'product_production_line_name']);
    const costPrice = productDevelopmentReworkLookupField(attrs, product, 153, 'cost_rice', ['cost_rice', 'cost_price', 'costPrice']);
    const firstPrice = productDevelopmentReworkLookupField(attrs, product, 154, 'first_price', ['first_price', 'firstPrice']);
    const secondPrice = productDevelopmentReworkLookupField(attrs, product, 155, 'second_price', ['second_price', 'secondPrice']);
    const thirdPrice = productDevelopmentReworkLookupField(attrs, product, 156, 'third_price', ['third_price', 'thirdPrice']);
    const sourceStandardPacking = productDevelopmentReworkLookupField(attrs, product, 123, 'standard_packing_quantity', ['standard_packing_quantity', 'standardPackingQuantity']);
    const boxGauge = productDevelopmentReworkLookupField(attrs, product, 149, 'box_gauge', ['product_carton_specification_format', 'product_carton_specification', 'box_gauge', 'boxGauge']);
    const outerDimensions = [outerLength, outerWidth, outerHeight].map((field) => productDevelopmentReworkLookupNumber(field.value));
    const normalizedOuterDimensions = outerDimensions.every((item) => item !== null && item > 0) ? outerDimensions : null;
    const calculatedVolume = normalizedOuterDimensions
      ? Number((normalizedOuterDimensions[0] * normalizedOuterDimensions[1] * normalizedOuterDimensions[2]).toFixed(2))
      : '';
    const cartonCandidates = [
      boxGauge.displayValue,
      productDevelopmentReworkLookupValue(product, ['product_carton_specification_format']),
      productDevelopmentReworkLookupValue(product, ['product_carton_specification']),
    ];
    const cartonDimensions = cartonCandidates.map(productDevelopmentReworkLookupDimensions).find(Boolean) || null;
    const resolvedSpecification = specification.displayValue || productDevelopmentPrefillText(specification.value, 800);
    return {
      code: normalizedCode,
      productCode: productDevelopmentReworkLookupValue(product, ['code', 'style_code', 'product_code']) || normalizedCode,
      productId,
      productVersionId,
      referenceProjectId,
      bomRows: referenceBom.rows,
      bomLookupStatus: referenceBom.status,
      categoryId,
      productNameCn: productDevelopmentPrefillText(productDevelopmentReworkLookupValue(product, ['cn_name', 'product_name', 'productName']), 180),
      specification: resolvedSpecification,
      packagingType: productDevelopmentReworkLookupPackagingType(resolvedSpecification),
      roughWeight: roughWeight.value,
      outerLength: outerLength.value,
      outerWidth: outerWidth.value,
      outerHeight: outerHeight.value,
      outerVolume: productDevelopmentReworkLookupValuePresent(outerVolume.value) ? outerVolume.value : calculatedVolume,
      outerDimensions: normalizedOuterDimensions,
      productLineValue: productLine.value,
      productLine: productLine.displayValue || productDevelopmentPrefillText(productLine.value, 800),
      costPrice: costPrice.value,
      firstPrice: firstPrice.value,
      secondPrice: secondPrice.value,
      thirdPrice: thirdPrice.value,
      sourceStandardPackingQuantity: sourceStandardPacking.value,
      boxGauge: boxGauge.displayValue || productDevelopmentPrefillText(boxGauge.value, 800),
      cartonDimensions,
      procurementPrice,
      fetchedAt: Date.now(),
    };
  }

  function productDevelopmentMaterialNumber(value) {
    const text = String(value === null || value === undefined ? '' : value).trim().replace(/,/g, '');
    if (!text) return null;
    const number = Number(text);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function productDevelopmentMaterialNumberText(value, digits) {
    const number = productDevelopmentMaterialNumber(value);
    if (number === null) return '';
    const precision = Number.isInteger(digits) ? digits : 6;
    return String(Number(number.toFixed(precision)));
  }

  function productDevelopmentPricingNumber(value) {
    const text = String(value === null || value === undefined ? '' : value).trim().replace(/,/g, '');
    if (!text) return null;
    const number = Number(text);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function productDevelopmentPricingTaxRatePercent(value) {
    const text = String(value === null || value === undefined ? '' : value).trim();
    if (!text) return null;
    const hasPercent = /%/.test(text);
    const number = Number(text.replace(/%/g, '').trim());
    if (!Number.isFinite(number) || number < 0) return null;
    const percent = hasPercent || number > 1 ? number : number * 100;
    return percent >= 0 && percent <= 100 ? percent : null;
  }

  function productDevelopmentPricingInputValue(value, sku) {
    const source = value && typeof value === 'object' ? value : {};
    return {
      sku: String(sku === undefined ? source.sku : sku || '').trim().toUpperCase(),
      fullPackagePrice: String(source.fullPackagePrice === null || source.fullPackagePrice === undefined ? '' : source.fullPackagePrice).trim().replace(/,/g, '').slice(0, 40),
      taxRatePercent: String(source.taxRatePercent === null || source.taxRatePercent === undefined ? '' : source.taxRatePercent).trim().replace(/%/g, '').slice(0, 20),
    };
  }

  function loadProductDevelopmentPricingDrafts() {
    const value = readProductDevelopmentStorage(PRODUCT_DEVELOPMENT_PRICING_DRAFT_KEY, {});
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function saveProductDevelopmentPricingInput(value) {
    const input = productDevelopmentPricingInputValue(value);
    const drafts = loadProductDevelopmentPricingDrafts();
    const key = input.sku || '_default';
    drafts[key] = {
      fullPackagePrice: input.fullPackagePrice,
      taxRatePercent: input.taxRatePercent,
    };
    writeProductDevelopmentStorage(PRODUCT_DEVELOPMENT_PRICING_DRAFT_KEY, drafts);
    state.productDevelopmentPricingInput = input;
    return input;
  }

  function productDevelopmentPricingDetailValue(detail, key) {
    if (!detail || detail.error) return '';
    const definition = PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS.find((item) => item.key === key);
    return definition ? productDevelopmentPrefillProductFieldValue(detail, definition) : '';
  }

  function productDevelopmentPricingInputForSku(sku, detail) {
    const normalizedSku = String(sku || '').trim().toUpperCase();
    const current = state.productDevelopmentPricingInput && typeof state.productDevelopmentPricingInput === 'object'
      ? productDevelopmentPricingInputValue(state.productDevelopmentPricingInput)
      : null;
    if (current && current.sku === normalizedSku) {
      const detailPrice = productDevelopmentPricingDetailValue(detail, 'procurementPrice');
      const detailTaxRate = productDevelopmentPricingTaxRatePercent(productDevelopmentProcurementFieldValue(detail, 'taxRate'));
      if (!current.fullPackagePrice && detailPrice) current.fullPackagePrice = String(detailPrice).trim();
      if (!current.taxRatePercent && detailTaxRate !== null) current.taxRatePercent = String(detailTaxRate);
      state.productDevelopmentPricingInput = current;
      return current;
    }
    const drafts = loadProductDevelopmentPricingDrafts();
    const saved = drafts[normalizedSku] || (!normalizedSku ? drafts._default : null) || {};
    const detailPrice = productDevelopmentPricingDetailValue(detail, 'procurementPrice');
    const detailTaxRate = productDevelopmentPricingTaxRatePercent(productDevelopmentProcurementFieldValue(detail, 'taxRate'));
    const input = productDevelopmentPricingInputValue({
      sku: normalizedSku,
      fullPackagePrice: String(saved.fullPackagePrice || '').trim() || detailPrice,
      taxRatePercent: String(saved.taxRatePercent || '').trim() || (detailTaxRate === null ? '' : detailTaxRate),
    });
    state.productDevelopmentPricingInput = input;
    return input;
  }

  function productDevelopmentCalculateTierPrices(fullPackagePrice, taxRatePercent) {
    const fullPrice = productDevelopmentPricingNumber(fullPackagePrice);
    const taxRate = productDevelopmentPricingTaxRatePercent(taxRatePercent);
    if (fullPrice === null || fullPrice <= 0 || taxRate === null || taxRate < 0 || taxRate > 100) return null;
    const thirdPrice = Number(((fullPrice * (1 + taxRate / 100) + 3) / 0.7).toFixed(2));
    return {
      thirdPrice,
      secondPrice: Number((thirdPrice + 1).toFixed(2)),
      firstPrice: Number((thirdPrice + 2).toFixed(2)),
    };
  }

  function productDevelopmentPricingPriceText(value) {
    const number = productDevelopmentPricingNumber(value);
    return number === null ? '' : number.toFixed(2);
  }

  function productDevelopmentMaterialDimensions(value) {
    const text = productDevelopmentCleanText(value, 240);
    const match = productDevelopmentMaterialDimensionMatch(text);
    if (!match) return { length: '', width: '', height: '' };
    const sharedUnit = match[6] || match[4] || match[2] || 'cm';
    const dimension = (number, unit) => number ? productDevelopmentMaterialNumberText(Number(number) / (/^(?:mm|毫米)$/i.test(unit || sharedUnit) ? 10 : 1), 6) : '';
    return {
      length: dimension(match[1], match[2]),
      width: dimension(match[3], match[4]),
      height: dimension(match[5], match[6]),
    };
  }

  function productDevelopmentMaterialDimensionMatch(value) {
    return String(value || '').match(/(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|毫米|厘米)?\s*[x×*]\s*(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|毫米|厘米)?(?:\s*[x×*]\s*(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|毫米|厘米)?)?/i);
  }

  function productDevelopmentSyncMaterialDimensions(kind, draft, changedKey, detail) {
    if (!draft || !['box', 'label'].includes(kind)) return;
    const keys = kind === 'box' ? ['length', 'width', 'height'] : ['length', 'width'];
    const specification = String(draft.specification || '');
    if (changedKey === 'specification') {
      const dimensions = productDevelopmentMaterialDimensions(specification);
      const complete = keys.every((key) => dimensions[key]);
      keys.forEach((key) => { draft[key] = complete ? dimensions[key] : ''; });
      return;
    }
    if (!keys.includes(changedKey)) return;
    draft[changedKey] = productDevelopmentMaterialNumberText(draft[changedKey], 6);
    const values = keys.map((key) => productDevelopmentMaterialNumberText(draft[key], 6));
    const dimensionText = values.every(Boolean) ? values.join('x') + 'cm' : '';
    const match = productDevelopmentMaterialDimensionMatch(specification);
    if (match) {
      draft.specification = specification.slice(0, match.index) + dimensionText + specification.slice(match.index + match[0].length);
    } else if (dimensionText) {
      draft.specification = [specification, dimensionText].filter(Boolean).join('，');
    }
  }

  function productDevelopmentMaterialRowText(row) {
    return [row && row.name, row && row.category, row && row.specification]
      .map((value) => String(value || ''))
      .join(' ');
  }

  function productDevelopmentMaterialRowKind(row) {
    if (!row) return '';
    const text = productDevelopmentMaterialRowText(row);
    const materialTypeText = String(row.materialType === null || row.materialType === undefined ? '' : row.materialType).trim();
    const materialType = materialTypeText === '' ? null : Number(materialTypeText);
    if (materialType === 6 || /说明书|使用说明/.test(text)) return 'instruction';
    if (materialType === 0 || /纸盒/.test(text)) return 'box';
    if (materialType === 1 || /标签/.test(text)) return 'label';
    return '';
  }

  function productDevelopmentMaterialExistingRow(detail, kind) {
    const rows = detail && Array.isArray(detail.bomRows) ? detail.bomRows : [];
    return rows.find((row) => productDevelopmentMaterialRowKind(row) === kind) || null;
  }

  function productDevelopmentMaterialReferenceRow(detail, kind) {
    const reference = detail && detail.productDevelopmentReworkLookup && detail.productDevelopmentReworkLookup.data;
    const referenceRows = reference && Array.isArray(reference.bomRows) ? reference.bomRows : [];
    return referenceRows.find((row) => productDevelopmentMaterialRowKind(row) === kind)
      || productDevelopmentMaterialExistingRow(detail, kind);
  }

  function productDevelopmentMaterialReferenceRemark(row) {
    const explicit = productDevelopmentCleanText(row && (row.remark || row.remarks || row.note), 180);
    if (explicit) return explicit;
    const match = String(row && row.name || '').match(/[（(]([^（）()]*)[）)]\s*$/);
    return productDevelopmentCleanText(match && match[1], 180);
  }

  function productDevelopmentMaterialBaseName(task, detail) {
    const meta = getProductDevelopmentTaskMeta(task, detail);
    return productDevelopmentCleanText(
      detail && detail.productDetailLocalNames && detail.productDetailLocalNames.productNameCn || meta.productNameCn || detail && detail.productNameCn || task && task.name || detail && detail.name || detail && detail.sku,
      180,
    );
  }

  function productDevelopmentMaterialPackSpec(detail, kind) {
    const rows = detail && Array.isArray(detail.bomRows) ? detail.bomRows : [];
    if (kind === 'instruction') {
      const instruction = rows.find((row) => productDevelopmentMaterialRowKind(row) === 'instruction');
      return productDevelopmentCleanText(instruction && instruction.specification || PRODUCT_DEVELOPMENT_MATERIAL_DEFAULTS.instruction.defaultSpecification, 160);
    }
    if (detail && typeof productDevelopmentPrefillProductFieldValue === 'function' && typeof productDevelopmentProductFieldCollections === 'function') {
      const current = productDevelopmentPrefillProductFieldValue(detail, { key: 'specification', attrId: 119 });
      if (productDevelopmentCleanText(current, 160)) return productDevelopmentCleanText(current, 160);
    }
    const finishedProduct = rows.find((row) => row && row.type === '成品' && row.specification);
    if (finishedProduct) return productDevelopmentCleanText(finishedProduct.specification, 160);
    const specification = Array.isArray(detail && detail.requiredFields)
      ? detail.requiredFields.find((field) => field && field.key === 'specification')
      : null;
    return productDevelopmentCleanText(specification && (specification.displayValue || specification.value), 160);
  }

  function productDevelopmentMaterialDefaultName(kind, baseName, draft) {
    const base = productDevelopmentCleanText(baseName, 180);
    const shelfLife = productDevelopmentCleanText(draft.shelfLife || (draft.isSupplement !== false ? '食品两年' : ''), 40);
    if (kind === 'instruction') return productDevelopmentCleanText(draft.defaultName || PRODUCT_DEVELOPMENT_MATERIAL_DEFAULTS.instruction.defaultName, 240);
    if (draft.isSupplement === false) {
      const remark = productDevelopmentCleanText(draft.referenceRemark || shelfLife, 180);
      return base + (kind === 'label' ? '标签' : '纸盒') + (remark ? '（' + remark + '）' : '');
    }
    if (kind === 'label') {
      const shape = productDevelopmentCleanText(draft.labelShape || '圆弧', 40);
      return [base, '标签（' + shape + ' ' + shelfLife + '）'].filter(Boolean).join('');
    }
    const insertCard = draft.insertCard ? '内卡 ' : '';
    return [base, '纸盒（' + insertCard + shelfLife + '）'].filter(Boolean).join('');
  }

  function productDevelopmentMaterialDefaultSpecification(kind, draft) {
    const packSpec = productDevelopmentCleanText(draft.packSpec, 160);
    if (kind === 'instruction') return packSpec || PRODUCT_DEVELOPMENT_MATERIAL_DEFAULTS.instruction.defaultSpecification;
    const length = productDevelopmentMaterialNumberText(draft.length, 6);
    const width = productDevelopmentMaterialNumberText(draft.width, 6);
    const height = productDevelopmentMaterialNumberText(draft.height, 6);
    const adhesive = productDevelopmentCleanText(draft.adhesive || (draft.isSupplement !== false ? '玻璃加粘' : ''), 60);
    const dimensionText = kind === 'box'
      ? (length && width && height ? length + 'x' + width + 'x' + height + 'cm' : '')
      : (length && width ? length + 'x' + width + 'cm' + (adhesive ? '（' + adhesive + '）' : '') : '');
    return [packSpec, dimensionText].filter(Boolean).join('，');
  }

  function productDevelopmentCalculatePaperBoxPrice(draft) {
    const length = productDevelopmentMaterialNumber(draft && draft.length);
    const width = productDevelopmentMaterialNumber(draft && draft.width);
    const height = productDevelopmentMaterialNumber(draft && draft.height);
    const quantity = Number(draft && draft.quantity || 0);
    const rule = PRODUCT_DEVELOPMENT_BOX_QUANTITY_OPTIONS.find((item) => item.value === quantity);
    if (length === null || width === null || height === null || !rule) return '';
    const front = 2 * (length + width) + 1.5;
    const side = height + 2 * width + 3;
    const raw = front * side / 10000 * rule.factor;
    let price = Math.max(raw, rule.minPrice);
    if (draft.thicken) price *= 1.2;
    if (draft.insertCard) price *= 2;
    if (draft.multiPage) price += 0.02;
    return String(Number(price.toFixed(2)));
  }

  function productDevelopmentCalculateLabelPrice(draft) {
    const length = productDevelopmentMaterialNumber(draft && draft.length);
    const width = productDevelopmentMaterialNumber(draft && draft.width);
    if (length === null || width === null) return '';
    const price = Math.max((length / 100) * (width / 100) * 9, 0.04);
    return String(Number(price.toFixed(6)));
  }

  function productDevelopmentCalculateMaterialPrice(kind, draft) {
    if (kind === 'box') return productDevelopmentCalculatePaperBoxPrice(draft);
    if (kind === 'label') return productDevelopmentCalculateLabelPrice(draft);
    return productDevelopmentMaterialNumberText(draft && draft.price, 6);
  }

  function productDevelopmentNormalizeMaterialDraft(rawValue, kind, detail, task) {
    const defaults = PRODUCT_DEVELOPMENT_MATERIAL_DEFAULTS[kind];
    const source = rawValue && typeof rawValue === 'object' ? rawValue : {};
    const existing = productDevelopmentMaterialExistingRow(detail, kind);
    const isSupplement = productDevelopmentIsSupplement(detail, task);
    const referenceRemark = productDevelopmentMaterialReferenceRemark(productDevelopmentMaterialReferenceRow(detail, kind));
    const existingMaterialId = String(existing && existing.materialId || '').trim();
    const existingJoinId = String(existing && existing.joinId || '').trim();
    const sourceMaterialId = String(source.materialId || '').trim();
    const sourceJoinId = String(source.joinId || '').trim();
    const legacyMismatchedDraft = Number(source.schemaVersion || 0) < PRODUCT_DEVELOPMENT_MATERIAL_DRAFT_VERSION
      && existing
      && ((sourceMaterialId && existingMaterialId && sourceMaterialId !== existingMaterialId)
        || (sourceJoinId && existingJoinId && sourceJoinId !== existingJoinId));
    const raw = { ...source };
    if (legacyMismatchedDraft) {
      ['materialId', 'code', 'joinId', 'packSpec', 'materialName', 'specification', 'length', 'width', 'height', 'price', 'nameSource', 'specificationSource'].forEach((key) => delete raw[key]);
    }
    const hasExisting = Boolean(existing);
    const dimensions = productDevelopmentMaterialDimensions(existing && existing.specification);
    const referenceRow = productDevelopmentMaterialReferenceRow(detail, kind);
    const referenceDimensions = productDevelopmentMaterialDimensions(referenceRow && referenceRow.specification);
    const referenceDimensionValue = (key) => {
      const direct = productDevelopmentMaterialNumberText(referenceRow && referenceRow[key], 6);
      return direct || referenceDimensions[key] || '';
    };
    const baseName = productDevelopmentMaterialBaseName(task, detail);
    const packSpec = productDevelopmentCleanText(productDevelopmentMaterialPackSpec(detail, kind) || raw.packSpec || defaults.defaultSpecification, 160);
    const hasName = Object.prototype.hasOwnProperty.call(raw, 'materialName');
    const hasSpecification = Object.prototype.hasOwnProperty.call(raw, 'specification');
    const nameSource = String(raw.nameSource || (hasName ? 'manual' : existing && existing.name ? 'plm' : 'generated'));
    const specificationSource = String(raw.specificationSource || (hasSpecification ? 'manual' : 'generated'));
    const hasExplicitEnabled = Object.prototype.hasOwnProperty.call(raw, 'enabled') || Object.prototype.hasOwnProperty.call(raw, 'removed');
    const dimensionValue = (rawKey, existingValue, parsedValue) => {
      if (Object.prototype.hasOwnProperty.call(raw, rawKey)) return raw[rawKey];
      if (existingValue !== undefined && existingValue !== null && String(existingValue).trim() !== '') return existingValue;
      if (String(specificationSource) !== 'manual') return parsedValue || referenceDimensionValue(rawKey);
      return parsedValue;
    };
    const draft = {
      schemaVersion: PRODUCT_DEVELOPMENT_MATERIAL_DRAFT_VERSION,
      kind,
      enabled: hasExplicitEnabled
        ? raw.enabled !== false && raw.removed !== true
        : (kind === 'instruction' ? hasExisting : true),
      label: defaults.label,
      materialType: raw.materialType !== undefined
        ? String(raw.materialType)
        : (existing && String(existing.materialType || '').trim() !== '' ? String(existing.materialType) : String(defaults.materialType)),
      categoryId: String(raw.categoryId || existing && existing.categoryId || defaults.categoryId),
      categoryPath: productDevelopmentCleanText(raw.categoryPath || defaults.categoryPath, 160),
      supplierId: String(raw.supplierId || existing && existing.supplierId || defaults.supplierId),
      supplier: productDevelopmentCleanText(raw.supplier || existing && existing.supplier || defaults.supplier, 180),
      usage: String(raw.usage || defaults.usage || '1'),
      projectId: String(raw.projectId || detail && detail.projectId || task && task.projectId || ''),
      productCode: String(raw.productCode || detail && detail.sku || task && task.sku || '').trim().toUpperCase(),
      materialId: productDevelopmentCleanText(raw.materialId || existing && existing.materialId, 80),
      code: productDevelopmentCleanText(raw.code || existing && existing.code, 100),
      joinId: productDevelopmentCleanText(raw.joinId || existing && existing.joinId, 100),
      pics: Array.isArray(raw.pics) ? raw.pics.slice(0, 3) : (Array.isArray(existing && existing.pics) ? existing.pics.slice(0, 3) : []),
      packSpec,
      isSupplement,
      referenceRemark: productDevelopmentCleanText(isSupplement ? referenceRemark || raw.referenceRemark : referenceRemark.replace(/食品两年/g, '').trim(), 180),
      shelfLife: productDevelopmentCleanText(isSupplement ? raw.shelfLife || defaults.shelfLife : (raw.shelfLife && raw.shelfLife !== '食品两年' ? raw.shelfLife : ''), 40),
      labelShape: productDevelopmentCleanText(isSupplement ? raw.labelShape || defaults.labelShape : (/圆弧/.test(referenceRemark) ? '圆弧' : raw.labelShape && raw.labelShape !== defaults.labelShape ? raw.labelShape : ''), 40),
      adhesive: productDevelopmentCleanText(isSupplement ? raw.adhesive || defaults.adhesive : (/玻璃加粘/.test(referenceRemark) ? '玻璃加粘' : raw.adhesive && raw.adhesive !== defaults.adhesive ? raw.adhesive : ''), 60),
      defaultName: productDevelopmentCleanText(defaults.defaultName, 240),
      length: kind === 'instruction' ? '' : productDevelopmentMaterialNumberText(dimensionValue('length', existing && existing.length, dimensions.length), 6),
      width: kind === 'instruction' ? '' : productDevelopmentMaterialNumberText(dimensionValue('width', existing && existing.width, dimensions.width), 6),
      height: kind === 'box'
        ? productDevelopmentMaterialNumberText(dimensionValue('height', existing && existing.height, dimensions.height), 6)
        : '',
      quantity: kind === 'box' ? Math.max(1, Math.min(7, Number(raw.quantity || 1) || 1)) : '',
      multiPage: kind === 'box' ? Boolean(raw.multiPage) : false,
      insertCard: kind === 'box' ? (raw.insertCard !== undefined ? Boolean(raw.insertCard) : Boolean(existing && /内卡/.test(existing.name || ''))) : false,
      thicken: kind === 'box' ? Boolean(raw.thicken) : false,
      nameSource,
      specificationSource,
      materialName: hasName
        ? productDevelopmentCleanText(raw.materialName, 240)
        : productDevelopmentCleanText(existing && existing.name, 240),
      specification: hasSpecification
        ? productDevelopmentCleanText(raw.specification, 240)
        : productDevelopmentCleanText(existing && existing.specification, 240),
      price: productDevelopmentCleanText(raw.price !== undefined ? raw.price : existing && existing.price, 40),
    };
    if (!isSupplement) draft.materialName = String(draft.materialName || '').replace(/食品两年/g, '').replace(/[（(]\s*[）)]/g, '').replace(/\s+([）)])/g, '$1').trim();
    if (draft.nameSource === 'generated' || (!draft.materialName && draft.nameSource !== 'manual')) draft.materialName = productDevelopmentMaterialDefaultName(kind, baseName, draft);
    if (!draft.specification && draft.specificationSource !== 'manual') draft.specification = productDevelopmentMaterialDefaultSpecification(kind, draft);
    if (kind !== 'instruction') {
      const specificationDimensions = productDevelopmentMaterialDimensions(draft.specification);
      const dimensionKeys = kind === 'box' ? ['length', 'width', 'height'] : ['length', 'width'];
      if (draft.specificationSource !== 'manual') productDevelopmentSyncMaterialDimensions(kind, draft, 'length', detail);
      else if (dimensionKeys.every((key) => specificationDimensions[key])) productDevelopmentSyncMaterialDimensions(kind, draft, 'specification', detail);
    }
    productDevelopmentSyncMaterialPackSpecification(kind, draft, detail);
    const calculatedPrice = productDevelopmentCalculateMaterialPrice(kind, draft);
    if (calculatedPrice !== '') draft.price = calculatedPrice;
    return draft;
  }

  function productDevelopmentNormalizeMaterialDrafts(value, detail, task) {
    const source = value && typeof value === 'object' ? value : {};
    return {
      box: productDevelopmentNormalizeMaterialDraft(source.box, 'box', detail, task),
      label: productDevelopmentNormalizeMaterialDraft(source.label, 'label', detail, task),
      instruction: productDevelopmentNormalizeMaterialDraft(source.instruction, 'instruction', detail, task),
    };
  }

  function productDevelopmentEnsureMaterialDrafts(detail, task) {
    if (!detail || typeof detail !== 'object') return { value: { box: {}, label: {}, instruction: {} }, changed: false };
    const normalized = productDevelopmentNormalizeMaterialDrafts(detail.materialDrafts, detail, task);
    const previous = JSON.stringify(detail.materialDrafts || null);
    const next = JSON.stringify(normalized);
    if (previous !== next) detail.materialDrafts = normalized;
    return { value: normalized, changed: previous !== next };
  }

  function productDevelopmentSetMaterialEnabled(sku, kind, enabled) {
    const normalizedSku = String(sku || '').trim().toUpperCase();
    if (!normalizedSku || !['box', 'label', 'instruction'].includes(kind)) return false;
    const detail = state.productDevelopmentTaskFormData && state.productDevelopmentTaskFormData[normalizedSku];
    if (!detail) return false;
    const task = getProductDevelopmentTaskBySku(normalizedSku) || state.productDevelopmentSelectedTask || {};
    productDevelopmentEnsureMaterialDrafts(detail, task);
    const draft = detail.materialDrafts && detail.materialDrafts[kind];
    if (!draft) return false;
    draft.enabled = Boolean(enabled);
    if (kind === 'box') productDevelopmentSyncReworkOuterDimensions(detail);
    detail.bomDraftDirty = true;
    detail.bomDraftSaveState = 'dirty';
    detail.bomPlmSaveState = '';
    detail.bomPlmSaveMessage = '';
    detail.cacheSource = 'local-cache';
    scheduleProductDevelopmentReadonlyDetailCache(normalizedSku, detail);
    const title = kind === 'box' ? '纸盒' : kind === 'label' ? '标签' : '说明书';
    state.productDevelopmentStatus = (enabled ? '已恢复' : '已移除') + title + '本地填写卡片';
    showToast(state.productDevelopmentStatus);
    renderShell();
    return true;
  }

  function productDevelopmentRecalculateMaterialDraft(kind, draft, detail, task) {
    if (!draft) return;
    const baseName = productDevelopmentMaterialBaseName(task, detail);
    const calculatedPrice = productDevelopmentCalculateMaterialPrice(kind, draft);
    draft.price = calculatedPrice;
    if (draft.nameSource !== 'manual') draft.materialName = productDevelopmentMaterialDefaultName(kind, baseName, draft);
    if (draft.specificationSource !== 'manual') {
      if (kind !== 'instruction' && draft.specification) productDevelopmentSyncMaterialDimensions(kind, draft, 'length', detail);
      else draft.specification = productDevelopmentMaterialDefaultSpecification(kind, draft);
    }
    productDevelopmentSyncMaterialPackSpecification(kind, draft, detail);
  }

  function productDevelopmentSyncMaterialPackSpecification(kind, draft, detail) {
    if (!draft || !['box', 'label'].includes(kind)) return;
    const prefix = /^\s*\d+(?:\.\d+)?\s*(?:ml|kg|g|l|粒|片|个|袋|支|capsules?|tablets?|gummies|pcs?)\s*\/\s*[^\s，,;；]+/i;
    const current = String(productDevelopmentMaterialPackSpec(detail, kind) || '').match(prefix);
    if (!current) return;
    const packSpec = current[0].trim();
    draft.packSpec = packSpec;
    let body = String(draft.specification || '').replace(prefix, '').replace(/^[\s，,;；]+/, '');
    if (draft.specificationSource !== 'manual') {
      const quantity = packSpec.match(/^\s*(\d+(?:\.\d+)?\s*(?:ml|kg|g|l|粒|片|个|袋|支|capsules?|tablets?|gummies|pcs?))\s*\//i);
      const leading = body.match(/^\s*(\d+(?:\.\d+)?\s*(?:ml|kg|g|l|粒|片|个|袋|支|capsules?|tablets?|gummies|pcs?))\s*([，,;；])/i);
      if (quantity && leading && quantity[1].replace(/\s/g, '').toLowerCase() === leading[1].replace(/\s/g, '').toLowerCase()) body = body.slice(leading[0].length).trim();
    }
    draft.specification = [packSpec, body].filter(Boolean).join('，');
  }

  function productDevelopmentMaterialDraftIssues(kind, draft) {
    const errors = {};
    if (!productDevelopmentCleanText(draft && draft.materialName, 240)) errors.materialName = '请填写物料名称';
    const specification = String(draft && draft.specification || '').trim();
    if (!specification) errors.specification = '请补全规格型号';
    if (kind !== 'instruction') {
      if (!/^\d+(?:\.\d+)?\s*(?:ml|kg|g|l|粒|片|个|袋|支|capsules?|tablets?|gummies|pcs?)\s*\//i.test(specification)) errors.specification = '规格需以当前产品规格开头，如 80ml/盒';
      if (draft && draft.packSpec && !specification.startsWith(draft.packSpec + '，')) errors.specification = '请补全当前产品规格及物料尺寸';
      const parsed = productDevelopmentMaterialDimensions(specification);
      ['length', 'width'].concat(kind === 'box' ? ['height'] : []).forEach((field) => {
        if (productDevelopmentMaterialNumber(draft && draft[field]) === null) errors[field] = '请填写大于 0 的尺寸';
        if (!parsed[field] || Number(parsed[field]) !== Number(draft && draft[field])) errors.specification = '规格中的尺寸需完整并与长宽高一致';
      });
    }
    if (productDevelopmentMaterialNumber(draft && draft.price) === null) errors.price = '请补全尺寸以计算采购价';
    return errors;
  }

  function productDevelopmentApiNumber(value, fallback) {
    if (value === null || value === undefined || String(value).trim() === '') return fallback;
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function productDevelopmentMaterialDraftPayload(draft) {
    const projectId = productDevelopmentApiNumber(draft.projectId, draft.projectId);
    const categoryId = productDevelopmentApiNumber(draft.categoryId, draft.categoryId);
    const supplierId = productDevelopmentApiNumber(draft.supplierId, draft.supplierId);
    const materialId = productDevelopmentApiNumber(draft.materialId, null);
    return {
      id: materialId,
      pics: Array.isArray(draft.pics) ? draft.pics.slice(0, 3) : [],
      material_name: draft.materialName,
      project_id: projectId,
      category_id: categoryId,
      specification: draft.specification,
      w: productDevelopmentApiNumber(draft.width, null),
      h: productDevelopmentApiNumber(draft.height, null),
      l: productDevelopmentApiNumber(draft.length, null),
      product_code: draft.productCode,
      default_supplier_id: supplierId,
      sale_price: productDevelopmentApiNumber(draft.price, 0),
      material_type: draft.materialType === '' || draft.materialType === null || draft.materialType === undefined
        ? null
        : productDevelopmentApiNumber(draft.materialType, null),
    };
  }

  function productDevelopmentMaterialDraftMissingFields(kind, draft) {
    const title = kind === 'box' ? '纸盒' : kind === 'label' ? '标签' : '说明书';
    const missing = [];
    if (!productDevelopmentCleanText(draft && draft.materialName, 240)) missing.push(title + '物料名称');
    if (!productDevelopmentCleanText(draft && draft.specification, 240)) missing.push(title + '规格型号');
    else if (productDevelopmentMaterialDraftIssues(kind, draft).specification) missing.push(title + '规格型号不符合规则');
    if (kind !== 'instruction') {
      ['length', 'width'].concat(kind === 'box' ? ['height'] : []).forEach((field) => {
        if (productDevelopmentMaterialNumber(draft && draft[field]) === null) missing.push(title + field);
      });
    }
    if (productDevelopmentMaterialNumber(draft && draft.price) === null) missing.push(title + '采购价');
    return missing;
  }

  function productDevelopmentMaterialBatchPayload(row) {
    const joinId = productDevelopmentApiNumber(row && row.joinId, null);
    if (joinId === null || !row) return null;
    const isFinishedProduct = Number(row.typeValue) === 1 || row.type === '成品';
    const code = productDevelopmentCleanText(row.code || (isFinishedProduct ? row.productCode : ''), 100);
    if (!code) return null;
    const materialId = productDevelopmentApiNumber(row.materialId, null);
    const productMainId = productDevelopmentApiNumber(row.productMainId, null);
    const materialType = row.materialType === '' || row.materialType === null || row.materialType === undefined
      ? null
      : productDevelopmentApiNumber(row.materialType, null);
    const hasTypeValue = row.typeValue !== '' && row.typeValue !== null && row.typeValue !== undefined;
    const type = hasTypeValue && Number.isFinite(Number(row.typeValue)) ? Number(row.typeValue) : (row.type === '成品' ? 1 : 2);
    return {
      id: joinId,
      pics: row.pics === null ? null : (Array.isArray(row.pics) ? row.pics.slice(0, 20) : []),
      code,
      material_id: materialId,
      material_type: materialType,
      usage_value: productDevelopmentApiNumber(row.usage, 1),
      product_main_id: productMainId,
      type,
    };
  }

  function productDevelopmentBomPricingPayload(row) {
    const joinId = productDevelopmentApiNumber(row && row.joinId, null);
    const price = productDevelopmentMaterialNumber(row && row.price);
    if (joinId === null || price === null) return null;
    return {
      id: joinId,
      suggested_purchase_price: price,
      is_pricing: 0,
      usage_value: productDevelopmentApiNumber(row.usage, 1),
      material_purchase_price: price,
    };
  }

  function productDevelopmentApiList(payload) {
    return productDevelopmentReadonlyList(payload);
  }

  async function productDevelopmentResolveProductMainId(task, detail, rows) {
    const sku = String(detail && detail.sku || task && task.sku || '').trim().toUpperCase();
    const existing = (Array.isArray(rows) ? rows : []).find((row) => row && (Number(row.typeValue) === 1 || row.type === '成品') && String(row.code || '').trim().toUpperCase() === sku && row.productMainId);
    if (existing && existing.productMainId) return String(existing.productMainId);
    const direct = detail && (detail.productMainId || detail.product_main_id)
      || task && (task.productMainId || task.product_main_id)
      || state.data && (state.data.productMainId || state.data.product_main_id);
    const foreignProduct = (Array.isArray(rows) ? rows : []).some((row) => row && (Number(row.typeValue) === 1 || row.type === '成品') && String(row.code || '').trim().toUpperCase() !== sku);
    if (direct && !foreignProduct && productDevelopmentIsSupplement(detail, task)) return String(direct);
    if (!sku) return '';
    const payload = await fetchPlmJson('/api/ProjectFormData/GetProductList?type=1&codes_precise=' + encodeURIComponent(sku));
    const list = productDevelopmentApiList(payload);
    const product = list.find((item) => String(item && (item.code || item.product_code || '')).trim().toUpperCase() === sku);
    return String(product && (product.id || product.product_main_id || product.productMainId) || '').trim();
  }

  async function productDevelopmentReadBomRows(projectId) {
    const paths = [
      '/api/ChemicalNewAll/GetProjectPMJoinList?id=' + encodeURIComponent(projectId),
      '/api/ChemicalNewDevTask/GetProjectPMJoinList?id=' + encodeURIComponent(projectId),
    ];
    const results = await Promise.allSettled(paths.map((path) => fetchPlmJson(path)));
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    if (!fulfilled.length) throw (results[0] && results[0].reason) || new Error('BOM 读取接口不可用');
    const rows = [];
    const seen = new Set();
    fulfilled.forEach((result) => {
      productDevelopmentReadonlyList(result.value).forEach((source) => {
        const row = productDevelopmentReadonlyBomRow(source);
        if (!row.code && !row.name) return;
        const key = row.joinId || [row.typeValue, row.materialId, row.productMainId, row.code, row.name].join('|');
        if (seen.has(key)) return;
        seen.add(key);
        rows.push(row);
      });
    });
    return rows;
  }

  function productDevelopmentReferencePackagingRows(detail, task) {
    if (productDevelopmentIsSupplement(detail, task)) return [];
    const reference = productDevelopmentReworkLookupState(detail).data;
    const rows = reference && Array.isArray(reference.bomRows) ? reference.bomRows : [];
    const seen = new Set();
    return rows.filter((row) => {
      if (!row || Number(row.typeValue) === 1 || row.type === '成品' || productDevelopmentMaterialRowKind(row)) return false;
      const code = String(row.code || '').trim();
      if (!code || seen.has(code.toUpperCase()) || !/^2-/i.test(code) && !/包材|瓶|罐|盖|软管|包装容器/.test([row.category, row.name].join(' '))) return false;
      seen.add(code.toUpperCase());
      return true;
    });
  }

  function productDevelopmentReadyBomDrafts(detail) {
    const skipped = [];
    const drafts = ['box', 'label', 'instruction'].map((kind) => [kind, detail.materialDrafts[kind]])
      .filter(([, draft]) => draft && draft.enabled !== false).filter(([kind, draft]) => {
        const missing = productDevelopmentMaterialDraftMissingFields(kind, draft);
        if (missing.length) skipped.push((kind === 'box' ? '纸盒' : kind === 'label' ? '标签' : '说明书') + '（缺少：' + missing.join('、') + '）');
        return !missing.length;
      });
    return { drafts, skipped };
  }

  async function productDevelopmentSaveBomToPlm(sku) {
    const normalizedSku = String(sku || '').trim().toUpperCase();
    const task = getProductDevelopmentTaskBySku(normalizedSku) || state.productDevelopmentSelectedTask || {};
    const detail = state.productDevelopmentTaskFormData && state.productDevelopmentTaskFormData[normalizedSku];
    if (!detail) throw new Error('当前 SKU 详情还未读取完成');
    if (detail.bomExtraCodes && Object.values(detail.bomExtraCodes).some((value) => String(value || '').trim())) throw new Error('包材和内料编码请使用“填入 PLM 表单”，核对后在 PLM 点击批量保存');
    if (typeof fetchPlmApiJson !== 'function') throw new Error('当前脚本没有可用的 PLM 写入请求能力');
    const projectId = String(detail.projectId || task.projectId || task.rowId || '').trim();
    if (!/^\d+$/.test(projectId)) throw new Error('当前开发任务缺少有效项目 ID');
    productDevelopmentEnsureMaterialDrafts(detail, task);
    const { drafts, skipped } = productDevelopmentReadyBomDrafts(detail);
    const referenceCode = getProductDevelopmentTaskMeta(task, detail).reworkProductCode;
    const packagingRows = productDevelopmentReferencePackagingRows(detail, task).filter((row) => {
      const ready = /^\d+$/.test(String(row.materialId || '')) && row.materialType !== '' && row.materialType !== null && row.materialType !== undefined;
      if (!ready) skipped.push('对标包材 ' + row.code + '（缺少物料 ID 或类型）');
      return ready;
    });
    if (!productDevelopmentIsSupplement(detail, task) && referenceCode && !packagingRows.length) skipped.push('对标包材（尚未读取到完整资料）');
    if (!drafts.length && !packagingRows.length) {
      detail.bomPlmSaveMessage = '没有可保存的完整物料；已跳过：' + skipped.join('、');
      return { skipped, rows: detail.bomRows || [] };
    }
    let rows = Array.isArray(detail.bomRows) ? detail.bomRows.slice() : [];
    const productMainId = await productDevelopmentResolveProductMainId(task, detail, rows);
    if (!productMainId) {
      throw new Error('未找到当前 SKU 的已建品主产品，无法绑定 BOM');
    }
    const hasProduct = rows.some((row) => (Number(row && row.typeValue) === 1 || row && row.type === '成品') && String(row.code || '').toUpperCase() === normalizedSku);
    if (!hasProduct && productMainId) {
      await fetchPlmApiJson('/api/ChemicalNewBom/AddBatchProjectPMJoin', {
        project_id: productDevelopmentApiNumber(projectId, projectId),
        material_ids: [],
        product_ids: [productDevelopmentApiNumber(productMainId, productMainId)],
      });
      rows = await productDevelopmentReadBomRows(projectId);
    }
    for (const [, draft] of drafts) {
      const response = await fetchPlmApiJson('/api/ChemicalNewBom/SaveMaterialDraftOfProduct', productDevelopmentMaterialDraftPayload(draft));
      const data = response && response.data && typeof response.data === 'object' ? response.data : {};
      if (data.id !== undefined && data.id !== null) draft.materialId = String(data.id);
      if (data.code) draft.code = productDevelopmentCleanText(data.code, 100);
    }
    rows = await productDevelopmentReadBomRows(projectId);
    const missingMaterialIds = Array.from(new Set(drafts
      .map(([, draft]) => String(draft.materialId || '').trim()).concat(packagingRows.map((row) => String(row.materialId || '').trim()))))
      .filter((materialId) => materialId && !rows.some((row) => String(row.materialId || '').trim() === materialId));
    if (missingMaterialIds.length) {
      await fetchPlmApiJson('/api/ChemicalNewBom/AddBatchProjectPMJoin', {
        project_id: productDevelopmentApiNumber(projectId, projectId),
        material_ids: missingMaterialIds.map((value) => productDevelopmentApiNumber(value, value)),
        product_ids: [],
      });
      rows = await productDevelopmentReadBomRows(projectId);
    }
    drafts.forEach(([, draft]) => {
      const row = rows.find((item) => String(item.materialId || '').trim() === String(draft.materialId || '').trim() || String(item.code || '').trim() === String(draft.code || '').trim());
      if (!row) return;
      draft.joinId = row.joinId;
      draft.code = row.code || draft.code;
      draft.materialId = row.materialId || draft.materialId;
    });
    const batchMaterials = rows.map((row) => {
      const packaging = packagingRows.find((item) => String(item.materialId) === String(row.materialId));
      return productDevelopmentMaterialBatchPayload(packaging ? { ...row, typeValue: 2, type: '物料', materialType: packaging.materialType } : row);
    }).filter(Boolean);
    const savedDraftJoinIds = drafts.map(([, draft]) => String(draft.joinId || '').trim()).filter(Boolean);
    const productBinding = batchMaterials.find((item) => Number(item.type) === 1 && String(item.code).toUpperCase() === normalizedSku);
    if (!productBinding) throw new Error('未读取到成品绑定行，物料未提交，请刷新 BOM 后重试');
    if (packagingRows.some((row) => !batchMaterials.some((item) => Number(item.type) === 2 && String(item.material_id) === String(row.materialId)))) throw new Error('对标包材未出现在当前 BOM 中，请刷新后重试');
    if (savedDraftJoinIds.some((joinId) => !batchMaterials.some((item) => String(item.id) === joinId))) throw new Error('PLM 已保存物料，但未读取到对应 BOM 绑定行，请刷新后重试');
    const syncPayload = await fetchPlmApiJson('/api/ChemicalNewBom/MaterialBatchSaveAndSyncToProduct', {
      project_id: productDevelopmentApiNumber(projectId, projectId),
      materials: batchMaterials,
      effect_picture_files: [],
    });
    const pricing = rows.map(productDevelopmentBomPricingPayload).filter(Boolean);
    if (pricing.length) await fetchPlmApiJson('/api/ChemicalNewBom/SaveBomPricing', pricing);
    detail.bomRows = rows;
    detail.bomDraftDirty = skipped.length > 0;
    detail.bomDraftSavedAt = new Date().toLocaleString();
    detail.bomDraftSaveState = 'saved';
    detail.bomDraftSaveMessage = '已同步 PLM · ' + detail.bomDraftSavedAt;
    const syncMessage = syncPayload && typeof syncPayload.data === 'string' ? syncPayload.data : '';
    detail.bomPlmSaveMessage = syncMessage && /未建品|无法同步图片/.test(syncMessage)
      ? 'BOM 已保存到 PLM；项目未建品，图片同步已跳过'
      : 'BOM 已保存到 PLM';
    detail.bomPlmSaveState = 'saved';
    if (skipped.length) detail.bomPlmSaveMessage += '；已跳过：' + skipped.join('、');
    detail.cacheSource = 'local-cache';
    saveProductDevelopmentReadonlyDetailCache(normalizedSku, detail);
    return { warning: syncMessage, rows, skipped };
  }

  function productDevelopmentSaveBomLocally(sku, scope) {
    const normalizedSku = String(sku || '').trim().toUpperCase();
    const detail = state.productDevelopmentTaskFormData && state.productDevelopmentTaskFormData[normalizedSku];
    if (!detail) {
      showToast('当前 SKU 详情还未读取完成');
      return false;
    }
    productDevelopmentEnsureMaterialDrafts(detail, getProductDevelopmentTaskBySku(normalizedSku) || state.productDevelopmentSelectedTask || {});
    detail.bomDraftDirty = false;
    detail.bomDraftSavedAt = new Date().toLocaleString();
    detail.bomDraftSaveState = 'saved';
    detail.bomDraftSaveMessage = 'BOM 已自动保存到本地';
    detail.bomPlmSaveState = '';
    detail.cacheSource = 'local-cache';
    clearProductDevelopmentReadonlyDetailCacheWriteTimer(normalizedSku);
    saveProductDevelopmentReadonlyDetailCache(normalizedSku, detail);
    const status = scope && scope.querySelector('.pfh-product-development-material-save-status');
    if (status) { status.textContent = detail.bomDraftSaveMessage; status.classList.remove('is-dirty', 'is-error'); status.classList.add('is-saved'); }
    return true;
  }

  function productDevelopmentProductDetailMissingFields(detail) {
    const missing = [];
    const checks = [];
    PRODUCT_DEVELOPMENT_PREFILL_PAGE1_FIELDS.forEach((definition) => checks.push({
      label: definition.label,
      value: productDevelopmentPage1FieldValue(detail, definition.key),
    }));
    PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS.forEach((definition) => checks.push({
      label: definition.label,
      value: productDevelopmentPrefillProductFieldValue(detail, definition),
    }));
    PRODUCT_DEVELOPMENT_PREFILL_PROCUREMENT_FIELDS.forEach((definition) => checks.push({
      label: definition.label,
      value: productDevelopmentProcurementFieldValue(detail, definition.key),
    }));
    checks.forEach((item) => {
      if (!productDevelopmentPrefillText(item.value)) missing.push(item.label);
    });
    return Array.from(new Set(missing));
  }


  function productDevelopmentProductDetailLanguageConfig(detail, task) {
    const info = detail && detail.productInfo && typeof detail.productInfo === 'object' ? detail.productInfo : {};
    const source = Array.isArray(info.language_config) ? productDevelopmentCloneValue(info.language_config) : [];
    const languages = Array.isArray(source) ? source : [];
    const resolvedTask = task || getProductDevelopmentTaskBySku(detail && detail.sku) || {};
    const meta = getProductDevelopmentTaskMeta(resolvedTask, detail);
    const entryEnglishProductName = productDevelopmentEntryEnglishProductName(detail, resolvedTask, meta);
    const localNames = detail && detail.productDetailLocalNames && typeof detail.productDetailLocalNames === 'object'
      ? detail.productDetailLocalNames
      : {};
    const ensureLanguage = (languageId, fallbackName) => {
      let language = languages.find((item) => Number(item && item.language_id) === languageId);
      if (!language) {
        language = { language_id: languageId, product_name: fallbackName || '', product_remark: null };
        languages.push(language);
      }
      return language;
    };
    const cn = Object.prototype.hasOwnProperty.call(localNames, 'productNameCn')
      ? localNames.productNameCn
      : detail && detail.productNameCn || '';
    const en = entryEnglishProductName || (Object.prototype.hasOwnProperty.call(localNames, 'productNameEn')
      ? localNames.productNameEn
      : detail && detail.productNameEn || '');
    const chinese = ensureLanguage(1, cn);
    if (cn !== '') chinese.product_name = productDevelopmentCleanText(cn, 180);
    const existingEnglish = languages.some((item) => Number(item && item.language_id) === 2);
    if (en || existingEnglish) {
      const english = ensureLanguage(2, en);
      if (en !== '') english.product_name = productDevelopmentCleanText(en, 180);
    }
    return languages;
  }

  function productDevelopmentBuildProductDetailPayload(detail, task) {
    productDevelopmentSyncCostTierPrices(detail);
    productDevelopmentSyncProcurementPrice(detail);
    const source = detail && detail.productInfo && typeof detail.productInfo === 'object' ? detail.productInfo : {};
    const sku = productDevelopmentCleanText(detail && detail.sku || task && task.sku, 100).toUpperCase();
    const productId = productDevelopmentApiNumber(detail && detail.productId || source.product_id, null);
    if (productId === null) throw new Error('当前项目尚未建品，PLM 暂无可保存的产品 ID，请先在 PLM 建品页完成建品');
    const attrValues = Array.isArray(detail && detail.productAttrValues)
      ? detail.productAttrValues
      : [];
    if (!attrValues.length) throw new Error('未读取到完整建品字段，请先刷新当前 SKU 详情后再保存');
    const missing = productDevelopmentProductDetailMissingFields(detail);
    if (missing.length) throw new Error('请先补充建品必填项：' + missing.join('、'));
    const infoValue = (key, fallback) => source[key] !== undefined && source[key] !== null && source[key] !== ''
      ? productDevelopmentCloneValue(source[key])
      : productDevelopmentCloneValue(fallback);
    const product = {
      language_config: productDevelopmentProductDetailLanguageConfig(detail, task),
      product_id: productId,
      code: infoValue('code', sku),
      product_type: infoValue('product_type', infoValue('type', 1)),
      same_style_code: infoValue('same_style_code', null),
      is_AMZ: infoValue('is_AMZ', false),
      brand_id: infoValue('brand_id', null),
      category_id: infoValue('category_id', productDevelopmentApiNumber(detail && detail.categoryId || task && task.categoryId, null)),
      product_group_id: infoValue('product_group_id', productDevelopmentApiNumber(detail && detail.productGroupId || task && task.productGroupId, null)),
      product_main_group_id: infoValue('product_main_group_id', null),
      jst_old_code: infoValue('jst_old_code', sku),
      virtual_classification: infoValue('virtual_classification', 1),
      financial_settlement_classification: infoValue('financial_settlement_classification', 1),
      basic_unit_id: infoValue('basic_unit_id', 11),
      basic_unit_name: infoValue('basic_unit_name', 'pcs'),
      purchase_unit_id: infoValue('purchase_unit_id', infoValue('basic_unit_id', 11)),
      purchase_unit_name: infoValue('purchase_unit_name', infoValue('basic_unit_name', 'pcs')),
      sale_unit_id: infoValue('sale_unit_id', infoValue('basic_unit_id', 11)),
      sale_unit_name: infoValue('sale_unit_name', infoValue('basic_unit_name', 'pcs')),
      purchase_conversion: infoValue('purchase_conversion', 1),
      sale_conversion: infoValue('sale_conversion', 1),
      style_code: infoValue('style_code', sku),
      is_SRS: infoValue('is_SRS', false),
      srs_code: infoValue('srs_code', null),
      data_source: infoValue('data_source', 0),
      srs_product_code: infoValue('srs_product_code', sku),
      srs_store_information: infoValue('srs_store_information', null),
      srs_store_supplier: infoValue('srs_store_supplier', null),
      product_version_id: infoValue('product_version_id', productDevelopmentApiNumber(detail && detail.productVersionId, null)),
      procurement_price: productDevelopmentPrefillProductFieldValue(detail, { key: 'procurementPrice', attrId: 152 }) || null,
      invoice_category: infoValue('invoice_category', ''),
      invoice_item_name: infoValue('invoice_item_name', detail && detail.productNameCn || sku),
      product_procure_infos: infoValue('product_procure_infos', []),
      is_need_to_process_product_procure_infos: infoValue('is_need_to_process_product_procure_infos', true),
      attr_values: attrValues.map((item) => ({
        attr_id: Number(item && item.attr_id),
        language_id: Number(item && item.language_id || 1),
        value: productDevelopmentCloneValue(item && item.value),
      })).filter((item) => Number.isFinite(item.attr_id) && item.attr_id > 0),
    };
    if (!product.category_id) throw new Error('建品资料缺少分类 ID，无法保存到 PLM');
    const unitPrice = productDevelopmentProcurementFieldValue(detail, 'materialPrice');
    if (unitPrice !== '' && Number.isFinite(Number(unitPrice)) && Array.isArray(product.product_procure_infos) && product.product_procure_infos[0]) product.product_procure_infos[0].material_price = Number(unitPrice);
    return product;
  }

  async function productDevelopmentSaveProductDetailToPlm(sku) {
    const normalizedSku = String(sku || '').trim().toUpperCase();
    const task = getProductDevelopmentTaskBySku(normalizedSku) || state.productDevelopmentSelectedTask || {};
    const detail = state.productDevelopmentTaskFormData && state.productDevelopmentTaskFormData[normalizedSku];
    if (!detail) throw new Error('当前 SKU 详情还未读取完成');
    if (typeof fetchPlmApiJson !== 'function') throw new Error('当前脚本没有可用的 PLM 写入请求能力');
    const projectId = String(detail.projectId || task.projectId || task.rowId || '').trim();
    if (!/^\d+$/.test(projectId)) throw new Error('当前开发任务缺少有效项目 ID');
    productDevelopmentApplyProductDetailLocalValues(detail);
    const product = productDevelopmentBuildProductDetailPayload(detail, task);
    const response = await fetchPlmApiJson('/api/ChemicalNewDevTask/SaveProductDetail', {
      id: productDevelopmentApiNumber(projectId, projectId),
      product,
    }, { timeout: 120000 });
    const saved = response && response.data && typeof response.data === 'object' ? response.data : {};
    if (saved.id !== undefined && saved.id !== null) detail.productId = String(saved.id);
    if (saved.product_version_id !== undefined && saved.product_version_id !== null) detail.productVersionId = String(saved.product_version_id);
    detail.productInfo = {
      ...(detail.productInfo && typeof detail.productInfo === 'object' ? detail.productInfo : {}),
      product_id: detail.productId || product.product_id,
      product_version_id: detail.productVersionId || product.product_version_id,
      category_id: product.category_id,
      code: product.code,
      language_config: product.language_config,
    };
    detail.productDetailDraftDirty = false;
    detail.productDetailSavedAt = new Date().toLocaleString();
    detail.productDetailSaveState = 'saved';
    detail.productDetailSaveMessage = '建品资料已保存到 PLM · ' + detail.productDetailSavedAt;
    detail.productDetailPlmSaveState = 'saved';
    detail.productDetailPlmSaveMessage = '建品资料已保存到 PLM';
    detail.cacheSource = 'local-cache';
    saveProductDevelopmentReadonlyDetailCache(normalizedSku, detail);
    return { response, product };
  }

  function productDevelopmentRunProductDetailPlmSave(sku) {
    const normalizedSku = String(sku || '').trim().toUpperCase();
    if (!normalizedSku || state.productDevelopmentProductSaveSku) return;
    if (typeof window.confirm === 'function' && !window.confirm('确认只将当前建品资料保存到 PLM？本次不会保存或修改 BOM。')) return;
    state.productDevelopmentProductSaveSku = normalizedSku;
    state.productDevelopmentStatus = '正在保存建品资料到 PLM…';
    state.productDevelopmentError = '';
    renderShell();
    productDevelopmentSaveProductDetailToPlm(normalizedSku).then(() => {
      const detail = state.productDevelopmentTaskFormData && state.productDevelopmentTaskFormData[normalizedSku];
      const message = detail && detail.productDetailPlmSaveMessage || '建品资料已保存到 PLM';
      state.productDevelopmentStatus = message;
      showToast(message);
    }).catch((error) => {
      const detail = state.productDevelopmentTaskFormData && state.productDevelopmentTaskFormData[normalizedSku];
      if (detail) {
        detail.productDetailPlmSaveState = 'error';
        detail.productDetailPlmSaveMessage = '保存建品资料失败：' + formatErrorMessage(error);
        detail.cacheSource = 'local-cache';
        scheduleProductDevelopmentReadonlyDetailCache(normalizedSku, detail);
      }
      state.productDevelopmentError = formatErrorMessage(error);
      state.productDevelopmentStatus = '';
      showToast(state.productDevelopmentError);
    }).finally(() => {
      state.productDevelopmentProductSaveSku = '';
      renderShell();
    });
  }
return Object.freeze({
  "productDevelopmentApplyProductDetailLocalValues": productDevelopmentApplyProductDetailLocalValues,
  "productDevelopmentApplyReworkProductLookup": productDevelopmentApplyReworkProductLookup,
  "productDevelopmentAttributeOptions": productDevelopmentAttributeOptions,
  "productDevelopmentCalculateTierPrices": productDevelopmentCalculateTierPrices,
  "productDevelopmentEnsureMaterialDrafts": productDevelopmentEnsureMaterialDrafts,
  "productDevelopmentEntryEnglishProductName": productDevelopmentEntryEnglishProductName,
  "productDevelopmentFetchReworkProductData": productDevelopmentFetchReworkProductData,
  "productDevelopmentIsEntryProductName": productDevelopmentIsEntryProductName,
  "productDevelopmentMarkProductDetailDirty": productDevelopmentMarkProductDetailDirty,
  "productDevelopmentMaterialBaseName": productDevelopmentMaterialBaseName,
  "productDevelopmentMaterialDraftIssues": productDevelopmentMaterialDraftIssues,
  "productDevelopmentMaterialNumberText": productDevelopmentMaterialNumberText,
  "productDevelopmentMaterialPackSpec": productDevelopmentMaterialPackSpec,
  "productDevelopmentNormalizeMaterialDrafts": productDevelopmentNormalizeMaterialDrafts,
  "productDevelopmentNormalizeReworkProductCode": productDevelopmentNormalizeReworkProductCode,
  "productDevelopmentOrganizationDefaultForDefinition": productDevelopmentOrganizationDefaultForDefinition,
  "productDevelopmentOrganizationDefaults": productDevelopmentOrganizationDefaults,
  "productDevelopmentPage1FieldValue": productDevelopmentPage1FieldValue,
  "productDevelopmentPrefillOptions": productDevelopmentPrefillOptions,
  "productDevelopmentPrefillProductFieldValue": productDevelopmentPrefillProductFieldValue,
  "productDevelopmentPrefillText": productDevelopmentPrefillText,
  "productDevelopmentPricingInputForSku": productDevelopmentPricingInputForSku,
  "productDevelopmentPricingPriceText": productDevelopmentPricingPriceText,
  "productDevelopmentProcurementFieldValue": productDevelopmentProcurementFieldValue,
  "productDevelopmentReadBomRows": productDevelopmentReadBomRows,
  "productDevelopmentReadonlyDimensionText": productDevelopmentReadonlyDimensionText,
  "productDevelopmentReadonlyValueText": productDevelopmentReadonlyValueText,
  "productDevelopmentReadyBomDrafts": productDevelopmentReadyBomDrafts,
  "productDevelopmentRecalculateMaterialDraft": productDevelopmentRecalculateMaterialDraft,
  "productDevelopmentReferencePackagingRows": productDevelopmentReferencePackagingRows,
  "productDevelopmentRefreshDerivedDimensions": productDevelopmentRefreshDerivedDimensions,
  "productDevelopmentRememberLocalProductField": productDevelopmentRememberLocalProductField,
  "productDevelopmentRememberLocalProductName": productDevelopmentRememberLocalProductName,
  "productDevelopmentReworkLookupPaperBoxDimensions": productDevelopmentReworkLookupPaperBoxDimensions,
  "productDevelopmentRoundUnitPrice": productDevelopmentRoundUnitPrice,
  "productDevelopmentRunProductDetailPlmSave": productDevelopmentRunProductDetailPlmSave,
  "productDevelopmentSaveBomLocally": productDevelopmentSaveBomLocally,
  "productDevelopmentSaveBomToPlm": productDevelopmentSaveBomToPlm,
  "productDevelopmentSearchSuppliers": productDevelopmentSearchSuppliers,
  "productDevelopmentSetMaterialEnabled": productDevelopmentSetMaterialEnabled,
  "productDevelopmentSyncCostTierPrices": productDevelopmentSyncCostTierPrices,
  "productDevelopmentSyncDefaultCostPrice": productDevelopmentSyncDefaultCostPrice,
  "productDevelopmentSyncMaterialDimensions": productDevelopmentSyncMaterialDimensions,
  "productDevelopmentSyncProcurementPrice": productDevelopmentSyncProcurementPrice,
  "productDevelopmentSyncReworkOuterDimensions": productDevelopmentSyncReworkOuterDimensions,
  "saveProductDevelopmentPricingInput": saveProductDevelopmentPricingInput,
});
})()
