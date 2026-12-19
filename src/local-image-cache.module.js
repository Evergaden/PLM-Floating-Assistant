  // Browser-profile disk cache. Blobs never enter SKU storage or cloud backups.
  const LOCAL_IMAGE_OBJECT_URL_MAX_COUNT = 96;
  const LOCAL_IMAGE_OBJECT_URL_MAX_BYTES = 64 * 1024 * 1024;
  const localImageObjectUrls = new Map();
  let localImageObjectUrlBytes = 0;

  function pruneLocalImageObjectUrls() {
    if (localImageObjectUrls.size <= LOCAL_IMAGE_OBJECT_URL_MAX_COUNT && localImageObjectUrlBytes <= LOCAL_IMAGE_OBJECT_URL_MAX_BYTES) return;
    const unused = Array.from(localImageObjectUrls.values())
      .filter(record => !record.images.size)
      .sort((a, b) => a.lastUsed - b.lastUsed);
    while (unused.length && (localImageObjectUrls.size > LOCAL_IMAGE_OBJECT_URL_MAX_COUNT || localImageObjectUrlBytes > LOCAL_IMAGE_OBJECT_URL_MAX_BYTES)) {
      const record = unused.shift();
      if (localImageObjectUrls.get(record.source) !== record) continue;
      localImageObjectUrls.delete(record.source);
      localImageObjectUrlBytes = Math.max(0, localImageObjectUrlBytes - record.size);
      URL.revokeObjectURL(record.objectUrl);
    }
  }

  function releaseLocalImageObjectUrl(image) {
    const record = image && image.pfhLocalImageRecord;
    if (!record) return;
    record.images.delete(image);
    record.lastUsed = Date.now();
    delete image.pfhLocalImageRecord;
    delete image.pfhLocalObjectUrl;
    if (image.removeAttribute) image.removeAttribute('src');
    if (record.retired && !record.images.size) URL.revokeObjectURL(record.objectUrl);
    pruneLocalImageObjectUrls();
  }

  function getLocalImageObjectUrl(image, source, blob) {
    let record = localImageObjectUrls.get(source);
    if (!record) {
      record = { source, objectUrl: URL.createObjectURL(blob), size: Number(blob.size || 0), lastUsed: Date.now(), images: new Set(), retired: false };
      localImageObjectUrls.set(source, record);
      localImageObjectUrlBytes += record.size;
    }
    return attachLocalImageObjectUrl(image, record);
  }

  function attachLocalImageObjectUrl(image, record) {
    if (!record || record.retired) return '';
    record.lastUsed = Date.now();
    record.images.add(image);
    image.pfhLocalImageRecord = record;
    image.pfhLocalObjectUrl = record.objectUrl;
    pruneLocalImageObjectUrls();
    return record.objectUrl;
  }

  function discardLocalImageObjectUrl(source, objectUrl) {
    const record = localImageObjectUrls.get(source);
    if (!record || record.objectUrl !== objectUrl) return;
    localImageObjectUrls.delete(source);
    localImageObjectUrlBytes = Math.max(0, localImageObjectUrlBytes - record.size);
    record.retired = true;
    if (!record.images.size) URL.revokeObjectURL(record.objectUrl);
  }

  function openLocalImageDb() {
    if (!openLocalImageDb.promise) openLocalImageDb.promise = new Promise((resolve, reject) => {
      const request = indexedDB.open('plm-floating-helper-image-cache-v1', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('images', { keyPath: 'url' }).createIndex('savedAt', 'savedAt');
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); openLocalImageDb.promise = null; };
        resolve(request.result);
      };
      request.onerror = () => { openLocalImageDb.promise = null; reject(request.error); };
    });
    return openLocalImageDb.promise;
  }

  async function closeLocalImageCacheForPrivacyClear() {
    const pending = openLocalImageDb.promise;
    if (!pending) return;
    try {
      const db = await pending;
      if (db && typeof db.close === 'function') db.close();
    } finally {
      openLocalImageDb.promise = null;
    }
  }

  async function localImageTransaction(mode, work) {
    const db = await openLocalImageDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('images', mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Image cache unavailable'));
      work(tx.objectStore('images'), value => { result = value; });
    });
  }

  async function trimLocalImageCache(incomingBytes) {
    const entries = await localImageTransaction('readonly', (store, done) => {
      const items = [];
      const request = store.index('savedAt').openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { done(items); return; }
        items.push({ url: cursor.primaryKey, size: cursor.value.size, savedAt: cursor.value.savedAt });
        cursor.continue();
      };
    });
    let bytes = entries.reduce((sum, item) => sum + item.size, 0) + incomingBytes;
    let count = entries.length + 1;
    const expiredBefore = Date.now() - 30 * 86400000;
    const removed = entries.filter(item => {
      if (item.savedAt >= expiredBefore && bytes <= 100 * 1024 * 1024 && count <= 2000) return false;
      bytes -= item.size; count--; return true;
    });
    if (removed.length) await localImageTransaction('readwrite', store => removed.forEach(item => store.delete(item.url)));
  }

  function getLocalImageBlob(url) {
    const pending = getLocalImageBlob.pending || (getLocalImageBlob.pending = new Map());
    if (pending.has(url)) return pending.get(url);
    const task = (async () => {
      try {
        const cached = await localImageTransaction('readonly', (store, done) => {
          const request = store.get(url); request.onsuccess = () => done(request.result);
        });
        if (cached && cached.savedAt > Date.now() - 30 * 86400000) return cached.blob;
      } catch (_) { /* Restricted browser storage still permits direct display. */ }
      const blob = await fetchLedgerAiImageBlob(url);
      if (!/^image\//i.test(blob.type) || !blob.size || blob.size > 5 * 1024 * 1024) return blob;
      // Serialize pruning and writes so simultaneous downloads cannot exceed the budget.
      const write = (getLocalImageBlob.writes || Promise.resolve()).catch(() => {}).then(async () => {
        await trimLocalImageCache(blob.size);
        await localImageTransaction('readwrite', store => store.put({ url, blob, size: blob.size, savedAt: Date.now() }));
      });
      getLocalImageBlob.writes = write;
      try { await write; } catch (_) { /* Quota/private mode: keep the current image usable. */ }
      return blob;
    })().finally(() => pending.delete(url));
    pending.set(url, task);
    return task;
  }

  async function setLocalImageSource(image, url, fallbackUrl) {
    if (!image.pfhImageFallbackBound && image.closest && image.closest('.pfh-sku-waterfall-thumb, .pfh-product-thumb, .pfh-copywriting-barcode-action')) {
      image.pfhImageFallbackBound = true;
      image.addEventListener('error', () => image.setAttribute('data-pfh-image-error', ''));
      image.addEventListener('load', () => image.removeAttribute('data-pfh-image-error'));
    }
    if (image.pfhLocalImageSource === url && image.getAttribute && image.getAttribute('src')) return;
    if (image.pfhLocalImageSource !== url) releaseLocalImageObjectUrl(image);
    image.pfhLocalImageSource = url;
    if (!/^https?:\/\//i.test(url)) { image.src = url; return; }
    const cachedRecord = localImageObjectUrls.get(url);
    const cachedObjectUrl = attachLocalImageObjectUrl(image, cachedRecord);
    if (cachedObjectUrl) {
      image.src = cachedObjectUrl;
      return;
    }
    try {
      const blob = await getLocalImageBlob(url);
      if (!image.isConnected || image.pfhLocalImageSource !== url) return;
      const objectUrl = getLocalImageObjectUrl(image, url, blob);
      image.addEventListener('error', () => {
        if (image.pfhLocalObjectUrl !== objectUrl || image.pfhLocalImageSource !== url) return;
        discardLocalImageObjectUrl(url, objectUrl);
        releaseLocalImageObjectUrl(image);
        localImageTransaction('readwrite', store => store.delete(url)).catch(() => {});
        if (fallbackUrl && fallbackUrl !== url) setLocalImageSource(image, fallbackUrl);
        else image.src = url;
      }, { once: true });
      image.src = objectUrl;
    } catch (_) {
      if (image.isConnected && image.pfhLocalImageSource === url) {
        if (fallbackUrl && fallbackUrl !== url) await setLocalImageSource(image, fallbackUrl);
        else image.src = url;
      }
    }
  }

  function installLocalImageCache(panel) {
    if (panel.pfhLocalImageObserver) return;
    const queue = []; let active = 0;
    const pump = () => {
      while (active < 3 && queue.length) {
        const image = queue.shift();
        if (!image.isConnected) continue;
        const url = image.getAttribute('data-local-image');
        if (!url) continue;
        image.removeAttribute('data-local-image'); active++;
        setLocalImageSource(image, url, image.getAttribute('data-local-image-fallback')).finally(() => { active--; pump(); });
      }
    };
    const visible = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { visible.unobserve(entry.target); queue.push(entry.target); } }); pump();
    }, { root: panel, rootMargin: '160px' }) : null;
    const visit = (node, removed) => {
      if (!node.querySelectorAll) return;
      const images = [...(node.matches && node.matches('img') ? [node] : []), ...node.querySelectorAll('img')];
      images.forEach(image => {
        if (removed) {
          if (image.isConnected) return;
          if (visible) visible.unobserve(image);
          releaseLocalImageObjectUrl(image);
        } else if (image.hasAttribute('data-local-image')) {
          if (visible) visible.observe(image); else queue.push(image);
        }
      });
      pump();
    };
    panel.pfhLocalImageObserver = new MutationObserver(records => records.forEach(record => {
      record.removedNodes.forEach(node => visit(node, true));
      record.addedNodes.forEach(node => visit(node, false));
    }));
    panel.pfhLocalImageObserver.observe(panel, { childList: true, subtree: true });
    visit(panel, false);
  }
