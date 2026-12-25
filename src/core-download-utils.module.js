
  function buildExcelKeyword(data, extra) {
    if (state.settings.excelKeywordMode === 'brandName') {
      return [data.brand, data.name || (extra && extra.chineseName)].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    }
    return (extra && extra.englishName) || '';
  }

  function buildExcelFileName(data, extra) {
    const parts = [data.brand, data.name || (extra && extra.chineseName), data.sku].map(cleanFileNamePart).filter(Boolean);
    const base = parts.join(' ').replace(/\s+/g, ' ').trim();
    return sanitizeExcelFileName((base || data.sku || 'PLM\u4ea7\u54c1\u4fe1\u606f') + '.xlsx');
  }

  function cleanFileNamePart(value) {
    return String(value || '').replace(/[\\/:*?"<>|_]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const EXCEL_FILE_NAME_MAX_LENGTH = 100;
  const EXCEL_FILE_NAME_MAX_BYTES = 180;

  function excelFileNameByteLength(value) {
    return Array.from(value).reduce((total, character) => {
      const point = character.codePointAt(0);
      // Browser downloads replace spaces with NBSP; reserve two bytes for each space.
      return total + (point === 32 ? 2 : point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4);
    }, 0);
  }

  function sanitizeExcelFileName(filename) {
    const value = String(filename || '').replace(/\.xlsx$/i, '').replace(/[\\/:*?"<>|_]+/g, ' ').replace(/\s+/g, ' ').trim();
    const stem = value || 'PLM\u4ea7\u54c1\u4fe1\u606f';
    const extension = '.xlsx';
    if (stem.length + extension.length <= EXCEL_FILE_NAME_MAX_LENGTH && excelFileNameByteLength(stem + extension) <= EXCEL_FILE_NAME_MAX_BYTES) return stem + extension;
    const skuMatch = stem.match(/(?:^|\s)(SKU\d{1,32}(?:\s+等\d{1,6}个SKU)?)$/i);
    const suffix = skuMatch ? ' ' + skuMatch[1] : '';
    const reserved = '...' + suffix + extension;
    const maxLength = EXCEL_FILE_NAME_MAX_LENGTH - reserved.length;
    const maxBytes = EXCEL_FILE_NAME_MAX_BYTES - excelFileNameByteLength(reserved);
    const source = skuMatch ? stem.slice(0, skuMatch.index) : stem;
    let shortened = '';
    let bytes = 0;
    for (const character of source) {
      const characterBytes = excelFileNameByteLength(character);
      if (shortened.length + character.length > maxLength || bytes + characterBytes > maxBytes) break;
      shortened += character;
      bytes += characterBytes;
    }
    return shortened.trimEnd() + reserved;
  }

  function toBrowserDownloadFileName(filename) {
    return sanitizeDownloadFileName(filename).replace(/ /g, '\u00a0');
  }

  function sanitizeDownloadFileName(filename) {
    const raw = String(filename || '').trim();
    const match = raw.match(/(\.[a-z0-9]{2,8})$/i);
    const ext = match ? match[1] : '';
    const stem = (ext ? raw.slice(0, -ext.length) : raw).replace(/[\\/:*?"<>|_]+/g, ' ').replace(/\s+/g, ' ').trim();
    return (stem || 'PLM\u6587\u4ef6') + ext;
  }

  async function chooseExcelSaveTarget(filename) {
    if (state.settings.excelDownloadMode === 'direct') return { type: 'download', direct: true };
    const picker = getSaveFilePicker();
    if (!picker) return { type: 'download' };
    try {
      const handle = await picker({
        suggestedName: sanitizeExcelFileName(filename),
        types: [{
          description: 'Excel Workbook',
          accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] },
        }],
      });
      return { type: 'fileSystem', handle };
    } catch (error) {
      if (error && error.name === 'AbortError') return null;
      console.warn('VelvetFloat save picker failed, fallback to download:', error);
      showToast(L.excelSavePickerUnavailable);
      return { type: 'download' };
    }
  }

  function getSaveFilePicker() {
    if (typeof unsafeWindow !== 'undefined' && typeof unsafeWindow.showSaveFilePicker === 'function') {
      return (options) => unsafeWindow.showSaveFilePicker(options);
    }
    if (typeof window.showSaveFilePicker === 'function') return (options) => window.showSaveFilePicker(options);
    return null;
  }

  async function chooseCopywritingSaveTarget(filename) {
    const picker = getSaveFilePicker();
    if (!picker) throw new Error('浏览器无法打开保存位置窗口，请使用支持文件保存窗口的 Chrome 或 Edge');
    try {
      return await picker({ suggestedName: sanitizeDownloadFileName(filename), types: [{ description: 'Word Document', accept: { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'] } }] });
    } catch (error) {
      if (error && error.name === 'AbortError') return null;
      throw new Error('无法打开文案保存窗口：' + formatErrorMessage(error));
    }
  }

  function getDirectoryPicker() {
    if (typeof unsafeWindow !== 'undefined' && typeof unsafeWindow.showDirectoryPicker === 'function') {
      return (options) => unsafeWindow.showDirectoryPicker(options);
    }
    if (typeof window.showDirectoryPicker === 'function') return (options) => window.showDirectoryPicker(options);
    return null;
  }

  const SIZE_IMAGE_DIRECTORY_DB_NAME = 'plm-floating-helper-size-image-output-v1';
  const SIZE_IMAGE_DIRECTORY_DB_STORE = 'handles';
  const sizeImageDirectoryHandles = new Map();
  let sizeImageDirectoryLoadPromise = null;

  function getSizeImageDirectoryIndexedDb() {
    if (typeof unsafeWindow !== 'undefined' && unsafeWindow.indexedDB) return unsafeWindow.indexedDB;
    if (typeof window !== 'undefined' && window.indexedDB) return window.indexedDB;
    return typeof indexedDB !== 'undefined' ? indexedDB : null;
  }

  function openSizeImageDirectoryDb() {
    const indexedDb = getSizeImageDirectoryIndexedDb();
    if (!indexedDb) return Promise.reject(new Error('当前浏览器无法记住尺寸图保存位置'));
    return new Promise((resolve, reject) => {
      const request = indexedDb.open(SIZE_IMAGE_DIRECTORY_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(SIZE_IMAGE_DIRECTORY_DB_STORE)) request.result.createObjectStore(SIZE_IMAGE_DIRECTORY_DB_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('打开尺寸图保存位置失败'));
      request.onblocked = () => reject(new Error('尺寸图保存位置存储正在升级，请关闭其他 PLM 标签页后重试'));
    });
  }

  function readSizeImageDirectoryHandles() {
    return openSizeImageDirectoryDb().then((db) => new Promise((resolve, reject) => {
      const handles = new Map();
      const transaction = db.transaction(SIZE_IMAGE_DIRECTORY_DB_STORE, 'readonly');
      const request = transaction.objectStore(SIZE_IMAGE_DIRECTORY_DB_STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && cursor.value && typeof cursor.value.getFileHandle === 'function') {
          handles.set(cursor.key, cursor.value);
        }
        cursor.continue();
      };
      transaction.oncomplete = () => { db.close(); resolve(handles); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('读取尺寸图保存位置失败')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('读取尺寸图保存位置失败')); };
    }));
  }

  function writeSizeImageDirectoryHandle(sku, handle) {
    const key = String(sku || '').trim();
    if (!key) return Promise.resolve();
    return openSizeImageDirectoryDb().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(SIZE_IMAGE_DIRECTORY_DB_STORE, 'readwrite');
      transaction.objectStore(SIZE_IMAGE_DIRECTORY_DB_STORE).put(handle, key);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('记住尺寸图保存位置失败')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('记住尺寸图保存位置失败')); };
    }));
  }

  function deleteSizeImageDirectoryHandle(sku) {
    const key = String(sku || '').trim();
    if (!key) return Promise.resolve();
    return openSizeImageDirectoryDb().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(SIZE_IMAGE_DIRECTORY_DB_STORE, 'readwrite');
      transaction.objectStore(SIZE_IMAGE_DIRECTORY_DB_STORE).delete(key);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('清除尺寸图保存位置失败')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('清除尺寸图保存位置失败')); };
    }));
  }

  function hydrateSizeImageDirectoryHandles() {
    if (!sizeImageDirectoryLoadPromise) {
      sizeImageDirectoryLoadPromise = readSizeImageDirectoryHandles().then((handles) => {
        handles.forEach((handle, sku) => sizeImageDirectoryHandles.set(sku, handle));
      }).catch((error) => {
        console.warn('VelvetFloat size image directories could not be loaded:', error);
      });
    }
    return sizeImageDirectoryLoadPromise;
  }

  hydrateSizeImageDirectoryHandles();

  const BARCODE_DIRECTORY_DB_NAME = 'plm-floating-helper-barcode-output-v1';
  const BARCODE_DIRECTORY_DB_STORE = 'handles';
  const BARCODE_DIRECTORY_DB_KEY = 'sku-barcode-output';
  let barcodeOutputDirectoryHandle = null;
  let barcodeOutputDirectoryLoadPromise = null;

  function getBarcodeDirectoryIndexedDb() {
    if (typeof unsafeWindow !== 'undefined' && unsafeWindow.indexedDB) return unsafeWindow.indexedDB;
    if (typeof window !== 'undefined' && window.indexedDB) return window.indexedDB;
    return typeof indexedDB !== 'undefined' ? indexedDB : null;
  }

  function openBarcodeDirectoryDb() {
    const indexedDb = getBarcodeDirectoryIndexedDb();
    if (!indexedDb) return Promise.reject(new Error('当前浏览器无法保存本机文件夹授权'));
    return new Promise((resolve, reject) => {
      const request = indexedDb.open(BARCODE_DIRECTORY_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(BARCODE_DIRECTORY_DB_STORE)) request.result.createObjectStore(BARCODE_DIRECTORY_DB_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('打开条码保存位置失败'));
      request.onblocked = () => reject(new Error('条码保存位置存储正在升级，请关闭其他 PLM 标签页后重试'));
    });
  }

  async function readBarcodeOutputDirectoryHandle() {
    const db = await openBarcodeDirectoryDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(BARCODE_DIRECTORY_DB_STORE, 'readonly');
      const request = transaction.objectStore(BARCODE_DIRECTORY_DB_STORE).get(BARCODE_DIRECTORY_DB_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('读取条码保存位置失败'));
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('读取条码保存位置失败')); };
    });
  }

  async function writeBarcodeOutputDirectoryHandle(handle) {
    const db = await openBarcodeDirectoryDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(BARCODE_DIRECTORY_DB_STORE, 'readwrite');
      transaction.objectStore(BARCODE_DIRECTORY_DB_STORE).put(handle, BARCODE_DIRECTORY_DB_KEY);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('记住条码保存位置失败')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('记住条码保存位置失败')); };
    });
  }

  async function deleteBarcodeOutputDirectoryHandle() {
    const db = await openBarcodeDirectoryDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(BARCODE_DIRECTORY_DB_STORE, 'readwrite');
      transaction.objectStore(BARCODE_DIRECTORY_DB_STORE).delete(BARCODE_DIRECTORY_DB_KEY);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error || new Error('清除条码保存位置失败')); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('清除条码保存位置失败')); };
    });
  }

  function barcodeOutputDirectoryStatusText() {
    if (!state.barcodeOutputDirectoryLoaded) return '正在读取保存位置…';
    return state.barcodeOutputDirectoryName
      ? '已指定：' + state.barcodeOutputDirectoryName
      : '未指定 · 使用浏览器默认下载位置';
  }

  function refreshBarcodeOutputDirectorySettings() {
    const panel = typeof document !== 'undefined' && document.getElementById(PANEL_ID);
    if (!panel) return;
    const status = panel.querySelector('[data-barcode-directory-status]');
    if (status) status.textContent = barcodeOutputDirectoryStatusText();
    const clearButton = panel.querySelector('[data-action="barcode-output-directory-clear"]');
    if (clearButton) clearButton.disabled = !state.barcodeOutputDirectoryName;
  }

  function hydrateBarcodeOutputDirectoryHandle() {
    if (!barcodeOutputDirectoryLoadPromise) {
      barcodeOutputDirectoryLoadPromise = readBarcodeOutputDirectoryHandle().then((handle) => {
        barcodeOutputDirectoryHandle = handle && typeof handle.getFileHandle === 'function' ? handle : null;
        state.barcodeOutputDirectoryName = barcodeOutputDirectoryHandle ? String(barcodeOutputDirectoryHandle.name || '') : '';
        state.barcodeOutputDirectoryLoaded = true;
        refreshBarcodeOutputDirectorySettings();
        return barcodeOutputDirectoryHandle;
      }).catch(() => {
        barcodeOutputDirectoryHandle = null;
        state.barcodeOutputDirectoryName = '';
        state.barcodeOutputDirectoryLoaded = true;
        refreshBarcodeOutputDirectorySettings();
        return null;
      });
    }
    return barcodeOutputDirectoryLoadPromise;
  }

  function chooseBarcodeOutputDirectory() {
    const picker = getDirectoryPicker();
    if (!picker) return Promise.reject(new Error('当前浏览器不支持选择保存文件夹，请使用 Chrome 或 Edge'));
    let selection;
    try {
      selection = picker({ id: 'pfh-sku-barcode-output', mode: 'readwrite' });
    } catch (error) {
      return Promise.reject(error);
    }
    return Promise.resolve(selection).then(async (handle) => {
      if (!handle) return null;
      let persisted = true;
      try {
        await writeBarcodeOutputDirectoryHandle(handle);
      } catch (error) {
        persisted = false;
        console.warn('VelvetFloat barcode directory could not be persisted:', error);
      }
      barcodeOutputDirectoryHandle = handle;
      barcodeOutputDirectoryLoadPromise = Promise.resolve(handle);
      state.barcodeOutputDirectoryName = String(handle.name || '所选文件夹');
      state.barcodeOutputDirectoryLoaded = true;
      refreshBarcodeOutputDirectorySettings();
      return { handle, persisted };
    });
  }

  async function clearBarcodeOutputDirectory() {
    let persisted = true;
    try {
      await deleteBarcodeOutputDirectoryHandle();
    } catch (error) {
      persisted = false;
      console.warn('VelvetFloat barcode directory could not be cleared:', error);
    }
    barcodeOutputDirectoryHandle = null;
    barcodeOutputDirectoryLoadPromise = Promise.resolve(null);
    state.barcodeOutputDirectoryName = '';
    state.barcodeOutputDirectoryLoaded = true;
    refreshBarcodeOutputDirectorySettings();
    return { persisted };
  }

  function saveBarcodeBlob(blob, filename) {
    const saveToDirectory = (handle) => {
      if (!handle || typeof handle.getFileHandle !== 'function') {
        downloadBlob(blob, filename);
        return Promise.resolve({ mode: 'download' });
      }
      let permissionRequest;
      try {
        permissionRequest = typeof handle.requestPermission === 'function'
          ? handle.requestPermission({ mode: 'readwrite' })
          : typeof handle.queryPermission === 'function' ? handle.queryPermission({ mode: 'readwrite' }) : 'denied';
      } catch (error) {
        permissionRequest = Promise.reject(error);
      }
      return Promise.resolve(permissionRequest).then(async (permission) => {
        if (permission !== 'granted') throw new Error('条码保存文件夹的写入授权已失效');
        const fileHandle = await handle.getFileHandle(sanitizeDownloadFileName(filename), { create: true });
        await writeImageBlobToFileHandle(fileHandle, blob);
        return { mode: 'directory', directoryName: String(handle.name || '') };
      }).catch((error) => {
        downloadBlob(blob, filename);
        return { mode: 'download-fallback', directoryName: String(handle.name || ''), error };
      });
    };
    if (barcodeOutputDirectoryHandle) return saveToDirectory(barcodeOutputDirectoryHandle);
    return hydrateBarcodeOutputDirectoryHandle().then(saveToDirectory);
  }

  hydrateBarcodeOutputDirectoryHandle();

  async function writeImageBlobToFileHandle(handle, blob) {
    const writable = await handle.createWritable();
    try {
      await writable.write(blob);
      await writable.close();
    } catch (error) {
      try { await writable.abort(); } catch (_) {}
      throw error;
    }
  }

  async function saveImageFiles(files, options) {
    const beforeWrite = options && typeof options.beforeWrite === 'function' ? options.beforeWrite : null;
    const directoryKey = String(options && options.directoryKey || '').trim();
    const forceDirectoryPicker = Boolean(options && options.forceDirectoryPicker);
    const items = (Array.isArray(files) ? files : [])
      .map((item) => ({ name: sanitizeDownloadFileName(item && item.name), dataUrl: String(item && (item.dataUrl || item.url) || '') }))
      .filter((item) => item.name && item.dataUrl);
    if (!items.length) return { mode: 'empty', count: 0 };

    const directoryPicker = getDirectoryPicker();
    let directoryPromise = null;
    let directoryPromiseUsesRemembered = false;
    let directoryPromiseUsesPicker = false;
    const rememberedDirectory = directoryKey && !forceDirectoryPicker ? sizeImageDirectoryHandles.get(directoryKey) : null;
    if (rememberedDirectory) {
      directoryPromiseUsesRemembered = true;
      try {
        const permissionRequest = typeof rememberedDirectory.requestPermission === 'function'
          ? rememberedDirectory.requestPermission({ mode: 'readwrite' })
          : typeof rememberedDirectory.queryPermission === 'function' ? rememberedDirectory.queryPermission({ mode: 'readwrite' }) : 'denied';
        directoryPromise = Promise.resolve(permissionRequest).then((permission) => {
          if (permission !== 'granted') throw new Error('尺寸图保存文件夹的写入授权已失效');
          return rememberedDirectory;
        });
      } catch (error) {
        directoryPromise = Promise.reject(error);
      }
    } else if (directoryPicker) {
      directoryPromiseUsesPicker = true;
      try {
        directoryPromise = directoryPicker({ id: 'pfh-size-image-output', mode: 'readwrite' });
      } catch (error) {
        if (error && error.name === 'AbortError') return { mode: 'cancelled', cancelled: true, count: 0 };
        // Permission/security errors fall back to the existing per-file picker.
      }
    }

    // Decode the generated JPGs while the user is choosing a destination folder.
    // This used to begin only after the folder picker closed, adding a visible pause.
    const blobPreparation = Promise.all(items.map(async (item) => {
      const response = await fetch(item.dataUrl);
      if (!response.ok) throw new Error('图片数据读取失败');
      return { ...item, blob: await response.blob() };
    })).then((value) => ({ value }), (error) => ({ error }));

    let directory = null;
    let directoryPermissionExpired = false;
    let directoryRemembered = false;
    if (directoryPromise) {
      try {
        directory = await directoryPromise;
        if (directory && directoryPromiseUsesPicker && directoryKey) {
          sizeImageDirectoryHandles.set(directoryKey, directory);
          try {
            await writeSizeImageDirectoryHandle(directoryKey, directory);
            directoryRemembered = true;
          } catch (error) {
            console.warn('VelvetFloat size image directory could not be persisted:', error);
          }
        } else if (directory && directoryPromiseUsesRemembered) {
          directoryRemembered = true;
        }
      } catch (error) {
        if (error && error.name === 'AbortError') return { mode: 'cancelled', cancelled: true, count: 0 };
        if (directoryPromiseUsesRemembered) {
          directoryPermissionExpired = true;
          sizeImageDirectoryHandles.delete(directoryKey);
          deleteSizeImageDirectoryHandle(directoryKey).catch(() => {});
        }
        // Permission/security errors fall back to the existing per-file picker.
      }
    }

    const prepared = await blobPreparation;
    if (prepared.error) throw prepared.error;
    const blobs = prepared.value;

    if (directoryPermissionExpired) {
      if (beforeWrite && await beforeWrite() === false) return { mode: 'cancelled', cancelled: true, count: 0 };
      blobs.forEach((item) => downloadBlob(item.blob, item.name));
      return { mode: 'download-fallback', count: blobs.length, directoryName: String(rememberedDirectory && rememberedDirectory.name || '') };
    }

    if (directory) {
      // Entitlement checks run only after the user chose the directory and before any write.
      if (beforeWrite && await beforeWrite() === false) return { mode: 'cancelled', cancelled: true, count: 0 };
      // Keep duplicate names ordered (the later item overwrites the earlier one),
      // while independent files are written concurrently.
      const byName = new Map();
      blobs.forEach((item) => {
        if (!byName.has(item.name)) byName.set(item.name, []);
        byName.get(item.name).push(item);
      });
      const writeResults = await Promise.allSettled(Array.from(byName, async ([name, namedItems]) => {
        const handle = await directory.getFileHandle(name, { create: true });
        for (const item of namedItems) await writeImageBlobToFileHandle(handle, item.blob);
      }));
      const failedWrite = writeResults.find((result) => result.status === 'rejected');
      if (failedWrite) {
        if (failedWrite.reason && typeof failedWrite.reason === 'object') {
          failedWrite.reason.savedCount = writeResults.filter((result) => result.status === 'fulfilled').length;
        }
        throw failedWrite.reason;
      }
      return { mode: 'folder', count: blobs.length, directoryName: String(directory.name || ''), directoryRemembered };
    }

    const picker = getSaveFilePicker();
    if (!picker) return { mode: 'unsupported', count: 0 };
    let savedCount = 0;
    try {
      for (const item of blobs) {
        const handle = await picker({
          suggestedName: item.name,
          types: [{ description: 'JPEG Image', accept: { 'image/jpeg': ['.jpg', '.jpeg'] } }],
        });
        if (savedCount === 0 && beforeWrite && await beforeWrite() === false) {
          return { mode: 'cancelled', cancelled: true, count: 0 };
        }
        await writeImageBlobToFileHandle(handle, item.blob);
        savedCount += 1;
      }
    } catch (error) {
      if (error && typeof error === 'object') error.savedCount = savedCount;
      throw error;
    }
    return { mode: 'files', count: savedCount };
  }

  async function saveExcelBlob(blob, filename, target) {
    if (target && target.type === 'fileSystem' && target.handle) {
      const writable = await target.handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    }
    if (!target || !target.direct) showToast(L.excelSavePickerUnavailable);
    downloadBlob(blob, sanitizeExcelFileName(filename));
  }

  function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  function fetchImageForExcel(url, fallbackUrl) {
    return new Promise((resolve, reject) => {
      const done = async (arrayBuffer, contentType) => {
        const extension = /png/i.test(contentType || url) ? 'png' : 'jpeg';
        const dataUrl = 'data:image/' + extension + ';base64,' + arrayBufferToBase64(arrayBuffer);
        const size = await getImageSize(dataUrl).catch(() => ({ width: 118, height: 64 }));
        resolve({ dataUrl, extension, width: size.width, height: size.height });
      };
      const request = (targetUrl, allowFallback) => {
        if (typeof GM_xmlhttpRequest === 'function') {
          GM_xmlhttpRequest({
            method: 'GET',
            url: targetUrl,
            responseType: 'arraybuffer',
            timeout: 8000,
            onload: (res) => {
              if (res.status >= 200 && res.status < 300) done(res.response, res.responseHeaders || targetUrl);
              else if (allowFallback && fallbackUrl && fallbackUrl !== targetUrl) request(fallbackUrl, false);
              else reject(new Error('image status ' + res.status));
            },
            onerror: () => allowFallback && fallbackUrl && fallbackUrl !== targetUrl ? request(fallbackUrl, false) : reject(new Error('image request failed')),
            ontimeout: () => allowFallback && fallbackUrl && fallbackUrl !== targetUrl ? request(fallbackUrl, false) : reject(new Error('image request timeout')),
          });
          return;
        }
        fetchWithTimeout(targetUrl, 8000).then((res) => {
          if (!res.ok) throw new Error('image status ' + res.status);
          return res.arrayBuffer().then((buffer) => done(buffer, res.headers.get('content-type') || targetUrl));
        }).catch((error) => {
          if (allowFallback && fallbackUrl && fallbackUrl !== targetUrl) request(fallbackUrl, false);
          else reject(error);
        });
      };
      request(url, true);
    });
  }

  function getLedgerAiImageContentType(headers, url) {
    const headerMatch = String(headers || '').match(/(?:^|\r?\n)content-type:\s*([^\r\n]+)/i);
    const headerType = headerMatch ? String(headerMatch[1]).trim().split(';')[0].toLowerCase() : '';
    if (headerType) return headerType;
    if (/\.jpe?g(?:[?#]|$)/i.test(String(url || ''))) return 'image/jpeg';
    if (/\.webp(?:[?#]|$)/i.test(String(url || ''))) return 'image/webp';
    if (/\.gif(?:[?#]|$)/i.test(String(url || ''))) return 'image/gif';
    if (/\.svg(?:[?#]|$)/i.test(String(url || ''))) return 'image/svg+xml';
    return 'image/png';
  }

  function fetchLedgerAiImageBlob(url) {
    return new Promise((resolve, reject) => {
      const targetUrl = String(url || '').trim();
      if (!targetUrl) {
        reject(new Error('图片地址为空'));
        return;
      }
      const resolveArrayBuffer = (buffer, contentType) => {
        if (buffer instanceof ArrayBuffer) {
          resolve(new Blob([buffer], { type: contentType }));
          return;
        }
        if (buffer instanceof Blob) {
          resolve(buffer);
          return;
        }
        if (buffer && buffer.buffer instanceof ArrayBuffer) {
          resolve(new Blob([buffer.buffer], { type: contentType }));
          return;
        }
        reject(new Error('图片响应格式无法识别'));
      };
      // Transient network failures (proxy hiccups, CDN connection resets) show
      // up as GM onerror with no status code. Retry twice with backoff before
      // giving up; a real HTTP error still fails immediately. When the GM path
      // is exhausted, fall back to page-context fetch: the image CDN sends
      // Access-Control-Allow-Origin: *, and page requests can succeed where
      // Tampermonkey requests fail (different network path under some PAC /
      // proxy setups — observed as thumbnails rendering but GM downloads dying).
      const attempts = [0, 600, 1800];
      const attemptCount = attempts.length;
      const runFetch = (attemptIndex, onFinalFailure) => {
        fetchWithTimeout(targetUrl, 30000).then((response) => {
          if (!response.ok) throw new Error('图片下载失败：HTTP ' + response.status);
          return response.blob();
        }).then(resolve).catch((error) => {
          const transient = !(error && /图片下载失败：HTTP/.test(String(error && error.message)));
          if (transient && attemptIndex + 1 < attemptCount) {
            setTimeout(() => runFetch(attemptIndex + 1, onFinalFailure), attempts[attemptIndex + 1]);
            return;
          }
          onFinalFailure(error);
        });
      };
      if (typeof GM_xmlhttpRequest === 'function') {
        const runGmFallback = (timeout) => {
          runFetch(0, () => reject(new Error(timeout
            ? '图片下载失败：请求超时（直连与备用通道均已重试，请检查网络或代理）'
            : '图片下载失败：网络错误（直连与备用通道均已重试，请检查网络或代理）')));
        };
        const run = (attemptIndex) => {
          GM_xmlhttpRequest({
            method: 'GET',
            url: targetUrl,
            responseType: 'arraybuffer',
            timeout: 30000,
            onload: (response) => {
              if (response.status < 200 || response.status >= 300) {
                reject(new Error('图片下载失败：HTTP ' + response.status));
                return;
              }
              resolveArrayBuffer(response.response, getLedgerAiImageContentType(response.responseHeaders, targetUrl));
            },
            onerror: () => {
              if (attemptIndex + 1 < attemptCount) {
                setTimeout(() => run(attemptIndex + 1), attempts[attemptIndex + 1]);
                return;
              }
              runGmFallback(false);
            },
            ontimeout: () => {
              if (attemptIndex + 1 < attemptCount) {
                setTimeout(() => run(attemptIndex + 1), attempts[attemptIndex + 1]);
                return;
              }
              runGmFallback(true);
            },
          });
        };
        run(0);
        return;
      }
      runFetch(0, reject);
    });
  }

  function fetchWithTimeout(url, timeout, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    return fetch(url, { ...(options || {}), signal: controller.signal }).finally(() => clearTimeout(timer));
  }

  async function detectParameterImageType(blob) {
    if (!blob || !blob.size || typeof blob.slice !== 'function') return null;
    let bytes;
    try { bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer()); } catch (_) { return null; }
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
      return { mimeType: 'image/png', extension: 'png' };
    }
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { mimeType: 'image/jpeg', extension: 'jpg' };
    }
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
      return { mimeType: 'image/webp', extension: 'webp' };
    }
    return null;
  }

  async function loadParameterEffectImage(data) {
    const sku = data.sku;
    const cached = loadData(sku) || data;
    const imageRecords = [data, cached].filter(Boolean);
    let imageUrl = '';
    for (const record of imageRecords) {
      const reusableSkuImage = /^(?:effectImage|productListImage)$/.test(record.skuImageSource || '')
        ? record.skuImageUrl || record.skuImageFallbackUrl : '';
      imageUrl = [reusableSkuImage, record.productListImageUrl, record.productListImageFallbackUrl]
        .map((value) => String(value || '').trim())
        .find(Boolean) || '';
      if (imageUrl) break;
    }
    if (!imageUrl) {
      const projectImage = await fetchManualSkuProjectImage(sku, cached).catch(() => null);
      imageUrl = projectImage && projectImage.imageUrl;
    }
    if (!imageUrl) {
      const skuImage = await fetchLedgerAiImageSkuPreflight(sku, cached);
      if (skuImage.source === 'plm-sku-pic') imageUrl = skuImage.url;
    }
    if (!imageUrl) throw new Error('PLM 未找到当前 SKU 的效果图，请手动导入。');

    const url = stripOssResizeParams(imageUrl);
    const blob = await fetchLedgerAiImageBlob(url);
    const imageType = await detectParameterImageType(blob);
    if (!imageType) {
      throw new Error('PLM 商品图下载后不是有效的 PNG、JPG 或 WebP 图片（响应类型 ' + String(blob && blob.type || '未知')
        + '，' + Number(blob && blob.size || 0) + ' 字节）。请刷新 SKU 图片或手动导入。');
    }
    return new File([blob], sku + '.' + imageType.extension, { type: imageType.mimeType });
  }

  async function requestParameterCutout(path, token, options = {}, timeout = 15000) {
    const response = await fetchWithTimeout('https://api.westmonth.com/ai/chat/api/v1/admin/image/' + path, timeout, {
      ...options,
      credentials: 'omit',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, ...options.headers },
    }).catch(() => { throw new Error('连接 AI 抠图服务失败，请检查网络后重试。'); });
    if (response.status === 401 || response.status === 403) throw new Error('AI 平台未接受当前 PLM 登录授权，请确认账号有抠图权限。');
    if (!response.ok) throw new Error('AI 抠图服务请求失败（HTTP ' + response.status + '）。');

    const body = await response.json().catch(() => null);
    if (body && Number(body.code) === 10004) throw new Error('AI 平台登录已失效，请重新登录后重试。');
    if (!body || body.code !== 0 || !body.data) throw new Error('AI 抠图服务未返回有效结果，请稍后重试。');
    return body.data;
  }

  function getParameterCutoutImageUrl(value) {
    try {
      const url = new URL(value);
      if (url.origin === 'https://ai-obj.westmonth.com' && !url.username && !url.password) return url.href;
    } catch (_) {}
    throw new Error('AI 抠图服务未返回可用的图片地址。');
  }

  async function downloadParameterCutoutResult(url, sourceFile) {
    const imageUrl = getParameterCutoutImageUrl(url);
    const blob = await fetchLedgerAiImageBlob(imageUrl);
    const imageType = await detectParameterImageType(blob);
    if (!imageType) {
      throw new Error('AI 抠图结果下载后不是有效的 PNG、JPG 或 WebP 图片（响应类型 ' + String(blob && blob.type || '未知')
        + '，' + Number(blob && blob.size || 0) + ' 字节），请重试。');
    }
    return {
      file: new File([blob], String(sourceFile && sourceFile.name || 'parameter-source').replace(/\.[^.]+$/, '') + '-透明.' + imageType.extension, { type: imageType.mimeType }),
      url: imageUrl,
    };
  }

  async function cutoutParameterEffectImage(file, cachedUrl) {
    let cacheMissReason = '';
    if (cachedUrl) {
      try { return { ...(await downloadParameterCutoutResult(cachedUrl, file)), cacheHit: true }; }
      catch (error) { cacheMissReason = String(error && error.message || error); }
    }
    const token = await waitForPlmBearerToken();
    if (!token) throw new Error('请先登录 PLM，再使用 AI 抠图。');

    const form = new FormData();
    form.append('type', '1');
    form.append('file', file);
    const uploaded = await requestParameterCutout('upload', token, { method: 'POST', body: form }, 30000);
    const { job_id: jobId } = await requestParameterCutout('cutout', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ color: '', image_urls: [getParameterCutoutImageUrl(uploaded.url)], strategy: 'product' }),
    });
    if (typeof jobId !== 'string' || !jobId) throw new Error('AI 抠图服务未返回任务编号。');

    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      await wait(3000);
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const result = await requestParameterCutout('get-job?job_id=' + encodeURIComponent(jobId), token, {}, Math.min(15000, remaining));
      if (result.status === 4) throw new Error('AI 抠图任务失败，请重试或手动导入。');
      if (result.status === 3) {
        const url = getParameterCutoutImageUrl(result.result?.[0]?.[0]);
        return { ...(await downloadParameterCutoutResult(url, file)), cacheHit: false, cacheMissReason };
      }
    }
    throw new Error('等待 AI 抠图超时，请稍后重试或手动导入。');
  }

  function getImageSize(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });
      image.onerror = reject;
      image.src = dataUrl;
    });
  }

  function getExcelImageAnchor(imageInfo, rowOffset) {
    const boxWidth = 170;
    const boxHeight = 124;
    const width = Number(imageInfo.width) || boxWidth;
    const height = Number(imageInfo.height) || boxHeight;
    const ratio = Math.min(boxWidth / width, boxHeight / height);
    const fitWidth = Math.max(1, Math.round(width * ratio));
    const fitHeight = Math.max(1, Math.round(height * ratio));
    return {
      tl: { col: 2.85, row: 3.17 + (Number(rowOffset) || 0) },
      ext: { width: fitWidth, height: fitHeight },
      editAs: 'oneCell',
    };
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  function downloadBlob(blob, filename) {
    const safeName = sanitizeDownloadFileName(filename);
    const browserName = toBrowserDownloadFileName(safeName);
    const panel = ensurePanel();
    state.ignoreOutsideClickUntil = Date.now() + 1500;
    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = URL.createObjectURL(blob);
    link.download = browserName;
    panel.appendChild(link);
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(link.href);
      link.remove();
    }, 0);
  }

  async function createStoredZipBlob(files, onProgress) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((Math.floor(now.getSeconds() / 2)) & 31);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const nameBytes = encoder.encode(String(file.path || file.filename || ('file-' + index)));
      const data = new Uint8Array(await file.blob.arrayBuffer());
      if (data.byteLength > 0xffffffff || offset > 0xffffffff) throw new Error('ZIP file is too large');
      const crc = crc32Bytes(data);
      const local = new Uint8Array(30);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.byteLength, true);
      lv.setUint32(22, data.byteLength, true);
      lv.setUint16(26, nameBytes.byteLength, true);
      const central = new Uint8Array(46);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.byteLength, true);
      cv.setUint32(24, data.byteLength, true);
      cv.setUint16(28, nameBytes.byteLength, true);
      cv.setUint32(42, offset, true);
      localParts.push(local, nameBytes, data);
      centralParts.push(central, nameBytes);
      offset += local.byteLength + nameBytes.byteLength + data.byteLength;
      if (typeof onProgress === 'function') onProgress(index + 1, files.length);
      await wait(0);
    }
    const centralOffset = offset;
    const centralSize = centralParts.reduce((sum, part) => sum + part.byteLength, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralOffset, true);
    return new Blob(localParts.concat(centralParts, end), { type: 'application/zip' });
  }

  function crc32Bytes(bytes) {
    if (!crc32Bytes.table) {
      crc32Bytes.table = Array.from({ length: 256 }, (_, value) => {
        let entry = value;
        for (let bit = 0; bit < 8; bit += 1) entry = (entry >>> 1) ^ (0xedb88320 & -(entry & 1));
        return entry >>> 0;
      });
    }
    let crc = 0xffffffff;
    for (let index = 0; index < bytes.length; index += 1) crc = (crc >>> 8) ^ crc32Bytes.table[(crc ^ bytes[index]) & 0xff];
    return (crc ^ 0xffffffff) >>> 0;
  }

  async function downloadToyLabelBatchArchive(options) {
    const opts = options || {};
    const memoryFiles = Array.isArray(state.toyLabelBatchFiles) ? state.toyLabelBatchFiles.splice(0) : [];
    const manifest = loadToyLabelExportManifest();
    const persistedFiles = [];
    for (const entry of manifest.files) {
      const blob = await getUploadFile(entry.key).catch((error) => {
        console.warn('VelvetFloat toy label staged file read failed:', error);
        return null;
      });
      if (blob) persistedFiles.push({ sku: entry.sku, filename: entry.filename, blob });
    }
    const files = [];
    const seen = new Set();
    persistedFiles.concat(memoryFiles).forEach((file) => {
      const key = String(file && file.sku || '') + '\u0000' + String(file && file.filename || '');
      if (!file || !file.blob || !file.filename || seen.has(key)) return;
      seen.add(key);
      files.push(file);
    });
    if (!files.length) {
      addLog('warn', '批量玩具标签：没有可打包的 PSD 和图片', '');
      return false;
    }
    const nativeZipFiles = files.map((file) => ({
      ...file,
      path: (cleanFileNamePart(file.sku || '\u73a9\u5177\u6807\u7b7e') || '\u73a9\u5177\u6807\u7b7e') + '/' + sanitizeDownloadFileName(file.filename),
    }));
    addLog('info', '\u6279\u91cf\u73a9\u5177\u6807\u7b7e\uff1a\u6b63\u5728\u5199\u5165 ZIP', nativeZipFiles.length + '\u4e2a\u6587\u4ef6');
    const nativeBlob = await createStoredZipBlob(nativeZipFiles, (done, total) => {
      state.excelStatus = '\u6b63\u5728\u6253\u5305 ZIP ' + done + '/' + total;
    });
    downloadBlob(nativeBlob, '\u73a9\u5177\u6807\u7b7e\u6279\u91cf\u5305_' + new Date().toISOString().slice(0, 10) + '.zip');
    if (opts.keepStagedFiles) {
      manifest.downloaded = true;
      saveToyLabelExportManifest(manifest);
    } else await clearToyLabelExportManifest(manifest);
    addLog('success', '\u6279\u91cf\u73a9\u5177\u6807\u7b7e PSD \u548c\u56fe\u7247\u5df2\u6253\u5305', nativeZipFiles.length + '\u4e2a\u6587\u4ef6');
    showToast('\u73a9\u5177\u6807\u7b7e PSD \u548c\u56fe\u7247 ZIP \u5df2\u4e0b\u8f7d');
    return true;

    const Zip = getLazyExternalRuntime('jszip') || await ensureLazyExternalScript('jszip').catch(() => null);
    if (!Zip) {
      files.forEach((file) => downloadBlob(file.blob, file.filename));
      if (opts.keepStagedFiles) {
        manifest.downloaded = true;
        saveToyLabelExportManifest(manifest);
      } else await clearToyLabelExportManifest(manifest);
      showToast('未加载压缩组件，已逐个下载玩具标签文件');
      return false;
    }
    const zip = new Zip();
    let validCount = 0;
    files.forEach((file) => {
      if (!file || !file.blob || !file.filename) return;
      const folder = cleanFileNamePart(file.sku || '玩具标签') || '玩具标签';
      zip.file(folder + '/' + sanitizeDownloadFileName(file.filename), file.blob);
      validCount += 1;
    });
    if (!validCount) {
      addLog('warn', '批量玩具标签：文件内容不完整', '');
      return false;
    }
    addLog('info', '\u6279\u91cf\u73a9\u5177\u6807\u7b7e\uff1a\u6b63\u5728\u7ec4\u88c5 ZIP', validCount + '\u4e2a\u6587\u4ef6');
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, (metadata) => {
      const percent = Math.floor(Number(metadata && metadata.percent) || 0);
      if (percent > 0 && percent % 25 === 0) state.excelStatus = '\u6b63\u5728\u6253\u5305 ZIP ' + percent + '%';
    });
    downloadBlob(blob, '玩具标签批量包_' + new Date().toISOString().slice(0, 10) + '.zip');
    if (opts.keepStagedFiles) {
      manifest.downloaded = true;
      saveToyLabelExportManifest(manifest);
    } else await clearToyLabelExportManifest(manifest);
    addLog('success', '\u6279\u91cf\u73a9\u5177\u6807\u7b7e PSD \u548c\u56fe\u7247\u5df2\u6253\u5305', validCount + '\u4e2a\u6587\u4ef6');
    showToast('\u73a9\u5177\u6807\u7b7e PSD \u548c\u56fe\u7247 ZIP \u5df2\u4e0b\u8f7d');
    return true;
  }
