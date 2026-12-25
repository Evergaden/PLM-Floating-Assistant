  const CM_TO_INCH = 1 / 2.54;
  const NORMAL_DELTA_CM = 0.2;
  const INNER_CARD_DELTA_CM = 0.5;
  const SCAN_INTERVAL_MS = 650;
  const MATERIAL_WATCH_ATTEMPTS = 4;
  const SCAN_FOREGROUND_LOADING_TIMEOUT_MS = 10000;




  const L = {
    title: '\u6d6e\u7ed2',
    mini: '\u6d6e\u7ed2',
    refresh: '\ud83d\udd04',
    about: '\u2699\ufe0f',
    openDetail: '\ud83d\udcc2',
    collapse: '\u6536\u8d77',
    close: '\u5173\u95ed',
    copyAll: '\u5168\u90e8\u590d\u5236',
    copy: '\u2702\ufe0f',
    copied: '\u5df2\u590d\u5236',
    copyHint: '\u70b9\u51fb\u590d\u5236',
    edit: '\u7f16\u8f91',
    ok: '\u786e\u5b9a',
    invalidCm: '\u8bf7\u8f93\u5165\u6b63\u786e\u7684cm\u6570\u503c',
    search: '\u641c\u7d22',
    clearSearch: '\u6e05\u7a7a',
    searchPlaceholder: '搜索产品名 / SKU / 物料编码 / 净含量 / 尺寸',
    searchResult: '\u641c\u7d22\u7ed3\u679c',
    noSearchResult: '\u6ca1\u627e\u5230\u76f8\u5173\u4ea7\u54c1',
    pin: '\ud83d\udd1d',
    unpin: '\ud83d\udd1d',
    scanning: '\u6b63\u5728\u8bc6\u522b...',
    cached: '\u5df2\u8bfb\u53d6\u672c\u5730\u5b58\u50a8\uff0c\u5982\u9700\u91cd\u65b0\u8bc6\u522b\u8bf7\u70b9\u5237\u65b0',
    checkingMaterial: '\u5df2\u547d\u4e2d\u7f13\u5b58\uff0c\u6b63\u5728\u68c0\u67e5\u7269\u6599\u6e05\u5355\u5c3a\u5bf8...',
    noDrawer: '\u672a\u6253\u5f00\u9879\u76ee\u8be6\u60c5\uff0c\u53ef\u4ece\u5de6\u4fa7\u9009\u62e9\u5df2\u5b58\u50a8\u7f16\u7801\u67e5\u770b',
    scanDone: '\u672c\u8f6e\u8bc6\u522b\u5df2\u505c\u6b62',
    emptyList: '\u6682\u65e0\u5b58\u50a8\u8bb0\u5f55',
    fileSection: '\u6587\u4ef6\u89c4\u683c',
    graphicSection: '\u56fe\u5305\u4fe1\u606f',
    item: '\u9879\u76ee',
    size: '\u5c3a\u5bf8',
    action: '\u64cd\u4f5c',
    sku: '\u7f16\u7801',
    name: '\u4ea7\u54c1\u540d',
    brand: '\u54c1\u724c',
    packageSize: '\u7eb8\u76d2/\u5370\u5237\u888b\u5c3a\u5bf8',
    printSize: '\u6807\u7b7e/\u5370\u5237\u5c3a\u5bf8',
    packageCode: '\u7eb8\u76d2\u7f16\u7801',
    printCode: '\u6807\u7b7e/\u5370\u5237\u7f16\u7801',
    cartonLength: '\u7eb8\u76d2-\u957f',
    cartonWidth: '\u7eb8\u76d2-\u5bbd',
    cartonHeight: '\u7eb8\u76d2-\u9ad8',
    productLength: '\u4ea7\u54c1-\u957f',
    tailSealLength: '\u5c01\u5c3e\u957f\u5ea6',
    productWidth: '\u4ea7\u54c1-\u5bbd',
    productHeight: '\u4ea7\u54c1-\u9ad8',
    netContent: '\u51c0\u542b\u91cf',
    grossWeight: '\u6bdb\u91cd',
    materialTab: '\u7269\u6599\u6e05\u5355',
    productTab: '\u4ea7\u54c1\u4fe1\u606f',
    unknown: '\u672a\u8bc6\u522b',
    noPackage: '\u672a\u8bc6\u522b',
    noPrint: '\u672a\u8bc6\u522b',
    noDimension: '\u65e0\u53ef\u7528\u4e09\u7ef4\u5c3a\u5bf8',
    sourceMaterial: '\u6765\u6e90\uff1a\u7269\u6599\u6e05\u5355',
    sourceOuter: '\u6765\u6e90\uff1a\u4ea7\u54c1\u4fe1\u606f\u5916\u5305\u88c5',
    updatedAt: '\u66f4\u65b0',
    pluginName: '\u63d2\u4ef6\u540d',
    version: '\u5f53\u524d\u7248\u672c',
    cachedCount: '\u5df2\u5b58\u50a8\u7f16\u7801\u6570\u91cf',
    storageNote: '\u5b58\u50a8\u4f4d\u7f6e\u8bf4\u660e',
    storageNoteText: '\u6570\u636e\u5b58\u5728 Tampermonkey/Violentmonkey \u7684\u811a\u672c\u672c\u5730\u5b58\u50a8\u4e2d\uff0c\u6e05\u7406\u6269\u5c55\u6570\u636e\u6216\u5378\u8f7d\u811a\u672c\u53ef\u80fd\u4f1a\u4e22\u5931\u3002',
    excelKeywordSetting: '\u8868\u683c\u5173\u952e\u8bcd',
    excelKeywordBrandName: '\u54c1\u724c \u4ea7\u54c1\u540d',
    excelKeywordEnglish: '\u82f1\u6587\u540d',
    excelDownloadSetting: '\u56fe\u5305\u4e0b\u8f7d\u65b9\u5f0f',
    excelDownloadPicker: '\u5f39\u51fa\u9009\u9879\u6846',
    excelDownloadDirect: '\u76f4\u63a5\u4e0b\u8f7d',
    exportTypeExcel: '\u751f\u6210 Excel',
    exportTypeToyLabel: '\u73a9\u5177\u6807\u7b7e',
    labelGenerating: '\u6b63\u5728\u751f\u6210\u6807\u7b7e...',
    labelDone: '\u6807\u7b7e\u5df2\u751f\u6210',
    labelFailed: '\u751f\u6210\u6807\u7b7e\u5931\u8d25',
    labelNeedBarcode: '\u672a\u627e\u5230 PLM \u6761\u7801\u6587\u4ef6\uff0c\u5df2\u6539\u7528 SKU \u751f\u6210\u6761\u7801',
    easterEgg: '\ud83d\udc14\ud83d\udc14\ud83d\udc14\ud83d\udc14\ud83d\udc14\ud83d\udc14\ud83d\udc14\ud83d\udc14\ud83d\udc14',
    exportCache: '\u5bfc\u51fa\u7f13\u5b58',
    importCache: '\u5bfc\u5165\u7f13\u5b58',
    importDone: '\u7f13\u5b58\u5df2\u5bfc\u5165',
    importFailed: '\u5bfc\u5165\u5931\u8d25\uff0c\u8bf7\u68c0\u67e5\u6587\u4ef6',
    cloudBackupTitle: '\u4e91\u5907\u4efd',
    cloudBackupKey: '\u5907\u4efd\u5bc6\u94a5',
    cloudBackupPlaceholder: '自行设置个人专用密钥，不要填写 0000',
    cloudBackupSave: '\u4e0a\u4f20\u5907\u4efd',
    cloudBackupRestore: '\u6062\u590d\u5907\u4efd',
    cloudBackupSaving: '\u6b63\u5728\u4e0a\u4f20\u4e91\u5907\u4efd...',
    cloudBackupSaved: '\u4e91\u5907\u4efd\u5df2\u4e0a\u4f20',
    cloudBackupUpToDate: '\u5907\u4efd\u5df2\u662f\u6700\u65b0\uff0c\u65e0\u9700\u91cd\u65b0\u4e0a\u4f20',
    cloudBackupReady: '\u672a\u8fde\u63a5',
    cloudBackupSavedAt: '\u5df2\u4e0a\u4f20',
    cloudBackupRestoring: '\u6b63\u5728\u6062\u590d\u4e91\u5907\u4efd...',
    cloudBackupRestored: '\u4e91\u5907\u4efd\u5df2\u6062\u590d',
    cloudBackupMissingKey: '\u8bf7\u5148\u586b\u5199\u5907\u4efd\u5bc6\u94a5',
    cloudBackupKeyTooShort: '\u5907\u4efd\u5bc6\u94a5\u81f3\u5c11 4 \u4f4d',
    cloudBackupOwnerMissing: '\u672a\u8bfb\u53d6\u5230\u5f53\u524d PLM \u59d3\u540d\uff0c\u5df2\u53d6\u6d88\u4e0a\u4f20',
    cloudBackupNotFound: '\u672a\u627e\u5230\u8fd9\u4e2a\u5bc6\u94a5\u7684\u4e91\u5907\u4efd',
    cloudBackupFailed: '\u4e91\u5907\u4efd\u5931\u8d25',
    cloudBackupHint: '没有默认密钥。请自行设置并记住个人专用密钥，建议使用较长的字母与数字组合；不要填写 0000、1234 或与他人共用。更换电脑时使用同一密钥恢复自己的备份。填写后保存在本地，新增或更新产品时自动备份。',
    excel: '\u5bfc\u51fa',
    excelPackQty: '\u88c5\u7bb1\u6570',
    excelPurchasePrice: '\u4ef7\u683c',
    excelGenerating: '\u6b63\u5728\u751f\u6210 Excel...',
    excelImageLoading: '\u6b63\u5728\u4e0b\u8f7d\u4ea7\u54c1\u56fe...',
    excelPacking: '\u6b63\u5728\u63d2\u5165\u4ea7\u54c1\u56fe...',
    excelDownloading: '\u6b63\u5728\u4fdd\u5b58\u6587\u4ef6...',
    excelRefresh: '\u91cd\u65b0\u83b7\u53d6',
    excelPreparing: '\u6b63\u5728\u83b7\u53d6\u8868\u683c\u4fe1\u606f...',
    excelReady: '\ud83d\udfe2 \u8868\u683c\u4fe1\u606f\u5df2\u5b8c\u6574',
    excelPackRecommended: '\u5df2\u586b\u5165\u63a8\u8350\u88c5\u7bb1\u6570',
    excelMissing: '\ud83d\udd34 \u7f3a\u5931\uff1a',
    excelIncomplete: '\ud83d\udd34 \u4fe1\u606f\u4e0d\u5b8c\u6574',
    excelDone: '\u5df2\u751f\u6210 Excel',
    excelFailed: '\u751f\u6210 Excel \u5931\u8d25',
    excelSaveCanceled: '\u5df2\u53d6\u6d88\u4fdd\u5b58',
    excelFileBusy: '\u76ee\u6807 Excel \u6587\u4ef6\u6b63\u5728\u88ab\u5360\u7528\uff0c\u8bf7\u5173\u95ed\u521a\u6253\u5f00\u7684 Excel \u6587\u4ef6\uff0c\u7b49\u5f85\u51e0\u79d2\u540e\u518d\u91cd\u65b0\u5bfc\u51fa',
    excelSavePickerUnavailable: '\u6d4f\u89c8\u5668\u53e6\u5b58\u4e3a\u63a5\u53e3\u4e0d\u53ef\u7528\uff0c\u5df2\u6539\u7528\u666e\u901a\u4e0b\u8f7d',
    excelNeedData: '\u8bf7\u5148\u9009\u4e2d\u4e00\u4e2a\u5df2\u8bc6\u522b\u7684\u4ea7\u54c1',
    excelNeedLibrary: '\u0045\u0078\u0063\u0065\u006c\u004a\u0053 \u52a0\u8f7d\u5931\u8d25\uff0c\u8bf7\u68c0\u67e5\u7f51\u7edc\u6216\u811a\u672c\u6743\u9650',
    openingDetail: '\u6b63\u5728\u6253\u5f00\u8be6\u60c5...',
    openDetailDone: '\u5df2\u6253\u5f00\u8be6\u60c5',
    openDetailFailed: '\u672a\u627e\u5230\u5bf9\u5e94\u8be6\u60c5',
    uploadSection: '\u63d0\u5ba1\u4e0a\u4f20',
    uploadIcon: '\ud83d\udce4',
    uploadToggle: '\u4e0a\u4f20',
    uploadXlsx: 'XLSX',
    uploadZip: 'ZIP',
    uploadDropHint: '\u628a xlsx/zip/rar \u62d6\u5230\u8fd9\u91cc\uff0c\u6216\u60ac\u505c\u540e Ctrl+V \u7c98\u8d34\u6587\u4ef6',
    uploadStartQueue: '\u5f00\u59cb\u961f\u5217',
    uploadPauseQueue: '\u6682\u505c',
    uploadWorker: '\u4e13\u7528\u4e0a\u4f20\u9875',
    uploadQueueEmpty: '\u961f\u5217\u6682\u7a7a',
    uploadHistoryEmpty: '\u6682\u65e0\u4e0a\u4f20\u5386\u53f2',
    uploadHistory: '\u5386\u53f2\u8bb0\u5f55',
    uploadQueueView: '\u8fd4\u56de\u961f\u5217',
    uploadClearList: '\u6e05\u7a7a\u5217\u8868',
    uploadSelectedRetry: '\u91cd\u8bd5\u9009\u4e2d',
    uploadSelectedDelete: '\u5220\u9664\u9009\u4e2d',
    uploadClearConfirm: '\u786e\u5b9a\u8981\u6e05\u7a7a\u5f53\u524d\u5217\u8868\u5417\uff1f',
    uploadCompletedAt: '\u5b8c\u6210\u65f6\u95f4',
    uploadNoSkuInFile: '\u6587\u4ef6\u540d\u91cc\u6ca1\u627e\u5230 SKU',
    uploadQueued: '\u5df2\u52a0\u5165\u4e0a\u4f20\u961f\u5217',
    uploadQueueStarted: '\u961f\u5217\u5df2\u5f00\u59cb',
    uploadQueuePaused: '\u961f\u5217\u5df2\u6682\u505c',
    uploadRetry: '\u91cd\u8bd5',
    uploadDelete: '\u5220\u9664',
    uploadSuccess: '\u63d0\u5ba1\u6210\u529f',
    uploadDraftSaved: '\u5df2\u4fdd\u5b58\u8349\u7a3f',
    uploadExistingContent: '\u5df2\u6709\u5185\u5bb9',
    uploadFailed: '\u4e0a\u4f20\u5931\u8d25',
    uploadFileTooLarge: '\u56fe\u5305\u8d85\u8fc7 100MB\uff0c\u5df2\u8df3\u8fc7',
    backgroundAutomationTitle: '\u540e\u53f0\u81ea\u52a8\u5316\u63d0\u793a',
    backgroundAutomationText: '\u5982\u9700\u8ba9\u6d4f\u89c8\u5668\u5728\u540e\u53f0\u7a33\u5b9a\u6267\u884c\u6279\u91cf\u4e0a\u4f20\uff0c\u5efa\u8bae\u5728 Chrome \u5feb\u6377\u65b9\u5f0f\u7684\u76ee\u6807\u8def\u5f84\u672b\u5c3e\u8ffd\u52a0\u542f\u52a8\u53c2\u6570\uff1a --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-gpu-sandbox --no-sandbox\u3002\u4fee\u6539\u540e\u9700\u5b8c\u5168\u9000\u51fa\u5e76\u91cd\u65b0\u542f\u52a8 Chrome \u624d\u4f1a\u751f\u6548\u3002',
    panelPin: '\u5173\u95ed',
    settingsTitle: '\u8bbe\u7f6e',
    logTitle: '\u8fd0\u884c\u65e5\u5fd7',
    logCopy: '\u590d\u5236\u65e5\u5fd7',
    logClear: '\u6e05\u7a7a\u65e5\u5fd7',
    logEmpty: '\u6682\u65e0\u65e5\u5fd7',
    insightsTitle: '\u6570\u636e\u6d1e\u5bdf',
    insightsExport: '\u5bfc\u51fa\u6d1e\u5bdf',
    insightsClear: '\u6e05\u7a7a\u6d1e\u5bdf',
    insightsEmpty: '\u6682\u65e0\u6570\u636e',
    insightsCloudSummary: '\u4e91\u7aef\u6458\u8981',
    insightsCopyReport: '\u590d\u5236\u603b\u7ed3',
    insightsCopyAi: '\u590d\u5236 AI \u6574\u7406',
    insightsCopyRules: '\u590d\u5236\u6e05\u6d17\u89c4\u5219',
    insightsCheckAi: '\u68c0\u67e5 AI',
    insightsAiModel: 'AI \u6a21\u578b',
    loadingTipsManage: '\u7ef4\u62a4\u5c0f\u63d0\u793a',
  };
  const DEFAULT_LOADING_TIPS = [
    '\u591a\u4e2a\u7f16\u7801\u53ef\u4ee5\u4e00\u884c\u4e00\u4e2a\u7c98\u8fdb\u641c\u7d22\u6846\uff0c\u811a\u672c\u4f1a\u81ea\u52a8\u62c6\u5f00\u3002',
    '\u53cc\u51fb\u7d2b\u8272 SKU \u80fd\u5feb\u901f\u590d\u5236\u7f16\u7801\uff0c\u6838\u5bf9\u6587\u4ef6\u540d\u65f6\u6700\u7701\u624b\u3002',
    '\u53f3\u4e0b\u89d2\u5237\u65b0\u4f1a\u91cd\u65b0\u8bfb\u53d6\u8be6\u60c5\uff0c\u9002\u5408\u9875\u9762\u521a\u52a0\u8f7d\u5b8c\u7684\u4ea7\u54c1\u3002',
    '\u76f8\u540c\u7eb8\u76d2\u5c3a\u5bf8\u586b\u8fc7\u88c5\u7bb1\u6570\uff0c\u4e0b\u6b21\u751f\u6210 Excel \u4f1a\u81ea\u52a8\u63a8\u8350\u3002',
    '\u91c7\u8d2d\u4fe1\u606f\u4e3a\u7a7a\u65f6\uff0c\u961f\u5217\u4f1a\u5148\u4fdd\u5b58\u8349\u7a3f\u518d\u7ee7\u7eed\uff0c\u4e0d\u8981\u624b\u52a8\u6253\u65ad\u3002',
    '\u8bbe\u7f6e\u91cc\u7684\u8fd0\u884c\u65e5\u5fd7\u80fd\u770b\u51fa\u5361\u5728\u54ea\u4e00\u6b65\uff0c\u6bd4\u53ea\u770b\u5f39\u7a97\u66f4\u51c6\u3002',
    '\u73a9\u5177\u6807\u7b7e\u4f1a\u56fa\u5b9a\u751f\u6210 4x3cm \u5370\u5237\u56fe\uff0c\u4e0d\u8ddf\u968f\u666e\u901a\u5370\u5237\u5c3a\u5bf8\u8dd1\u3002',
    '\u6709\u65e7\u5185\u5bb9\u7684\u63d0\u5ba1\u9879\u5148\u6807\u8bb0\u4e3a\u5df2\u6709\u5185\u5bb9\uff0c\u52fe\u9009\u91cd\u8bd5\u65f6\u624d\u4f1a\u6e05\u7406\u91cd\u4f20\u3002',
  ];
  const TOOLTIP = {
    about: '\u5173\u4e8e',
    openDetail: '\u6253\u5f00\u5f53\u524d\u7f16\u7801\u7684\u9879\u76ee\u8be6\u60c5',
    refresh: '\u5237\u65b0',
    copy: '\u590d\u5236',
    pin: '\u7f6e\u9876',
    unpin: '\u53d6\u6d88\u7f6e\u9876',
    panelPin: '\u5173\u95ed\u60ac\u6d6e\u7a97',
    collapse: '\u5173\u95ed',
    search: '\u641c\u7d22',
    excel: '\u5bfc\u51fa',
  };

  const firstTutorial = !loadTutorialSeen();
  const initialNotificationCache = loadNotificationCache();
  const initialHomeGreetingCache = loadHomeGreetingCache();
  // PLM 数据监听属于开发测试工具，不再注册到脚本菜单，避免普通用户误触。
  // 它会在设置标题连续点击五次后显示的开发设置区域中提供入口。
  // This constant is used by normalizeData during the first render. Keep it
  // above the startup call below so cached SKU records cannot hit the TDZ.
  const MANUAL_OVERRIDE_FIELDS = [
    'manualCategory', 'packageCode', 'printCode', 'packageSizeText', 'printSizeText',
    'packageLength', 'packageWidth', 'packageHeight',
    'productLength', 'productWidth', 'productHeight',
    'netContent', 'grossWeight',
  ];

  const PRODUCT_DEVELOPMENT_HOME_FEATURE_IDS = Object.freeze([
    'product-development-tasks',
    'product-development-review',
    'product-development-copywriting',
    'product-development-ingredientFacts',
    'product-development-pricing',
    'product-development-stocking',
    'product-development-materials',

  ]);
  const DEFAULT_PRODUCT_DEVELOPMENT_FEATURE_GROUPS = Object.freeze({
    common: Object.freeze(['product-development-tasks', 'product-development-review', 'product-development-copywriting', 'product-development-ingredientFacts', 'product-development-pricing']),
    more: Object.freeze(['product-development-stocking', 'product-development-materials']),
  });
  const initialProductDevelopmentTaskCache = loadProductDevelopmentTaskCache();
  const initialProductDevelopmentTaskMeta = loadProductDevelopmentTaskMeta();

  const SHORTCUT_GUIDE_VERSION = 2;
  const SHORTCUT_ACTIONS = Object.freeze([
    { id: 'toggle', label: '显示 / 隐藏助手', key: 'P', global: true },
    { id: 'search', label: '搜索产品 / SKU', key: 'F', global: true },
    { id: 'home', label: '返回主页', key: 'H', action: 'home-main' },
    { id: 'ledger', label: '打开工作台', key: 'W', action: 'ledger-open' },
    { id: 'batch', label: '批量生成表格', key: 'B', action: 'home-batch-excel' },
    { id: 'upload', label: '打开魔法上传', key: 'U', action: 'home-magic-upload' },
    { id: 'copySku', label: '复制当前 SKU', key: 'C' },
    { id: 'excel', label: '生成当前产品 Excel', key: 'E' },
    { id: 'settings', label: '打开快捷键设置', key: 'S', global: true },
  ]);

  // Shell rendering starts below; personal state must exist before the first render.
  const myProfile = { open: false, closing: false, timer: 0, focus: null, layer: null, backupKey: '', backupOrigin: null, backupLoading: false };
  const PROFILE_USAGE_KEY = 'plmFloatingHelper.profileUsage.v1';

  const state = {
    drawer: null,
    sku: '',
    selectedSku: '',
    data: null,
    index: loadIndex(),
    expanded: false,
    scanTimer: 0,
    scanLoadingTipTimer: 0,
    scanRunning: false,
    scanTargetSku: '',
    scanData: null,
    observedDrawer: null,
    observedSku: '',
    observedTab: '',
    manualCollectTimer: 0,
    diagnosticRunning: false,
    drawerTabFlowTimer: 0,
    drawerTabFlowToken: 0,
    drawerTabFlowRunning: false,
    drawerTabFlowSku: '',
    drawerTabFlowDrawer: null,
    drawerTabFlowUserInterrupted: false,
    toastTimer: 0,
    toastExitTimer: 0,
    toastToken: 0,
    toastSwapAnimation: null,
    apiReadStatus: { sku: '', phase: 'idle', message: '' },
    apiReadStatusTimer: 0,
    apiLastNoticeKey: '',
    apiLastNoticeAt: 0,
    materialWatchTimer: 0,
    materialWatchAttempts: 0,
    ignoreOutsideClickUntil: 0,
    splitWidth: loadSplitWidth(),
    panelSize: null,
    developerSettingsTapCount: 0,
    developerSettingsTapAt: 0,
    developerInsightsUnlocked: false,
    developerInsightsOpen: false,
    developerToolsOpen: false,
    proBadgePreview: false,
    productDevelopmentPermissionPreview: false,
    tutorialModalOpen: firstTutorial,
    tutorialEmptyKeyClickCount: 0,
    settingsReturnView: '',
    settingsPage: 'general',
    barcodeOutputDirectoryName: '',
    barcodeOutputDirectoryLoaded: false,
    shortcutRecording: '',
    shortcutGuideOpen: false,
    shortcutHint: '',
    shortcutRunning: new Set(),
    detailReturnScroll: null,
    searchQuery: '',
    homePlmTaskSearch: null,
    skuFilters: { developer: '', brand: '', status: '', designType: '', imageColor: '' },
    skuFilterOpen: false,
    skuImageColorIndexTimer: 0,
    skuImageColorIndexPaused: false,
    skuImageColorIndexDirty: false,
    view: firstTutorial ? 'home' : 'home',
    settings: loadSettings(),
    workMode: 'daily',
    productDevelopmentView: 'home',
    productDevelopmentTasks: initialProductDevelopmentTaskCache.rows,
    productDevelopmentTaskUserName: initialProductDevelopmentTaskCache.userName,
    productDevelopmentTasksLoading: false,
    productDevelopmentTaskError: '',
    productDevelopmentTasksLoadedAt: initialProductDevelopmentTaskCache.fetchedAt,
    productDevelopmentTaskRequestPromise: null,
    productDevelopmentTaskMeta: initialProductDevelopmentTaskMeta,
    productDevelopmentTaskSelectedSku: '',
    productDevelopmentTaskView: 'detail',
    productDevelopmentTaskPreviousTab: '',
    productDevelopmentSelectedTask: null,
    productDevelopmentTaskDetailData: Object.create(null),
    productDevelopmentTaskPage: 1,
    productDevelopmentSnapshot: null,
    productDevelopmentBenchmarkImageDataUrl: '',
    productDevelopmentBenchmarkImageName: '',
    productDevelopmentReview: null,
    productDevelopmentReviewBusy: false,
    productDevelopmentCopywriting: null,
    productDevelopmentCopywritingBusy: false,
    productDevelopmentProductSaveSku: '',
    productDevelopmentBomSaveSku: '',
    productDevelopmentBomDomFillSku: '',
    productDevelopmentTemplateBase64: loadProductDevelopmentTemplate(),
    productDevelopmentTemplateVersion: loadProductDevelopmentTemplateVersion(),
    productDevelopmentCopywritingTemplateId: loadProductDevelopmentCopywritingTemplateId(),
    productDevelopmentIngredientKind: 'human',
    productDevelopmentIngredientTemplateId: 'human-builtin',
    productDevelopmentIngredientSheetName: '',
    productDevelopmentIngredientEditor: null,
    productDevelopmentIngredientBusy: false,
    productDevelopmentIngredientLoadToken: 0,
    productDevelopmentIngredientDraftTimer: 0,
    productDevelopmentIngredientStatus: '',
    productDevelopmentIngredientError: '',
    productDevelopmentOneShotInput: productDevelopmentOneShotLoadDraft(),
    productDevelopmentOneShotResult: null,
    productDevelopmentOneShotIngredientConfirmed: false,
    productDevelopmentOneShotBusy: false,

    productDevelopmentStatus: '',
    productDevelopmentError: '',
    excelPanelOpen: false,
    excelExtra: null,
    excelMissing: [],
    excelStatus: '',
    excelPackQty: '',
    excelPurchasePrice: '6',
    excelExportResult: null,
    excelExportResultTimer: 0,
    excelExportResultInterval: 0,
    batchExcelMode: 'merge',
    batchExcelInput: '',
    batchExcelQueue: loadExcelBatchQueue(),
    batchExcelWorkerRunning: false,
    batchExcelWorkerPaused: false,
    batchExcelDownloadRunning: false,
    batchExcelCurrentSku: '',
    batchExcelStatus: '',
    manualSkuAddOpen: false,
    manualSkuAddInput: '',
    manualSkuAddQueue: loadManualSkuAddQueue(),
    manualSkuAddWorkerRunning: false,
    manualSkuAddCurrentSku: '',
    manualSkuAddStatus: '',
    homeFeatureEditMode: false,
    cloudRecoveryPromptVisible: false,
    cloudRecoveryChecking: false,
    cloudRecoveryCheckTimer: 0,
    cloudRecoveryFailureSources: [],
    homeFeatureDragId: '',

    exportType: 'excel',
    exportMenuOpen: false,
    skuSortMenuOpen: false,
    skuContextMenuSku: '',
    skuCacheEditorSku: '',
    copywritingMode: false,
    detailViewPreviousTab: '',
    designDevelopmentTab: '',
    copywritingView: 'file',
    infringementImageViewer: null,
    infringementHistoryOpen: false,
    skuDataLogOpen: false,
    skuEditMode: false,
    copywritingLoading: false,
    copywritingChecking: false,
    copywritingCheckingSku: '',
    copywritingRequestId: 0,
    copywritingModeSku: '',
    copywritingQuietCheck: false,
    copywritingError: '',
    copywritingStatus: '',
    copywritingLoadingMessage: null,
    copywritingNotFoundMessage: null,
    toyCopywritingBusy: false,
    pageToyCopywritingBusy: false,
    pageToyCopywritingSku: '',
    toyCopywritingError: '',
    toyCopywritingErrorSku: '',
    toyCopywritingErrorKind: '',
    toyCopywritingBatchInput: '',
    toyCopywritingBatchQueue: loadToyCopywritingBatchQueue(),
    toyCopywritingBatchRunning: false,
    toyCopywritingBatchCurrentSku: '',
    toyCopywritingBatchStatus: '',
    toyCopywritingApplyRunning: false,
    toyCopywritingApplyCurrentSku: '',
    toyCopywritingApplyMode: '',
    openingProjectDetail: false,
    openingProjectDetailSku: '',
    uploadExpanded: false,
    uploadReturnView: '',
    uploadQueue: loadUploadQueue(),
    uploadHistory: loadUploadHistory(),
    uploadRunning: loadUploadWorkerRunning(getUploadWorkerModeFromUrl()),
    uploadWorkerMode: getUploadWorkerModeFromUrl(),
    uploadProcessing: false,
    uploadView: 'queue',
    uploadMode: getUploadWorkerModeFromUrl(),
    copyrightSkuInput: '',
    copyrightPendingFiles: [],
    toyLabelSkuInput: '',
    toyLabelBatchFiles: [],
    toyLabelBatchPreparedSignature: '',
    toyLabelBatchRows: {},
    toyEffectMatchStatus: '',
    projectListPrefetchTimer: 0,
    projectListPrefetchSignature: '',
    assignedDesignTaskSyncPromise: null,
    assignedDesignTaskSyncLastStartedAt: 0,
    assignedDesignTaskSyncUser: '',
    assignedDesignTaskAutoSyncTimer: 0,
    uploadGuideOpen: false,
    uploadClearConfirmOpen: false,
    uploadPage: 1,
    uploadHistoryPage: 1,
    uploadSelectedIds: [],
    magicUploadAccessName: '',
    magicUploadAccessEnabled: false,
    magicUploadAccessLoading: true,
    magicUploadAccessTimer: 0,
    userPlanStatus: null,
    userPlanStatusLoading: true,
    userPlanStatusName: '',
    userPlanStatusTimer: 0,
    userPlanExpiryReminderKey: '',
    parameterImageAccessName: '',
    parameterImageAccessEnabled: false,
    parameterImageAccessLoading: true,
    parameterImageAccessTimer: 0,
    parameterImageEffectAccessName: '',
    parameterImageEffectAccessEnabled: false,
    parameterImageEffectAccessLoading: true,
    parameterImageEffectAccessTimer: 0,
    luluThemeAccessName: '',
    luluThemeAccessEnabled: false,
    luluThemeAccessLoading: true,
    luluThemeAccessTimer: 0,
    magicUploadQueue: loadMagicUploadQueue(),
    magicUploadHistory: loadMagicUploadHistory(),
    magicUploadMetrics: loadMagicUploadMetrics(),
    manualToyEffectPacking: loadManualToyEffectPacking(),
    manualToyEffectPackingOpen: false,
    magicUploadHistoryOpen: false,
    magicEffectHistoryOpen: false,
    magicUploadRunning: false,
    magicUploadEtaDisplaySeconds: 0,
    magicUploadFileInputOpen: false,
    magicUploadProcessing: false,
    magicUploadProcessingText: '',
    magicUploadReplaceId: '',
    magicToyLabelQueue: loadMagicToyLabelQueue(),
    magicToyLabelHistory: loadMagicToyLabelHistory(),
    magicToyLabelInput: '',
    magicToyLabelRunning: false,
    magicToyLabelHistoryOpen: false,
    magicToyLabelStatus: '',
    ledgerRecords: loadDailyLedger(),
    ledgerTrashRecords: loadDailyLedgerTrash(),
    ledgerSeriesExcludedSkus: loadLedgerSeriesExcludedSkus(),
    ledgerDate: getTodayKey(),
    ledgerView: 'design',
    ledgerFilterQuery: '',
    ledgerFilterStatus: 'all',
    ledgerFilterImage: 'all',
    ledgerFilterWorkflow: 'image-pack-pending',
    ledgerDisplayMode: 'cards',
    ledgerFilterTimer: 0,
    ledgerTimeEditor: null,
    ledgerSelectedKeys: [],
    ledgerPerformanceGroupOpen: false,
    ledgerPerformanceGroupInput: '',
    ledgerPerformanceGroupStatus: '',
    ledgerMenuSku: '',
    ledgerMenuDate: '',
    ledgerMenuPositionFrame: 0,
    ledgerFullscreen: false,
    ledgerToolsCollapsed: false,
    ledgerSkuDragSuppressClickUntil: 0,
    ledgerGroupHighlightTimer: 0,
    ledgerFlowTransitionSku: '',
    ledgerFlowTransitionTimer: 0,
    ledgerAiImageRequests: Object.create(null),
    ledgerAiImagePollTimers: Object.create(null),
    ledgerAiImagePollCounts: Object.create(null),
    ledgerAiImageRetouchRequests: Object.create(null),
    ledgerAiImageRetouchComposer: null,
    ledgerAiImageViewer: null,
    ledgerAiImageDownloadKey: '',
    ledgerAiImageDownloadProgress: '',
    ledgerAiImagePreparations: Object.create(null),
    ledgerAiImageSaveRequests: Object.create(null),
    ledgerAiImageAutofillRequests: Object.create(null),
    ledgerDetail3AuditRequests: Object.create(null),
    manuallyCollapsedForSku: '',
    userCollapsedPanel: false,
    launcherClickAt: 0,
    launcherSuppressClickUntil: 0,
    ingredientHydratingSkus: new Set(),
    ingredientHydrateFailedAt: {},
    copywritingHydratingSkus: new Set(),
    copywritingHydrateFailedAt: {},
    skuResultGeneration: {},
    skuPage: 1,
    sizeImageSessions: {},
    sizeImageBusySku: '',
    sizeImageCustomData: null,
    sizeImageFreeMode: false,
    sizeImageFreeDirty: false,
    sizeImageFreeError: '',
    sizeImageCustomDraft: null,
    sizeImageCustomOpen: false,
    sizeImageSettingsOpen: false,
    sizeImageSettingsPendingRegeneration: false,
    sizeImageAccessName: '',
    sizeImageAccessEnabled: false,
    sizeImageAccessLoading: true,
    sizeImageAccessTimer: 0,
    sizeImageTrialSessionActive: false,
    sizeImageTrialSessionName: '',
    sizeImageTrialSessionConsumed: false,
    sizeImageTrialUsagePending: false,
    sizeImageTrialAction: 'home-size-image',
    sizeImageTrialEligible: false,
    sizeImageTrialHasAccess: false,
    sizeImageTrialCanUseSku: false,
    sizeImageTrialSkuKnown: false,
    sizeImageTrialRemaining: null,
    sizeImageTrialLimit: 3,
    sizeImageTrialLoading: false,
    sizeImageTrialError: '',
    sizeImageTrialRequestId: '',
    parameterImageTrialSessionActive: false,
    parameterImageTrialSessionName: '',
    parameterImageTrialUsagePending: false,
    cmConverterInput: '',
    codeFormatterInput: '',
    toolsActiveTool: 'unit',
    supplementFactsDraft: loadSupplementFactsDraft(),
    cloudBackupRunning: false,
    cloudBackupQueued: false,
    cloudBackupStatus: '',
    classificationRules: [],
    logs: loadLogs(),
    logSyncDedup: {},
    insights: loadInsights(),
    insightCloudStatus: '',
    insightCloudReport: '',
    insightReadiness: null,
    loadingTips: DEFAULT_LOADING_TIPS.slice(),
    loadingTipsLoaded: false,
    loadingTipText: '',
    loadingTipSeed: '',
    loadingTipId: '',
    userHeartbeatTimer: 0,
    notifications: initialNotificationCache.items,
    notificationPendingReadIds: initialNotificationCache.pendingReadIds,
    notificationCheckedAt: initialNotificationCache.checkedAt,
    notificationsLoading: false,
    notificationsError: '',
    notificationModalOpen: false,
    notificationTab: 'new',
    notificationRefreshTimer: 0,
    homeGreetings: initialHomeGreetingCache.items,
    homeTodos: loadHomeTodos(),
    homeTodoDraft: '',
    homeCarouselIndex: 0,
    homeGreetingCheckedAt: initialHomeGreetingCache.checkedAt,
    homeGreetingsLoading: false,
    homeGreetingRefreshTimer: 0,
    feedbackType: 'feature',
    feedbackContent: '',
    feedbackItems: [],
    feedbackLoading: false,
    feedbackSubmitting: false,
    feedbackError: '',
    feedbackLoadedName: '',
  };
  state.panelSize = loadPanelSize();
  state.workMode = normalizeProductDevelopmentWorkMode(state.settings && state.settings.workMode);
  const parameterImageFeature = createLazyParameterImageFeature({
    panelId: PANEL_ID,
    moduleBindings: {
      DEFAULT_THEME_ID,
      NIGHT_THEME_ID,
      THEME_BY_ID,
      PANEL_ID,
      SCRIPT_VERSION,
      applyThemeToPortal,
      cleanEnglishProductName,
      ensureCloudUiModuleStyle,
      escapeHtml,
      featureTutorialButtonHtml,
      getActiveTheme,
      getParameterLogoKey,
      iconHtml,
      modalCloseIconHtml,
    },
    escapeHtml,
    formatNumber: formatSizeImageNumber,
    detailViewTabs: (activeView) => detailViewTabsHtml(activeView),
    productType: (data) => getProductTypeForInsight(data, null),
    cloudRequest,
    cloudAssetRequest,
    collectExtra: collectExcelExtraData,
    loadEffectImage: loadParameterEffectImage,
    cutoutEffectImage: cutoutParameterEffectImage,
    hasParameterImageAccess: () => state.parameterImageAccessEnabled && state.parameterImageAccessName === findCurrentPlmUserName(),
    isParameterImageTrialActive: () => state.parameterImageTrialSessionActive && state.parameterImageTrialSessionName === findCurrentPlmUserName(),
    fetchParameterImageTrialStatus: (sku) => fetchFeatureTrialStatus('parameter-image', sku),
    recordParameterImageTrialSku: (sku) => recordFeatureTrialSku('parameter-image', sku),
    reserveParameterImageTrialExport,
    finishParameterImageTrialExport,
    openParameterImage: (data, trialMode, trigger) => openParameterImageFromHome(data, trialMode, trigger),
    openParameterImageFallback: (data, trigger) => openParameterImageFromHome(data, !isFeatureAccessGranted('parameter-image'), trigger),
    hasEffectImageAccess: () => isFeatureAccessGranted('parameter-image-effect'),
    isEffectImageAccessLoading: () => state.parameterImageEffectAccessLoading,
    refreshEffectImageAccess: (options) => refreshParameterImageEffectAccess(options),
    refreshParameterImageAccess: (options) => refreshParameterImageAccess(options),
    openProUpgrade: openProUpgradePreview,
    showPermissionDialog: showProUpgradePreviewForLockedFeature,
    currentUserName: findCurrentPlmUserName,
    latestData: (data) => (state.data && state.data.sku === data.sku ? state.data : loadData(data.sku)) || data,
    getSaveFilePicker,
    saveImageFiles,
    applyTraceWatermark: (canvas) => drawImageTraceWatermark(canvas.getContext('2d'), canvas.width, canvas.height, buildImageTraceWatermark()),
    prepareTraceName: ensureCurrentTraceNameInitials,
    showToast,
    addLog,
    applyTheme: applyThemeToView,
    render: (sku) => { if (state.view === 'parameterImage' && (!sku || state.selectedSku === sku)) renderShell(); },
    focusSaveButton: () => focusGeneratedAssetSaveButton('parameter-image-save', 'parameterImage'),
  });
  state.expanded = firstTutorial;

  let modalCloseObservers = [];
  function normalizeModalCloseButtons(root) {
    const selector = [
      '#plm-floating-helper [aria-label^="关闭"]',
      '.pfh-my-layer [aria-label^="关闭"]',
      '#plm-floating-helper-parameter-editor-overlay [aria-label^="关闭"]',
      '.pfh-parameter-effect-intro [aria-label^="关闭"]',
      '#plm-floating-helper .pfh-magic-history-dialog > header > button[data-action="magic-toy-label-history-close"]',
      '#plm-floating-helper .pfh-magic-history-dialog > header > button[data-action="magic-effect-history-close"]',
      '#plm-floating-helper .pfh-magic-history-dialog > header > button[data-action="magic-upload-history-close"]',
      '#plm-floating-helper .pfh-manual-effect-packing-modal header > button[data-action="magic-effect-packing-close"]',
    ].join(',');
    const candidates = [];
    if (root && root.nodeType === 1 && root.matches(selector)) candidates.push(root);
    if (root && typeof root.querySelectorAll === 'function') candidates.push(...root.querySelectorAll(selector));
    candidates.forEach((button) => {
      if (!button || String(button.tagName || '').toLowerCase() !== 'button') return;
      button.classList.add('pfh-modal-close');
      if (!button.getAttribute('aria-label')) button.setAttribute('aria-label', '关闭');
      ['flex', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'padding', 'border', 'border-radius', 'background', 'color', 'font', 'font-size', 'line-height', 'box-shadow'].forEach((property) => button.style.removeProperty(property));
      if (!button.querySelector('.pfh-modal-close-icon')) button.innerHTML = modalCloseIconHtml();
    });
  }

  function installModalCloseButtonStyle() {
    normalizeModalCloseButtons(document.documentElement);
    if (modalCloseObservers.length || typeof MutationObserver !== 'function') return;
    const watchAddedNodes = (records) => records.forEach((record) => record.addedNodes.forEach((node) => normalizeModalCloseButtons(node)));
    const panel = document.getElementById(PANEL_ID);
    if (panel) {
      const panelObserver = new MutationObserver(watchAddedNodes);
      panelObserver.observe(panel, { childList: true, subtree: true });
      modalCloseObservers.push(panelObserver);
    }
    [document.body, document.documentElement].filter((node, index, roots) => node && roots.indexOf(node) === index).forEach((root) => {
      const externalModalObserver = new MutationObserver(watchAddedNodes);
      externalModalObserver.observe(root, { childList: true });
      modalCloseObservers.push(externalModalObserver);
    });
  }

  function isolateAssistantWheel(event) {
    const target = event.target;
    if (document.getElementById(PANEL_ID)?.contains(target)) event.stopImmediatePropagation();
  }

  let privacyStartupStarted = false;

  function startUserscriptAfterConsent() {
    if (privacyStartupStarted || !hasCurrentPrivacyConsent()) return;
    privacyStartupStarted = true;
    rebuildSkuSearchIndex();
    installObservability();
    installPlmApiMonitor();
    if (isWestmonthLoginPage()) {
      autoClickWestmonthLogin();
      const offlinePanel = ensurePanel();
      const offlineBanner = document.createElement('div');
      offlineBanner.textContent = '缓存模式 · 登录页无法读取或写入 PLM，数据可能不是最新';
      offlineBanner.setAttribute('role', 'status');
      offlineBanner.style.cssText = 'padding:8px 14px;background:#fff3d8;color:#71460b;font-size:12px;text-align:center;';
      const offlineBody = offlinePanel.querySelector('.pfh-full');
      if (offlineBody) offlineBody.prepend(offlineBanner);
      renderShell('缓存模式：显示本机已保存的数据');
      scheduleCloudAssetRefresh(50);
      window.addEventListener('resize', () => positionLauncher(document.getElementById(LAUNCHER_ID)));
      return;
    }

    scheduleProductDevelopmentTranslateCloudBackup();
    if (typeof GM_addValueChangeListener === 'function') {
      GM_addValueChangeListener(PRODUCT_DEVELOPMENT_TRANSLATE_BACKUP_DIRTY_KEY, () => scheduleProductDevelopmentTranslateCloudBackup());
    }
    document.addEventListener('paste', handleSizeImageHoverPaste, true);
    document.addEventListener('click', handleUserDrawerTabClick, true);
    document.addEventListener('click', handlePageToyCopywritingClick, true);
    renderShell(L.noDrawer);
    if (isCloudBackupKeyConflict()) window.setTimeout(() => {
      if (isCloudBackupKeyConflict()) notifyCloudBackupKeyConflict();
    }, 1500);
    guideShortcutUpdate();
    window.setTimeout(() => refreshLoadingTips(false), 500 + Math.floor(Math.random() * 4500));
    scheduleCloudAssetRefresh(50);
    if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('检测网络 / 复制检测结果', () => requestNetworkDiagnostics(true));
    scheduleSizeImageAccessRefresh(300);
    scheduleParameterImageAccessRefresh(420);
    scheduleParameterImageEffectAccessRefresh(500);
    scheduleUserPlanStatusRefresh(600);
    scheduleLuluThemeAccessRefresh(540);
    scheduleUserHeartbeat(800);
    window.setTimeout(() => refreshProductDevelopmentAccess().catch(() => {}), 800);
    window.addEventListener('focus', () => {
      refreshProductDevelopmentAccess({ force: true }).catch(() => {});
      refreshUserPlanStatus({ force: true }).catch(() => {});
      refreshParameterImageAccess({ force: true }).catch(() => {});
      refreshParameterImageEffectAccess({ force: true }).catch(() => {});
    });
    scheduleNotificationRefresh(1600);
    window.setTimeout(() => scheduleChatBootstrap(), 900);
    scheduleScriptUpdateRefresh(2400, true);
    scheduleHomeGreetingRefresh(700 + Math.floor(Math.random() * 4500));
    window.addEventListener('resize', () => positionLauncher(document.getElementById(LAUNCHER_ID)));
    startDrawerWatcher();
    startDailyLedgerSync();
    startDesktopBridge();
    startUploadQueueSync();
    handleDrawerState();
    ensurePageToyCopywritingButton();
    scheduleProjectListPrefetch();
    scheduleAssignedDesignTaskAutoSync(1400);
    scheduleLegacyManualSkuLedgerMigration(1800);
    scheduleMissingManualSkuImageRefresh(2600);
    window.setTimeout(() => startManualSkuAddQueue(), 700);
    window.setTimeout(() => ensureCurrentTraceNameInitials(true), 1200);
    // Defer until all modules initialize; indexing is independent of filtering.
    window.setTimeout(() => scheduleSkuImageColorIndex(0), 15000);
    if (shouldStartUploadWorkerOnLoad()) {
      window.setTimeout(() => processUploadQueue(), 1200);
    }
  }

  // Run only after every concatenated module has initialized its constants.
  // Before consent, initialize only the locked shell and the privacy screen.
  function startUserscript() {
    window.addEventListener('wheel', isolateAssistantWheel, true);
    injectStyle();
    ensurePanel();
    installModalCloseButtonStyle();
    ensureLauncher();
    document.addEventListener('keydown', handleShortcutKeydown, true);
    renderShell(isWestmonthLoginPage() ? '缓存模式：等待隐私确认' : L.noDrawer);
    if (!hasCurrentPrivacyConsent()) {
      scheduleCloudUiStyleRefresh(0);
      return;
    }
    startUserscriptAfterConsent();
  }
