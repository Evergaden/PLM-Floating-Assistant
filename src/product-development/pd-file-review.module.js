  const PRODUCT_DEVELOPMENT_PSD_REVIEW_STATUS = {
    difference: '有差异', unread: '待确认图层', match: '一致', reference: '仅提取',
  };

  function productDevelopmentPsdReviewHighlight(expected, actual) {
    const tokenize = (value) => value.match(/[\p{L}\p{N}\p{M}]+|[^\s]|\s+/gu) || [];
    const left = tokenize(expected);
    const right = tokenize(actual);
    // Bound the token alignment cost for long multilingual paragraphs.
    if (left.length * right.length > 160000) return [escapeHtml(expected), escapeHtml(actual)];
    const normalized = (tokens) => tokens.map((value) => /^\s+$/.test(value) ? ' ' : value.toLowerCase());
    const a = normalized(left);
    const b = normalized(right);
    const matrix = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        matrix[i][j] = a[i] === b[j] ? matrix[i + 1][j + 1] + 1 : Math.max(matrix[i + 1][j], matrix[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    const keptLeft = new Set();
    const keptRight = new Set();
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        keptLeft.add(i++);
        keptRight.add(j++);
      } else if (matrix[i + 1][j] >= matrix[i][j + 1]) i++;
      else j++;
    }
    const render = (tokens, kept) => tokens.map((token, index) => kept.has(index) || !token.trim()
      ? escapeHtml(token) : '<mark>' + escapeHtml(token) + '</mark>').join('');
    return [render(left, keptLeft), render(right, keptRight)];
  }

  function productDevelopmentPsdReviewPassed(report) {
    if (!report || !report.type || !Array.isArray(report.rows) || !report.rows.length) return false;
    return report.rows.some((row) => row.status === 'match')
      && report.rows.every((row) => row.status === 'match' || row.status === 'reference');
  }

  function productDevelopmentPsdReviewIssue(report, error) {
    if (error) return String(error);
    if (!report || !report.type || !Array.isArray(report.rows) || !report.rows.length) {
      return report?.layers?.length ? '未识别到可核对的文案字段' : '没有可编辑的可见文字';
    }
    const rows = report.rows.filter((row) => row.status === 'difference' || row.status === 'unread');
    return rows.length
      ? rows.map((row) => row.label + (row.status === 'unread' ? '未读取' : '有差异')).join('、')
      : '没有可用于确认的一致字段';
  }

  async function productDevelopmentPsdReviewDirectoryEntries(directory) {
    const entries = [];
    for await (const [name, handle] of directory.entries()) entries.push({ name, handle });
    return entries;
  }

  async function productDevelopmentPsdReviewCollectArchivedFiles(root) {
    const products = (await productDevelopmentPsdReviewDirectoryEntries(root))
      .filter((entry) => entry.handle.kind === 'directory' && /SKU\d{5,}/i.test(entry.name));
    const files = [];
    const metadata = [];
    let missingArchives = 0;
    const isArchive = (name) => /^03/.test(name) && name.includes('纸盒') && name.includes('标签');
    for (const product of products) {
      const sku = (product.name.match(/SKU\d{5,}/i) || [])[0]?.toUpperCase() || '';
      const productEntries = await productDevelopmentPsdReviewDirectoryEntries(product.handle);
      const productChildren = productEntries.filter((entry) => entry.handle.kind === 'directory');
      const archiveDirectories = [];
      for (const child of productChildren) {
        if (isArchive(child.name)) {
          archiveDirectories.push({ entryName: '', archive: child });
          continue;
        }
        const nested = (await productDevelopmentPsdReviewDirectoryEntries(child.handle))
          .filter((entry) => entry.handle.kind === 'directory' && isArchive(entry.name));
        nested.forEach((archive) => archiveDirectories.push({ entryName: child.name, archive }));
      }
      let productPsdCount = 0;
      for (const rootFile of productEntries.filter((entry) => entry.handle.kind === 'file' && /\.(psd|psb)$/i.test(entry.name) && /纸盒|标签|印刷/.test(entry.name))) {
        const file = await rootFile.handle.getFile();
        files.push(file);
        metadata.push({
          id: [product.name, rootFile.name, file.size, file.lastModified].join('|'),
          sku,
          sourcePath: [product.name, rootFile.name].join('\\'),
        });
        productPsdCount++;
      }
      for (const { entryName, archive } of archiveDirectories) {
        const archiveFiles = (await productDevelopmentPsdReviewDirectoryEntries(archive.handle))
          .filter((entry) => entry.handle.kind === 'file' && /\.(psd|psb)$/i.test(entry.name));
        for (const fileEntry of archiveFiles) {
          const file = await fileEntry.handle.getFile();
          files.push(file);
          metadata.push({
            id: [product.name, entryName, archive.name, fileEntry.name, file.size, file.lastModified].join('|'),
            sku,
            sourcePath: [product.name, entryName, archive.name, fileEntry.name].filter(Boolean).join('\\'),
          });
          productPsdCount++;
        }
      }
      if (!archiveDirectories.length || !productPsdCount) missingArchives++;
    }
    return { files, metadata, missingArchives, productsScanned: products.length };
  }

  async function productDevelopmentPsdReviewExistingDirectory(parent, name) {
    try {
      return await parent.getDirectoryHandle(name);
    } catch (error) {
      if (error && error.name === 'NotFoundError') return null;
      throw error;
    }
  }

  async function productDevelopmentPsdReviewExistingFile(parent, name) {
    try {
      return await parent.getFileHandle(name);
    } catch (error) {
      if (error && error.name === 'NotFoundError') return null;
      throw error;
    }
  }

  async function productDevelopmentPsdReviewMovePassedFiles(reference, sku, message) {
    const picker = getDirectoryPicker();
    if (!picker) throw new Error('当前浏览器不支持目录读写，请使用最新版 Chrome 或 Edge');
    const productDirectory = await picker({ mode: 'readwrite' });
    if (!productDirectory) return { cancelled: true };
    const normalizedSku = String(sku || '').toUpperCase();
    const skuMatch = /SKU\d+/i.exec(productDirectory.name || '');
    if (!skuMatch || skuMatch[0].toUpperCase() !== normalizedSku) {
      throw new Error('请选择名称中包含当前 SKU ' + normalizedSku + ' 的商品文件夹');
    }
    const prefix = String(productDirectory.name).slice(0, skuMatch.index)
      .trim().replace(/[_—–-]+$/g, '').trim();
    if (!prefix) throw new Error('无法从商品文件夹名称生成标准入口目录名');
    const normalizedProductFolderName = prefix + '-' + normalizedSku;
    const directories = (await productDevelopmentPsdReviewDirectoryEntries(productDirectory))
      .filter((entry) => entry.handle.kind === 'directory');
    const sourceEntry = directories.find((entry) => entry.name === '品牌 产品名-编码')
      || directories.find((entry) => entry.name === normalizedProductFolderName);
    if (!sourceEntry) throw new Error('商品目录中没有找到“品牌 产品名-编码”入口文件夹');
    const sourceDirectory = sourceEntry.handle;
    const sourceEntries = await productDevelopmentPsdReviewDirectoryEntries(sourceDirectory);
    const psdEntries = sourceEntries.filter((entry) => entry.handle.kind === 'file' && /\.(psd|psb)$/i.test(entry.name));
    if (!psdEntries.length) throw new Error('入口文件夹中没有 PSD/PSB 文件');

    message('正在审核 ' + psdEntries.length + ' 个 PSD…');
    const results = [];
    for (const entry of psdEntries) {
      try {
        const file = await entry.handle.getFile();
        const parsed = await productDevelopmentReadPsdText(file);
        const report = productDevelopmentPsdReviewAssess(parsed, entry.name, reference);
        results.push({ ...entry, report, passed: productDevelopmentPsdReviewPassed(report) });
      } catch (error) {
        results.push({ ...entry, error: formatErrorMessage(error), passed: false });
      }
    }
    const passed = results.filter((entry) => entry.passed);
    let issues = results.filter((entry) => !entry.passed)
      .map((entry) => entry.name + '：' + productDevelopmentPsdReviewIssue(entry.report, entry.error));
    if (!passed.length) {
      return {
        reviewed: results,
        moved: [],
        issues,
        renamed: false,
        sourceName: sourceEntry.name,
      };
    }

    const renameSource = sourceEntry.name !== normalizedProductFolderName;
    if (renameSource) {
      const conflict = await productDevelopmentPsdReviewExistingDirectory(productDirectory, normalizedProductFolderName);
      if (conflict) throw new Error('标准入口目录已存在，未移动文件：' + normalizedProductFolderName);
      if (typeof sourceDirectory.move !== 'function') {
        throw new Error('当前浏览器不支持入口目录改名；文件尚未移动，请更新 Chrome 或 Edge');
      }
    }
    const wantedArchiveName = '03 纸盒标签';
    const archiveDirectories = (await productDevelopmentPsdReviewDirectoryEntries(sourceDirectory))
      .filter((entry) => entry.handle.kind === 'directory');
    const existingArchiveDirectory = archiveDirectories.find((entry) => entry.name === wantedArchiveName)?.handle
      || archiveDirectories.find((entry) => entry.name.startsWith('03') && entry.name.includes('纸盒') && entry.name.includes('标签'))?.handle;
    const archiveIssues = [];
    const movable = [];
    for (const entry of passed) {
      if (existingArchiveDirectory && await productDevelopmentPsdReviewExistingFile(existingArchiveDirectory, entry.name)) {
        entry.moveError = '归档目录已存在同名文件';
        archiveIssues.push(entry.name + '：归档目录已存在同名文件，源文件保留');
      } else movable.push(entry);
    }
    issues = issues.concat(archiveIssues);
    if (!movable.length) {
      return { reviewed: results, moved: [], issues, renamed: false, sourceName: sourceEntry.name };
    }
    if (renameSource) await sourceDirectory.move(normalizedProductFolderName);
    const archiveDirectory = existingArchiveDirectory
      || await sourceDirectory.getDirectoryHandle(wantedArchiveName, { create: true });

    const moved = [];
    for (const entry of movable) {
      let destinationCreated = false;
      try {
        const destination = await archiveDirectory.getFileHandle(entry.name, { create: true });
        destinationCreated = true;
        const writable = await destination.createWritable();
        try {
          await writable.write(await entry.handle.getFile());
          await writable.close();
        } catch (error) {
          try { await writable.abort(); } catch (_) {}
          throw error;
        }
        await sourceDirectory.removeEntry(entry.name);
        moved.push(entry.name);
        entry.moved = true;
      } catch (error) {
        if (destinationCreated) {
          try { await archiveDirectory.removeEntry(entry.name); } catch (_) {}
        }
        entry.moveError = formatErrorMessage(error);
        issues.push(entry.name + '：移动失败，源文件保留（' + formatErrorMessage(error) + '）');
      }
    }
    return { reviewed: results, moved, issues, renamed: renameSource, sourceName: normalizedProductFolderName };
  }

  function productDevelopmentPsdReviewCurrentHtml(file) {
    if (!file) return '<div class="pfh-psd-empty"><strong>选择要核对的包装稿</strong><p>可以一次加入纸盒和标签，逐份查看对照结果。</p></div>';
    if (file.matchError) return '<div class="pfh-psd-empty"><strong>未能自动匹配产品</strong><p>' + escapeHtml(file.matchError) + '</p></div>';
    if (file.error) return '<div class="pfh-psd-empty"><strong>文件读取失败</strong><p>' + escapeHtml(file.error) + '</p></div>';
    const report = file.report;
    if (!report) return '<div class="pfh-psd-empty"><strong>正在读取 PSD 图层</strong></div>';
    const coverage = [report.layers.length + ' 个可见文本框'];
    if (report.hiddenCount) coverage.push('已过滤 ' + report.hiddenCount + ' 个隐藏文本框');
    if (report.smartCount) coverage.push(report.smartCount + ' 个智能对象需人工确认');
    if (report.unreadableCount) coverage.push(report.unreadableCount + ' 个文本框读取失败');
    const summary = '<div class="pfh-psd-coverage">' + escapeHtml(coverage.join(' · ')) + '</div>';
    const rawButton = report.layers.length ? '<button type="button" data-psd-control="raw" aria-pressed="' + file.raw + '">' +
      (file.raw ? '返回对照' : '查看图层原文') + '</button>' : '';
    if (file.raw) {
      return '<div class="pfh-psd-toolbar"><strong>可见文本框</strong>' + rawButton + '</div><div class="pfh-psd-raw">' +
        report.layers.map((layer) => '<details><summary>' + escapeHtml(layer.name) + '</summary><pre>' + escapeHtml(layer.text) + '</pre></details>').join('') + '</div>' + summary;
    }
    if (!report.type) {
      return '<div class="pfh-psd-toolbar"><strong>版面待确认</strong>' + rawButton + '</div><div class="pfh-psd-empty">' +
        (report.layers.length ? '<p>可读文字里没有品名、净含量、成分、使用方法这类可核对的字段（常见于只有品牌和卖点的正面稿）。可查看图层原文。</p>'
          : '<p>没有读到可编辑的可见文字。文字可能已合成为图像，或放在链接的智能对象里；请在 Photoshop 中确认。</p>') + '</div>' + summary;
    }

    const review = report.rows.filter((row) => row.status === 'difference' || row.status === 'unread');
    const rows = file.filter === 'review' ? review : report.rows;
    const active = rows.find((row) => row.key === file.field) || rows[0];
    const consistent = report.rows.filter((row) => row.status === 'match').length;
    const controls = '<div class="pfh-psd-filter" aria-label="筛选审核字段">' +
      '<button type="button" data-psd-filter="review" aria-pressed="' + (file.filter === 'review') + '">待复核 <b>' + review.length + '</b></button>' +
      '<button type="button" data-psd-filter="all" aria-pressed="' + (file.filter === 'all') + '">全部字段 <b>' + report.rows.length + '</b></button></div>';
    const templateLabel = report.template ? '<strong class="pfh-psd-template-label">' + (report.templateId ? '已登记模板 · ' : '识别版面 · ') + escapeHtml(report.template) + '</strong>' : '';
    const nav = '<div class="pfh-psd-fields" aria-label="对照字段">' + rows.map((row) =>
      '<button type="button" data-psd-field="' + row.key + '" aria-pressed="' + (row === active) + '"><strong>' + row.label +
      '</strong><span data-status="' + row.status + '">' + PRODUCT_DEVELOPMENT_PSD_REVIEW_STATUS[row.status] + '</span></button>').join('') + '</div>';
    const extractedOnly = report.rows.filter((row) => row.status === 'reference').length;
    const passed = !review.length && consistent > 0
      ? '<div class="pfh-psd-pass"><span class="pfh-psd-pass-icon">' + CORE_ICON_ASSETS.check + '</span>' +
        '<div><strong>本次没有待复核字段</strong><p>已核对一致 ' + consistent + ' 项' +
        (extractedOnly ? ' · 仅提取 ' + extractedOnly + ' 项' : '') + '</p></div></div>'
      : '';
    let body = passed ? '' : '<div class="pfh-psd-empty"><strong>暂无可核对字段</strong><p>可在「全部字段」查看已提取的原文。</p></div>';
    if (active) {
      const [expected, actual] = active.status === 'difference'
        ? productDevelopmentPsdReviewHighlight(active.expected, active.actual)
        : [escapeHtml(active.expected), escapeHtml(active.actual)];
      const note = active.note || (/^title:/.test(active.key) ? '标题与 PLM 文案逐字核对，忽略整体大小写与空格。'
        : active.key === 'net' ? '按 PLM 文案里的计量单位核对。' : '');
      body = '<div class="pfh-psd-comparison">' + nav + '<section class="pfh-psd-readout"><div class="pfh-psd-field-heading"><h4>' +
        active.label + '</h4><span data-status="' + active.status + '">' + PRODUCT_DEVELOPMENT_PSD_REVIEW_STATUS[active.status] + '</span></div>' +
        '<div class="pfh-psd-pair"><div><h5>设计端 PLM 文案</h5><pre>' + (expected || '当前 PLM 文案中无此字段') +
        '</pre></div><div><h5>PSD 图层原文</h5><pre>' + (actual || '可读取的图层中未定位到此字段') + '</pre></div></div>' +
        (note ? '<p class="pfh-psd-field-note">' + escapeHtml(note) + '</p>' : '') + '</section></div>';
    }
    return '<div class="pfh-psd-toolbar">' + templateLabel + controls + rawButton + '</div>' + passed + body + summary;
  }

  function plmCopywritingFileReviewUnavailable(record) {
    if (state.copywritingLoading || state.copywritingChecking && !state.copywritingQuietCheck) return '正在获取 PLM 文案，请稍候';
    if (state.copywritingError) return '请重新获取当前 SKU 的 PLM 文案';
    if (!record?.fileName || !record.sections.length) return '请先获取当前 SKU 的 PLM 产品文案';
    return '';
  }

  function productDevelopmentPsdReviewCodeKey(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function productDevelopmentPsdReviewMatchFileName(fileName, folderSku) {
    const filenameKey = productDevelopmentPsdReviewCodeKey(fileName);
    if (!filenameKey) return { error: '文件名为空，无法识别物料编码。' };
    const materialMatches = new Map();
    const skuMatches = new Map();
    (Array.isArray(state.index) ? state.index : []).forEach((item) => {
      if (!item || !item.sku) return;
      const sku = String(item.sku).trim().toUpperCase();
      const skuKey = productDevelopmentPsdReviewCodeKey(sku);
      if (skuKey && skuKey.length >= 6 && filenameKey.includes(skuKey)) skuMatches.set(sku, item);
      for (const field of ['packageCode', 'printCode']) {
        String(item[field] || '').split(/[\s;；,，、|\/\\]+/).map((code) => code.trim()).filter(Boolean).forEach((code) => {
          const codeKey = productDevelopmentPsdReviewCodeKey(code);
          if (codeKey.length < 6 || !filenameKey.includes(codeKey)) return;
          if (!materialMatches.has(sku)) materialMatches.set(sku, { item, codes: new Set() });
          materialMatches.get(sku).codes.add(code);
        });
      }
    });
    let matches = Array.from(materialMatches.entries());
    const filenameSku = (String(fileName).match(/SKU\s*[-_ ]?\s*\d{5,}/i) || [])[0];
    const skuKey = filenameSku && productDevelopmentPsdReviewCodeKey(filenameSku);
    const explicitSku = skuKey && Array.from(skuMatches.keys()).find((sku) => productDevelopmentPsdReviewCodeKey(sku) === skuKey);
    const hintedSku = String(folderSku || '').trim().toUpperCase();
    if (hintedSku && explicitSku && explicitSku !== hintedSku) {
      return { error: '文件名 SKU ' + explicitSku + ' 与归档目录 SKU ' + hintedSku + ' 不一致。' };
    }
    if (matches.length && explicitSku && !matches.some(([sku]) => sku === explicitSku)) {
      return { error: '文件名中的 SKU 与物料编码分别指向不同产品，请检查文件名。' };
    }
    if (matches.length > 1 && explicitSku) matches = matches.filter(([sku]) => sku === explicitSku);
    if (matches.length > 1) {
      const compactName = (value) => String(value || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
      const filenameName = compactName(fileName);
      const namedMatches = matches.filter(([, match]) => {
        const name = compactName(match.item.name);
        return Array.from(name).length >= 5 && filenameName.includes(name);
      });
      if (namedMatches.length === 1) matches = namedMatches;
    }
    if (matches.length && hintedSku) {
      const folderMatches = matches.filter(([sku]) => sku === hintedSku);
      if (!folderMatches.length) return { error: '文件物料编码与归档目录 SKU ' + hintedSku + ' 不匹配。' };
      matches = folderMatches;
    }
    if (!matches.length && hintedSku) {
      const item = (Array.isArray(state.index) ? state.index : []).find((candidate) => String(candidate?.sku || '').toUpperCase() === hintedSku) || null;
      return { item, sku: hintedSku, code: hintedSku, matchedBy: '归档目录 SKU' };
    }
    if (!matches.length && skuMatches.size === 1) {
      const [sku, item] = Array.from(skuMatches.entries())[0];
      return { item, sku, code: sku, matchedBy: 'SKU' };
    }
    if (!matches.length && skuMatches.size > 1) return { error: '文件名中的 SKU 对应多个本地产品，请检查文件名。' };
    if (!matches.length) return { error: '文件名中没有匹配到本机 SKU 列表里的物料编码（包装编码/印刷编码）或 SKU。' };
    if (matches.length > 1) return { error: '文件名编码同时匹配到多个产品：' + matches.map(([sku]) => sku).join('、') + '。请检查编码后再审核。' };
    const [sku, match] = matches[0];
    return { item: match.item, sku, code: Array.from(match.codes).join('、'), matchedBy: '物料编码' };
  }

  async function productDevelopmentPsdReviewResolveFileReference(fileName, cache, folderSku) {
    const match = productDevelopmentPsdReviewMatchFileName(fileName, folderSku);
    const hintedSku = String(folderSku || '').trim().toUpperCase();
    if (hintedSku && !/^SKU\d{5,}$/.test(hintedSku)) throw new Error('归档目录中的 SKU 格式不正确');
    if (match.error) throw new Error(match.error);
    const references = cache instanceof Map ? cache : new Map();
    let resolved = references.get(match.sku);
    if (!resolved) {
      const hydrated = await hydrateCopywritingForSku(match.sku, { silent: true });
      const data = normalizeData(hydrated || loadData(match.sku) || match.item);
      const record = getCopywritingDisplayRecord(data);
      if (!record || !record.sections.length) throw new Error(match.sku + '（' + (data.name || match.item?.name || '未知产品') + '）没有可用于核对的 PLM 文案');
      resolved = {
        sku: match.sku,
        productName: [data.brand, data.name].filter(Boolean).join(' ') || match.sku,
        copywritingFileName: record.fileName || '',
        reference: productDevelopmentPsdReviewReference(record),
      };
      references.set(match.sku, resolved);
    }
    return { ...resolved, materialCode: match.code, matchedBy: match.matchedBy };
  }

  function productDevelopmentFileReviewToolPanelHtml() {
    return '<section class="pfh-mini-tool-card pfh-tools-panel"><div class="pfh-tools-panel-head"><small>PACKAGING FILE REVIEW</small><h3>包装文件审核</h3><p>批量拖入或复制粘贴纸盒、标签 PSD。系统读取文件名中的物料编码，自动匹配 SKU 和 PLM 文案后逐份核对。</p></div>' +
      '<div class="pfh-mini-tool-result"><span>自动匹配范围</span><strong>包装编码、印刷编码或 SKU</strong></div>' +
      '<div class="pfh-mini-tool-actions"><button type="button" data-action="tools-file-review-open">开始批量文件审核</button></div></section>';
  }

  function openPlmCopywritingFileReview(trigger) {
    if (state.view !== 'detail' || !state.copywritingMode || !state.data?.sku) return;
    const sku = state.data.sku;
    const record = getCopywritingDisplayRecord(state.data);
    const unavailable = plmCopywritingFileReviewUnavailable(record);
    if (unavailable) {
      showToast(unavailable);
      return;
    }
    const reference = productDevelopmentPsdReviewReference(record);
    openProductDevelopmentPsdReviewDialog({ trigger, sku, record, reference, autoProcess: true });
  }

  function openProductDevelopmentToolFileReview(trigger) {
    openProductDevelopmentPsdReviewDialog({ trigger, autoMatch: true });
  }

  function openProductDevelopmentPsdReviewDialog(options) {
    const config = options || {};
    const trigger = config.trigger;
    const sku = config.sku || '';
    const record = config.record || null;
    const reference = config.reference || null;
    const autoMatch = Boolean(config.autoMatch);
    const panel = ensurePanel();
    if (panel.querySelector('.pfh-psd-review')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'pfh-psd-review';
    dialog.setAttribute('aria-label', autoMatch ? '批量包装文件审核' : 'PSD 文件审核');
    dialog.innerHTML = '<header class="pfh-psd-header"><div><h3>' + (autoMatch ? '批量包装文件审核' : '包装文件审核') + '</h3><p>' + (autoMatch
      ? '按文件名编码自动匹配产品和 PLM 文案'
      : escapeHtml(sku) + ' · PLM 文案 · ' + escapeHtml(record && record.fileName || '')) + '</p></div>' +
      '<form method="dialog"><button type="submit" class="pfh-psd-close" aria-label="关闭文件审核">' + CORE_ICON_ASSETS.close + '</button></form></header>' +
      '<div class="pfh-psd-body">' +
      (autoMatch ? '<button type="button" class="pfh-psd-auto-process" data-psd-control="audit-archive"><strong>只读审核已归档文件夹</strong><small>选择工作目录，逐个核对各产品“03 纸盒标签”里的 PSD；只读取和报告，不移动或改名</small></button>' : '') +
      (config.autoProcess ? '<button type="button" class="pfh-psd-auto-process" data-psd-control="auto-process"><strong>选择当前商品文件夹，自动审核并归档通过的 PSD</strong><small>请选择名称包含当前 SKU 的商品目录，且其中有“品牌 产品名-编码”入口文件夹</small></button>' : '') +
      '<button type="button" class="pfh-psd-drop" data-psd-control="browse" autofocus>' + iconHtml('upload') +
      '<span><strong>' + (autoMatch ? '批量拖入、选择或粘贴 PSD/PSB' : '单独拖入 PSD/PSB 检查') + '</strong><small>' + (autoMatch
        ? '按名称中的包装/印刷编码自动匹配产品；支持一次选择或粘贴多个文件'
        : '也可将鼠标停在这里，按 Ctrl+V 粘贴文件') + '</small></span></button>' +
      '<input type="file" accept=".psd,.psb,image/vnd.adobe.photoshop" multiple hidden>' +
      '<div class="pfh-psd-message" role="status" hidden></div><div data-psd-results></div></div>';
    const input = dialog.querySelector('input');
    const drop = dialog.querySelector('.pfh-psd-drop');
    const status = dialog.querySelector('[role="status"]');
    const results = dialog.querySelector('[data-psd-results]');
    const entries = [];
    let selected = -1;
    let reading = false;
    const referenceCache = new Map();

    function render() {
      const previous = results.contains(document.activeElement) && document.activeElement;
      const focused = previous && Array.from(previous.attributes).find(({ name }) => name.startsWith('data-psd-'));
      const files = entries.length ? '<nav class="pfh-psd-files" aria-label="包装文件">' + entries.map((file, index) => {
        const type = file.report?.type;
        const label = file.moved ? '已归档' : file.moveError ? '未移动' : file.passed ? '通过' : file.error || file.matchError ? '失败' : file.report ? (file.report.type ? '有问题' : '待确认') : type === 'carton' ? '纸盒' : type === 'label' ? '标签' : '读取中';
        return '<button type="button" data-psd-file="' + index + '" aria-pressed="' + (index === selected) + '" title="' +
          escapeHtml(file.name) + '"><span>' + label + '</span><strong>' + escapeHtml(file.name) + '</strong></button>';
      }).join('') + '</nav>' : '';
      const auditCount = entries.filter((file) => file.sourcePath).length;
      const copyAuditButton = auditCount ? '<button type="button" class="pfh-psd-auto-process" data-psd-control="copy-archive-audit" ' + (reading ? 'disabled' : '') + '><strong>复制只读审核报告（' + auditCount + '）</strong><small>复制每个 PSD 的通过状态与需复核字段，便于回传结果</small></button>' : '';
      const selectedFile = entries[selected];
      const match = selectedFile && selectedFile.productMatch;
      const matchSummary = match ? '<div class="pfh-psd-coverage">自动匹配：' + escapeHtml(match.sku + ' · ' + match.productName) +
        ' · ' + escapeHtml(match.materialCode) + (match.copywritingFileName ? ' · 文案 ' + escapeHtml(match.copywritingFileName) : '') + '</div>' : '';
      results.innerHTML = copyAuditButton + files + matchSummary + productDevelopmentPsdReviewCurrentHtml(selectedFile);
      if (focused) results.querySelector('[' + focused.name + '="' + focused.value + '"]')?.focus({ preventScroll: true });
    }

    function message(text) {
      status.textContent = text;
      status.hidden = !text;
    }

    async function addFiles(files, sourceMetadata) {
      if (reading) return message('当前正在读取 PSD，请稍候完成后再添加文件');
      let added = 0;
      let unsupported = 0;
      const firstNewIndex = entries.length;
      for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const file = files[fileIndex];
        if (!/\.(psd|psb)$/i.test(file.name) && file.type !== 'image/vnd.adobe.photoshop') {
          unsupported++;
          continue;
        }
        const metadata = (Array.isArray(sourceMetadata) ? sourceMetadata[fileIndex] : sourceMetadata?.items?.[fileIndex]) || {};
        const id = metadata.id || [file.name, file.size, file.lastModified].join('|');
        if (entries.some((entry) => entry.id === id)) continue;
        if (!added) selected = entries.length;
        entries.push({ id, name: file.name, pending: file, folderSku: metadata.sku || '', sourcePath: metadata.sourcePath || '', filter: 'review', field: '', raw: false });
        added++;
      }
      message(unsupported ? '仅支持 PSD/PSB。已忽略 ' + unsupported + ' 个其他格式的文件。' : added ? '' : '所选文件已在列表中。');
      if (!added) return;
      reading = true;
      render();
      for (const entry of entries) {
        if (!entry.pending) continue;
        try {
          let entryReference = reference;
          if (autoMatch) {
            try {
              entry.productMatch = await productDevelopmentPsdReviewResolveFileReference(entry.name, referenceCache, entry.folderSku);
              entryReference = entry.productMatch.reference;
            } catch (error) {
              entry.matchError = formatErrorMessage(error);
            }
          }
          if (entry.matchError) {
            delete entry.pending;
            if (!dialog.open || !dialog.isConnected) break;
            render();
            continue;
          }
          const report = await productDevelopmentReadPsdText(entry.pending);
          entry.report = productDevelopmentPsdReviewAssess(report, entry.name, entryReference);
          entry.passed = productDevelopmentPsdReviewPassed(entry.report);
        } catch (error) {
          entry.error = formatErrorMessage(error);
        }
        delete entry.pending;
        if (!dialog.open || !dialog.isConnected) break;
        render();
      }
      reading = false;
      if (sourceMetadata?.auditArchive) {
        const audited = entries.slice(firstNewIndex).filter((entry) => entry.sourcePath);
        const passed = audited.filter((entry) => entry.passed).length;
        const problems = audited.length - passed;
        message('只读审核完成：' + audited.length + ' 个 PSD，通过 ' + passed + ' 个，需复核 ' + problems + ' 个。文件未移动或改名。' + (sourceMetadata.missingArchives ? ' 未找到 03 归档目录的产品 ' + sourceMetadata.missingArchives + ' 个。' : ''));
      }
      render();
    }

    dialog.addEventListener('click', async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.psdControl === 'copy-archive-audit') {
        const audited = entries.filter((entry) => entry.sourcePath);
        const lines = ['只读 PSD 文案审核结果：' + audited.length + ' 个文件'];
        audited.forEach((entry) => {
          const sku = entry.productMatch?.sku || entry.folderSku || 'SKU 未匹配';
          lines.push((entry.passed ? '通过' : '需复核') + ' | ' + sku + ' | ' + entry.sourcePath);
          if (!entry.passed) {
            lines.push('  问题：' + productDevelopmentPsdReviewIssue(entry.report, entry.error || entry.matchError));
            (entry.report?.rows || []).filter((row) => row.status === 'difference' || row.status === 'unread').forEach((row) => {
              lines.push('  ' + row.label + '（' + row.status + '） | PLM：' + (row.expected || '无') + ' | PSD：' + (row.actual || '未读取'));
            });
          }
        });
        try {
          await navigator.clipboard.writeText(lines.join('\n'));
          message('已复制 ' + audited.length + ' 个 PSD 的只读审核报告');
        } catch (error) {
          message('复制报告失败：' + formatErrorMessage(error));
        }
        return;
      }
      if (button.dataset.psdControl === 'audit-archive') {
        if (!autoMatch) return;
        if (reading) return message('当前正在读取 PSD，请稍候');
        const picker = getDirectoryPicker();
        if (!picker) return message('当前浏览器不支持目录读取，请使用最新版 Chrome 或 Edge');
        button.disabled = true;
        picker({ mode: 'read' }).then(async (root) => {
          if (!root) return;
          message('正在扫描产品目录中的 03 纸盒标签 PSD…');
          const batch = await productDevelopmentPsdReviewCollectArchivedFiles(root);
          if (!batch.files.length) {
            message('扫描了 ' + batch.productsScanned + ' 个含 SKU 的产品目录，没有找到 03 纸盒标签中的 PSD；文件未改动。');
            return;
          }
          message('找到 ' + batch.files.length + ' 个 PSD，正在逐个读取 PSD 图层并匹配 PLM 文案…');
          await addFiles(batch.files, { items: batch.metadata, auditArchive: true, missingArchives: batch.missingArchives });
        }).catch((error) => {
          if (error && error.name === 'AbortError') message('已取消选择工作目录，文件未改动');
          else message('归档目录只读审核失败：' + formatErrorMessage(error));
        }).finally(() => {
          if (button.isConnected) button.disabled = false;
        });
        return;
      }
      if (button.dataset.psdControl === 'auto-process') {
        if (!config.autoProcess) return;
        if (reading) return message('当前正在读取 PSD，请稍候');
        reading = true;
        button.disabled = true;
        productDevelopmentPsdReviewMovePassedFiles(reference, sku, message).then((result) => {
          if (result.cancelled) return;
          const lines = [];
          if (result.moved.length) lines.push('自动确认并归档 ' + result.moved.length + ' 个：' + result.moved.join('、'));
          if (result.renamed) lines.push('入口文件夹已改名为：' + result.sourceName);
          if (result.issues.length) lines.push('需人工处理：' + result.issues.join('；'));
          if (!lines.length) lines.push('没有通过审核的文件；所有 PSD 均保留原位。');
          message(lines.join('\n'));
          entries.splice(0, entries.length, ...result.reviewed);
          selected = Math.max(0, result.reviewed.findIndex((entry) => !entry.passed));
          render();
        }).catch((error) => {
          if (error && error.name === 'AbortError') message('已取消选择商品目录，文件未改动');
          else message('自动审核未完成，文件未移动：' + formatErrorMessage(error));
        }).finally(() => {
          reading = false;
          if (button.isConnected) button.disabled = false;
        });
        return;
      }
      if (button.dataset.psdControl === 'browse') {
        input.click();
        return;
      }
      const file = entries[selected];
      const setting = [
        ['psdFile', 'file'], ['psdFilter', 'filter'], ['psdField', 'field'], ['psdControl', 'control'],
      ].find(([key]) => button.dataset[key] !== undefined);
      if (!file || !setting) return;
      const [key, attribute] = setting;
      const value = button.dataset[key];
      if (attribute === 'file') selected = Number(value);
      if (attribute === 'filter') file.filter = value;
      if (attribute === 'field') file.field = value;
      if (value === 'raw') file.raw = !file.raw;
      render();
    });
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      input.value = '';
      if (files.length) addFiles(files);
    });
    dialog.addEventListener('dragover', (event) => {
      if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'copy';
      drop.classList.add('is-dragging');
    });
    dialog.addEventListener('dragleave', (event) => {
      if (!event.relatedTarget || !dialog.contains(event.relatedTarget)) drop.classList.remove('is-dragging');
    });
    dialog.addEventListener('drop', (event) => {
      const files = Array.from(event.dataTransfer?.files || []);
      drop.classList.remove('is-dragging');
      if (!files.length) return;
      event.preventDefault();
      event.stopPropagation();
      addFiles(files);
    });
    function handlePaste(event) {
      if (!dialog.isConnected) {
        document.removeEventListener('paste', handlePaste, true);
        return;
      }
      if (!dialog.open || !dialog.contains(document.activeElement) && !drop.matches(':hover')) return;
      const clipboard = event.clipboardData;
      const files = Array.from(clipboard?.files || []);
      if (!files.length) files.push(...Array.from(clipboard?.items || []).filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter(Boolean));
      if (!files.length) {
        if (drop.matches(':hover, :focus')) message('剪贴板中没有浏览器可读取的文件。可把 PSD 拖进此窗口。');
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      addFiles(files);
    }
    dialog.addEventListener('close', () => {
      document.removeEventListener('paste', handlePaste, true);
      dialog.remove();
      if (trigger && trigger.isConnected) trigger.focus();
    }, { once: true });
    render();
    panel.appendChild(dialog);
    dialog.showModal();
    document.addEventListener('paste', handlePaste, true);
  }
