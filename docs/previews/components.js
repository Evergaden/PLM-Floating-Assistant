// The gallery already has a panel and must not bootstrap a PLM session.
function ensurePanel() { return document.getElementById(PANEL_ID); }

(() => {
  const panel = ensurePanel();
  const find = (id) => document.getElementById(id);
  const variants = (label, values, id) => '<label class="gallery-row">' + label +
    ' <select class="gallery-demo-button" id="' + id + '" data-native-select>' +
    values.map(([value, name]) => '<option value="' + value + '">' + name + '</option>').join('') + '</select></label>';
  const status = (id) => '<output id="' + id + '" class="gallery-output" aria-live="polite"></output>';
  const groups = [
    { title: '设计基础', items: [
      ['colors', '主题色', '查看当前主题的表面、边框、文字和品牌色。', () =>
        '<div class="gallery-swatches">' + [['page','页面'],['surface','卡片'],['border','边框'],['text','正文'],['muted','次要'],['primary','强调']].map(([key, label]) =>
          '<div><i style="background:var(--pfh-theme-' + key + ')"></i><span>' + label + '</span></div>').join('') + '</div>'],
      ['icons', '图标', '来自浮绒的常用图标。', () =>
        '<div class="gallery-icons">' + [['edit','编辑'],['settings','设置'],['upload','上传'],['pin','置顶'],['image','图片'],['check','完成']].map(([key, label]) =>
          '<div>' + iconHtml(key) + '<span>' + label + '</span></div>').join('') + '</div>'],
    ] },
    { title: '基础控件', items: [
      ['buttons', '按钮', '主操作、次操作、图标按钮和禁用状态。', () =>
        '<div class="gallery-row"><button type="button" class="gallery-demo-button is-primary" data-demo-press="保存">保存</button>' +
        '<button type="button" class="gallery-demo-button" data-demo-press="取消">取消</button>' +
        '<button type="button" class="pfh-modal-close" aria-label="关闭" data-demo-press="关闭">' + modalCloseIconHtml() + '</button>' +
        '<button type="button" class="gallery-demo-button" disabled>暂不可用</button></div>' + status('button-result')],
      ['text-input', '输入框', '试填 SKU，查看输入、校验和禁用状态。', () =>
        '<div class="pfh-settings-page gallery-fields"><label>商品编码<span class="pfh-setting-row"><input id="sku-input" type="text" placeholder="如 SKU00008152" autocomplete="off" aria-describedby="input-result"></span></label>' +
        '<label>禁用示例<span class="pfh-setting-row"><input type="text" value="由 PLM 填写" disabled></span></label></div>' + status('input-result')],
      ['select', '下拉选择', '用鼠标或键盘打开，支持分组、搜索和禁用选项。', () =>
        '<div class="pfh-settings-page gallery-fields"><label>文件分类<span class="pfh-setting-row"><select id="upload-category" aria-label="文件分类"><optgroup label="商品图片">' +
        '<option>主图</option><option>详情图</option><option>白底图</option><option>包装图</option><option>成分图</option></optgroup><optgroup label="附件">' +
        '<option>说明书</option><option>标签图</option><option>检测报告</option><option disabled>历史附件</option></optgroup></select></span></label></div>' + status('selection-result')],
      ['switch', '开关', '在设置中启用或关闭一项功能。', () =>
        '<div class="pfh-pixel-room-toggle"><label><input id="demo-switch" type="checkbox" role="switch" checked><span>显示桌面提醒</span></label></div>' + status('switch-result')],
      ['segments', '分段切换栏', '点击选项或用左右方向键切换。', () => uiSegmentsHtml('定稿状态', [
        { value:'design', label:'待定稿' }, { value:'finalized', label:'已定稿' },
      ], 'design') + status('segment-result')],
      ['dimensions', '尺寸输入框', '输入正数后，查看统一的厘米保存格式。', () =>
        '<div class="gallery-fields gallery-dimensions"><label>宽' + uiDimensionInputHtml('宽', '15', 'data-demo-axis', 'width') + '</label><b aria-hidden="true">×</b>' +
        '<label>高' + uiDimensionInputHtml('高', '3', 'data-demo-axis', 'height') + '</label></div>' + status('dimension-result')],
    ] },
    { title: '反馈与浮层', items: [
      ['hint', '问号提示', '悬停、点击或用 Tab 聚焦，试试窄宽度下的边缘定位。', () =>
        '<div class="gallery-row gallery-edge"><span>条码保存位置</span>' +
        uiHintHtml('directory-tip', '条码保存位置', '指定后，SKU 条码会优先保存到此文件夹。若浏览器撤销授权或不支持，将回退到默认下载位置。') + '</div>'],
      ['dialog', '弹窗', '打开 Free／Pro 弹窗，可继续查看完整权益。', () =>
        '<button type="button" class="gallery-demo-button" id="open-dialog">查看套餐</button>'],
      ['toast', '消息提示', '模拟保存成功、同步提醒和操作失败。', () =>
        '<div class="gallery-row">' + [['success','成功'], ['info','提醒'], ['error','失败']].map(([tone, label]) =>
          '<button type="button" class="gallery-demo-button" data-demo-toast="' + tone + '">' + label + '</button>').join('') + '</div>'],
    ] },
    { title: '业务组件', items: [
      ['sku', 'SKU 卡片', '点击选择商品，查看列表的选中状态。', () =>
        '<div id="sku-card-list"></div>' + status('sku-result')],
      ['sku-waterfall', 'SKU 瀑布流', '点击卡片预览选中状态。', () =>
        '<div class="gallery-sku-waterfall" role="group" aria-label="SKU 瀑布流">' +
        previewWaterfallSkus.map(waterfallCardHtml).join('') + '</div>' + status('sku-waterfall-result')],
      ['tasks', '任务数量卡', '查看正常、加载和全零状态。', () =>
        variants('数据状态', [['ready','已读取'],['loading','读取中'],['zero','无待办']], 'task-mode') + '<div id="task-cards">' + homePlmTaskCountsHtml() + '</div>' + status('task-result'), true],
      ['dot-matrix', '终审点阵图', '切换完整统计、跨天缓存和读取中。', () =>
        variants('数据状态', [['ready','已读取'],['cached','跨天缓存'],['loading','读取中']], 'dot-mode') + homeFinalAuditCardHtml(), true],
      ['upload', '上传队列', '在示例队列里暂停、继续、重试或删除任务。', () =>
        '<div class="gallery-row"><button type="button" class="gallery-demo-button" id="toggle-queue">暂停队列</button></div>' +
        '<div id="queue"></div>' + status('queue-result'), true],
    ] },
  ];

  function renderCatalog() {
    find('catalog').innerHTML = groups.map(({ title, items }) =>
      '<div class="gallery-nav-group"><strong>' + title + '</strong>' + items.map(([id, name]) =>
        '<a href="#' + id + '">' + name + '</a>').join('') + '</div>').join('');
    find('examples').innerHTML = groups.map(({ title, items }) =>
      '<section class="gallery-group"><h2>' + title + '</h2><div class="gallery-grid">' + items.map(([id, name, description, render, wide]) =>
        '<article class="gallery-example" id="' + id + '"' + (wide ? ' data-wide' : '') + '><h3>' + name + '</h3><p>' + description + '</p>' +
        render() + '</article>').join('') + '</div></section>').join('');
  }

  function applyGalleryTheme() {
    const night = find('theme').value === 'night';
    document.documentElement.dataset.pfhTheme = panel.dataset.pfhTheme = night ? 'night' : 'default';
    if (queueRoot) queueRoot.dataset.pfhTheme = panel.dataset.pfhTheme;
    closeCustomSelect();
  }

  function applyPreviewWidth() {
    panel.style.setProperty('--demo-width', find('width').value + 'px');
  }

  function updateDimensions() {
    const fields = Array.from(panel.querySelectorAll('[data-demo-axis]'));
    fields.forEach((input) => input.setAttribute('aria-invalid', String(!Number.isFinite(uiParseDimension(input.value)))));
    const value = uiDimensionText(fields.map((input) => input.value));
    find('dimension-result').textContent = value ? '保存格式 ' + value : '请填写大于 0 的宽和高。';
  }

  function updateTextInput() {
    const field = find('sku-input');
    const value = field.value.trim();
    const valid = /^SKU[0-9]{8}$/i.test(value);
    field.setAttribute('aria-invalid', String(Boolean(value) && !valid));
    find('input-result').textContent = !value ? '输入 SKU 加八位数字。' : valid ? 'SKU 格式正确' : '格式不正确，请检查 SKU 编码。';
  }

  function renderSkuCards(activeSku = previewSkus[0].sku) {
    find('sku-card-list').innerHTML = previewSkus.map((item) => workspaceSkuRowHtml(item, activeSku)).join('');
    find('sku-result').textContent = '当前选择 ' + activeSku;
  }

  function waterfallCardHtml(item) {
    const name = escapeHtml(item.name);
    const image = item.image
      ? '<img src="' + escapeHtml(item.image) + '" alt="" loading="lazy" decoding="async">'
      : '<span class="gallery-sku-waterfall-placeholder" aria-hidden="true">' + iconHtml('image') + '</span>';
    return '<button type="button" class="gallery-sku-waterfall-card" data-waterfall-sku="' +
      escapeHtml(item.id) + '" aria-pressed="false" title="' + name + '">' + image +
      '<span class="gallery-sku-waterfall-name">' + name + '</span></button>';
  }

  function selectWaterfallSku(id = previewWaterfallSkus[0].id) {
    const item = previewWaterfallSkus.find((candidate) => candidate.id === id);
    if (!item) return;
    find('sku-waterfall').querySelectorAll('[data-waterfall-sku]').forEach((card) => {
      card.setAttribute('aria-pressed', String(card.dataset.waterfallSku === id));
    });
    find('sku-waterfall-result').textContent = '当前选择 ' + item.name;
  }

  function renderTaskCounts() {
    const variant = find('task-mode').value;
    const values = { ready: [12, 5, 3], loading: ['—', '—', '—'], zero: [0, 0, 0] }[variant];
    panel.querySelectorAll('[data-home-task-count]').forEach((node, index) => { node.textContent = values[index]; });
    panel.querySelector('[data-home-task-sync]').textContent = variant === 'loading' ? '正在读取…' : '示例数据';
  }

  function renderDots() {
    const today = homeFinalAuditDateKey();
    const mode = find('dot-mode').value;
    const values = [4, 12, 0, 8, 15, 5];
    const days = homeFinalAuditDays(today);
    const counts = mode === 'loading' ? days.map(() => null) : [...values];
    if (mode === 'cached') counts[counts.length - 1] = null;
    panel.querySelector('[data-final-audit-status]').textContent = mode === 'loading' ? '正在同步近 7 日数据…'
      : mode === 'cached' ? '已显示上次统计 · 等待更新' : '近 7 日（周一至周六）共通过 44 个项目';
    panel.querySelector('[data-final-audit-days]').innerHTML = days.map((day, index) =>
      homeFinalAuditDayHtml(day, today, counts[index], 1)).join('');
    panel.querySelector('[data-final-audit-scale]').textContent = mode === 'loading' ? '' : '每格 1 个项目';
  }

  let queueRoot;
  let queuePaused = false;
  function initializeQueue() {
    const shadow = find('queue').attachShadow({ mode: 'open' });
    const styles = ['magic-upload-layout.css', 'night-theme.css'].map((filename) =>
      '<link rel="stylesheet" href="../../cloudflare/plm-cloud-backup/ui-src/modules/' + filename + '">').join('');
    shadow.innerHTML = styles + '<style>#plm-floating-helper{container-type:inline-size}.pfh-task-empty{padding:14px;color:var(--pfh-theme-muted)}</style>' +
      '<div id="plm-floating-helper" data-view="magicUpload" data-pfh-theme="' + panel.dataset.pfhTheme + '"></div>';
    queueRoot = shadow.querySelector('#plm-floating-helper');
    queueRoot.addEventListener('click', (event) => {
      const button = event.target.closest('[data-magic-toy-label-id][data-action]');
      if (!button) return;
      const task = state.magicToyLabelQueue.find(({ id }) => id === button.dataset.magicToyLabelId);
      if (!task) return;
      if (button.dataset.action === 'magic-toy-label-remove') {
        state.magicToyLabelQueue = state.magicToyLabelQueue.filter((item) => item !== task);
        find('queue-result').textContent = task.sku + ' 已移除';
      } else if (button.dataset.action === 'magic-toy-label-retry') {
        task.status = queuePaused ? 'waiting' : 'processing';
        task.step = '正在准备图片';
        find('queue-result').textContent = task.sku + ' 已加入重试';
      }
      renderQueue();
      find('toggle-queue').focus();
    });
    find('toggle-queue').addEventListener('click', () => {
      queuePaused = !queuePaused;
      state.magicToyLabelQueue.forEach((task) => {
        if (queuePaused && task.status === 'processing') task.status = 'waiting';
        else if (!queuePaused && task.status === 'waiting') task.status = 'processing';
      });
      find('queue-result').textContent = queuePaused ? '队列已暂停' : '队列已继续';
      renderQueue();
    });
  }

  function renderQueue() {
    const template = document.createElement('template');
    template.innerHTML = magicToyLabelViewHtml('');
    queueRoot.replaceChildren(template.content.querySelector('.pfh-magic-queue'));
    find('toggle-queue').textContent = queuePaused ? '继续队列' : '暂停队列';
    find('toggle-queue').disabled = !state.magicToyLabelQueue.some((task) => ['processing', 'waiting'].includes(task.status));
  }

  function filterCatalog() {
    const keyword = find('search').value.trim().toLocaleLowerCase();
    let count = 0;
    for (const { title, items } of groups) {
      for (const [id, label, description] of items) {
        const match = [title, id, label, description].join(' ').toLocaleLowerCase().includes(keyword);
        find(id).hidden = !match;
        find('catalog').querySelector('a[href="#' + id + '"]').hidden = !match;
        if (match) count++;
      }
    }
    panel.querySelectorAll('.gallery-group').forEach((group) => { group.hidden = !group.querySelector('.gallery-example:not([hidden])'); });
    find('catalog').querySelectorAll('.gallery-nav-group').forEach((group) => { group.hidden = !group.querySelector('a:not([hidden])'); });
    find('no-results').hidden = count > 0;
  }

  function resetExamples() {
    for (const [id, value] of Object.entries({ theme:'default', width:'1040', search:'', 'sku-input':'',
      'upload-category':'主图', 'task-mode':'ready', 'dot-mode':'ready' })) find(id).value = value;
    find('demo-switch').checked = true;
    ['button-result', 'task-result', 'queue-result'].forEach((id) => { find(id).textContent = ''; });
    find('segments').querySelector('[data-segment="design"]').click();
    const fields = panel.querySelectorAll('[data-demo-axis]');
    fields[0].value = '15';
    fields[1].value = '3';
    queuePaused = false;
    state.magicToyLabelQueue = previewQueue.map((task) => ({ ...task, replacementCheckStatus: 'done' }));
    dismissToast(state.toastToken);
    applyGalleryTheme();
    applyPreviewWidth();
    filterCatalog();
    updateDimensions();
    updateTextInput();
    updateSelect();
    updateSwitch();
    renderSkuCards();
    selectWaterfallSku();
    renderTaskCounts();
    renderDots();
    renderQueue();
  }

  function updateSelect() {
    find('selection-result').textContent = '已选 ' + find('upload-category').value;
  }

  function updateSwitch() {
    find('demo-switch').setAttribute('aria-checked', String(find('demo-switch').checked));
    find('switch-result').textContent = find('demo-switch').checked ? '桌面提醒已开启' : '桌面提醒已关闭';
  }

  renderCatalog();
  function highlightCatalogLink() {
    find('catalog').querySelectorAll('a').forEach((link) => {
      if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('hashchange', highlightCatalogLink);
  highlightCatalogLink();
  initializeQueue();
  installCustomSelectController(panel);
  bindUiHints(panel);
  bindUiSegments(find('segments').querySelector('.pfh-ui-segments'));
  find('theme').addEventListener('change', applyGalleryTheme);
  find('width').addEventListener('input', applyPreviewWidth);
  find('search').addEventListener('input', filterCatalog);
  find('reset').addEventListener('click', resetExamples);
  find('upload-category').addEventListener('change', updateSelect);
  find('demo-switch').addEventListener('change', updateSwitch);
  find('sku-input').addEventListener('input', updateTextInput);
  find('task-mode').addEventListener('change', renderTaskCounts);
  find('dot-mode').addEventListener('change', renderDots);
  find('dimensions').addEventListener('input', updateDimensions);
  find('open-dialog').addEventListener('click', (event) => {
    const dialog = ensureProUpgradeDialog(panel);
    dialog._pfhFocusTarget = event.currentTarget;
    syncProPlanCards(panel);
    dialog._pfhSetView('plans');
    dialog.showModal();
  });
  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { demoPress, demoToast, segment, sku, waterfallSku, taskField } = button.dataset;
    if (demoPress) find('button-result').textContent = '已点击' + demoPress;
    if (demoToast) {
      const messages = { success:'设置已保存', info:'正在同步示例数据', error:'导入失败，请检查文件格式' };
      showToast(messages[demoToast], { tone: demoToast, diagnostic: false });
    }
    if (segment) find('segment-result').textContent = '当前为' + button.textContent;
    if (sku) {
      renderSkuCards(sku);
      find('sku-card-list').querySelector('[aria-pressed="true"]').focus();
    }
    if (waterfallSku) selectWaterfallSku(waterfallSku);
    if (taskField) find('task-result').textContent = '已选 ' + button.querySelector('.pfh-home-task-label > span:last-child').textContent;
  });
  new ResizeObserver(() => { find('width-label').value = Math.round(panel.getBoundingClientRect().width) + ' px'; }).observe(panel);
  resetExamples();
})();
