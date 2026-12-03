  function featureIntroHtml({ titleId, title, description, icon, chip, steps, detailHtml, statusHtml, actionsHtml, noteHtml = '' }) {
    const stepColors = ['violet', 'cyan', 'coral'];
    const stepsHtml = steps.map(([label, copy], index) =>
      '<article><span class="pfh-effect-intro-step-number is-' + stepColors[index] + '">0' + (index + 1) +
      '</span><span class="pfh-effect-intro-step-title">' + escapeHtml(label) +
      '</span><span class="pfh-effect-intro-step-copy">' + escapeHtml(copy) + '</span></article>'
    ).join('');
    return '<section class="pfh-effect-intro-card" role="document">' +
      '<header class="pfh-effect-intro-hero"><button type="button" class="pfh-modal-close pfh-effect-intro-close" data-effect-intro-close aria-label="关闭介绍">' +
      modalCloseIconHtml() + '</button><div class="pfh-effect-intro-hero-icon" aria-hidden="true">' + iconHtml(icon) +
      '</div><h2 id="' + escapeHtml(titleId) + '">' + escapeHtml(title) + '</h2><p>' + escapeHtml(description) +
      '</p><span class="pfh-effect-intro-hero-chip">' + escapeHtml(chip) + '</span></header>' +
      '<div class="pfh-effect-intro-body"><div class="pfh-effect-intro-steps">' + stepsHtml + '</div>' + detailHtml +
      '<footer class="pfh-effect-intro-footer">' + statusHtml + '<div class="pfh-effect-intro-actions">' +
      '<button type="button" class="pfh-effect-intro-secondary" data-effect-intro-close>稍后</button>' +
      actionsHtml + '</div></footer>' + noteHtml + '</div></section>';
  }

  function createParameterImageFeature(context) {
    const sessions = Object.create(null);
    const logoCache = Object.create(null);
    const editorOverlayId = context.panelId + '-parameter-editor-overlay';
    const editorLogPrefix = '[PLM参数图][手动标注]';
    const EFFECT_CUTOUT_CACHE_KEY = 'plm-floating-helper:parameter-effect-cutout-cache:v1';
    const EFFECT_CUTOUT_CACHE_LIMIT = 160;
    const EFFECT_INTRO_SEEN_KEY = 'plm-floating-helper:parameter-effect-intro-seen:v1';
    const PARAMETER_ENTRY_INTRO_COUNT_KEY = 'plm-floating-helper:parameter-entry-intro-count:v1';
    let editorPreviousRootOverflow = '';
    const defaultRules = [
      { category: '精华液', keywords: ['精华液', 'serum', 'essence'], phrase: 'Anti-wrinkle & glow', priority: 100 },
      { category: '眼霜', keywords: ['眼霜', 'eye cream', 'eye treatment'], phrase: 'Brightens & smooths', priority: 100 },
      { category: '面霜', keywords: ['面霜', 'face cream', 'moisturizer'], phrase: 'Hydrates & firms', priority: 90 },
      { category: '防晒', keywords: ['防晒', 'sunscreen', 'sun cream'], phrase: 'Daily UV protection', priority: 90 },
      { category: '身体护理', keywords: ['身体乳', 'body lotion', 'body cream'], phrase: 'Softens & moisturizes', priority: 80 },
      { category: '洗护', keywords: ['洗发', 'shampoo', '护发', 'conditioner'], phrase: 'Cleanses & nourishes', priority: 70 },
      { category: '营养补充', keywords: ['胶囊', 'capsule', 'supplement'], phrase: 'Daily nutrition support', priority: 60 },
      { category: '洁面', keywords: ['洁面', '洗面奶', 'cleanser', 'face wash'], phrase: 'Gently cleanses & refreshes', priority: 85 },
      { category: '面膜', keywords: ['面膜', 'mask', 'sheet mask'], phrase: 'Deep hydration & renewal', priority: 85 },
      { category: '唇部护理', keywords: ['润唇', '唇膏', 'lip balm', 'lip care'], phrase: 'Moisturizes & protects', priority: 80 },
      { category: '香氛', keywords: ['香水', '香氛', 'perfume', 'fragrance'], phrase: 'Fresh scent & lasting comfort', priority: 75 },
      { category: '手部护理', keywords: ['护手霜', 'hand cream', 'hand care'], phrase: 'Nourishes & softens hands', priority: 75 },
      { category: '口腔护理', keywords: ['牙膏', '漱口', 'toothpaste', 'mouthwash'], phrase: 'Fresh breath & daily care', priority: 75 },
      { category: '卫生护理', keywords: ['卫生巾', '湿巾', '纸巾', 'sanitary', 'wipes', 'tissue'], phrase: 'Gentle care & everyday comfort', priority: 65 },
      { category: '食品', keywords: ['零食', '饼干', '糖果', '食品', 'snack', 'cookie', 'candy', 'food'], phrase: 'Delicious taste for every moment', priority: 65 },
      { category: '饮品', keywords: ['饮料', '茶', '咖啡', 'juice', 'drink', 'tea', 'coffee'], phrase: 'Refreshing taste & daily enjoyment', priority: 65 },
      { category: '玩具', keywords: ['玩具', 'toy', 'toys'], phrase: 'Fun play & happy moments', priority: 100 },
      { category: '毛绒玩具', keywords: ['毛绒', '公仔', 'plush', 'stuffed toy', 'soft toy'], phrase: 'Soft touch & playful comfort', priority: 105 },
      { category: '积木拼图', keywords: ['积木', '拼图', 'building blocks', 'puzzle'], phrase: 'Builds creativity & thinking skills', priority: 105 },
      { category: '娃娃玩偶', keywords: ['娃娃', '玩偶', 'doll', 'dolls'], phrase: 'Imaginative play & joyful moments', priority: 105 },
      { category: '益智玩具', keywords: ['益智', '早教', 'educational toy', 'learning toy'], phrase: 'Learning through fun play', priority: 105 },
      { category: '遥控玩具', keywords: ['遥控', '遥控车', 'remote control', 'rc car'], phrase: 'Exciting play & easy control', priority: 105 },
      { category: '户外玩具', keywords: ['户外玩具', '滑板车', '跳绳', 'outdoor toy', 'scooter'], phrase: 'Active play & outdoor fun', priority: 100 },
      { category: '文具礼品', keywords: ['文具', '礼品', 'stationery', 'gift'], phrase: 'Useful design & everyday delight', priority: 55 },
      { category: '家居用品', keywords: ['家居', '收纳', '厨房', 'home', 'storage', 'kitchen'], phrase: 'Smart design for everyday living', priority: 50 },
      { category: '膳食营养', keywords: ['膳食营养', '入口', '软糖', '胶囊', '缓释粉', 'dietary nutrition', 'gummy', 'gummies', 'capsule', 'extended-release powder'], phrase: 'Daily dietary nutrition', priority: 109 },
      { category: '钻石艺术套装', keywords: ['钻石艺术套装', '珍珠钻石画', '钻石挂饰', 'diamond art', 'diamond painting', 'diamond craft', 'diamond pendant'], phrase: 'Creative craft & sparkling display', priority: 120 },
      { category: '面霜', keywords: ['面霜', '膏', '乳霜', 'face cream', 'facial cream', 'moisturizing cream'], phrase: 'Hydrates & smooths skin', priority: 95 },
      { category: '营养补充', keywords: ['营养补充', '胶囊', '软糖', '滴剂', '粉', 'nutritional supplement', 'dietary supplement', 'gummy', 'gummies', 'drops', 'powder'], phrase: 'Daily nutritional support', priority: 111 },
      { category: '牙科护理', keywords: ['牙科护理', '牙套', '牙贴', '牙膏', '假牙', 'dental care', 'dental aligner', 'teeth strips', 'toothpaste', 'denture'], phrase: 'Daily dental care', priority: 114 },
      { category: '创意玩具', keywords: ['捏捏乐', 'DIY套装', '毛绒', 'stress toy', 'diy kit', 'plush toy'], phrase: 'Fun play & hands-on creativity', priority: 104 },
      { category: '护肤品', keywords: ['护肤品', 'skincare', 'skin care', 'face care'], phrase: 'Daily skin care & radiance', priority: 78 },
      { category: '口服营养', keywords: ['口服营养', '胶囊', '软糖', '滴剂', 'oral nutrition', 'oral supplement', 'gummy', 'gummies', 'drops'], phrase: 'Everyday wellness support', priority: 110 },
      { category: '口腔护理', keywords: ['口腔护理', '牙膏', '牙贴', '牙套', 'oral care', 'toothpaste', 'teeth strips', 'dental aligner'], phrase: 'Fresh breath & daily care', priority: 113 },
      { category: '口服营养品', keywords: ['口服营养品', '胶囊', '软糖', '含片', 'oral nutritional product', 'oral supplement', 'gummy', 'gummies', 'lozenge'], phrase: 'Everyday nutritional support', priority: 112 },
    ];
    let featureRules = defaultRules.slice();
    let rulesLoaded = false;
    let topologyRule = null;
    let topologyRulePromise = null;
    let topologyRuleStatus = 'unloaded';

    const number = (value) => {
      const matched = String(value == null ? '' : value).match(/\d+(?:\.\d+)?/);
      return matched ? Number(matched[0]) : 0;
    };
    const sizeText = (value) => context.formatNumber(number(value));
    const inchText = (value) => (number(value) / 2.54).toFixed(2).replace(/\.00$/, '').replace(/0$/, '');
    const fieldValue = (data, key, index) => number(data && data[key]) || number(data && data[index + 'Value']);
    const hasCjk = (value) => /[\u3400-\u9fff]/.test(String(value || ''));
    const sanitizeEnglishName = (value, brand) => {
      const text = String(value || '').replace(/^PRODUCT\s*NAME\s*[:：]?\s*/i, '').split(/[\r\n|]/)[0].trim();
      return /[A-Za-z]/.test(text) && !hasCjk(text) ? cleanEnglishProductName(text, brand) : '';
    };

    const preferredImageUrl = (data) => {
      const candidates = data && [
        data.skuImageUrl,
        data.skuImageFallbackUrl,
        data.productListImageUrl,
        data.productListImageFallbackUrl,
        data.toyLabelProductImageUrl,
        data.toyLabelProductImageFallbackUrl,
        data.benchmarkImageUrl,
        data.benchmarkImageFallbackUrl,
      ];
      return (candidates || []).map((value) => String(value || '').trim()).find((value) => value && !/^data:image\//i.test(value)) || '';
    };

    function collectTextValues(value, output, depth) {
      if (depth > 5 || value == null) return;
      if (typeof value === 'string') { output.push(value); return; }
      if (Array.isArray(value)) { value.forEach((item) => collectTextValues(item, output, depth + 1)); return; }
      if (typeof value === 'object') Object.values(value).forEach((item) => collectTextValues(item, output, depth + 1));
    }

    function isEntryProductName(value) {
      return /[（(]\s*入口\s*[）)]/i.test(String(value || ''));
    }

    function hasEntryProductName(data) {
      const source = data && typeof data === 'object' ? data : {};
      return [
        source.name,
        source.productName,
        source.productNameCn,
        source.product_name,
        source.dev_product_name,
      ].some(isEntryProductName);
    }

    function extractEnglishName(data) {
      if (hasEntryProductName(data)) return 'Dietary Supplement';
      const direct = sanitizeEnglishName(data && (data.englishName || data.productEnglishName || ''), data && data.brand);
      if (direct) return direct;
      const values = [];
      collectTextValues(data && (data.copywriting || data), values, 0);
      for (const value of values) {
        const matched = String(value).match(/PRODUCT\s*NAME\s*[:：]\s*([^\r\n|]+)/i);
        const result = sanitizeEnglishName(matched ? matched[1] : '', data && data.brand);
        if (result) return result;
      }
      return '';
    }
    function extractShelfLife(data) {
      const source = JSON.stringify(data && data.copywriting || data || {});
      const matched = source.match(/SHELF\s*LIFE\s*[:：]?\s*(\d+)\s*(Years?|Months?)/i);
      return matched ? matched[1] + matched[2].toLowerCase() : '3years';
    }

    function matchFeature(data, englishName) {
      const category = context.productType(data) || '';
      const haystack = [category, data && data.name, englishName].filter(Boolean).join(' ').toLowerCase();
      const sortedRules = featureRules.slice().sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0));
      const categoryText = String(category).toLowerCase();
      const categoryMatched = categoryText && sortedRules.find((rule) =>
        (rule.keywords || []).some((keyword) => categoryText.includes(String(keyword).toLowerCase()))
      );
      const matched = categoryMatched || sortedRules.find((rule) =>
        (rule.keywords || []).some((keyword) => haystack.includes(String(keyword).toLowerCase()))
      );
      return matched ? matched.phrase : 'Everyday care & comfort';
    }

    function isFoodParameterProduct(data) {
      const resolvedType = String(context.productType(data) || '').trim();
      if (/面霜|精华|眼霜|防晒|身体护理|洗护|护肤|化妆|cream|serum|skincare|cosmetic/i.test(resolvedType)) return false;
      const text = [
        resolvedType,
        data && data.aiProductType,
        data && data.aiCategory,
        data && data.productType,
        data && data.category,
        data && data.departmentName,
        data && data.name,
        data && data.englishName,
      ].filter(Boolean).join(' ');
      if (/面霜|精华液?|眼霜|防晒|洗发|护发|身体乳|face\s*cream|serum|shampoo|conditioner|sunscreen|body\s*lotion/i.test(text)) return false;
      return /食品|保健品?|保健食品|营养补充|营养品|膳食补充|胶囊|软糖|片剂|咀嚼片|口服液|饮品|固体饮料|维生素|益生菌|鱼油|钙片|蛋白粉|supplement|capsule|gumm(?:y|ies)?|vitamin|mineral|probiotic|fish\s*oil|protein\s*powder/i.test(text);
    }

    function parameterFields(data) {
      const englishName = extractEnglishName(data);
      return {
        englishName,
        netContent: String(data && data.netContent || ''),
        shelfLife: extractShelfLife(data),
        grossWeight: String(data && data.grossWeight || ''),
        features: matchFeature(data, englishName),
        store: 'Store in a cool and dry place',
        packageLength: fieldValue(data, 'packageLength', 'cartonLength'),
        packageWidth: fieldValue(data, 'packageWidth', 'cartonWidth'),
        packageHeight: fieldValue(data, 'packageHeight', 'cartonHeight'),
        productLength: data && data.omitEstimatedProductSize
          ? 0
          : (data && data.isTubePrint
            ? (fieldValue(data, 'tailSealLengthValue', 'tailSealLength') || fieldValue(data, 'tubeTailSealLengthValue', 'tubeTailSealLength') || fieldValue(data, 'productLength', 'productLength'))
            : fieldValue(data, 'productLength', 'productLength')),
        productHeight: data && data.omitEstimatedProductSize ? 0 : fieldValue(data, 'productHeight', 'productHeight'),
      };
    }

    function ensureSession(data) {
      const sku = String(data && data.sku || '');
      if (!sessions[sku]) {
        sessions[sku] = {
          file: null,
          fileName: '',
          analysis: null,
          productResult: '',
          englishResult: '',
          busy: false,
          error: '',
          singleBottle: Boolean(data && data.singleBottle),
          productHeightSide: isFoodParameterProduct(data) ? 'left' : 'right',
          showSide: null,
          showSideOverride: false,
          frontIsLength: true,
          frontAxisOverride: false,
          topologyApplied: false,
          topologyRuleVersion: '',
          topologyMessage: '',
          featuresDirty: false,
          editedFields: new Set(),
          editorOpen: false,
          manualTarget: Boolean(data && data.singleBottle) ? 'product' : 'box',
          manualTargetMode: 'auto',
          manualPoints: { box: [], product: [] },
          manualLineTypes: { box: [], product: [] },
          manualLineLayouts: { box: [], product: [] },
          manualPointHistory: [],
          manualAutoInitialized: false,
          editorImage: null,
          editorSourceUrl: '',
          editorDragging: null,
          editorMountToken: 0,
          editorStatus: '',
          editorLoadError: '',
          editorLogs: [],
          editorLastDrawKey: '',
          editorResizeObserver: null,
          fields: parameterFields(data),
        };
      }
      const session = sessions[sku];
      if (!session.manualPoints) session.manualPoints = { box: [], product: [] };
      if (!session.manualLineTypes) session.manualLineTypes = { box: [], product: [] };
      if (!session.manualLineLayouts) session.manualLineLayouts = { box: [], product: [] };
      if (!['auto', 'box', 'product'].includes(session.manualTargetMode)) session.manualTargetMode = 'auto';
      if (!Array.isArray(session.manualLineTypes.box)) session.manualLineTypes.box = [];
      if (!Array.isArray(session.manualLineTypes.product)) session.manualLineTypes.product = [];
      if (!Array.isArray(session.manualLineLayouts.box)) session.manualLineLayouts.box = [];
      if (!Array.isArray(session.manualLineLayouts.product)) session.manualLineLayouts.product = [];
      if (!Array.isArray(session.manualPointHistory)) session.manualPointHistory = [];
      if (typeof session.manualAutoInitialized !== 'boolean') session.manualAutoInitialized = Boolean(session.manualPoints.box.length || session.manualPoints.product.length);
      if (typeof session.showSideOverride !== 'boolean') session.showSideOverride = false;
      if (typeof session.frontAxisOverride !== 'boolean') session.frontAxisOverride = false;
      if (typeof session.topologyApplied !== 'boolean') session.topologyApplied = false;
      if (typeof session.topologyRuleVersion !== 'string') session.topologyRuleVersion = '';
      if (typeof session.topologyMessage !== 'string') session.topologyMessage = '';
      session.productHeightSide = isFoodParameterProduct(data) ? 'left' : 'right';
      return session;
    }

    function topologyRulePath(manifest) {
      const raw = String(manifest && (manifest.rulePath || manifest.ruleUrl || manifest.path) || '').trim();
      if (!raw) return '/assets/v1/parameter-layout-rules.json';
      if (/^https?:\/\//i.test(raw)) {
        try {
          const parsed = new URL(raw);
          return parsed.pathname + (parsed.search || '');
        } catch (_) { return '/assets/v1/parameter-layout-rules.json'; }
      }
      if (raw.startsWith('/assets/')) return raw;
      if (raw.startsWith('./')) return '/assets/v1/' + raw.slice(2);
      if (raw.startsWith('/')) return '/assets' + raw;
      return '/assets/v1/' + raw;
    }

    async function loadTopologyRule() {
      if (topologyRulePromise) return topologyRulePromise;
      topologyRuleStatus = 'loading';
      topologyRulePromise = (async () => {
        const request = context.cloudAssetRequest;
        if (typeof request !== 'function') throw new Error('云端资源请求不可用');
        const manifest = await request('/assets/v1/parameter-layout-rules.manifest.json', 'json');
        if (!manifest || Number(manifest.schemaVersion || 1) !== 1 || !manifest.ruleVersion) throw new Error('参数图布局规则清单无效');
        const rule = await request(topologyRulePath(manifest), 'json');
        const profiles = Array.isArray(rule && rule.profiles) ? rule.profiles : [];
        const templates = profiles.flatMap((profile) => profile && profile.edgeTopology && Array.isArray(profile.edgeTopology.templates)
          ? profile.edgeTopology.templates : []);
        if (Number(rule && rule.schemaVersion || 1) !== 1 || !templates.length) throw new Error('参数图布局规则没有边拓扑模板');
        topologyRule = { ...rule, ruleVersion: String(rule.ruleVersion || manifest.ruleVersion), manifest };
        topologyRuleStatus = 'ready';
        return topologyRule;
      })().catch((error) => {
        topologyRuleStatus = 'fallback';
        topologyRule = null;
        return null;
      });
      return topologyRulePromise;
    }

    async function loadRules() {
      if (rulesLoaded) return false;
      rulesLoaded = true;
      const results = await Promise.allSettled([
        context.cloudRequest('/parameter-features?v=' + encodeURIComponent(SCRIPT_VERSION), { method: 'GET' }),
        loadTopologyRule(),
      ]);
      const response = results[0] && results[0].status === 'fulfilled' ? results[0].value : null;
      const rows = response && Array.isArray(response.rules) ? response.rules : [];
      if (rows.length) { featureRules = rows; return true; }
      return results.some((result) => result && result.status === 'fulfilled' && result.value);
    }

    function fieldHtml(session, key, label, wide) {
      return '<label' + (wide ? ' class="wide"' : '') + '><span>' + context.escapeHtml(label) + '</span><input class="pfh-parameter-field" data-field="' + key + '" value="' + context.escapeHtml(session.fields[key] == null ? '' : session.fields[key]) + '"></label>';
    }

    function manualDimensionTypes(target) {
      return target === 'box' ? ['length', 'width', 'height'] : ['length', 'height'];
    }

    function manualDimensionLabel(type) {
      return ({ length: '长', width: '宽', height: '高' })[type] || '未识别';
    }

    function requiredManualPoints(target) {
      return manualDimensionTypes(target).length * 2;
    }

    function minimumManualLines(target) {
      return target === 'box' ? 2 : manualDimensionTypes(target).length;
    }

    function completedManualLines(session, target) {
      const points = session.manualPoints && session.manualPoints[target] || [];
      return Math.min(manualDimensionTypes(target).length, Math.floor(points.length / 2));
    }

    function completeManualPath(session, target) {
      const points = session.manualPoints && session.manualPoints[target];
      return Array.isArray(points) && points.length % 2 === 0 && completedManualLines(session, target) >= minimumManualLines(target);
    }

    function manualDimensionValue(session, target, type) {
      if (target === 'product') return type === 'height' ? session.fields.productHeight : session.fields.productLength;
      if (type === 'length') return session.fields.packageLength;
      if (type === 'height') return session.fields.packageHeight;
      return session.fields.packageWidth;
    }

    function sourcePointOrNull(point) {
      const x = Number(point && point.x), y = Number(point && point.y);
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    }

    function appendManualEdge(points, edge) {
      const start = sourcePointOrNull(edge && edge.start), end = sourcePointOrNull(edge && edge.end);
      if (start && end) points.push(start, end);
    }

    function autoManualPoints(session, target) {
      const analysis = session.analysis || {};
      const points = [];
      if (target === 'product') {
        const product = analysis.product;
        if (!product) return points;
        const heightSide = analysis.productHeightSide || session.productHeightSide || 'right';
        const heightX = heightSide === 'left' ? product.left : product.right;
        const horizontalY = session.showSide ? product.top : product.bottom;
        appendManualEdge(points, { start: { x: heightX, y: product.top }, end: { x: heightX, y: product.bottom } });
        appendManualEdge(points, { start: { x: product.left, y: horizontalY }, end: { x: product.right, y: horizontalY } });
        return points;
      }

      const box = analysis.box, product = analysis.product;
      const topology = analysis.transparentTopology;
      if (session.topologyApplied && topology) {
        const heightSide = cartonHeightSide(box, product, topology.sideFace === 'left' ? 'left' : 'right');
        appendManualEdge(points, cartonTopologyHeightEdge(topology, heightSide));
        appendManualEdge(points, topology.frontEdge);
        if (session.showSide && topology.depthEdge) appendManualEdge(points, topology.depthEdge);
        return points;
      }

      const perspective = analysis.perspective;
      if (session.showSide && perspective) {
        const heightSide = cartonHeightSide(box, product, 'left');
        appendManualEdge(points, heightSide === 'right'
          ? { start: perspective.rightTop, end: perspective.rightBottom }
          : { start: perspective.outerTop, end: perspective.outerBottom });
        appendManualEdge(points, { start: perspective.junctionBottom, end: perspective.rightBottom });
        appendManualEdge(points, { start: perspective.outerTop, end: perspective.junctionTop });
        return points;
      }

      if (!box) return points;
      const heightSide = cartonHeightSide(box, product, 'left');
      const heightX = heightSide === 'left' ? box.left : box.right;
      appendManualEdge(points, { start: { x: heightX, y: box.top }, end: { x: heightX, y: box.bottom } });
      appendManualEdge(points, { start: { x: box.left, y: box.bottom }, end: { x: box.right, y: box.bottom } });
      return points;
    }

    function seedManualPointsFromAnalysis(session) {
      if (session.manualAutoInitialized) return false;
      const seeded = { box: autoManualPoints(session, 'box'), product: autoManualPoints(session, 'product') };
      session.manualPoints = seeded;
      session.manualLineTypes = { box: [], product: [] };
      session.manualLineLayouts = { box: [], product: [] };
      session.manualPointHistory = [];
      ['box', 'product'].forEach((target) => {
        seeded[target].forEach(() => session.manualPointHistory.push(target));
      });
      session.manualAutoInitialized = true;
      return Boolean(seeded.box.length || seeded.product.length);
    }

    function manualLineGeometry(session, target, index) {
      const points = session.manualPoints && session.manualPoints[target] || [];
      const start = points[index * 2], end = points[index * 2 + 1];
      if (!start || !end) return null;
      const dx = Math.abs(end.x - start.x), dy = Math.abs(end.y - start.y);
      const length = Math.max(1, Math.hypot(dx, dy));
      return { start, end, length, horizontal: dx / length, vertical: dy / length };
    }

    function manualTypeOrientationScore(session, target, type, geometry) {
      if (type === 'height') return geometry.vertical * 4;
      if (type === 'length') return geometry.horizontal * 4;
      const diagonal = 1 - Math.abs(geometry.horizontal - geometry.vertical);
      return diagonal * 2 + geometry.horizontal * .35;
    }

    function autoAssignedManualTypes(session, target) {
      const lineCount = completedManualLines(session, target);
      const allowed = manualDimensionTypes(target);
      const overrides = session.manualLineTypes && session.manualLineTypes[target] || [];
      const base = new Array(lineCount).fill('');
      const used = new Set();
      for (let index = 0; index < lineCount; index += 1) {
        const type = overrides[index];
        if (allowed.includes(type) && !used.has(type)) { base[index] = type; used.add(type); }
      }
      const freeLines = base.map((type, index) => type ? -1 : index).filter((index) => index >= 0);
      const freeTypes = allowed.filter((type) => !used.has(type));
      let best = base.slice(), bestScore = -Infinity;
      const scoreAssignment = (assignment) => {
        let score = 0;
        const measurements = [];
        for (let index = 0; index < lineCount; index += 1) {
          const geometry = manualLineGeometry(session, target, index);
          if (!geometry || !assignment[index]) continue;
          score += manualTypeOrientationScore(session, target, assignment[index], geometry);
          const value = number(manualDimensionValue(session, target, assignment[index]));
          if (value > 0) measurements.push({ pixels: geometry.length, value });
        }
        if (measurements.length > 1) {
          const scale = measurements.reduce((sum, item) => sum + item.pixels * item.value, 0) /
            Math.max(1, measurements.reduce((sum, item) => sum + item.value * item.value, 0));
          const residual = measurements.reduce((sum, item) => sum + Math.abs(item.pixels - scale * item.value) / Math.max(item.pixels, scale * item.value, 1), 0) / measurements.length;
          score -= residual * 2;
        }
        return score;
      };
      const assign = (depth, candidate, remaining) => {
        if (depth >= freeLines.length) {
          const score = scoreAssignment(candidate);
          if (score > bestScore) { bestScore = score; best = candidate.slice(); }
          return;
        }
        remaining.forEach((type, typeIndex) => {
          candidate[freeLines[depth]] = type;
          assign(depth + 1, candidate, remaining.filter((_, index) => index !== typeIndex));
        });
      };
      assign(0, base.slice(), freeTypes);
      return best;
    }

    function manualOverallProgressText(session) {
      const box = completedManualLines(session, 'box');
      const product = completedManualLines(session, 'product');
      const pending = ['box', 'product'].find((target) => (session.manualPoints[target] || []).length % 2 === 1);
      return '纸盒 ' + box + '/2-3 · 产品 ' + product + '/2' + (pending ? ' · 正在画' + (pending === 'box' ? '纸盒' : '产品') + '终点' : '');
    }

    function manualCalibrationHtml(session, target) {
      const lineCount = completedManualLines(session, target);
      const effective = autoAssignedManualTypes(session, target);
      const overrides = session.manualLineTypes[target] || [];
      if (!lineCount) return '<span style="color:' + getActiveTheme().muted + ';font-size:12px">每条尺寸边分别点击起点和终点，纸盒可标长/宽/高（完成 2 或 3 条），产品标长/高。</span>';
      return Array.from({ length: lineCount }, (_, index) => {
        const override = overrides[index] || '';
        const buttons = ['auto'].concat(manualDimensionTypes(target)).map((type) => {
          const label = type === 'auto' ? '自动' : manualDimensionLabel(type);
          const active = (type === 'auto' ? !override : override === type) ? ' is-active' : '';
          return '<button type="button" class="' + active + '" data-action="parameter-editor-line-type" data-object="' + target + '" data-line-index="' + index + '" data-dimension="' + type + '">' + label + '</button>';
        }).join('');
        return '<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 6px;border:1px solid ' + getActiveTheme().border + ';border-radius:10px;background:' + getActiveTheme().primarySoft + '"><b style="color:' + getActiveTheme().primaryHover + ';font-size:12px">第' + (index + 1) + '条：' + (override ? '已校准 ' : '智能识别 ') + manualDimensionLabel(effective[index]) + '</b>' + buttons + '</span>';
      }).join('');
    }

    function manualAllCalibrationHtml(session) {
      const sections = ['box', 'product'].filter((target) => completedManualLines(session, target)).map((target) =>
        '<span style="display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap"><strong style="color:' + (target === 'box' ? getActiveTheme().primary : getActiveTheme().secondary) + ';font-size:12px">' + (target === 'box' ? '纸盒' : '产品') + '</strong>' + manualCalibrationHtml(session, target) + '</span>'
      );
      return sections.join('') || '<span style="color:' + getActiveTheme().muted + ';font-size:12px">直接在图片上画线：纸盒与产品都只需标注长和高。</span>';
    }

    function editorLog(session, step, detail, level) {
      const payload = detail && typeof detail === 'object' ? detail : (detail == null ? {} : { detail: String(detail) });
      const entry = { time: new Date().toLocaleTimeString(), step: String(step || '状态'), detail: payload };
      if (!Array.isArray(session.editorLogs)) session.editorLogs = [];
      session.editorLogs.push(entry);
      if (session.editorLogs.length > 80) session.editorLogs.splice(0, session.editorLogs.length - 80);
      const method = level === 'error' ? 'error' : (level === 'warn' ? 'warn' : 'log');
      try { console[method](editorLogPrefix + ' ' + entry.step, payload); } catch (_) {}
      refreshEditorDiagnostics(session);
    }

    function editorLogText(session) {
      return (session.editorLogs || []).map((entry) => {
        let detail = '';
        try { detail = Object.keys(entry.detail || {}).length ? ' ' + JSON.stringify(entry.detail) : ''; } catch (_) {}
        return '[' + entry.time + '] ' + entry.step + detail;
      }).join('\n') || '暂无日志';
    }

    function manualEditorHtml(session) {
      const boxCount = completedManualLines(session, 'box');
      const productCount = completedManualLines(session, 'product');
      const statusClass = session.editorLoadError ? ' is-error' : '';
      const targetMode = ['auto', 'box', 'product'].includes(session.manualTargetMode) ? session.manualTargetMode : 'auto';
      const targetButtons = [
        ['auto', '自动判断'],
        ['box', '纸盒'],
        ['product', '产品'],
      ].map(([mode, label]) => '<button type="button" class="pfh-parameter-editor-target-button' + (targetMode === mode ? ' is-active' : '') + '" data-action="parameter-editor-target-mode" data-target-mode="' + mode + '" aria-pressed="' + (targetMode === mode ? 'true' : 'false') + '">' + label + '</button>').join('');
      return '<section class="pfh-parameter-editor">' +
        '<header class="pfh-parameter-editor-head"><h3>手动调整尺寸标注</h3><span>自动尺寸和数值已保留 · 拖动端点调整线，拖动黑色尺寸线/数值调整位置 · Ctrl+Z 撤回端点</span><button type="button" data-action="parameter-editor-close">关闭</button></header>' +
        '<div class="pfh-parameter-editor-tools">' +
          '<span class="pfh-parameter-editor-box-progress" style="padding:7px 10px;border-radius:9px;background:' + getActiveTheme().primarySoft + ';color:' + getActiveTheme().primary + ';font-size:12px">纸盒 ' + boxCount + '/2-3 边</span>' +
          '<span class="pfh-parameter-editor-product-progress" style="padding:7px 10px;border-radius:9px;background:' + getActiveTheme().secondarySoft + ';color:' + getActiveTheme().secondary + ';font-size:12px">产品 ' + productCount + '/2 边</span>' +
          '<span class="pfh-parameter-editor-target-picker" style="display:inline-flex;align-items:center;gap:4px;padding:3px 4px;border:1px solid ' + getActiveTheme().border + ';border-radius:10px"><b style="padding:0 4px;color:' + getActiveTheme().muted + ';font-size:12px">下条线：</b>' + targetButtons + '</span>' +
          '<button type="button" data-action="parameter-editor-undo">撤销一点（Ctrl+Z）</button><button type="button" data-action="parameter-editor-reset">清空线条</button>' +
          '<button type="button" data-action="parameter-editor-retry">重新载入底图</button>' +
          '<button type="button" class="pfh-parameter-editor-apply" data-action="parameter-editor-apply">应用并生成</button>' +
          '<div class="pfh-parameter-editor-calibration" style="display:flex;flex:1 0 100%;align-items:center;gap:12px;flex-wrap:wrap">' + manualAllCalibrationHtml(session) + '</div>' +
        '</div>' +
        '<div class="pfh-parameter-editor-stage' + (!session.editorImage && !session.editorLoadError ? ' is-loading' : '') + '"><canvas class="pfh-parameter-editor-canvas"></canvas></div>' +
        '<footer class="pfh-parameter-editor-foot"><span>自动标注可直接微调；清空线条后再点击图片重新画线</span><span class="pfh-parameter-editor-status' + statusClass + '">' + context.escapeHtml(session.editorStatus || '等待载入底图') + '</span><span class="pfh-parameter-editor-progress">' + manualOverallProgressText(session) + '</span></footer>' +
        '<details class="pfh-parameter-editor-diagnostics"><summary>诊断日志（测试异常时请展开并复制）</summary><pre>' + context.escapeHtml(editorLogText(session)) + '</pre></details>' +
      '</section>';
    }

    function editorScale(image) {
      return Math.max(1, Math.max(image.naturalWidth, image.naturalHeight) / 1200);
    }

    function editorCanvasPadding(image) {
      return Math.round(112 * editorScale(image));
    }

    function fitEditorCanvas(canvas) {
      const stage = canvas && canvas.parentElement;
      if (!canvas || !stage || !canvas.width || !canvas.height) return { scale: 0, width: 0, height: 0 };
      const availableWidth = Math.max(1, stage.clientWidth - 32);
      const availableHeight = Math.max(1, stage.clientHeight - 32);
      const scale = Math.min(availableWidth / canvas.width, availableHeight / canvas.height, 1);
      const width = Math.max(1, Math.floor(canvas.width * scale));
      const height = Math.max(1, Math.floor(canvas.height * scale));
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      return { scale, width, height, stageWidth: stage.clientWidth, stageHeight: stage.clientHeight };
    }

    function editorDimensionScale(image) {
      const width = Number(image && (image.naturalWidth || image.width) || 0);
      const height = Number(image && (image.naturalHeight || image.height) || 0);
      const maxSide = Math.max(width, height);
      return maxSide ? Math.max(.65, Math.min(2, maxSide / 1600)) : 1;
    }

    function manualLineLayout(session, target, index) {
      const stored = session.manualLineLayouts && session.manualLineLayouts[target] && session.manualLineLayouts[target][index];
      const offsetValue = Number(stored && stored.offset);
      const offset = Number.isFinite(offsetValue) ? Math.max(8, offsetValue) : 36;
      const labelOffsetValue = Number(stored && stored.labelOffset);
      const labelOffset = Number.isFinite(labelOffsetValue) ? Math.max(8, labelOffsetValue) : offset;
      const tangentValue = Number(stored && stored.tangentShift);
      const tangentShift = Number.isFinite(tangentValue) ? tangentValue : 0;
      return { offset, labelOffset, tangentShift };
    }

    function manualDimensionOptions(session, target, index, options, sourceScale) {
      const stored = session.manualLineLayouts && session.manualLineLayouts[target] && session.manualLineLayouts[target][index];
      if (!stored) return options;
      const layout = manualLineLayout(session, target, index);
      const scale = Number(sourceScale) || 1;
      return { ...(options || {}), offset: layout.offset * scale, labelOffset: layout.labelOffset * scale, tangentShift: layout.tangentShift * scale, manualPlacement: true };
    }

    function editorDimensionGeometry(ctx, start, end, value, normalSign, layout, fontScale) {
      if (!number(value)) return null;
      const dx = end.x - start.x, dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (length < 8) return null;
      const safeScale = Math.max(.65, Number(fontScale) || 1);
      const nx = (-dy / length) * normalSign, ny = (dx / length) * normalSign;
      const tx = dx / length, ty = dy / length;
      const label = dimensionLabel(value);
      let labelWidth = label.length * 23 * safeScale;
      if (ctx) {
        ctx.save(); ctx.font = '42px Arial';
        labelWidth = ctx.measureText(label).width * safeScale;
        ctx.restore();
      }
      const textGap = 46 * safeScale;
      const lineOffset = Number(layout && layout.offset) || 36;
      const labelOffset = Number(layout && layout.labelOffset) || lineOffset;
      const tangentShift = Number(layout && layout.tangentShift) || 0;
      const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      const lineStart = { x: start.x + nx * lineOffset, y: start.y + ny * lineOffset };
      const lineEnd = { x: end.x + nx * lineOffset, y: end.y + ny * lineOffset };
      const labelCenter = {
        x: middle.x + nx * (labelOffset + textGap) + tx * tangentShift,
        y: middle.y + ny * (labelOffset + textGap) + ty * tangentShift,
      };
      let angle = Math.atan2(dy, dx);
      if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;
      if (Math.abs(dy) > Math.abs(dx) * 3 && nx < 0) angle = -Math.PI / 2;
      if (Math.abs(dx) > length * .12 && Math.abs(dy) > length * .12) angle = 0;
      return { label, fontScale: safeScale, lineStart, lineEnd, labelCenter, labelWidth, angle, normal: { x: nx, y: ny }, tangent: { x: tx, y: ty } };
    }

    function drawEditorDimension(ctx, geometry) {
      if (!geometry) return;
      const scale = geometry.fontScale;
      const tick = 16 * scale;
      ctx.save();
      ctx.strokeStyle = '#111'; ctx.fillStyle = '#111'; ctx.lineWidth = 3.5 * scale;
      ctx.setLineDash([]);
      line(ctx, geometry.lineStart.x, geometry.lineStart.y, geometry.lineEnd.x, geometry.lineEnd.y);
      line(ctx, geometry.lineStart.x - geometry.normal.x * tick, geometry.lineStart.y - geometry.normal.y * tick, geometry.lineStart.x + geometry.normal.x * tick, geometry.lineStart.y + geometry.normal.y * tick);
      line(ctx, geometry.lineEnd.x - geometry.normal.x * tick, geometry.lineEnd.y - geometry.normal.y * tick, geometry.lineEnd.x + geometry.normal.x * tick, geometry.lineEnd.y + geometry.normal.y * tick);
      ctx.translate(geometry.labelCenter.x, geometry.labelCenter.y);
      ctx.rotate(geometry.angle);
      ctx.font = Math.round(42 * scale) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(geometry.label, 0, 0);
      ctx.restore();
    }

    function drawEditorLines(ctx, session, target, color, active, scale, offsetX, offsetY) {
      const points = session.manualPoints[target] || [];
      if (!points.length) return;
      const displayPoints = points.map((point) => ({ x: point.x + (offsetX || 0), y: point.y + (offsetY || 0) }));
      const center = manualPathCenter(displayPoints);
      const effective = autoAssignedManualTypes(session, target);
      const overrides = session.manualLineTypes[target] || [];
      const dimensionScale = editorDimensionScale({ naturalWidth: ctx.canvas.width, naturalHeight: ctx.canvas.height });
      ctx.save();
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = (active ? 5 : 3) * scale;
      ctx.setLineDash(active ? [] : [10 * scale, 7 * scale]);
      for (let index = 0; index < displayPoints.length; index += 2) {
        const start = displayPoints[index], end = displayPoints[index + 1];
        if (!start || !end) continue;
        const lineIndex = index / 2;
        const value = manualDimensionValue(session, target, effective[lineIndex]);
        const dimension = editorDimensionGeometry(ctx, start, end, value, outwardNormalSign(start, end, center), manualLineLayout(session, target, lineIndex), dimensionScale);
        drawEditorDimension(ctx, dimension);
        ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y); ctx.stroke();
        const middleX = (start.x + end.x) / 2, middleY = (start.y + end.y) / 2;
        ctx.fillStyle = color; ctx.font = '700 ' + Math.round(18 * scale) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText('第' + (lineIndex + 1) + '条 · ' + manualDimensionLabel(effective[lineIndex]) + (overrides[lineIndex] ? '（已校准）' : '（智能）'), middleX, middleY - 15 * scale);
      }
      ctx.setLineDash([]);
      displayPoints.forEach((point, index) => {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(point.x, point.y, 12 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.round(10 * scale) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(index % 2 ? '终' : '起', point.x, point.y);
        if (index === displayPoints.length - 1 && displayPoints.length % 2 === 1) {
          ctx.fillStyle = color; ctx.font = '700 ' + Math.round(18 * scale) + 'px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('第' + (Math.floor(index / 2) + 1) + '条起点', point.x + 16 * scale, point.y - 10 * scale);
        }
      });
      ctx.restore();
    }

    function distanceToSegment(point, start, end) {
      const dx = end.x - start.x, dy = end.y - start.y;
      const lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) return Math.hypot(point.x - start.x, point.y - start.y);
      const ratio = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
      return Math.hypot(point.x - (start.x + dx * ratio), point.y - (start.y + dy * ratio));
    }

    function findManualAnnotationHit(session, displayPoint, image, offsetX, offsetY) {
      let best = null;
      const scale = editorDimensionScale(image);
      ['box', 'product'].forEach((target) => {
        const points = session.manualPoints[target] || [];
        const displayPoints = points.map((point) => ({ x: point.x + (offsetX || 0), y: point.y + (offsetY || 0) }));
        const center = manualPathCenter(displayPoints);
        const effective = autoAssignedManualTypes(session, target);
        for (let index = 0; index < displayPoints.length; index += 2) {
          const start = displayPoints[index], end = displayPoints[index + 1];
          if (!start || !end) continue;
          const lineIndex = index / 2;
          const value = manualDimensionValue(session, target, effective[lineIndex]);
          const geometry = editorDimensionGeometry(null, start, end, value, outwardNormalSign(start, end, center), manualLineLayout(session, target, lineIndex), scale);
          if (!geometry) continue;
          const lineDistance = distanceToSegment(displayPoint, geometry.lineStart, geometry.lineEnd);
          const labelDistance = Math.hypot(displayPoint.x - geometry.labelCenter.x, displayPoint.y - geometry.labelCenter.y);
          const lineRadius = 16 * scale;
          const labelRadius = Math.max(28 * scale, geometry.labelWidth / 2 + 14 * scale);
          if (lineDistance <= lineRadius && (!best || lineDistance < best.distance)) best = { kind: 'line', target, index: lineIndex, distance: lineDistance, geometry };
          else if (labelDistance <= labelRadius && (!best || labelDistance < best.distance)) best = { kind: 'label', target, index: lineIndex, distance: labelDistance, geometry };
        }
      });
      return best;
    }

    function updateManualLineLayout(session, target, index, patch) {
      const current = manualLineLayout(session, target, index);
      session.manualLineLayouts[target][index] = { ...current, ...(patch || {}) };
      return session.manualLineLayouts[target][index];
    }

    function drawManualEditorCanvas(canvas, image, session) {
      if (!canvas || !image) throw new Error('标注画布或底图不存在。');
      const width = Number(image.naturalWidth || image.width || 0);
      const height = Number(image.naturalHeight || image.height || 0);
      if (!width || !height) throw new Error('底图尺寸为 0，浏览器没有完成解码。');
      const padding = editorCanvasPadding(image);
      const canvasWidth = width + padding * 2;
      const canvasHeight = height + padding * 2;
      if (canvas.width !== canvasWidth) canvas.width = canvasWidth;
      if (canvas.height !== canvasHeight) canvas.height = canvasHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('浏览器无法创建 2D 画布。');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image.source || image, padding, padding, width, height);
      const scale = editorScale(image);
      const theme = getActiveTheme();
      const annotationTheme = theme.id === NIGHT_THEME_ID ? THEME_BY_ID[DEFAULT_THEME_ID] : theme;
      drawEditorLines(ctx, session, 'box', annotationTheme.primary, true, scale, padding, padding);
      drawEditorLines(ctx, session, 'product', annotationTheme.secondary, true, scale, padding, padding);
      const fit = fitEditorCanvas(canvas);
      const drawKey = [width, height, padding, image.sourceKind || 'image'].join('x');
      if (session.editorLastDrawKey !== drawKey) {
        session.editorLastDrawKey = drawKey;
        editorLog(session, '画布绘制成功', {
          imageWidth: width,
          imageHeight: height,
          safePadding: padding,
          sourceKind: image.sourceKind || 'image',
          cssWidth: fit.width,
          cssHeight: fit.height,
          fitScale: Number(fit.scale.toFixed(4)),
          stageWidth: fit.stageWidth,
          stageHeight: fit.stageHeight,
        });
      }
    }

    function canvasDisplayPoint(event, canvas) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * canvas.width / Math.max(1, rect.width),
        y: (event.clientY - rect.top) * canvas.height / Math.max(1, rect.height),
      };
    }

    function canvasPoint(event, canvas, image) {
      const displayPoint = canvasDisplayPoint(event, canvas);
      const padding = editorCanvasPadding(image);
      const width = Number(image.naturalWidth || image.width || 0);
      const height = Number(image.naturalHeight || image.height || 0);
      const rawX = displayPoint.x - padding;
      const rawY = displayPoint.y - padding;
      return {
        x: Math.max(0, Math.min(width, rawX)),
        y: Math.max(0, Math.min(height, rawY)),
      };
    }

    function manualPointRectScore(point, rect) {
      if (!rect) return Infinity;
      const dx = Math.max(rect.left - point.x, 0, point.x - rect.right);
      const dy = Math.max(rect.top - point.y, 0, point.y - rect.bottom);
      const diagonal = Math.max(1, Math.hypot(rect.width, rect.height));
      const centerDistance = Math.hypot(point.x - (rect.left + rect.right) / 2, point.y - (rect.top + rect.bottom) / 2);
      return Math.hypot(dx, dy) / diagonal + centerDistance / diagonal * .04;
    }

    function autoManualTarget(session, point) {
      const pending = ['box', 'product'].find((target) => (session.manualPoints[target] || []).length % 2 === 1);
      if (pending) return pending;
      if (session.singleBottle) return 'product';
      const available = ['box', 'product'].filter((target) => (session.manualPoints[target] || []).length < requiredManualPoints(target));
      if (available.length === 1) return available[0];
      if (!available.length) return '';
      if (session.manualTargetMode && session.manualTargetMode !== 'auto' && available.includes(session.manualTargetMode)) return session.manualTargetMode;
      const analysis = session.analysis || {};
      const boxScore = manualPointRectScore(point, analysis.box);
      const productScore = manualPointRectScore(point, analysis.product);
      if (Number.isFinite(boxScore) || Number.isFinite(productScore)) return boxScore <= productScore ? 'box' : 'product';
      if (number(analysis.splitX)) return point.x < analysis.splitX ? 'box' : 'product';
      const imageWidth = Number(session.editorImage && (session.editorImage.naturalWidth || session.editorImage.width) || 0);
      return !imageWidth || point.x < imageWidth / 2 ? 'box' : 'product';
    }

    function findManualPointHit(session, point, radius) {
      let best = null;
      ['box', 'product'].forEach((target) => {
        (session.manualPoints[target] || []).forEach((existing, index) => {
          const distance = Math.hypot(existing.x - point.x, existing.y - point.y);
          if (distance <= radius && (!best || distance < best.distance)) best = { target, index, distance };
        });
      });
      return best;
    }

    function undoLastManualPoint(session) {
      let target = session.manualPointHistory.pop();
      if (!target || !session.manualPoints[target] || !session.manualPoints[target].length) {
        const pending = ['box', 'product'].find((key) => (session.manualPoints[key] || []).length % 2 === 1);
        target = pending || (session.manualPoints[session.manualTarget] || []).length && session.manualTarget ||
          ['product', 'box'].find((key) => (session.manualPoints[key] || []).length);
      }
      if (!target || !session.manualPoints[target] || !session.manualPoints[target].length) return { target: '', removed: null };
      const removed = session.manualPoints[target].pop();
      session.manualLineTypes[target] = session.manualLineTypes[target].slice(0, Math.ceil(session.manualPoints[target].length / 2));
      session.manualLineLayouts[target] = session.manualLineLayouts[target].slice(0, Math.ceil(session.manualPoints[target].length / 2));
      session.manualTarget = target;
      session.editorStatus = '已撤回最近的' + (target === 'box' ? '纸盒' : '产品') + '端点';
      return { target, removed };
    }

    function constrainEditorPoint(point, points, index, enabled) {
      if (!enabled || !Array.isArray(points) || !points.length) return { point, axis: '' };
      const anchorIndex = index % 2 === 0 ? index + 1 : index - 1;
      const anchor = points[anchorIndex];
      if (!anchor) return { point, axis: '' };
      const dx = point.x - anchor.x;
      const dy = point.y - anchor.y;
      if (Math.abs(dx) >= Math.abs(dy)) return { point: { x: point.x, y: anchor.y }, axis: 'horizontal' };
      return { point: { x: anchor.x, y: point.y }, axis: 'vertical' };
    }

    function refreshEditorProgress(session) {
      const root = document.getElementById(editorOverlayId);
      const progress = root && root.querySelector('.pfh-parameter-editor-progress');
      const calibration = root && root.querySelector('.pfh-parameter-editor-calibration');
      const boxProgress = root && root.querySelector('.pfh-parameter-editor-box-progress');
      const productProgress = root && root.querySelector('.pfh-parameter-editor-product-progress');
      const targetButtons = root && root.querySelectorAll('.pfh-parameter-editor-target-button');
      if (progress) progress.textContent = manualOverallProgressText(session);
      if (calibration) calibration.innerHTML = manualAllCalibrationHtml(session);
      if (boxProgress) boxProgress.textContent = '纸盒 ' + completedManualLines(session, 'box') + '/2-3 边';
      if (productProgress) productProgress.textContent = '产品 ' + completedManualLines(session, 'product') + '/2 边';
      targetButtons && targetButtons.forEach((button) => {
        const active = button.getAttribute('data-target-mode') === session.manualTargetMode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function refreshEditorDiagnostics(session) {
      const root = document.getElementById(editorOverlayId);
      const pre = root && root.querySelector('.pfh-parameter-editor-diagnostics pre');
      const status = root && root.querySelector('.pfh-parameter-editor-status');
      if (pre) pre.textContent = editorLogText(session);
      if (status) {
        status.textContent = session.editorStatus || '等待载入底图';
        status.classList.toggle('is-error', Boolean(session.editorLoadError));
      }
    }

    function readFileDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Unable to read annotation image.'));
        reader.readAsDataURL(file);
      });
    }

    function inspectEditorSnapshot(snapshot) {
      try {
        const sample = document.createElement('canvas');
        const maxSide = 80;
        const scale = Math.min(1, maxSide / Math.max(snapshot.width, snapshot.height));
        sample.width = Math.max(1, Math.round(snapshot.width * scale));
        sample.height = Math.max(1, Math.round(snapshot.height * scale));
        const ctx = sample.getContext('2d', { willReadFrequently: true });
        if (!ctx) return { sampled: false, reason: 'no-2d-context' };
        ctx.drawImage(snapshot, 0, 0, sample.width, sample.height);
        const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
        let visible = 0;
        for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 8) visible += 1;
        return {
          sampled: true,
          sampleWidth: sample.width,
          sampleHeight: sample.height,
          visiblePixels: visible,
          alphaCoveragePercent: Number((visible / Math.max(1, pixels.length / 4) * 100).toFixed(2)),
        };
      } catch (error) {
        return { sampled: false, reason: String(error && error.message || error) };
      }
    }

    function snapshotEditorImage(source, width, height, sourceKind) {
      if (!width || !height) throw new Error(sourceKind + ' 解码后的尺寸为 0。');
      const snapshot = document.createElement('canvas');
      snapshot.width = width;
      snapshot.height = height;
      const ctx = snapshot.getContext('2d');
      if (!ctx) throw new Error('无法创建底图快照画布。');
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(source, 0, 0, width, height);
      return {
        source: snapshot,
        sourceKind,
        naturalWidth: width,
        naturalHeight: height,
        inspection: inspectEditorSnapshot(snapshot),
      };
    }

    async function loadFileImageBitmap(file, sourceUrl, session) {
      editorLog(session, '开始读取底图', {
        fileName: file && file.name || '',
        fileType: file && file.type || '',
        fileSize: file && file.size || 0,
        hasCachedDataUrl: Boolean(sourceUrl),
      });
      let blobUrl = '';
      try {
        blobUrl = URL.createObjectURL(file);
        const image = await loadImage(blobUrl);
        const result = snapshotEditorImage(image, image.naturalWidth, image.naturalHeight, 'blob-url');
        editorLog(session, 'Blob URL 解码成功', { width: result.naturalWidth, height: result.naturalHeight, inspection: result.inspection });
        return result;
      } catch (error) {
        editorLog(session, 'Blob URL 读取失败，准备回退', { message: String(error && error.message || error) }, 'warn');
      } finally {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
      }
      const bitmapFactory = typeof createImageBitmap === 'function'
        ? createImageBitmap
        : (typeof window !== 'undefined' && typeof window.createImageBitmap === 'function' ? window.createImageBitmap.bind(window) : null);
      if (bitmapFactory) {
        let bitmap = null;
        try {
          bitmap = await bitmapFactory(file);
          const result = snapshotEditorImage(bitmap, bitmap.width, bitmap.height, 'image-bitmap');
          editorLog(session, 'ImageBitmap 解码成功', { width: result.naturalWidth, height: result.naturalHeight, inspection: result.inspection });
          return result;
        } catch (error) {
          editorLog(session, 'ImageBitmap 读取失败，准备回退', { message: String(error && error.message || error) }, 'warn');
        } finally {
          try { if (bitmap && bitmap.close) bitmap.close(); } catch (_) {}
        }
      }
      let dataUrl = sourceUrl;
      if (!dataUrl) {
        dataUrl = await readFileDataUrl(file);
        session.editorSourceUrl = dataUrl;
        editorLog(session, 'FileReader 转换成功', { dataUrlLength: dataUrl.length });
      }
      const image = await loadImage(dataUrl);
      const result = snapshotEditorImage(image, image.naturalWidth, image.naturalHeight, 'data-url');
      editorLog(session, 'Data URL 解码成功', { width: result.naturalWidth, height: result.naturalHeight, inspection: result.inspection });
      return result;
    }

    async function mountManualEditor(data, suppliedRoot) {
      const session = ensureSession(data);
      if (!session.editorOpen || !session.file) return;
      const root = suppliedRoot || document.getElementById(editorOverlayId);
      const canvas = root && root.querySelector('.pfh-parameter-editor-canvas');
      if (!canvas) {
        editorLog(session, '挂载失败', { reason: '找不到 canvas 节点' }, 'error');
        return;
      }
      const mountToken = ++session.editorMountToken;
      editorLog(session, '开始挂载工作区', { mountToken, hasCachedImage: Boolean(session.editorImage) });
      try {
        session.editorStatus = session.editorImage ? '正在恢复底图…' : '正在读取底图…';
        refreshEditorDiagnostics(session);
        if (!session.editorImage) session.editorImage = await loadFileImageBitmap(session.file, session.editorSourceUrl, session);
      } catch (error) {
        session.editorLoadError = String(error && error.message || error || '无法读取标注图片。');
        session.editorStatus = '底图读取失败：' + session.editorLoadError;
        editorLog(session, '底图读取最终失败', { mountToken, message: session.editorLoadError }, 'error');
        const failedStage = root.querySelector('.pfh-parameter-editor-stage');
        if (failedStage) failedStage.classList.remove('is-loading');
        refreshEditorDiagnostics(session);
        return;
      }
      const activeRoot = document.getElementById(editorOverlayId);
      // The userscript mounts UI directly under <html>, so document.body.contains(canvas) is always false here.
      if (!session.editorOpen || mountToken !== session.editorMountToken || activeRoot !== root || !root.contains(canvas)) {
        editorLog(session, '放弃过期挂载', { mountToken, currentMountToken: session.editorMountToken }, 'warn');
        return;
      }
      try {
        drawManualEditorCanvas(canvas, session.editorImage, session);
      } catch (error) {
        session.editorLoadError = String(error && error.message || error || '底图绘制失败。');
        session.editorStatus = '底图绘制失败：' + session.editorLoadError;
        editorLog(session, '画布绘制失败', { mountToken, message: session.editorLoadError }, 'error');
        refreshEditorDiagnostics(session);
        return;
      }
      session.editorLoadError = '';
      session.editorStatus = session.manualPoints.box.length || session.manualPoints.product.length
        ? '自动尺寸和数值已显示，可直接调整'
        : '底图已显示，可开始标注';
      const stage = root.querySelector('.pfh-parameter-editor-stage');
      if (stage) stage.classList.remove('is-loading');
      if (session.editorResizeObserver) {
        try { session.editorResizeObserver.disconnect(); } catch (_) {}
        session.editorResizeObserver = null;
      }
      if (stage && typeof ResizeObserver === 'function') {
        session.editorResizeObserver = new ResizeObserver(() => {
          if (root.contains(canvas)) fitEditorCanvas(canvas);
        });
        session.editorResizeObserver.observe(stage);
      }
      refreshEditorDiagnostics(session);
      const redraw = () => { drawManualEditorCanvas(canvas, session.editorImage, session); refreshEditorProgress(session); };
      canvas.onpointerdown = (event) => {
        event.preventDefault();
        const displayPoint = canvasDisplayPoint(event, canvas);
        let point = canvasPoint(event, canvas, session.editorImage);
        const radius = 28 * editorScale(session.editorImage);
        const hit = findManualPointHit(session, point, radius);
        const padding = editorCanvasPadding(session.editorImage);
        const annotationHit = hit ? null : findManualAnnotationHit(session, displayPoint, session.editorImage, padding, padding);
        if (annotationHit) {
          session.manualTarget = annotationHit.target;
          session.editorStatus = annotationHit.kind === 'label'
            ? '正在调整第' + (annotationHit.index + 1) + '条尺寸数据位置'
            : '正在调整第' + (annotationHit.index + 1) + '条尺寸线位置';
          session.editorDragging = {
            kind: 'annotation',
            annotationKind: annotationHit.kind,
            target: annotationHit.target,
            index: annotationHit.index,
            geometry: annotationHit.geometry,
            lastDisplayPoint: displayPoint,
          };
          try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
          redraw();
          return;
        }
        const target = hit ? hit.target : autoManualTarget(session, point);
        if (!target) {
          session.editorStatus = '纸盒和产品尺寸边都已画完，可校准后应用生成';
          refreshEditorDiagnostics(session);
          return;
        }
        session.manualTarget = target;
        const points = session.manualPoints[target];
        let index = hit ? hit.index : -1;
        let snapAxis = '';
        if (index < 0 && points.length < requiredManualPoints(target)) {
          const constrained = constrainEditorPoint(point, points, points.length, event.ctrlKey);
          point = constrained.point;
          snapAxis = constrained.axis;
          points.push(point); index = points.length - 1;
          session.manualPointHistory.push(target);
          editorLog(session, '新增标注点', { target, index: index + 1, x: Math.round(point.x), y: Math.round(point.y), ctrlSnap: snapAxis || 'none' });
          if (points.length % 2 === 0) {
            const lineIndex = points.length / 2 - 1;
            const assigned = autoAssignedManualTypes(session, target);
            const targetLabel = target === 'box' ? '纸盒' : '产品';
            const targetSource = session.manualTargetMode === target ? '已按手动选择归入' : '已自动判断为';
            session.editorStatus = targetLabel + '第' + (lineIndex + 1) + '条边' + targetSource + '“' + targetLabel + '”，尺寸智能识别为“' + manualDimensionLabel(assigned[lineIndex]) + '”，可在上方校准';
            editorLog(session, '智能识别尺寸边', { target, line: lineIndex + 1, dimension: assigned[lineIndex] || '' });
          } else {
            const targetLabel = target === 'box' ? '纸盒' : '产品';
            session.editorStatus = (session.manualTargetMode === target ? '已手动选择' : '已自动判断为') + '“' + targetLabel + '”，请点击这条边的终点';
          }
        }
        if (index < 0) return;
        session.editorDragging = { kind: 'point', target, index, snapAxis };
        try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
        redraw();
      };
      canvas.onpointermove = (event) => {
        const dragging = session.editorDragging;
        if (!dragging) return;
        if (dragging.kind === 'annotation') {
          const displayPoint = canvasDisplayPoint(event, canvas);
          const dx = displayPoint.x - dragging.lastDisplayPoint.x, dy = displayPoint.y - dragging.lastDisplayPoint.y;
          const normalDelta = dx * dragging.geometry.normal.x + dy * dragging.geometry.normal.y;
          const tangentDelta = dx * dragging.geometry.tangent.x + dy * dragging.geometry.tangent.y;
          const layout = manualLineLayout(session, dragging.target, dragging.index);
          if (dragging.annotationKind === 'line') {
            updateManualLineLayout(session, dragging.target, dragging.index, {
              offset: layout.offset + normalDelta,
              labelOffset: layout.labelOffset + normalDelta,
            });
          } else {
            updateManualLineLayout(session, dragging.target, dragging.index, {
              labelOffset: layout.labelOffset + normalDelta,
              tangentShift: layout.tangentShift + tangentDelta,
            });
          }
          dragging.lastDisplayPoint = displayPoint;
          redraw();
          return;
        }
        const rawPoint = canvasPoint(event, canvas, session.editorImage);
        if (!session.manualPoints[dragging.target] || !session.manualPoints[dragging.target][dragging.index]) return;
        const points = session.manualPoints[dragging.target];
        const constrained = constrainEditorPoint(rawPoint, points, dragging.index, event.ctrlKey);
        points[dragging.index] = constrained.point;
        dragging.snapAxis = constrained.axis;
        redraw();
      };
      const release = (event) => {
        const dragging = session.editorDragging;
        if (dragging && dragging.kind === 'annotation') {
          const layout = manualLineLayout(session, dragging.target, dragging.index);
          editorLog(session, '完成尺寸位置调整', {
            target: dragging.target,
            line: dragging.index + 1,
            part: dragging.annotationKind,
            offset: Math.round(layout.offset),
            labelOffset: Math.round(layout.labelOffset),
            tangentShift: Math.round(layout.tangentShift),
          });
        }
        const finalPoint = dragging && session.manualPoints[dragging.target] && session.manualPoints[dragging.target][dragging.index];
        session.editorDragging = null;
        try { canvas.releasePointerCapture(event.pointerId); } catch (_) {}
        if (dragging && dragging.kind !== 'annotation' && finalPoint) editorLog(session, '完成标注点定位', {
          target: dragging.target,
          index: dragging.index + 1,
          x: Math.round(finalPoint.x),
          y: Math.round(finalPoint.y),
          ctrlSnap: dragging.snapAxis || 'none',
        });
      };
      canvas.onpointerup = release; canvas.onpointercancel = release;
    }

    function closeManualEditor(session, reason) {
      session.editorOpen = false;
      session.editorDragging = null;
      session.editorMountToken += 1;
      if (session.editorResizeObserver) {
        try { session.editorResizeObserver.disconnect(); } catch (_) {}
        session.editorResizeObserver = null;
      }
      const overlay = document.getElementById(editorOverlayId);
      if (overlay) overlay.remove();
      document.documentElement.style.overflow = editorPreviousRootOverflow;
      document.documentElement.classList.remove('pfh-parameter-editor-open');
      editorLog(session, '关闭工作区', { reason: reason || 'close' });
    }

    function renderManualEditor(data) {
      const session = ensureSession(data);
      if (!session.editorOpen) {
        closeManualEditor(session, 'render-closed');
        return;
      }
      let overlay = document.getElementById(editorOverlayId);
      document.documentElement.classList.add('pfh-parameter-editor-open');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = editorOverlayId;
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.tabIndex = -1;
        editorPreviousRootOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        document.documentElement.appendChild(overlay);
        if (typeof context.applyTheme === 'function') context.applyTheme();
        overlay.addEventListener('click', (event) => {
          const actionTarget = event.target && event.target.closest && event.target.closest('[data-action]');
          const action = actionTarget && actionTarget.getAttribute('data-action');
          if (action) handleEditorAction(action, actionTarget, data);
        });
        overlay.addEventListener('keydown', (event) => {
          if (event.key === 'Escape') { event.preventDefault(); closeManualEditor(session, 'escape'); }
          else if ((event.ctrlKey || event.metaKey) && !event.shiftKey && String(event.key).toLowerCase() === 'z') {
            event.preventDefault();
            handleEditorAction('parameter-editor-undo', null, data);
          }
        });
      }
      overlay.innerHTML = manualEditorHtml(session);
      overlay.focus({ preventScroll: true });
      mountManualEditor(data, overlay);
    }

    function openManualEditor(data) {
      const session = ensureSession(data);
      if (!session.file) return;
      session.editorOpen = true;
      const seeded = seedManualPointsFromAnalysis(session);
      session.editorLoadError = '';
      session.editorStatus = session.editorImage ? '正在恢复底图…' : '正在读取底图…';
      session.error = '';
      editorLog(session, '打开全屏工作区', {
        sku: data && data.sku || '',
        hasCachedImage: Boolean(session.editorImage),
        retainedAutoAnnotations: seeded,
        boxLines: completedManualLines(session, 'box'),
        productLines: completedManualLines(session, 'product'),
      });
      renderManualEditor(data);
    }

    function viewHtml(data) {
      loadRules().then((changed) => {
        if (!changed) return;
        const session = ensureSession(data);
        if (!session.file && !session.featuresDirty) {
          session.fields.features = matchFeature(data, session.fields.englishName);
          context.render();
        }
      });
      if (!data || !data.sku) return '<div class="pfh-detail-view-frame">' + context.detailViewTabs('parameterImage') + '<div class="pfh-parameter-scroll"><div class="pfh-parameter-status is-error">请先从左侧选择 SKU。</div></div></div>';
      const session = ensureSession(data);
      const uploadHint = (session.fileName ? '已读取：' + session.fileName + '。' : '') + '支持 JPG、PNG、WebP；白底图自动去背景。单张图可同时包含纸盒和产品，尺寸边缘可在手动修改中校准。';
      const effectTitle = session.busy ? '正在生成参数图' : 'SKU 效果图生成参数图';
      const effectIcon = session.busy
        ? '<span class="pfh-parameter-spinner" aria-hidden="true"></span>'
        : iconHtml('wandSparkles');
      const preview = (label, url) => '<div class="pfh-parameter-preview-card"><b>' + label + '</b>' + (url ? '<img src="' + url + '">' : '<span>生成后显示预览</span>') + '</div>';
      const html = '<div class="pfh-detail-view-frame">' + context.detailViewTabs('parameterImage') + '<div class="pfh-parameter-scroll"><section class="pfh-parameter-page">' +
        '<div class="pfh-parameter-workspace"><div class="pfh-parameter-controls">' +
          '<div class="pfh-parameter-upload"><button type="button" class="pfh-parameter-drop' + (session.busy ? ' is-busy' : '') + '" data-action="parameter-image-pick" title="' + context.escapeHtml(uploadHint) + '"' + (session.busy ? ' disabled' : '') + '><span class="pfh-parameter-drop-title">添加产品效果图</span><span>点击选择 · 拖入图片 · 悬浮后 Ctrl+V 粘贴</span><span class="pfh-parameter-drop-meta">JPG / PNG / WebP · 白底图自动去背</span></button><button type="button" class="pfh-parameter-effect-trigger is-primary' + (session.busy ? ' is-busy' : '') + '" data-action="parameter-image-use-effect" aria-label="' + context.escapeHtml(effectTitle) + '" title="' + context.escapeHtml(effectTitle) + '" aria-busy="' + (session.busy ? 'true' : 'false') + '"' + (session.busy ? ' disabled' : '') + '>' + effectIcon + '</button></div>' +
          '<div class="pfh-parameter-fields">' +
            fieldHtml(session, 'englishName', '英文产品名', true) + fieldHtml(session, 'netContent', '净含量') + fieldHtml(session, 'grossWeight', '毛重') + fieldHtml(session, 'shelfLife', '保质期') + fieldHtml(session, 'features', 'FEATURES', true) +
            fieldHtml(session, 'packageLength', '纸盒正面/长') + fieldHtml(session, 'packageWidth', '纸盒侧面/宽') + fieldHtml(session, 'packageHeight', '纸盒高') + fieldHtml(session, 'productLength', '产品长') + fieldHtml(session, 'productHeight', '产品高') +
          '</div>' +
          '<div class="pfh-parameter-options"><label><input type="checkbox" class="pfh-parameter-side"' + (session.showSide ? ' checked' : '') + '>纸盒展示侧面</label><label><input type="radio" name="pfh-parameter-front" value="length"' + (session.frontIsLength ? ' checked' : '') + '>正面为长</label><label><input type="radio" name="pfh-parameter-front" value="width"' + (!session.frontIsLength ? ' checked' : '') + '>正面为宽</label>' +
          featureTutorialLinkHtml('parameter-image', '参数图') + '</div>' +
          '<div class="pfh-parameter-actions"><button type="button" data-action="parameter-editor-open"' + (!session.file || session.busy || session.saving ? ' disabled' : '') + '>手动修改</button><button type="button" class="is-primary" data-action="parameter-image-save"' + (!session.productResult || session.busy || session.saving ? ' disabled' : '') + '>' + (session.saving ? '正在保存…' : '保存图片') + '</button></div>' +
          '<input type="file" class="pfh-parameter-file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" hidden>' +
        '</div><div class="pfh-parameter-previews">' + preview('产品尺寸图', session.productResult) + preview('英文参数图', session.englishResult) + '</div></div>' +
        '</section></div></div>';
      return html;
    }

    function loadImage(url, errorMessage) {
      return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(errorMessage || '无法读取图片，请重新导出 PNG、JPG 或 WebP。'));
        image.src = url;
      });
    }


    function alphaBoundsRegion(pixels, width, height, x0, x1, y0, y1) {
      let left = x1, top = height, right = -1, bottom = -1;
      for (let y = Math.max(0, y0); y < Math.min(height, y1); y += 1) for (let x = Math.max(0, x0); x < Math.min(width, x1); x += 1) {
        if (pixels[(y * width + x) * 4 + 3] <= 12) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
      return right >= left ? { left, top, right: right + 1, bottom: bottom + 1, width: right - left + 1, height: bottom - top + 1 } : null;
    }

    function alphaBounds(pixels, width, height, x0, x1) {
      return alphaBoundsRegion(pixels, width, height, x0, x1, 0, height);
    }

    function median(values) {
      const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
      return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    }

    function alphaColumnRange(pixels, width, height, centerX, top, bottom, spread) {
      const tops = [], bottoms = [];
      for (let x = Math.max(0, Math.round(centerX) - spread); x <= Math.min(width - 1, Math.round(centerX) + spread); x += 1) {
        let first = -1, last = -1;
        for (let y = Math.max(0, top); y < Math.min(height, bottom); y += 1) {
          if (pixels[(y * width + x) * 4 + 3] <= 12) continue;
          if (first < 0) first = y;
          last = y;
        }
        if (first >= 0) { tops.push(first); bottoms.push(last); }
      }
      return tops.length ? { top: median(tops), bottom: median(bottoms) + 1 } : null;
    }

    function detectPerspectiveGeometry(pixels, width, height, box, frontPhysical, packageHeight) {
      const expectedFront = frontPhysical && packageHeight ? box.height * frontPhysical / packageHeight : box.width * .68;
      const expectedJunction = box.right - expectedFront;
      const searchStart = Math.max(box.left + box.width * .12, expectedJunction - box.width * .15);
      const searchEnd = Math.min(box.left + box.width * .58, expectedJunction + box.width * .15);
      const columns = [];
      for (let x = Math.round(searchStart); x <= Math.round(searchEnd); x += 1) {
        const range = alphaColumnRange(pixels, width, height, x, box.top, box.bottom, 0);
        if (range) columns.push({ x, ...range });
      }
      if (!columns.length) return null;
      const minimumTop = Math.min(...columns.map((column) => column.top));
      const junctionX = median(columns.filter((column) => column.top <= minimumTop + 2).map((column) => column.x));
      const outer = alphaColumnRange(pixels, width, height, box.left + 1, box.top, box.bottom, 2);
      const junction = alphaColumnRange(pixels, width, height, junctionX, box.top, box.bottom, 2);
      const right = alphaColumnRange(pixels, width, height, box.right - 2, box.top, box.bottom, 2);
      if (!outer || !junction || !right) return null;
      return {
        outerTop: { x: box.left, y: outer.top }, outerBottom: { x: box.left, y: outer.bottom },
        junctionTop: { x: junctionX, y: junction.top }, junctionBottom: { x: junctionX, y: junction.bottom },
        rightTop: { x: box.right, y: right.top }, rightBottom: { x: box.right, y: right.bottom },
      };
    }

    // The workbench rule describes *which* edges to annotate, not a fixed pixel
    // position.  Rebuild the same lightweight geometry from the current PNG so
    // a box can move to either side and its visible side can face either way.
    function transparentObjectComponents(pixels, width, height) {
      const total = width * height;
      const opaque = new Uint8Array(total);
      for (let index = 0; index < total; index += 1) opaque[index] = pixels[index * 4 + 3] > 12 ? 1 : 0;
      const visited = new Uint8Array(total);
      const components = [];
      const stack = [];
      for (let start = 0; start < total; start += 1) {
        if (!opaque[start] || visited[start]) continue;
        visited[start] = 1; stack.push(start);
        let count = 0, left = width, top = height, right = 0, bottom = 0;
        while (stack.length) {
          const index = stack.pop();
          const x = index % width, y = Math.floor(index / width);
          count += 1; left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
          for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny += 1) {
            for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx += 1) {
              const neighbor = ny * width + nx;
              if (opaque[neighbor] && !visited[neighbor]) { visited[neighbor] = 1; stack.push(neighbor); }
            }
          }
        }
        const componentWidth = right - left + 1, componentHeight = bottom - top + 1;
        if (count < total / 400 || componentWidth < width / 30 || componentHeight < height / 30) continue;
        components.push({ left, top, right: right + 1, bottom: bottom + 1, width: componentWidth, height: componentHeight, pixelCount: count, fillRatio: count / Math.max(1, componentWidth * componentHeight) });
      }
      return components.sort((a, b) => a.left - b.left);
    }

    function transparentComponentUnion(components) {
      if (!components.length) return null;
      const left = Math.min(...components.map((component) => component.left));
      const top = Math.min(...components.map((component) => component.top));
      const right = Math.max(...components.map((component) => component.right));
      const bottom = Math.max(...components.map((component) => component.bottom));
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }

    function rgbaDistanceAt(pixels, width, leftX, rightX, y) {
      const left = (y * width + leftX) * 4, right = (y * width + rightX) * 4;
      return (Math.abs(pixels[left] - pixels[right]) + Math.abs(pixels[left + 1] - pixels[right + 1]) + Math.abs(pixels[left + 2] - pixels[right + 2])) / 3;
    }

    function percentile(values, ratio) {
      const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
      if (!sorted.length) return 0;
      return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)))];
    }

    function detectTransparentFaceSeam(pixels, width, height, component, preferredSide) {
      const boxWidth = component.width, boxHeight = component.height;
      if (boxWidth < 30 || boxHeight < 40) return null;
      const span = Math.max(1, Math.min(7, Math.floor(boxWidth / 100)));
      const geometrySpread = Math.max(1, Math.min(4, Math.floor(boxWidth / 100)));
      const startX = component.left + Math.floor(boxWidth * .06), endX = component.right - 1 - Math.floor(boxWidth * .06);
      const startY = component.top + Math.floor(boxHeight * .04), endY = component.bottom - 1 - Math.floor(boxHeight * .04);
      const scored = [];
      for (let x = startX; x <= endX; x += 1) {
        const relative = (x - component.left) / Math.max(1, boxWidth);
        const side = relative >= .08 && relative <= .43 ? 'left' : (relative >= .57 && relative <= .92 ? 'right' : '');
        if (!side || (preferredSide && side !== preferredSide)) continue;
        const leftX = Math.max(component.left, x - span), rightX = Math.min(component.right - 1, x + span);
        const differences = [];
        for (let y = startY; y <= endY; y += 2) {
          const leftAlpha = pixels[(y * width + leftX) * 4 + 3], rightAlpha = pixels[(y * width + rightX) * 4 + 3];
          if (leftAlpha <= 12 || rightAlpha <= 12) continue;
          differences.push(rgbaDistanceAt(pixels, width, leftX, rightX, y));
        }
        if (differences.length < Math.max(12, Math.floor(boxHeight / 10))) continue;
        const score = median(differences) * .72 + percentile(differences, .72) * .28;
        // A printed highlight, label, or product artwork can create a strong
        // RGB seam without being a carton side.  A real side face also changes
        // the alpha silhouette at the seam versus the outer edge (perspective
        // top/bottom), so require a small but measurable contour delta.
        const seamRange = alphaColumnRange(pixels, width, height, x, component.top, component.bottom, geometrySpread);
        const outerX = side === 'left' ? component.left : component.right - 1;
        const outerRange = alphaColumnRange(pixels, width, height, outerX, component.top, component.bottom, geometrySpread);
        if (!seamRange || !outerRange) continue;
        const shapeDelta = Math.abs(seamRange.top - outerRange.top) + Math.abs(seamRange.bottom - outerRange.bottom);
        if (shapeDelta < Math.max(3, boxHeight * .005)) continue;
        scored.push({ score, x, side, shapeDelta });
      }
      if (!scored.length) return null;
      scored.sort((a, b) => b.score - a.score);
      const best = scored[0], baseline = median(scored.map((item) => item.score)), separation = best.score - baseline;
      if (best.score < 5 || separation < 1.25) return null;
      return { x: best.x, side: best.side, confidence: Math.max(.54, Math.min(.97, .54 + separation / 26 + (best.score - 5) / 90)) };
    }

    function sourcePoint(point, scale) { return { x: point.x / scale, y: point.y / scale }; }

    function matchTransparentTopologyTemplate(rule, boxPosition, sideFace, hasDepth, allowSideMismatch) {
      const templates = (rule && Array.isArray(rule.profiles) ? rule.profiles : []).flatMap((profile) =>
        profile && profile.edgeTopology && Array.isArray(profile.edgeTopology.templates) ? profile.edgeTopology.templates : []);
      if (!templates.length) return null;
      let best = null;
      templates.forEach((template) => {
        const templateSide = String(template && template.sideFace || 'none');
        const templatePosition = String(template && template.boxPosition || 'single');
        if (!allowSideMismatch && templateSide !== sideFace) return;
        let score = 0;
        if (templateSide === sideFace) score += 5;
        else if (templateSide === 'none' && sideFace === 'none') score += 4;
        if (templatePosition === boxPosition) score += 4;
        else if (templatePosition === 'single' || boxPosition === 'single') score += 1;
        if (Boolean(template && template.depthEdge) === Boolean(hasDepth)) score += 1.5;
        score += Math.min(1, Number(template && template.sampleCount || 0) / 100);
        if (!best || score > best.score) best = { template, score };
      });
      return best && best.score >= 4 ? best.template : null;
    }

    function axisValue(session, axis, fallback) {
      if (axis === 'boxLength') return session.fields.packageLength;
      if (axis === 'boxDepth') return session.fields.packageWidth;
      if (axis === 'boxHeight') return session.fields.packageHeight;
      return fallback;
    }

    function analyzeTransparentTopology(pixels, width, height, session, rule, scale) {
      if (!rule || !Array.isArray(rule.profiles) || !rule.profiles.some((profile) => profile && profile.edgeTopology && Array.isArray(profile.edgeTopology.templates))) return null;
      const components = transparentObjectComponents(pixels, width, height);
      if (components.length < 2) return null;
      const boxComponent = components.slice().sort((a, b) => (b.fillRatio - a.fillRatio) || (b.pixelCount - a.pixelCount))[0];
      const boxIndex = components.indexOf(boxComponent);
      const productComponents = components.filter((component) => component !== boxComponent);
      const productComponent = transparentComponentUnion(productComponents);
      if (!productComponent) return null;
      const boxPosition = components.length <= 1 ? 'single' : (boxIndex === 0 ? 'left' : (boxIndex === components.length - 1 ? 'right' : 'middle'));
      let seam = detectTransparentFaceSeam(pixels, width, height, boxComponent, '');
      let template = matchTransparentTopologyTemplate(rule, boxPosition, seam ? seam.side : 'none', Boolean(seam), true);
      if (template && template.sideFace && template.sideFace !== 'none' && (!seam || seam.side !== template.sideFace)) {
        const hinted = detectTransparentFaceSeam(pixels, width, height, boxComponent, template.sideFace);
        if (hinted && (!seam || hinted.confidence >= seam.confidence * .82)) seam = hinted;
      }
      const sideFace = seam ? seam.side : 'none';
      template = matchTransparentTopologyTemplate(rule, boxPosition, sideFace, Boolean(seam), false) || null;
      const inset = Math.max(1, Math.min(5, Math.floor(boxComponent.width / 120)));
      const leftOuter = boxComponent.left + inset, rightOuter = boxComponent.right - 1 - inset;
      const frontLeftX = sideFace === 'left' ? seam.x : leftOuter;
      const frontRightX = sideFace === 'right' ? seam.x : rightOuter;
      const spread = Math.max(1, Math.min(4, Math.floor(boxComponent.width / 100)));
      const leftRange = alphaColumnRange(pixels, width, height, frontLeftX, boxComponent.top, boxComponent.bottom, spread);
      const rightRange = alphaColumnRange(pixels, width, height, frontRightX, boxComponent.top, boxComponent.bottom, spread);
      if (!leftRange || !rightRange) return null;
      const toSource = (point) => sourcePoint(point, scale);
      const frontTopLeft = toSource({ x: frontLeftX, y: leftRange.top });
      const frontTopRight = toSource({ x: frontRightX, y: rightRange.top });
      const frontBottomRight = toSource({ x: frontRightX, y: rightRange.bottom });
      const frontBottomLeft = toSource({ x: frontLeftX, y: leftRange.bottom });
      const frontCorners = [frontTopLeft, frontTopRight, frontBottomRight, frontBottomLeft];
      const heightEdge = sideFace === 'left' ? { start: frontTopRight, end: frontBottomRight } : { start: frontTopLeft, end: frontBottomLeft };
      const frontEdge = { start: frontBottomLeft, end: frontBottomRight };
      let sideCorners = [], depthEdge = null;
      if (seam) {
        const outerX = sideFace === 'left' ? leftOuter : rightOuter;
        const outerRange = alphaColumnRange(pixels, width, height, outerX, boxComponent.top, boxComponent.bottom, spread);
        if (outerRange) {
          const outerTop = toSource({ x: outerX, y: outerRange.top });
          const outerBottom = toSource({ x: outerX, y: outerRange.bottom });
          const seamTop = sideFace === 'left' ? frontTopLeft : frontTopRight;
          const seamBottom = sideFace === 'left' ? frontBottomLeft : frontBottomRight;
          sideCorners = [seamTop, outerTop, outerBottom, seamBottom];
          depthEdge = { start: seamTop, end: outerTop };
        }
      }
      const box = { left: boxComponent.left / scale, top: boxComponent.top / scale, right: boxComponent.right / scale, bottom: boxComponent.bottom / scale, width: boxComponent.width / scale, height: boxComponent.height / scale };
      const product = { left: productComponent.left / scale, top: productComponent.top / scale, right: productComponent.right / scale, bottom: productComponent.bottom / scale, width: productComponent.width / scale, height: productComponent.height / scale };
      const shapeConfidence = Math.max(.58, Math.min(.90, .58 + boxComponent.fillRatio * .32));
      const confidence = seam ? Math.max(0, Math.min(.98, shapeConfidence * .45 + seam.confidence * .55)) : shapeConfidence;
      const topology = {
        boxPosition,
        sideFace,
        confidence,
        frontCorners,
        sideCorners,
        heightEdge,
        frontEdge,
        depthEdge,
        frontAxis: String(template && template.frontAxis || ''),
        depthAxis: String(template && template.depthAxis || ''),
        verticalAxis: String(template && template.verticalAxis || ''),
        axisMappingVerified: Boolean(template && template.axisMappingVerified),
        templateId: String(template && template.id || ''),
      };
      session.topologyApplied = Boolean(template && confidence >= .64);
      if (!session.frontAxisOverride && topology.axisMappingVerified) {
        if (topology.frontAxis === 'boxLength') session.frontIsLength = true;
        else if (topology.frontAxis === 'boxDepth') session.frontIsLength = false;
      }
      if (!session.showSideOverride && session.topologyApplied) session.showSide = sideFace !== 'none';
      session.topologyRuleVersion = String(rule.ruleVersion || (rule.manifest && rule.manifest.ruleVersion) || '');
      session.topologyMessage = session.topologyApplied ? '已按云端边拓扑规则标注' : '边拓扑置信度不足，使用基础识别';
      return {
        box,
        product,
        splitX: (box.right + product.left) / 2,
        sidePixels: seam ? Math.abs((seam.x - (sideFace === 'left' ? boxComponent.left : boxComponent.right)) / scale) : 0,
        detectedSide: sideFace !== 'none',
        perspective: null,
        transparentTopology: topology,
        topologyRuleVersion: session.topologyRuleVersion,
        productHeightSide: product.right <= box.left ? 'left' : 'right',
        sourceWidth: width / scale,
        sourceHeight: height / scale,
      };
    }

    function analyzeImage(image, session, rule, pixelPayload) {
      const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      let pixels = pixelPayload && pixelPayload.pixels;
      if (!pixels) {
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(image, 0, 0, width, height);
        pixels = ctx.getImageData(0, 0, width, height).data;
      }
      if (session.singleBottle) {
        const upperBody = alphaBoundsRegion(pixels, width, height, 0, width, 0, Math.round(height * .74));
        const bottle = upperBody && alphaBoundsRegion(pixels, width, height, upperBody.left, upperBody.right, 0, height);
        if (!bottle) throw new Error('没有可靠识别出单瓶产品轮廓，请重新导出透明 PNG。');
        const f = 1 / scale;
        const convert = (rect) => ({ left: rect.left * f, top: rect.top * f, right: rect.right * f, bottom: rect.bottom * f, width: rect.width * f, height: rect.height * f });
        return { box: null, product: convert(bottle), splitX: 0, sidePixels: 0, detectedSide: false, perspective: null, sourceWidth: image.naturalWidth, sourceHeight: image.naturalHeight };
      }
      session.topologyApplied = false;
      session.topologyMessage = (session.topologyRuleStatus || topologyRuleStatus) === 'ready' ? '未匹配到边拓扑模板，使用基础识别' : '云端边拓扑规则未加载，使用基础识别';
      const topologyAnalysis = analyzeTransparentTopology(pixels, width, height, session, rule, scale);
      if (topologyAnalysis && session.topologyApplied) return topologyAnalysis;
      const occupancy = [];
      for (let x = 0; x < width; x += 1) {
        let count = 0;
        for (let y = 0; y < height; y += 2) if (pixels[(y * width + x) * 4 + 3] > 12) count += 1;
        occupancy.push(count);
      }
      const start = Math.round(width * .32), end = Math.round(width * .72);
      let split = Math.round(width * .52), best = Infinity;
      for (let x = start; x < end; x += 1) if (occupancy[x] < best) { best = occupancy[x]; split = x; }
      const box = alphaBounds(pixels, width, height, 0, split);
      const product = alphaBounds(pixels, width, height, split, width);
      if (!box || !product) throw new Error('没有可靠识别出纸盒和产品，请使用同时包含两者的透明 PNG。');
      const f = 1 / scale;
      const convert = (rect) => ({ left: rect.left * f, top: rect.top * f, right: rect.right * f, bottom: rect.bottom * f, width: rect.width * f, height: rect.height * f });
      const originalBox = convert(box), originalProduct = convert(product);
      const frontPhysical = session.frontIsLength ? number(session.fields.packageLength) : number(session.fields.packageWidth);
      const packageHeight = number(session.fields.packageHeight);
      const perspectiveScaled = detectPerspectiveGeometry(pixels, width, height, box, frontPhysical, packageHeight);
      const convertPoint = (point) => ({ x: point.x * f, y: point.y * f });
      const perspective = perspectiveScaled ? Object.fromEntries(Object.entries(perspectiveScaled).map(([key, point]) => [key, convertPoint(point)])) : null;
      const expectedFrontPixels = packageHeight && frontPhysical ? originalBox.height * frontPhysical / packageHeight : originalBox.width;
      const sidePixels = Math.max(0, originalBox.width - expectedFrontPixels);
      // Front-only carton renders often include a small shadow/edge. Treat it as a
      // visible side only when the excess is substantial; users can still override.
      const detectedSide = sidePixels > originalBox.width * .18;
      if (session.showSide === null && !session.showSideOverride) session.showSide = detectedSide;
      session.productHeightSide = originalProduct.right <= originalBox.left ? 'left' : session.productHeightSide;
      return { box: originalBox, product: originalProduct, splitX: split * f, sidePixels, detectedSide, perspective, productHeightSide: originalProduct.right <= originalBox.left ? 'left' : 'right', sourceWidth: image.naturalWidth, sourceHeight: image.naturalHeight };
    }

    let parameterAnalysisWorkerSource = '';

    function getParameterAnalysisWorkerSource() {
      if (parameterAnalysisWorkerSource) return parameterAnalysisWorkerSource;
      const functions = [
        'const number = ' + number.toString() + ';',
        alphaBoundsRegion,
        alphaBounds,
        median,
        alphaColumnRange,
        detectPerspectiveGeometry,
        transparentObjectComponents,
        transparentComponentUnion,
        rgbaDistanceAt,
        percentile,
        detectTransparentFaceSeam,
        sourcePoint,
        matchTransparentTopologyTemplate,
        analyzeTransparentTopology,
        analyzeImage,
      ].map((item) => typeof item === 'string' ? item : item.toString()).join('\n');
      parameterAnalysisWorkerSource = `'use strict';\n${functions}\nself.onmessage = function(event) {
  const payload = event.data || {};
  try {
    const pixels = new Uint8ClampedArray(payload.pixelBuffer);
    const session = payload.session || {};
    const image = { naturalWidth: Number(payload.sourceWidth) || 1, naturalHeight: Number(payload.sourceHeight) || 1 };
    const analysis = analyzeImage(image, session, payload.rule || null, { pixels, width: Number(payload.width) || 1, height: Number(payload.height) || 1 });
    self.postMessage({ ok: true, analysis, sessionPatch: { topologyApplied: Boolean(session.topologyApplied), topologyRuleVersion: String(session.topologyRuleVersion || ''), topologyMessage: String(session.topologyMessage || ''), frontIsLength: Boolean(session.frontIsLength), showSide: session.showSide, productHeightSide: String(session.productHeightSide || '') } });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error && error.message || error || '参数图分析失败') });
  }
};`;
      return parameterAnalysisWorkerSource;
    }

    function getParameterAnalysisPixels(image) {
      const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, width, height);
      return { width, height, pixels: ctx.getImageData(0, 0, width, height).data };
    }

    async function runParameterImageAnalysis(image, session, rule) {
      const dimensionOutput = dimensionOutputConfig(rule);
      const canUseWorker = typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
      if (!canUseWorker) return { analysis: analyzeImage(image, session, rule), dimensionOutput, worker: false };
      let pixelPayload;
      try {
        pixelPayload = getParameterAnalysisPixels(image);
        const sourceUrl = URL.createObjectURL(new Blob([getParameterAnalysisWorkerSource()], { type: 'application/javascript' }));
        const worker = new Worker(sourceUrl);
        const result = await new Promise((resolve, reject) => {
          let settled = false;
          const finish = (callback, value) => {
            if (settled) return;
            settled = true;
            worker.terminate();
            URL.revokeObjectURL(sourceUrl);
            callback(value);
          };
          worker.onmessage = (event) => {
            const payload = event && event.data || {};
            if (!payload.ok) finish(reject, new Error(payload.error || '参数图分析失败'));
            else finish(resolve, payload);
          };
          worker.onerror = (event) => finish(reject, new Error(event && event.message || '参数图 Worker 启动失败'));
          try {
            worker.postMessage({
              pixelBuffer: pixelPayload.pixels.buffer,
              width: pixelPayload.width,
              height: pixelPayload.height,
              sourceWidth: image.naturalWidth,
              sourceHeight: image.naturalHeight,
              rule,
              session: {
                singleBottle: Boolean(session.singleBottle),
                frontIsLength: Boolean(session.frontIsLength),
                showSide: session.showSide,
                showSideOverride: Boolean(session.showSideOverride),
                frontAxisOverride: Boolean(session.frontAxisOverride),
                topologyRuleStatus,
                productHeightSide: session.productHeightSide || '',
                fields: {
                  packageLength: session.fields && session.fields.packageLength || '',
                  packageWidth: session.fields && session.fields.packageWidth || '',
                  packageHeight: session.fields && session.fields.packageHeight || '',
                },
              },
            }, [pixelPayload.pixels.buffer]);
          } catch (error) {
            finish(reject, error);
          }
        });
        return { analysis: result.analysis, sessionPatch: result.sessionPatch || {}, dimensionOutput, worker: true };
      } catch (error) {
        // CSP or older userscript sandboxes may reject blob Workers. Preserve the
        // existing behavior as a safe fallback instead of breaking generation.
        return { analysis: analyzeImage(image, session, rule), dimensionOutput, worker: false, fallback: true };
      }
    }

    function fitSource(image, analysis, area) {
      const objects = [analysis.box, analysis.product].filter(Boolean);
      const left = objects.length ? Math.min(...objects.map((rect) => rect.left)) : 0;
      const top = objects.length ? Math.min(...objects.map((rect) => rect.top)) : 0;
      const width = objects.length ? Math.max(...objects.map((rect) => rect.right)) - left : analysis.sourceWidth;
      const height = objects.length ? Math.max(...objects.map((rect) => rect.bottom)) - top : analysis.sourceHeight;
      const scale = Math.min(area.width / Math.max(1, width), area.height / Math.max(1, height));
      return { scale, x: area.x + (area.width - width * scale) / 2 - left * scale, y: area.y + (area.height - height * scale) / 2 - top * scale };
    }

    function mapRect(rect, fit) {
      return { left: fit.x + rect.left * fit.scale, top: fit.y + rect.top * fit.scale, right: fit.x + rect.right * fit.scale, bottom: fit.y + rect.bottom * fit.scale, width: rect.width * fit.scale, height: rect.height * fit.scale };
    }

    function mapPoint(point, fit) {
      return { x: fit.x + point.x * fit.scale, y: fit.y + point.y * fit.scale };
    }

    function line(ctx, x1, y1, x2, y2) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    function dimensionLabel(value) {
      return sizeText(value) + 'cm/' + inchText(value) + 'inch';
    }

    function dimensionOutputConfig(rule) {
      const output = rule && rule.dimensionOutput || {};
      const englishDimensionScale = Number(output.englishDimensionScale);
      return {
        pairedWidthPreference: output.pairedWidthPreference === 'product-below-carton-above'
          ? 'product-below-carton-above' : 'carton-below-product-above',
        englishDimensionScale: Number.isFinite(englishDimensionScale) && englishDimensionScale >= .5 && englishDimensionScale <= 1
          ? englishDimensionScale : .72,
      };
    }

    function dimensionLayoutBox(labelWidth, angle, center, lineStart, lineEnd, scale = 1) {
      const textHeight = 52 * scale;
      const textPadding = 10 * scale;
      const strokePadding = 9 * scale;
      const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
      const halfWidth = (labelWidth * cos + textHeight * sin) / 2 + textPadding;
      const halfHeight = (labelWidth * sin + textHeight * cos) / 2 + textPadding;
      const textBox = { left: center.x - halfWidth, top: center.y - halfHeight, right: center.x + halfWidth, bottom: center.y + halfHeight };
      const lineBox = {
        left: Math.min(lineStart.x, lineEnd.x) - strokePadding,
        top: Math.min(lineStart.y, lineEnd.y) - strokePadding,
        right: Math.max(lineStart.x, lineEnd.x) + strokePadding,
        bottom: Math.max(lineStart.y, lineEnd.y) + strokePadding,
        segment: { x1: lineStart.x, y1: lineStart.y, x2: lineEnd.x, y2: lineEnd.y, padding: strokePadding },
      };
      return {
        textBox, lineBox,
        left: Math.min(textBox.left, lineBox.left),
        top: Math.min(textBox.top, lineBox.top),
        right: Math.max(textBox.right, lineBox.right),
        bottom: Math.max(textBox.bottom, lineBox.bottom),
      };
    }

    function dimensionOverlapArea(left, right) {
      const width = Math.max(0, Math.min(left.right, right.right) - Math.max(left.left, right.left));
      const height = Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top));
      if (!width || !height) return 0;
      if (left.segment && right.segment) {
        const a = left.segment, b = right.segment;
        const cross = (x1, y1, x2, y2, x3, y3) => (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1);
        const ab1 = cross(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
        const ab2 = cross(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
        const ba1 = cross(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
        const ba2 = cross(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
        const distance = (x, y, line) => {
          const dx = line.x2 - line.x1, dy = line.y2 - line.y1;
          const t = Math.max(0, Math.min(1, ((x - line.x1) * dx + (y - line.y1) * dy) / (dx * dx + dy * dy || 1)));
          return Math.hypot(x - line.x1 - t * dx, y - line.y1 - t * dy);
        };
        const crosses = ab1 * ab2 <= 0 && ba1 * ba2 <= 0 && (ab1 || ab2 || ba1 || ba2);
        const near = Math.min(distance(a.x1, a.y1, b), distance(a.x2, a.y2, b), distance(b.x1, b.y1, a), distance(b.x2, b.y2, a)) <= a.padding + b.padding;
        return crosses || near ? width * height : 0;
      }
      // A diagonal line occupies a narrow stroke, not its entire bounding box.
      // Clip the actual segment against the other rectangle to avoid false hits.
      if (left.segment || right.segment) {
        const segment = (left.segment || right.segment);
        const rect = left.segment ? right : left;
        const dx = segment.x2 - segment.x1, dy = segment.y2 - segment.y1;
        let lo = 0, hi = 1;
        const edge = (p, q) => {
          if (!p) return q >= 0;
          const t = q / p;
          if (p < 0) lo = Math.max(lo, t);
          else hi = Math.min(hi, t);
          return lo <= hi;
        };
        const padding = rect.strokePadding == null ? segment.padding : rect.strokePadding;
        if (!edge(-dx, segment.x1 - (rect.left - padding)) || !edge(dx, rect.right + padding - segment.x1)
          || !edge(-dy, segment.y1 - (rect.top - padding)) || !edge(dy, rect.bottom + padding - segment.y1)) return 0;
        return width * height;
      }
      return width * height;
    }

    function chooseDimensionPlacement(ctx, start, end, value, normalSign, options) {
      const dx = end.x - start.x, dy = end.y - start.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      const tx = dx / length, ty = dy / length;
      const nx = (-dy / length) * normalSign, ny = (dx / length) * normalSign;
      const label = dimensionLabel(value);
      const scale = options?.dimensionScale || 1;
      const font = Math.round(42 * scale) + 'px Arial';
      const baseOffset = Number(options?.offset) || 36 * scale;
      const textGap = 46 * scale;
      ctx.save(); ctx.font = font;
      const labelWidth = ctx.measureText(label).width;
      ctx.restore();
      if (options && options.manualPlacement) {
        const labelOffset = Number(options.labelOffset);
        const tangentShift = Number(options.tangentShift);
        return {
          lineOffset: baseOffset,
          labelOffset: Number.isFinite(labelOffset) ? Math.max(8, labelOffset) : baseOffset,
          textGap, font, scale,
          tangentShift: Number.isFinite(tangentShift) ? tangentShift : 0,
          textAngle: Math.abs(dx) > length * .12 && Math.abs(dy) > length * .12 ? 0 : undefined,
        };
      }
      if (!options || !Array.isArray(options.avoidBoxes)) {
        return { lineOffset: baseOffset, labelOffset: baseOffset, textGap, font, scale, tangentShift: 0 };
      }
      const normalOffsets = [0, 44, 88, 132, 220, 320, 440].map((extra) => baseOffset + extra * scale);
      const tangentShifts = [0, 60, -60, 120, -120, 180, -180, 260, -260].map((shift) => shift * scale);
      const textPadding = 10 * scale;
      const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      const angle = Math.atan2(dy, dx) > Math.PI / 2 || Math.atan2(dy, dx) < -Math.PI / 2 ? Math.atan2(dy, dx) + Math.PI : Math.atan2(dy, dx);
      const diagonal = Math.abs(dx) > length * .12 && Math.abs(dy) > length * .12;
      const angles = diagonal ? [0, angle] : [angle];
      let best = null;
      normalOffsets.forEach((offset, normalIndex) => tangentShifts.forEach((tangentShift, tangentIndex) => angles.forEach((textAngle, angleIndex) => {
        // Move an obstructed line outward with its label; keep the measured
        // endpoints and direction, and prefer the closest clear placement.
        const lineStart = { x: start.x + nx * offset, y: start.y + ny * offset };
        const lineEnd = { x: end.x + nx * offset, y: end.y + ny * offset };
        const textCenter = { x: middle.x + nx * (offset + textGap) + tx * tangentShift, y: middle.y + ny * (offset + textGap) + ty * tangentShift };
        const box = dimensionLayoutBox(labelWidth, textAngle, textCenter, lineStart, lineEnd, scale);
        // Parallel text is already separated from its own line by textGap.
        // Its axis-aligned bounding box grows when even slightly rotated and
        // can otherwise report a false overlap with the line itself.
        // The outer text box includes layout clearance. Use the actual text
        // area for self-collision so a short sloped line does not push its
        // horizontal label sideways when there is visible space between them.
        const ownText = { left: box.textBox.left + textPadding, top: box.textBox.top + textPadding, right: box.textBox.right - textPadding, bottom: box.textBox.bottom - textPadding, strokePadding: 3 * scale };
        const ownOverlap = Math.abs(Math.sin(textAngle - angle)) < 1e-8 ? 0 : dimensionOverlapArea(ownText, box.lineBox);
        const overlap = ownOverlap + options.avoidBoxes.reduce((total, other) => total + dimensionOverlapArea(box.textBox, other) + dimensionOverlapArea(box.lineBox, other), 0);
        const bounds = options.bounds;
        const outside = bounds
          ? Math.max(0, bounds.left - box.left) + Math.max(0, bounds.top - box.top) + Math.max(0, box.right - bounds.right) + Math.max(0, box.bottom - bounds.bottom)
          : 0;
        const movementPenalty = normalIndex * 0.2 + tangentIndex * 0.03 + angleIndex * .1;
        const score = overlap * 100 + outside * 25 + movementPenalty;
        if (!best || score < best.score) best = { score, lineOffset: offset, labelOffset: offset, textGap, font, scale, tangentShift, textAngle, box };
      })));
      return best;
    }

    function drawVerticalDimension(ctx, rect, value, side, options) {
      if (!number(value)) return;
      if (options && Array.isArray(options.avoidBoxes)) {
        const x = side === 'left' ? rect.left : rect.right;
        const start = { x, y: rect.top }, end = { x, y: rect.bottom };
        drawAngledDimension(ctx, start, end, value, side === 'left' ? 1 : -1, options);
        return;
      }
      const x = side === 'left' ? rect.left - 36 : rect.right + 36;
      const label = dimensionLabel(value);
      ctx.save();
      ctx.strokeStyle = '#111'; ctx.fillStyle = '#111'; ctx.lineWidth = 3.5;
      line(ctx, x, rect.top, x, rect.bottom); line(ctx, x - 16, rect.top, x + 16, rect.top); line(ctx, x - 16, rect.bottom, x + 16, rect.bottom);
      ctx.font = '42px Arial';
      const gap = rect.height > ctx.measureText(label).width + 48 ? 58 : 82;
      ctx.translate(x + (side === 'left' ? -gap : gap), (rect.top + rect.bottom) / 2);
      ctx.rotate(side === 'left' ? -Math.PI / 2 : Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0); ctx.restore();
    }

    function rectWidthEdges(rect) {
      return {
        top: [{ x: rect.left, y: rect.top }, { x: rect.right, y: rect.top }],
        bottom: [{ x: rect.left, y: rect.bottom }, { x: rect.right, y: rect.bottom }],
      };
    }

    function horizontalDimensionPlacement(ctx, edges, value, below, options, allowInset) {
      const [a, b] = below ? edges.bottom : edges.top;
      const dx = b.x - a.x, dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      const sign = below ? 1 : -1;
      const measure = (inset) => {
        const fraction = inset / length;
        const start = { x: a.x + dx * fraction, y: a.y + dy * fraction };
        const end = { x: b.x - dx * fraction, y: b.y - dy * fraction };
        return { start, end, sign, placement: chooseDimensionPlacement(ctx, start, end, value, sign, options) };
      };
      const fullWidth = measure(0);
      if (!allowInset || !fullWidth.placement.score || length <= 8) return fullWidth;
      // Leave room for the end ticks when the carton and product share a seam.
      const inset = Math.min(6 * (options.dimensionScale || 1), (length - 8) / 2);
      const insetWidth = measure(inset);
      return insetWidth.placement.score < fullWidth.placement.score ? insetWidth : fullWidth;
    }

    function drawHorizontalDimension(ctx, rect, value, below, options, allowOpposite) {
      if (!number(value) || rect.right - rect.left < 8) return;
      const edges = rectWidthEdges(rect);
      let chosen = horizontalDimensionPlacement(ctx, edges, value, below, options, allowOpposite);
      if (allowOpposite && chosen.placement.score > 0) {
        const opposite = horizontalDimensionPlacement(ctx, edges, value, !below, options, true);
        if (opposite.placement.score + .08 < chosen.placement.score) chosen = opposite;
      }
      drawAngledDimension(ctx, chosen.start, chosen.end, value, chosen.sign, options, chosen.placement);
    }

    function drawPairedHorizontalDimensions(ctx, cartonEdges, cartonValue, product, productValue, options) {
      const productEdges = rectWidthEdges(product), preference = options.pairedWidthPreference;
      const arrange = (cartonBelow) => {
        const first = horizontalDimensionPlacement(ctx, cartonEdges, cartonValue, cartonBelow, options, true);
        const { textBox, lineBox } = first.placement.box;
        const nextOptions = { ...options, avoidBoxes: [...options.avoidBoxes, textBox, lineBox] };
        const second = horizontalDimensionPlacement(ctx, productEdges, productValue, !cartonBelow, nextOptions, true);
        return { first, second, score: first.placement.score + second.placement.score };
      };
      const preferredCartonBelow = preference !== 'product-below-carton-above';
      let chosen = arrange(preferredCartonBelow);
      if (chosen.score > 0) {
        const reversed = arrange(!preferredCartonBelow);
        if (reversed.score + .08 < chosen.score) chosen = reversed;
      }
      const { first, second } = chosen;
      drawAngledDimension(ctx, first.start, first.end, cartonValue, first.sign, options, first.placement);
      drawAngledDimension(ctx, second.start, second.end, productValue, second.sign, options, second.placement);
    }

    function drawSideDimension(ctx, rect, sidePixels, value, scale) {
      if (!number(value) || sidePixels < 8) return;
      const depth = Math.min(rect.width * .3, Math.max(30, sidePixels));
      const x2 = rect.left + depth, y2 = rect.top - 30 * scale, x1 = rect.left - 12 * scale, y1 = rect.top + 12 * scale;
      ctx.save(); ctx.strokeStyle = '#111'; ctx.fillStyle = '#111'; ctx.lineWidth = 3.5 * scale;
      line(ctx, x1, y1, x2, y2);
      line(ctx, x1 - 9 * scale, y1 - 14 * scale, x1 + 9 * scale, y1 + 14 * scale);
      line(ctx, x2 - 9 * scale, y2 - 14 * scale, x2 + 9 * scale, y2 + 14 * scale);
      ctx.translate((x1 + x2) / 2 - 12 * scale, (y1 + y2) / 2 - 60 * scale); ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
      ctx.font = Math.round(40 * scale) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(dimensionLabel(value), 0, 0); ctx.restore();
    }

    function drawAngledDimension(ctx, start, end, value, normalSign, options, placement) {
      if (!number(value)) return;
      const dx = end.x - start.x, dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (length < 8) return;
      const nx = (-dy / length) * normalSign, ny = (dx / length) * normalSign;
      const label = dimensionLabel(value);
      placement ||= chooseDimensionPlacement(ctx, start, end, value, normalSign, options);
      if (placement.box) options.avoidBoxes.push(placement.box.textBox, placement.box.lineBox);
      const { lineOffset, labelOffset, textGap, tangentShift, font, scale } = placement;
      const tx = dx / length, ty = dy / length;
      const a = { x: start.x + nx * lineOffset, y: start.y + ny * lineOffset };
      const b = { x: end.x + nx * lineOffset, y: end.y + ny * lineOffset };
      const tick = 16 * scale;
      ctx.save(); ctx.font = font;
      ctx.strokeStyle = '#111'; ctx.fillStyle = '#111'; ctx.lineWidth = 3.5 * scale;
      line(ctx, a.x, a.y, b.x, b.y);
      line(ctx, a.x - nx * tick, a.y - ny * tick, a.x + nx * tick, a.y + ny * tick);
      line(ctx, b.x - nx * tick, b.y - ny * tick, b.x + nx * tick, b.y + ny * tick);
      let angle = Math.atan2(dy, dx);
      if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;
      if (Number.isFinite(placement.textAngle)) angle = placement.textAngle;
      if (Math.abs(dy) > Math.abs(dx) * 3 && nx < 0) angle = -Math.PI / 2;
      ctx.translate((start.x + end.x) / 2 + nx * (labelOffset + textGap) + tx * tangentShift, (start.y + end.y) / 2 + ny * (labelOffset + textGap) + ty * tangentShift);
      ctx.rotate(angle); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0); ctx.restore();
    }

    function manualPathCenter(points) {
      const total = points.reduce((result, point) => ({ x: result.x + point.x, y: result.y + point.y }), { x: 0, y: 0 });
      return { x: total.x / Math.max(1, points.length), y: total.y / Math.max(1, points.length) };
    }

    function outwardNormalSign(start, end, center) {
      const dx = end.x - start.x, dy = end.y - start.y, length = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / length, ny = dx / length;
      const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      return ((center.x - middle.x) * nx + (center.y - middle.y) * ny) >= 0 ? -1 : 1;
    }

    function cartonHeightSide(box, product, fallback) {
      if (box && product) {
        const boxCenter = (box.left + box.right) / 2;
        const productCenter = (product.left + product.right) / 2;
        if (product.right <= box.left + 8 || productCenter < boxCenter) return 'right';
        if (product.left >= box.right - 8 || productCenter > boxCenter) return 'left';
      }
      return fallback === 'left' ? 'left' : 'right';
    }

    function cartonTopologyHeightEdge(topology, side) {
      const front = topology && Array.isArray(topology.frontCorners) ? topology.frontCorners : [];
      const sideCorners = topology && Array.isArray(topology.sideCorners) ? topology.sideCorners : [];
      if (front.length >= 4) {
        const face = String(topology.sideFace || 'none');
        if (side === face && sideCorners.length >= 4) return { start: sideCorners[1], end: sideCorners[2] };
        return side === 'left'
          ? { start: front[0], end: front[3] }
          : { start: front[1], end: front[2] };
      }
      return topology && topology.heightEdge;
    }

    function drawManualDimensionPath(ctx, sourcePoints, session, target, fit, layout) {
      const points = sourcePoints.map((point) => mapPoint(point, fit));
      const center = manualPathCenter(points);
      const types = autoAssignedManualTypes(session, target);
      types.forEach((type, index) => {
        const start = points[index * 2], end = points[index * 2 + 1];
        const value = manualDimensionValue(session, target, type);
        if (start && end) drawAngledDimension(ctx, start, end, value, outwardNormalSign(start, end, center), manualDimensionOptions(session, target, index, layout, fit.scale));
      });
    }

    function drawTopologyDimensions(ctx, topology, session, fit, layout, box, product, deferFront) {
      if (!topology) return 0;
      const center = topology.frontCorners && topology.frontCorners.length
        ? manualPathCenter(topology.frontCorners.map((point) => mapPoint(point, fit)))
        : null;
      if (!center) return 0;
      const heightSide = cartonHeightSide(box, product, topology.sideFace === 'left' ? 'left' : 'right');
      const heightEdge = cartonTopologyHeightEdge(topology, heightSide);
      const frontAxis = topology.frontAxis || (session.frontIsLength ? 'boxLength' : 'boxDepth');
      const depthAxis = topology.depthAxis || (session.frontIsLength ? 'boxDepth' : 'boxLength');
      const verticalAxis = topology.verticalAxis || 'boxHeight';
      let count = deferFront ? 1 : 0;
      const drawEdge = (edge, axis, fallback) => {
        if (!edge || !edge.start || !edge.end) return;
        const start = mapPoint(edge.start, fit), end = mapPoint(edge.end, fit);
        const value = axisValue(session, axis, fallback);
        if (!number(value)) return;
        drawAngledDimension(ctx, start, end, value, outwardNormalSign(start, end, center), layout);
        count += 1;
      };
      drawEdge(heightEdge, verticalAxis, session.fields.packageHeight);
      if (!deferFront) drawEdge(topology.frontEdge, frontAxis, session.frontIsLength ? session.fields.packageLength : session.fields.packageWidth);
      if (session.showSide && topology.depthEdge) drawEdge(topology.depthEdge, depthAxis, session.frontIsLength ? session.fields.packageWidth : session.fields.packageLength);
      return count;
    }

    function drawProductModule(ctx, image, analysis, session, area) {
      const fit = fitSource(image, analysis, area);
      ctx.save();
      if (number(area.clipLeft)) {
        ctx.beginPath(); ctx.rect(area.clipLeft, 0, 1600 - area.clipLeft, 1600); ctx.clip();
      }
      ctx.drawImage(image, fit.x, fit.y, analysis.sourceWidth * fit.scale, analysis.sourceHeight * fit.scale);
      const box = analysis.box ? mapRect(analysis.box, fit) : null, product = analysis.product ? mapRect(analysis.product, fit) : null;
      const frontValue = session.frontIsLength ? session.fields.packageLength : session.fields.packageWidth;
      const sideValue = session.frontIsLength ? session.fields.packageWidth : session.fields.packageLength;
      const perspective = analysis.perspective && Object.fromEntries(Object.entries(analysis.perspective).map(([key, point]) => [key, mapPoint(point, fit)]));
      const topology = analysis.transparentTopology;
      const productHeightSide = analysis.productHeightSide || session.productHeightSide || 'right';
      const dimensionLayout = {
        dimensionScale: area.dimensionScale || 1,
        pairedWidthPreference: session.dimensionOutput && session.dimensionOutput.pairedWidthPreference,
        // Text boxes already carry clearance. Extra inflation around the
        // product rectangle makes empty space above a sloped carton look solid.
        avoidBoxes: [box, product].filter(Boolean).map((rect) => ({ ...rect, strokePadding: 3 })),
        bounds: { left: Number(area.clipLeft) || 30, top: 30, right: 1570, bottom: 1530 },
      };
      const manualBox = completeManualPath(session, 'box') ? session.manualPoints.box.slice(0, requiredManualPoints('box')) : null;
      const manualProduct = completeManualPath(session, 'product') ? session.manualPoints.product.slice(0, requiredManualPoints('product')) : null;
      if (session.singleBottle) {
        if (manualProduct) drawManualDimensionPath(ctx, manualProduct, session, 'product', fit, dimensionLayout);
        else if (product) {
          drawVerticalDimension(ctx, product, session.fields.productHeight, productHeightSide, dimensionLayout);
          drawHorizontalDimension(ctx, product, session.fields.productLength, !session.showSide, dimensionLayout);
        }
        ctx.restore();
        return;
      }
      const productWidth = session.fields.productLength;
      const canPairWidths = !manualProduct && !session.showSide && product?.width >= 8 && number(productWidth);
      let pairedCarton = null;
      if (!manualBox && canPairWidths && session.topologyApplied && topology?.sideFace === 'none' && topology.frontCorners?.length === 4) {
        const value = axisValue(session, topology.frontAxis, frontValue);
        const [topLeft, topRight, bottomRight, bottomLeft] = topology.frontCorners.map((point) => mapPoint(point, fit));
        if (number(value) && topRight.x - topLeft.x >= 8 && bottomRight.x - bottomLeft.x >= 8) {
          pairedCarton = { edges: { top: [topLeft, topRight], bottom: [bottomLeft, bottomRight] }, value };
        }
      }
      if (manualBox) {
        drawManualDimensionPath(ctx, manualBox, session, 'box', fit, dimensionLayout);
      } else if (session.topologyApplied && topology && drawTopologyDimensions(ctx, topology, session, fit, dimensionLayout, box, product, Boolean(pairedCarton))) {
        // Keep the measured edges when topology is available.
      } else if (session.showSide && perspective) {
        const heightSide = cartonHeightSide(box, product, 'left');
        const heightStart = heightSide === 'right' ? perspective.rightTop : perspective.outerTop;
        const heightEnd = heightSide === 'right' ? perspective.rightBottom : perspective.outerBottom;
        drawAngledDimension(ctx, heightStart, heightEnd, session.fields.packageHeight, 1, dimensionLayout);
        drawAngledDimension(ctx, perspective.junctionBottom, perspective.rightBottom, frontValue, 1, dimensionLayout);
        drawAngledDimension(ctx, perspective.outerTop, perspective.junctionTop, sideValue, -1, dimensionLayout);
      } else if (box) {
        drawVerticalDimension(ctx, box, session.fields.packageHeight, cartonHeightSide(box, product, 'left'), dimensionLayout);
        const front = { ...box, left: box.left + (session.showSide ? analysis.sidePixels * fit.scale : 0) };
        if (canPairWidths && number(frontValue) && front.width >= 8) pairedCarton = { edges: rectWidthEdges(front), value: frontValue };
        else drawHorizontalDimension(ctx, front, frontValue, true, dimensionLayout);
        if (session.showSide) drawSideDimension(ctx, box, analysis.sidePixels * fit.scale, sideValue, dimensionLayout.dimensionScale);
      }
      if (manualProduct) drawManualDimensionPath(ctx, manualProduct, session, 'product', fit, dimensionLayout);
      else if (product) {
        drawVerticalDimension(ctx, product, session.fields.productHeight, productHeightSide, dimensionLayout);
        if (pairedCarton) {
          drawPairedHorizontalDimensions(ctx, pairedCarton.edges, pairedCarton.value, product, productWidth, dimensionLayout);
        } else {
          const paired = Boolean(box || manualBox);
          drawHorizontalDimension(ctx, product, productWidth, !paired && !session.showSide, dimensionLayout, paired);
        }
      }
      ctx.restore();
    }

    function baseCanvas() {
      const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 1600;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1600, 1600); return { canvas, ctx };
    }

    function applyParameterImageWatermark(canvas) {
      if (!canvas || typeof context.applyTraceWatermark !== 'function') {
        throw new Error('参数图水印未就绪，请刷新浮绒后重试。');
      }
      context.applyTraceWatermark(canvas);
    }

    function generateProductImage(image, analysis, session) {
      const { canvas, ctx } = baseCanvas();
      drawProductModule(ctx, image, analysis, session, { x: 380, y: 230, width: 840, height: 1080 });
      applyParameterImageWatermark(canvas);
      return canvas.toDataURL('image/jpeg', .96);
    }

    function fitText(ctx, text, maxWidth, startSize, minSize, weight) {
      let size = startSize;
      do { ctx.font = (weight || '400') + ' ' + size + 'px Arial'; size -= 1; } while (size >= minSize && ctx.measureText(text).width > maxWidth);
    }

    function wrapCanvasText(ctx, text, maxWidth) {
      const normalized = String(text || '').replace(/\s+/g, ' ').trim();
      if (!normalized) return [''];
      const lines = [];
      let current = '';
      const breakWord = (word) => {
        const pieces = [];
        let piece = '';
        Array.from(word).forEach((character) => {
          const candidate = piece + character;
          if (piece && ctx.measureText(candidate).width > maxWidth) {
            pieces.push(piece);
            piece = character;
          } else piece = candidate;
        });
        if (piece) pieces.push(piece);
        return pieces;
      };
      normalized.split(' ').forEach((word) => {
        if (ctx.measureText(word).width > maxWidth) {
          if (current) { lines.push(current); current = ''; }
          const pieces = breakWord(word);
          if (pieces.length > 1) lines.push(...pieces.slice(0, -1));
          current = pieces[pieces.length - 1] || '';
          return;
        }
        const candidate = current ? current + ' ' + word : word;
        if (current && ctx.measureText(candidate).width > maxWidth) {
          lines.push(current);
          current = word;
        } else current = candidate;
      });
      if (current) lines.push(current);
      return lines.length ? lines : [''];
    }

    function drawFittedMultilineText(ctx, text, options) {
      const config = options || {};
      ctx.save();
      const maxWidth = Math.max(1, Number(config.maxWidth) || 1);
      const maxHeight = Math.max(1, Number(config.maxHeight) || 1);
      const startSize = Math.max(1, Number(config.startSize) || 24);
      const minSize = Math.max(1, Math.min(startSize, Number(config.minSize) || 16));
      const maxLines = Math.max(1, Number(config.maxLines) || 2);
      const lineHeightRatio = Number(config.lineHeight) || 1.06;
      const weight = config.weight || '400';
      let chosen = null;
      for (let size = startSize; size >= minSize; size -= 1) {
        ctx.font = weight + ' ' + size + 'px Arial';
        const lines = wrapCanvasText(ctx, text, maxWidth);
        const lineHeight = size * lineHeightRatio;
        if (lines.length <= maxLines && lines.length * lineHeight <= maxHeight) {
          chosen = { font: ctx.font, lines, lineHeight };
          break;
        }
      }
      if (!chosen) {
        ctx.font = weight + ' ' + minSize + 'px Arial';
        const lines = wrapCanvasText(ctx, text, maxWidth);
        chosen = {
          font: ctx.font,
          lines,
          lineHeight: Math.min(minSize * lineHeightRatio, maxHeight / Math.max(1, lines.length)),
        };
      }
      ctx.font = chosen.font;
      ctx.textAlign = config.align || 'center';
      ctx.textBaseline = 'middle';
      const centerY = Number(config.y) || 0;
      const startY = centerY - (chosen.lines.length - 1) * chosen.lineHeight / 2;
      chosen.lines.forEach((lineText, index) => ctx.fillText(lineText, Number(config.x) || 0, startY + index * chosen.lineHeight));
      ctx.restore();
      return chosen;
    }

    async function loadBrandLogo(brand) {
      const key = typeof getParameterLogoKey === 'function' ? getParameterLogoKey(brand) : '';
      if (!key) return null;
      if (!logoCache[key]) {
        logoCache[key] = context.cloudRequest('/parameter-logo?brand=' + encodeURIComponent(key), { method: 'GET' })
          .then((response) => response && response.dataUrl ? loadImage(response.dataUrl) : null)
          .catch(() => null);
      }
      return logoCache[key];
    }

    function drawBrandHeader(ctx, logo, brand) {
      const centerX = 443;
      if (logo) {
        const maxWidth = 500, maxHeight = 120;
        const scale = Math.min(maxWidth / logo.naturalWidth, maxHeight / logo.naturalHeight);
        const width = logo.naturalWidth * scale, height = logo.naturalHeight * scale;
        ctx.drawImage(logo, centerX - width / 2, 240 - height / 2, width, height);
        return;
      }
      const normalized = String(brand || '').trim();
      if (!normalized || /^(AMZ|ODM|OEM|DOWMOO)$/i.test(normalized)) return;
      ctx.fillStyle = '#080808'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      fitText(ctx, normalized, 500, 70, 38, '400'); ctx.fillText(normalized, centerX, 240);
    }

    function generateEnglishImage(image, analysis, session, data, logo) {
      const { canvas, ctx } = baseCanvas();
      drawBrandHeader(ctx, logo, data.brand);
      const title = String(session.fields.englishName || '').toUpperCase();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 4; ctx.strokeRect(75, 393, 736, 144);
      ctx.fillStyle = '#080808'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      drawFittedMultilineText(ctx, title, { x: 443, y: 465, maxWidth: 680, maxHeight: 120, startSize: 52, minSize: 30, maxLines: 2, lineHeight: 1.06, weight: '400' });
      const rows = [
        ['NAME', session.fields.englishName || ''], ['NET CONTENT', session.fields.netContent], ['SHELF LIFE', session.fields.shelfLife],
        ['STORE', session.fields.store], ['FEATURES', session.fields.features], ['WEIGHT', session.fields.grossWeight],
      ];
      rows.forEach((row, index) => {
        const y = 709 + index * 123;
        ctx.fillStyle = '#050505'; ctx.fillRect(70, y, 230, 67);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        fitText(ctx, row[0], 205, 32, 20, '400'); ctx.fillText(row[0], 185, y + 34);
        ctx.fillStyle = '#111'; ctx.textAlign = 'left';
        const rowValue = String(row[1] || '');
        if (row[0] === 'NAME') drawFittedMultilineText(ctx, rowValue, { x: 326, y: y + 34, maxWidth: 455, maxHeight: 60, startSize: 34, minSize: 22, maxLines: 2, lineHeight: 1.04, weight: '400', align: 'left' });
        else { fitText(ctx, rowValue, 455, 34, 20, '400'); ctx.fillText(rowValue, 326, y + 34); }
        ctx.setLineDash([8, 5]); ctx.lineWidth = 2; line(ctx, 303, y + 67, 785, y + 67); ctx.setLineDash([]);
      });
      const configuredScale = Number(session.dimensionOutput && session.dimensionOutput.englishDimensionScale);
      const rightArea = { x: 960, y: 300, width: 470, height: 1040, clipLeft: 815, dimensionScale: Number.isFinite(configuredScale) ? configuredScale : .72 };
      drawProductModule(ctx, image, analysis, session, rightArea);
      applyParameterImageWatermark(canvas);
      return canvas.toDataURL('image/jpeg', .96);
    }

    function manualFallbackAnalysis(image, session) {
      if (!completeManualPath(session, 'box') && !completeManualPath(session, 'product')) return null;
      return {
        box: null, product: null, splitX: 0, sidePixels: 0, detectedSide: false, perspective: null,
        sourceWidth: image.naturalWidth, sourceHeight: image.naturalHeight,
      };
    }

    async function regenerate(data, options) {
      const session = ensureSession(data);
      let generated = false;
      if (!session.file) return;
      const hasManualPath = completeManualPath(session, 'box') || completeManualPath(session, 'product');
      if (hasManualPath) editorLog(session, '开始生成参数图', {
        boxPoints: session.manualPoints.box.length,
        productPoints: session.manualPoints.product.length,
      });
      session.busy = true; session.error = ''; context.render(data.sku);
      const url = URL.createObjectURL(session.file);
      try {
        const image = await loadImage(url);
        if (context.prepareTraceName) await context.prepareTraceName();
        if (hasManualPath) editorLog(session, '生成阶段底图解码成功', { width: image.naturalWidth, height: image.naturalHeight });
        const [rule, logo] = await Promise.all([loadTopologyRule(), loadBrandLogo(data.brand)]);
        try {
          const analysisResult = await runParameterImageAnalysis(image, session, rule);
          if (analysisResult.sessionPatch) Object.assign(session, analysisResult.sessionPatch);
          session.analysis = analysisResult.analysis;
          session.dimensionOutput = analysisResult.dimensionOutput;
          if (hasManualPath) editorLog(session, '自动图像分析成功，手动路径将优先覆盖', {
            hasBox: Boolean(session.analysis && session.analysis.box),
            hasProduct: Boolean(session.analysis && session.analysis.product),
            topologyApplied: Boolean(session.analysis && session.analysis.transparentTopology),
            topologyRuleVersion: session.topologyRuleVersion || '',
            worker: Boolean(analysisResult.worker),
          });
        } catch (analysisError) {
          session.analysis = manualFallbackAnalysis(image, session);
          if (session.analysis && hasManualPath) editorLog(session, '自动分析失败，已使用手动路径回退', { message: String(analysisError && analysisError.message || analysisError) }, 'warn');
          if (!session.analysis) throw analysisError;
        }
        session.productResult = generateProductImage(image, session.analysis, session);
        session.englishResult = generateEnglishImage(image, session.analysis, session, data, logo);
        generated = true;
        if (hasManualPath) editorLog(session, '两张参数图生成成功', {
          productResultLength: session.productResult.length,
          englishResultLength: session.englishResult.length,
        });
        if (!session.fields.englishName) {
          session.error = '未读取到英文产品名，请手动填写后再保存。';
          if (context.showToast) context.showToast(session.error);
        }
      } catch (error) {
        session.error = String(error && error.message || error || '生成失败');
        if (context.addLog) context.addLog('error', '参数图生成失败', 'SKU ' + String(data && data.sku || '') + ' · ' + session.error);
        if (context.showToast) context.showToast(session.error);
        if (hasManualPath) editorLog(session, '参数图生成失败', { message: session.error }, 'error');
      } finally {
        URL.revokeObjectURL(url); session.busy = false; context.render(data.sku);
        if (generated && options && options.focusSave) context.focusSaveButton();
      }
    }

    const parameterImageFormatHint = '请使用白底或透明背景的 JPG、PNG、WebP 图片。';

    function effectCutoutOwnerKey(data) {
      const userName = String(context.currentUserName && context.currentUserName() || '').trim().toLowerCase();
      const sku = String(data && data.sku || '').trim().toUpperCase();
      return userName && sku ? userName + '|' + sku : '';
    }

    function loadEffectCutoutCache() {
      try {
        const value = typeof GM_getValue === 'function'
          ? GM_getValue(EFFECT_CUTOUT_CACHE_KEY, null)
          : JSON.parse(localStorage.getItem(EFFECT_CUTOUT_CACHE_KEY) || 'null');
        return value && value.version === 1 && value.entries && typeof value.entries === 'object'
          ? value : { version: 1, entries: {} };
      } catch (_) { return { version: 1, entries: {} }; }
    }

    function saveEffectCutoutCache(cache) {
      try {
        if (typeof GM_setValue === 'function') GM_setValue(EFFECT_CUTOUT_CACHE_KEY, cache);
        else localStorage.setItem(EFFECT_CUTOUT_CACHE_KEY, JSON.stringify(cache));
      } catch (error) {
        if (context.addLog) context.addLog('warn', 'SKU 效果图抠图缓存写入失败', String(error && error.message || error));
      }
    }

    async function fingerprintEffectImage(file) {
      const subtle = typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle;
      if (!subtle || !file || typeof file.arrayBuffer !== 'function') return '';
      const digest = await subtle.digest('SHA-256', await file.arrayBuffer());
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }

    function getEffectCutoutCache(ownerKey, sourceHash) {
      if (!ownerKey || !sourceHash) return '';
      const entry = loadEffectCutoutCache().entries[ownerKey + '|' + sourceHash];
      return String(entry && entry.url || '').trim();
    }

    function setEffectCutoutCache(ownerKey, sourceHash, imageUrl) {
      if (!ownerKey || !sourceHash || !imageUrl) return;
      const cache = loadEffectCutoutCache();
      cache.entries[ownerKey + '|' + sourceHash] = { url: String(imageUrl), savedAt: Date.now() };
      const keys = Object.keys(cache.entries).sort((left, right) => Number(cache.entries[left].savedAt || 0) - Number(cache.entries[right].savedAt || 0));
      while (keys.length > EFFECT_CUTOUT_CACHE_LIMIT) delete cache.entries[keys.shift()];
      saveEffectCutoutCache(cache);
    }

    function deleteEffectCutoutCache(ownerKey, sourceHash) {
      if (!ownerKey || !sourceHash) return;
      const cache = loadEffectCutoutCache();
      delete cache.entries[ownerKey + '|' + sourceHash];
      saveEffectCutoutCache(cache);
    }

    function effectIntroSeenStorageKey() {
      const userName = String(context.currentUserName && context.currentUserName() || '').trim().toLowerCase();
      return EFFECT_INTRO_SEEN_KEY + ':' + (userName || 'anonymous');
    }

    function hasSeenEffectIntro() {
      try {
        const key = effectIntroSeenStorageKey();
        return typeof GM_getValue === 'function' ? GM_getValue(key, false) === true : localStorage.getItem(key) === '1';
      } catch (_) { return false; }
    }

    function markEffectIntroSeen() {
      try {
        const key = effectIntroSeenStorageKey();
        if (typeof GM_setValue === 'function') GM_setValue(key, true);
        else localStorage.setItem(key, '1');
      } catch (_) {}
    }

    function effectIntroHtml(access, loading, permissionError) {
      const permission = permissionError
        ? '<span class="pfh-effect-intro-status is-error"><i></i>暂时无法确认权限</span>'
        : (loading
          ? '<span class="pfh-effect-intro-status is-loading"><i></i>正在确认权限</span>'
          : (access
          ? '<span class="pfh-effect-intro-status is-ready"><i></i>已开通</span>'
          : '<span class="pfh-effect-intro-status is-pro"><i></i>Pro 功能</span>'));
      const action = permissionError
        ? '<button type="button" class="pfh-effect-intro-primary" data-effect-intro-retry>重试检查</button>'
        : (loading
          ? '<button type="button" class="pfh-effect-intro-primary" disabled>正在确认…</button>'
          : (access
          ? '<button type="button" class="pfh-effect-intro-primary" data-effect-intro-try>去试试</button>'
          : '<button type="button" class="pfh-effect-intro-primary is-upgrade" data-effect-intro-upgrade>请升级 Pro</button>'));
      const price = !loading && !permissionError && !access ? '<small class="pfh-effect-intro-pro-note">Pro 权益预览 · ¥9.9 / 月</small>' : '';
      return featureIntroHtml({
        titleId: 'pfh-effect-intro-title',
        title: '从 SKU 效果图，快速生成参数图',
        description: '自动读取当前商品图、智能去背，一次生成产品尺寸图和英文参数图。',
        icon: 'wandSparkles',
        chip: 'AI 去背 · 参数图一键生成',
        steps: [['自动读取', '获取当前 SKU 效果图'], ['智能去背', '识别并保留产品主体'], ['生成双图', '尺寸图 + 英文参数图']],
        detailHtml: '<aside class="pfh-effect-intro-cache"><span class="pfh-effect-intro-cache-icon" aria-hidden="true">' + iconHtml('refresh') +
          '</span><div><span class="pfh-effect-intro-cache-title">相同图片，下次更快</span><p>效果图未变化时会复用已缓存的抠图结果；图片更新后自动重新处理。</p></div></aside>',
        statusHtml: permission,
        actionsHtml: action,
        noteHtml: price,
      });
    }

    function parameterEntryIntroCountKey() {
      const userName = String(context.currentUserName && context.currentUserName() || '').trim().toLowerCase();
      return PARAMETER_ENTRY_INTRO_COUNT_KEY + ':' + (userName || 'anonymous');
    }

    function parameterEntryIntroCount() {
      try {
        const key = parameterEntryIntroCountKey();
        return Number(typeof GM_getValue === 'function' ? GM_getValue(key, 0) : localStorage.getItem(key)) || 0;
      } catch (_) { return 0; }
    }

    function markParameterEntryIntroShown() {
      try {
        const key = parameterEntryIntroCountKey();
        const next = parameterEntryIntroCount() + 1;
        if (typeof GM_setValue === 'function') GM_setValue(key, next);
        else localStorage.setItem(key, String(next));
      } catch (_) {}
    }

    function parameterEntryIntroHtml(status, loading, error) {
      const hasAccess = Boolean(status && status.hasAccess);
      const eligible = Boolean(status && status.eligible);
      const currentSkuKnown = Boolean(status && status.skuKnown);
      const canEnter = hasAccess || Boolean(status && status.canExport);
      const stateClass = error ? 'is-error' : loading ? 'is-loading' : hasAccess ? 'is-ready' : eligible && canEnter ? 'is-ready' : 'is-pro';
      const stateCopy = error || (loading
        ? '正在读取当前 SKU 的额度…'
        : hasAccess
          ? '已开通参数图权限，可继续手动生成。'
          : eligible && canEnter
            ? currentSkuKnown
              ? '当前 SKU 还可导出 ' + Number(status.exportsRemaining || 0) + ' 次；另可体验 ' + Number(status.remainingSkuCount || 0) + ' 个新 SKU。'
              : '还可体验 ' + Number(status.remainingSkuCount || 0) + ' 个 SKU；每个 SKU 最多成功导出 3 次。'
            : eligible
              ? currentSkuKnown && Number(status.exportsRemaining) <= 0
                ? '当前 SKU 的图片导出额度已用完；可切换到其他可体验 SKU。'
                : '可体验的 SKU 名额已用完。'
              : '当前方案不包含参数图体验。');
      const action = error
        ? '<button type="button" class="pfh-effect-intro-primary" data-parameter-entry-retry>重试读取</button>'
        : loading
          ? '<button type="button" class="pfh-effect-intro-primary" disabled>正在确认…</button>'
          : canEnter
            ? '<button type="button" class="pfh-effect-intro-primary" data-parameter-entry-start>' + (hasAccess ? '进入参数图' : '开始体验') + '</button>'
            : '<button type="button" class="pfh-effect-intro-primary is-upgrade" data-parameter-entry-upgrade>查看 Pro 方案</button>';
      const statusHtml = '<span class="pfh-effect-intro-status ' + stateClass + '" role="status"><i aria-hidden="true"></i><span>' + escapeHtml(stateCopy) + '</span></span>';
      const note = !hasAccess && eligible
        ? '<small class="pfh-effect-intro-pro-note">一次保存会导出产品尺寸图和英文参数图两张 JPG；取消或保存失败不扣次数。</small>'
        : '';
      return featureIntroHtml({
        titleId: 'pfh-parameter-entry-intro-title',
        title: '参数图工具使用说明',
        description: '导入当前 SKU 的商品图片，生成产品尺寸图与英文参数图；尺寸线可手动调整。',
        icon: 'image',
        chip: '手动标注 · 双图导出',
        steps: [
          ['选择 SKU', '从左侧 SKU 列表选择要处理的商品。'],
          ['导入商品图', '上传、拖入或粘贴清晰的产品图片；也可在有权限时读取 SKU 效果图。'],
          ['检查并保存', '确认尺寸线和英文信息，再保存两张 JPG。'],
        ],
        detailHtml: '<aside class="pfh-effect-intro-cache"><span class="pfh-effect-intro-cache-icon" aria-hidden="true">' + iconHtml('image') +
          '</span><div><span class="pfh-effect-intro-cache-title">参数图包含</span><p>产品尺寸图与英文参数图；SKU 效果图自动去背生成按账号权限开放。</p></div></aside>',
        statusHtml,
        actionsHtml: action,
        noteHtml: note,
      });
    }

    async function refreshParameterEntryIntro(dialog, data, trigger) {
      if (!dialog || !dialog.isConnected || !context.fetchParameterImageTrialStatus) return;
      dialog._pfhIntroLoading = true;
      dialog._pfhIntroError = '';
      dialog.innerHTML = parameterEntryIntroHtml(dialog._pfhIntroStatus, true, '');
      try {
        const status = await context.fetchParameterImageTrialStatus(data && data.sku || '');
        if (!dialog.isConnected || !dialog.open) return;
        dialog._pfhIntroStatus = status;
        dialog._pfhIntroError = '';
        if (status.hasAccess) {
          if (parameterEntryIntroCount() >= 3 && !dialog._pfhAuthorizedVisitMarked) {
            dialog.close();
            if (context.openParameterImage) context.openParameterImage(data, false, trigger);
            return;
          }
          if (!dialog._pfhAuthorizedVisitMarked) {
            markParameterEntryIntroShown();
            dialog._pfhAuthorizedVisitMarked = true;
          }
        }
      } catch (error) {
        dialog._pfhIntroError = '暂时无法读取参数图额度，请重试。';
        console.warn('VelvetFloat parameter image trial status failed:', error);
      } finally {
        if (dialog.isConnected && dialog.open) {
          dialog._pfhIntroLoading = false;
          dialog.innerHTML = parameterEntryIntroHtml(dialog._pfhIntroStatus, false, dialog._pfhIntroError);
        }
      }
    }

    function openEntryIntro(data, trigger) {
      if (!data || !data.sku) return false;
      if (context.hasParameterImageAccess && context.hasParameterImageAccess() && parameterEntryIntroCount() >= 3) return false;
      const existing = document.querySelector('dialog[data-parameter-image-entry-intro][open]');
      if (existing) { existing.focus(); return true; }
      ensureCloudUiModuleStyle(PANEL_ID + '-feature-intro-style', ['modules/parameter-image-layout.css']);
      const dialog = document.createElement('dialog');
      dialog.className = 'pfh-parameter-effect-intro';
      dialog.dataset.parameterImageEntryIntro = '';
      dialog.setAttribute('aria-labelledby', 'pfh-parameter-entry-intro-title');
      dialog._pfhIntroStatus = null;
      dialog._pfhIntroLoading = true;
      dialog._pfhIntroError = '';
      dialog._pfhAuthorizedVisitMarked = false;
      dialog.innerHTML = parameterEntryIntroHtml(null, true, '');
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog || event.target.closest('[data-effect-intro-close]')) { dialog.close(); return; }
        if (event.target.closest('[data-parameter-entry-retry]')) { refreshParameterEntryIntro(dialog, data, trigger); return; }
        if (event.target.closest('[data-parameter-entry-upgrade]')) {
          dialog.close();
          if (!context.openProUpgrade?.(trigger) && context.showToast) context.showToast('暂时无法打开 Pro 权益预览。');
          return;
        }
        if (event.target.closest('[data-parameter-entry-start]')) {
          const status = dialog._pfhIntroStatus;
          if (!status) return;
          const trial = !status.hasAccess;
          if (!status.hasAccess && !status.canExport) {
            if (context.openProUpgrade) context.openProUpgrade(trigger);
            dialog.close();
            return;
          }
          dialog.close();
          if (context.openParameterImage) context.openParameterImage(data, trial, trigger);
        }
      });
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
      }, { once: true });
      applyThemeToPortal(dialog);
      document.body.appendChild(dialog);
      dialog.showModal();
      refreshParameterEntryIntro(dialog, data, trigger);
      return true;
    }

    function openEffectIntro(data, trigger) {
      const existing = document.querySelector('.pfh-parameter-effect-intro:not([data-size-image-trial])[open]');
      if (existing) { existing.focus(); return; }
      const dialog = document.createElement('dialog');
      dialog.className = 'pfh-parameter-effect-intro';
      dialog.setAttribute('aria-labelledby', 'pfh-effect-intro-title');
      const accessNow = () => Boolean(context.hasEffectImageAccess && context.hasEffectImageAccess());
      const loadingNow = () => Boolean(context.isEffectImageAccessLoading && context.isEffectImageAccessLoading());
      let permissionError = false;
      const render = () => {
        dialog.innerHTML = effectIntroHtml(accessNow(), loadingNow(), permissionError);
      };
      ensureCloudUiModuleStyle(PANEL_ID + '-feature-intro-style', ['modules/parameter-image-layout.css']);
      render();
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog || event.target.closest('[data-effect-intro-close]')) { dialog.close(); return; }
        if (event.target.closest('[data-effect-intro-try]')) {
          dialog.close();
          processFile(null, data, { fromEffect: true, trigger });
          return;
        }
        if (event.target.closest('[data-effect-intro-upgrade]')) {
          dialog.close();
          if (!context.openProUpgrade?.(trigger) && context.showToast) context.showToast('暂时无法打开 Pro 权益预览。');
          return;
        }
        if (event.target.closest('[data-effect-intro-retry]')) {
          permissionError = false;
          render();
          Promise.resolve(context.refreshEffectImageAccess && context.refreshEffectImageAccess()).then((resolved) => {
            if (!dialog.isConnected || !dialog.open) return;
            permissionError = resolved === false && loadingNow();
            if (accessNow() && !loadingNow()) markEffectIntroSeen();
            render();
          }).catch(() => {
            if (dialog.isConnected && dialog.open) { permissionError = true; render(); }
          });
        }
      });
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
      }, { once: true });
      applyThemeToPortal(dialog);
      document.body.appendChild(dialog);
      dialog.showModal();
      if (accessNow() && !loadingNow()) markEffectIntroSeen();
      if (context.refreshEffectImageAccess && (loadingNow() || !accessNow())) {
        Promise.resolve(context.refreshEffectImageAccess()).then((resolved) => {
          if (!dialog.isConnected || !dialog.open) return;
          permissionError = resolved === false && loadingNow();
          if (accessNow() && !loadingNow()) markEffectIntroSeen();
          render();
        }).catch(() => {
          if (dialog.isConnected && dialog.open) { permissionError = true; render(); }
        });
      }
    }

    function isParameterPngFile(file) {
      return Boolean(file && (/\.(?:png|jpe?g|webp)$/i.test(file.name || '') || /^image\/(?:png|jpeg|webp)$/i.test(file.type || '')));
    }

    function removeConnectedWhiteBackground(pixels, width, height) {
      // Only erase near-white pixels reachable from the frame. Interior white
      // printing stays opaque; never apply a global white-to-alpha filter.
      const count = width * height;
      const visited = new Uint8Array(count);
      const queue = new Uint32Array(count);
      let head = 0, tail = 0;
      const visit = (index) => {
        if (visited[index]) return;
        visited[index] = 1;
        const offset = index * 4;
        const low = Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]);
        const high = Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2]);
        if (pixels[offset + 3] <= 12 || (low >= 248 && high - low <= 7)) queue[tail++] = index;
      };
      for (let x = 0; x < width; x += 1) { visit(x); visit((height - 1) * width + x); }
      for (let y = 0; y < height; y += 1) { visit(y * width); visit(y * width + width - 1); }
      while (head < tail) {
        const index = queue[head++];
        pixels[index * 4 + 3] = 0;
        const x = index % width;
        if (x > 0) visit(index - 1);
        if (x + 1 < width) visit(index + 1);
        if (index >= width) visit(index - width);
        if (index + width < count) visit(index + width);
      }
      const removed = tail;
      // JPEG grain can leave isolated near-white flecks after the flood. They
      // must not become the extrema used for product measurement.
      visited.fill(0);
      for (let seed = 0; seed < count; seed += 1) {
        if (visited[seed] || pixels[seed * 4 + 3] <= 12) continue;
        head = 0; tail = 1; queue[0] = seed; visited[seed] = 1;
        while (head < tail) {
          const index = queue[head++], x = index % width, y = Math.floor(index / width);
          for (let yy = Math.max(0, y - 1); yy <= Math.min(height - 1, y + 1); yy += 1) {
            for (let xx = Math.max(0, x - 1); xx <= Math.min(width - 1, x + 1); xx += 1) {
              const next = yy * width + xx;
              if (!visited[next] && pixels[next * 4 + 3] > 12) { visited[next] = 1; queue[tail++] = next; }
            }
          }
        }
        if (tail < count * .0003) for (let i = 0; i < tail; i += 1) pixels[queue[i] * 4 + 3] = 0;
      }
      return removed;
    }

    async function prepareParameterImageFile(file, mode) {
      const url = URL.createObjectURL(file);
      try {
        const imageError = mode === 'effect-source'
          ? 'PLM 商品图已下载，但无法解码为有效图片；可能源图数据损坏或格式与响应类型不一致。请重新获取 SKU 图片或手动导入。'
          : mode === 'cutout-result'
            ? 'AI 抠图结果已下载，但浏览器无法解码；服务返回的数据可能损坏，请重试。'
            : '所选图片无法解码，请重新导出为 PNG、JPG 或 WebP。';
        const image = await loadImage(url, imageError);
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = imageData.data;
        let transparent = 0;
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i] <= 12) transparent += 1;
        if (transparent > canvas.width * canvas.height * .01) return file;
        if (mode === 'effect-source') return null;
        if (mode === 'cutout-result') throw new Error('AI 抠图结果没有可用的透明背景，请重试或手动导入。');
        const removed = removeConnectedWhiteBackground(pixels, canvas.width, canvas.height);
        if (removed < canvas.width * canvas.height * .01) throw new Error('未识别到白色背景，请上传白底图或透明 PNG。');
        ctx.putImageData(imageData, 0, 0);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('白底图处理失败，请重试。');
        return new File([blob], 'parameter-source.png', { type: 'image/png' });
      } finally { URL.revokeObjectURL(url); }
    }

    function rejectParameterImage(data) {
      const session = ensureSession(data);
      session.error = parameterImageFormatHint;
      context.render();
      if (context.showToast) context.showToast(parameterImageFormatHint);
    }

    async function verifyParameterImageAccess(fromEffect, trialSku) {
      if (!fromEffect && context.isParameterImageTrialActive && context.isParameterImageTrialActive()
        && !(context.hasParameterImageAccess && context.hasParameterImageAccess())) {
        if (!context.fetchParameterImageTrialStatus) return false;
        const trialStatus = await context.fetchParameterImageTrialStatus(trialSku || '');
        if (trialStatus.hasAccess) return true;
        return Boolean(trialStatus.eligible && trialStatus.canUseSku);
      }
      const refresh = fromEffect ? context.refreshEffectImageAccess : context.refreshParameterImageAccess;
      const isGranted = fromEffect ? context.hasEffectImageAccess : context.hasParameterImageAccess;
      if (typeof refresh !== 'function' || typeof isGranted !== 'function') return false;
      const resolved = await refresh({ force: true });
      return resolved === true && Boolean(isGranted()) &&
        (!fromEffect || !Boolean(context.isEffectImageAccessLoading && context.isEffectImageAccessLoading()));
    }

    async function processFile(file, data, options) {
      const session = ensureSession(data);
      const fromEffect = Boolean(options && options.fromEffect);
      if (session.busy) return;
      if (!fromEffect && !isParameterPngFile(file)) { rejectParameterImage(data); return; }
      session.busy = true;
      session.error = '';
      if (fromEffect && context.addLog) context.addLog('info', '开始用 SKU 效果图生成参数图', String(data.sku || ''));
      context.render(data.sku);
      const needsAccessCheck = fromEffect || typeof context.refreshParameterImageAccess === 'function';
      if (needsAccessCheck) {
        let allowed = false;
        try { allowed = await verifyParameterImageAccess(fromEffect, data && data.sku); } catch (_) { allowed = false; }
        if (!allowed) {
          session.busy = false;
          session.error = fromEffect ? 'SKU 效果图自动生成需要有效的 Pro 权限。'
            : context.isParameterImageTrialActive && context.isParameterImageTrialActive()
              ? '参数图体验最多支持 3 个不同 SKU；新 SKU 额度已用完。'
              : '当前方案暂不包含手动参数图权限。';
          if (context.addLog) context.addLog('warn', '参数图生成已停止，权限检查未通过', 'SKU ' + String(data && data.sku || ''));
          if (context.showToast) context.showToast(session.error);
          context.render(data.sku);
          if (context.openProUpgrade) context.openProUpgrade(options && options.trigger);
          return;
        }
      }
      let prepared;
      let stage = fromEffect ? '读取 PLM 商品图' : '读取本地图片';
      try {
        if (fromEffect) {
          file = await context.loadEffectImage(data);
          stage = '解码 PLM 商品图';
        }
        prepared = await prepareParameterImageFile(file, fromEffect ? 'effect-source' : 'manual');
        if (!prepared) {
          stage = 'AI 抠图';
          context.render(data.sku);
          if (fromEffect) {
            const ownerKey = effectCutoutOwnerKey(data);
            let sourceHash = '';
            try { if (ownerKey) sourceHash = await fingerprintEffectImage(file); } catch (error) {
              if (context.addLog) context.addLog('warn', 'SKU 效果图缓存校验失败，将重新抠图', String(error && error.message || error));
            }
            const cachedUrl = getEffectCutoutCache(ownerKey, sourceHash);
            let cutout;
            if (!await verifyParameterImageAccess(true)) {
              throw Object.assign(new Error('Pro 权限已到期或被收回，已停止 SKU 效果图生成。'), { effectPermissionDenied: true });
            }
            try { cutout = await context.cutoutEffectImage(file, cachedUrl); } catch (error) {
              if (cachedUrl) deleteEffectCutoutCache(ownerKey, sourceHash);
              throw error;
            }
            if (!await verifyParameterImageAccess(true)) {
              if (cutout && cutout.url) deleteEffectCutoutCache(ownerKey, sourceHash);
              throw Object.assign(new Error('Pro 权限已到期或被收回，已停止 SKU 效果图生成。'), { effectPermissionDenied: true });
            }
            stage = '解码 AI 抠图结果';
            try {
              prepared = await prepareParameterImageFile(cutout && cutout.file || cutout, 'cutout-result');
            } catch (error) {
              if (!cutout || !cutout.cacheHit) throw error;
              deleteEffectCutoutCache(ownerKey, sourceHash);
              if (context.addLog) context.addLog('warn', '已缓存的抠图结果不可用，正在重新抠图', String(error && error.message || error));
              stage = 'AI 抠图';
              cutout = await context.cutoutEffectImage(file, '');
              stage = '解码 AI 抠图结果';
              prepared = await prepareParameterImageFile(cutout && cutout.file || cutout, 'cutout-result');
            }
            if (cutout && cutout.cacheHit && context.addLog) context.addLog('info', '复用已缓存的 SKU 效果图抠图结果', String(data.sku || ''));
            if (cutout && cutout.cacheMissReason && context.addLog) context.addLog('warn', '缓存的抠图链接已失效，已重新执行抠图', String(cutout.cacheMissReason));
            if (cutout && cutout.url && sourceHash) setEffectCutoutCache(ownerKey, sourceHash, cutout.url);
          } else {
            const cutout = await context.cutoutEffectImage(file);
            stage = '解码 AI 抠图结果';
            prepared = await prepareParameterImageFile(cutout && cutout.file || cutout, 'cutout-result');
          }
        }
      } catch (error) {
        session.error = String(error && error.message || error);
        session.busy = false;
        if (context.addLog) context.addLog('error', fromEffect ? 'SKU 效果图生成参数图失败' : '本地图片载入参数图失败', 'SKU ' + String(data && data.sku || '') + ' · 阶段：' + stage + ' · ' + session.error);
        if (context.showToast) context.showToast(session.error);
        context.render(data.sku);
        if (error && error.effectPermissionDenied && context.openProUpgrade) context.openProUpgrade(options && options.trigger);
        return;
      }
      if (fromEffect) {
        let stillAllowed = false;
        try { stillAllowed = await verifyParameterImageAccess(true); } catch (_) { stillAllowed = false; }
        if (!stillAllowed) {
          session.busy = false;
          session.error = 'Pro 权限已到期或被收回，已停止 SKU 效果图生成。';
          if (context.showToast) context.showToast(session.error);
          context.render(data.sku);
          if (context.openProUpgrade) context.openProUpgrade(options && options.trigger);
          return;
        }
      }
      if (fromEffect) {
        data = context.latestData(data);
        session.singleBottle = Boolean(data.singleBottle);
        for (const [key, value] of Object.entries(parameterFields(data))) {
          if (!session.fields[key] && !session.editedFields.has(key)) session.fields[key] = value;
        }
      }
      const editorWasOpen = session.editorOpen;
      session.file = prepared; session.fileName = file.name; session.showSide = null; session.showSideOverride = false; session.frontAxisOverride = false;
      session.analysis = null;
      session.productResult = '';
      session.englishResult = '';
      session.topologyApplied = false; session.topologyRuleVersion = ''; session.topologyMessage = '';
      session.editorImage = null;
      session.editorSourceUrl = '';
      session.editorOpen = false;
      session.editorDragging = null;
      session.editorMountToken += 1;
      session.editorStatus = '';
      session.editorLoadError = '';
      session.editorLogs = [];
      session.editorLastDrawKey = '';
      if (session.editorResizeObserver) {
        try { session.editorResizeObserver.disconnect(); } catch (_) {}
        session.editorResizeObserver = null;
      }
      session.manualPoints = { box: [], product: [] };
      session.manualLineTypes = { box: [], product: [] };
      session.manualLineLayouts = { box: [], product: [] };
      session.manualPointHistory = [];
      session.manualAutoInitialized = false;
      const oldEditor = editorWasOpen && document.getElementById(editorOverlayId);
      if (oldEditor) {
        oldEditor.remove();
        document.documentElement.style.overflow = editorPreviousRootOverflow;
        document.documentElement.classList.remove('pfh-parameter-editor-open');
      }
      if (!session.fields.englishName && !session.editedFields.has('englishName')) {
        context.render(data.sku);
        try { await applyExtraData(data, session); } catch (_) {}
      }
      if (fromEffect && !await verifyParameterImageAccess(true)) {
        session.busy = false;
        session.error = 'Pro 权限已到期或被收回，已停止 SKU 效果图生成。';
        if (context.showToast) context.showToast(session.error);
        context.render(data.sku);
        if (context.openProUpgrade) context.openProUpgrade(options && options.trigger);
        return;
      }
      await regenerate(data, options);
      if (!fromEffect && session.productResult && session.englishResult
        && context.isParameterImageTrialActive && context.isParameterImageTrialActive()
        && context.recordParameterImageTrialSku) {
        try {
          const usage = await context.recordParameterImageTrialSku(data.sku);
          if (!usage || !usage.allowed) {
            session.productResult = '';
            session.englishResult = '';
            session.error = '参数图免费体验最多支持 3 个不同 SKU；额度已用完。';
            if (context.showToast) context.showToast(session.error);
            if (context.openProUpgrade) context.openProUpgrade(options && options.trigger);
            context.render(data.sku);
            return;
          }
        } catch (error) {
          session.productResult = '';
          session.englishResult = '';
          session.error = '暂时无法确认参数图 SKU 体验额度，请联网后重试。';
          if (context.showToast) context.showToast(session.error);
          console.warn('VelvetFloat parameter image trial SKU sync failed:', error);
          context.render(data.sku);
          return;
        }
      }
      if (fromEffect && !await verifyParameterImageAccess(true)) {
        session.productResult = '';
        session.englishResult = '';
        session.busy = false;
        session.error = 'Pro 权限已到期或被收回，生成结果已收起。';
        if (context.addLog) context.addLog('warn', 'SKU 效果图生成结果已收起', 'SKU ' + String(data && data.sku || ''));
        if (context.showToast) context.showToast(session.error);
        context.render(data.sku);
        if (context.openProUpgrade) context.openProUpgrade(options && options.trigger);
        return;
      }
      if (session.productResult && session.englishResult && !session.error && context.showToast) {
        context.showToast('已生成产品尺寸图和英文参数图。');
      }
      if (fromEffect && session.productResult && session.englishResult && context.addLog) {
        context.addLog('info', 'SKU 效果图已生成参数图', 'SKU ' + String(data && data.sku || ''));
      }
    }

    async function applyExtraData(data, session) {
      const extra = await context.collectExtra(data.sku);
      if (hasEntryProductName(data)) {
        session.fields.englishName = 'Dietary Supplement';
      } else {
        if (extra && extra.englishName) session.fields.englishName = sanitizeEnglishName(extra.englishName, data && data.brand);
        if (!session.fields.englishName) session.fields.englishName = extractEnglishName(extra && extra.liveData || data);
      }
      if (extra && extra.liveData) {
        const live = extra.liveData;
        if (live.netContent) session.fields.netContent = live.netContent;
        if (live.grossWeight) session.fields.grossWeight = live.grossWeight;
      }
      if (!session.featuresDirty) session.fields.features = matchFeature(data, session.fields.englishName);
    }

    async function refreshData(data) {
      const session = ensureSession(data);
      if (session.busy) return;
      session.busy = true; session.error = ''; context.render();
      try {
        await applyExtraData(data, session);
        if (session.file) await regenerate(data);
      } catch (error) { session.error = '英文产品名读取失败，请手动填写。'; }
      finally { session.busy = false; context.render(); }
    }

    async function save(data) {
      const session = ensureSession(data);
      const outputs = [
        { name: '尺寸.jpg', url: session.productResult },
        { name: '英文参数图.jpg', url: session.englishResult },
      ].filter((item) => item.url);
      if (!outputs.length || session.saving) return;
      const hasAccess = Boolean(context.hasParameterImageAccess && context.hasParameterImageAccess());
      const trialActive = Boolean(context.isParameterImageTrialActive && context.isParameterImageTrialActive());
      if (!hasAccess && !trialActive) {
        context.showToast('请先查看参数图说明并开始体验，或开通对应权限。');
        if (context.openProUpgrade) context.openProUpgrade();
        return;
      }
      session.saving = true;
      context.render(data.sku);
      let reservation = null;
      let saved = false;
      try {
        if (!hasAccess && trialActive && context.reserveParameterImageTrialExport) {
          try { reservation = await context.reserveParameterImageTrialExport(data.sku); }
          catch (error) {
            context.showToast('暂时无法确认本 SKU 的导出额度，请联网后重试。');
            console.warn('VelvetFloat parameter image trial reservation failed:', error);
            return;
          }
          if (!reservation || !reservation.allowed) {
            context.showToast('当前 SKU 的 3 次导出额度已用完，升级 Pro 后可继续导出。');
            if (context.openProUpgrade) context.openProUpgrade();
            return;
          }
          if (reservation.bypassed) reservation = null;
        }
        if (typeof context.saveImageFiles === 'function') {
          try {
            const result = await context.saveImageFiles(outputs.map((item) => ({ name: item.name, dataUrl: item.url })));
            if (result && result.cancelled) return;
            if (result && result.mode === 'unsupported') {
              context.showToast('当前浏览器不支持文件夹批量保存，请使用最新版 Chrome 或 Edge。');
              return;
            }
            saved = true;
            context.showToast('已保存参数图 JPG（本次两张图合计 1 次导出）');
          } catch (error) {
            saved = Number(error && error.savedCount) > 0;
            if (!error || error.name !== 'AbortError') context.showToast('保存失败');
          }
        } else {
          const picker = context.getSaveFilePicker();
          if (!picker) {
            context.showToast('当前浏览器不支持另存为，请使用最新版 Chrome。');
            return;
          }
          let savedCount = 0;
          try {
            for (const output of outputs) {
              const handle = await picker({ suggestedName: output.name, types: [{ description: 'JPEG Image', accept: { 'image/jpeg': ['.jpg', '.jpeg'] } }] });
              const writable = await handle.createWritable();
              await writable.write(await (await fetch(output.url)).blob());
              await writable.close();
              savedCount += 1;
            }
            saved = savedCount > 0;
            context.showToast('已保存参数图 JPG（本次两张图合计 1 次导出）');
          } catch (error) {
            saved = savedCount > 0;
            if (!error || error.name !== 'AbortError') context.showToast('保存失败');
          }
        }
      } finally {
        if (reservation && context.finishParameterImageTrialExport) {
          try {
            const usage = await context.finishParameterImageTrialExport(reservation, saved);
            if (saved && usage && usage.allowed) context.showToast('本 SKU 还可导出 ' + Number(usage.exportsRemaining || 0) + ' 次。');
          } catch (error) {
            console.warn('VelvetFloat parameter image trial export sync failed:', error);
            if (saved) context.showToast('图片已保存，但额度同步失败；请保持联网后再保存下一次。');
          }
        }
        session.saving = false;
        context.render(data.sku);
      }
    }

    function handleEditorAction(action, target, data) {
      const session = ensureSession(data);
      if (action === 'parameter-editor-close') {
        closeManualEditor(session, 'button');
        return true;
      }
      if (action === 'parameter-editor-target-mode') {
        const requested = String(target && target.getAttribute('data-target-mode') || 'auto');
        if (!['auto', 'box', 'product'].includes(requested)) return true;
        session.manualTargetMode = requested;
        session.editorStatus = requested === 'auto'
          ? '已恢复自动判断纸盒/产品'
          : '下一条尺寸边将手动归入“' + (requested === 'box' ? '纸盒' : '产品') + '”';
        editorLog(session, '切换标注对象模式', { mode: requested });
        renderManualEditor(data);
        return true;
      }
      if (action === 'parameter-editor-line-type') {
        const current = target && target.getAttribute('data-object') === 'product' ? 'product' : 'box';
        const lineIndex = Number(target && target.getAttribute('data-line-index'));
        const requested = String(target && target.getAttribute('data-dimension') || 'auto');
        const allowed = manualDimensionTypes(current);
        if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= completedManualLines(session, current)) return true;
        if (requested === 'auto') session.manualLineTypes[current][lineIndex] = '';
        else if (allowed.includes(requested)) {
          session.manualLineTypes[current] = Array.from({ length: allowed.length }, (_, index) => {
            const type = session.manualLineTypes[current][index] || '';
            return index !== lineIndex && type === requested ? '' : type;
          });
          session.manualLineTypes[current][lineIndex] = requested;
        }
        const effective = autoAssignedManualTypes(session, current);
        session.editorStatus = '第' + (lineIndex + 1) + '条边已' + (requested === 'auto' ? '恢复智能识别：' : '校准为：') + manualDimensionLabel(effective[lineIndex]);
        editorLog(session, '校准尺寸边', { target: current, line: lineIndex + 1, dimension: requested });
        renderManualEditor(data);
        return true;
      }
      if (action === 'parameter-editor-undo') {
        const result = undoLastManualPoint(session);
        editorLog(session, '撤销最近标注点', { target: result.target, removed: Boolean(result.removed), remaining: result.target ? session.manualPoints[result.target].length : 0 });
        renderManualEditor(data);
        return true;
      }
      if (action === 'parameter-editor-reset') {
        const removedCount = session.manualPoints.box.length + session.manualPoints.product.length;
        session.manualPoints = { box: [], product: [] };
        session.manualLineTypes = { box: [], product: [] };
        session.manualLineLayouts = { box: [], product: [] };
        session.manualPointHistory = [];
        session.manualAutoInitialized = true;
        session.editorStatus = '标注已全部清空，可重新直接画线';
        editorLog(session, '清空自动尺寸线', { removedCount });
        renderManualEditor(data);
        return true;
      }
      if (action === 'parameter-editor-retry') {
        session.editorImage = null;
        session.editorLastDrawKey = '';
        session.editorLoadError = '';
        session.editorStatus = '正在重新读取底图…';
        editorLog(session, '用户要求重新载入底图');
        renderManualEditor(data);
        return true;
      }
      if (action === 'parameter-editor-apply') {
        const incomplete = ['box', 'product'].find((key) => session.manualPoints[key].length && !completeManualPath(session, key));
        if (incomplete) { context.showToast((incomplete === 'box' ? '纸盒' : '产品') + '尺寸边还没有标完整。'); return true; }
        if (!completeManualPath(session, 'box') && !completeManualPath(session, 'product')) { context.showToast('请先完成纸盒或产品的独立尺寸边。'); return true; }
        editorLog(session, '应用手动尺寸边', {
          boxPoints: session.manualPoints.box.length,
          productPoints: session.manualPoints.product.length,
          boxTypes: autoAssignedManualTypes(session, 'box'),
          productTypes: autoAssignedManualTypes(session, 'product'),
        });
        closeManualEditor(session, 'apply');
        regenerate(data);
        return true;
      }
      return false;
    }

    function handleAction(action, target, data) {
      if (action === 'parameter-image-pick') { const input = document.querySelector('#' + context.panelId + ' .pfh-parameter-file'); if (input) input.click(); return true; }
      if (action === 'parameter-image-use-effect') {
        const hasAccess = Boolean(context.hasEffectImageAccess && context.hasEffectImageAccess());
        const accessLoading = Boolean(context.isEffectImageAccessLoading && context.isEffectImageAccessLoading());
        if (!hasAccess || accessLoading || !hasSeenEffectIntro()) { openEffectIntro(data, target); return true; }
        if (data && data.sku) processFile(null, data, { fromEffect: true, trigger: target });
        return true;
      }
      if (action === 'parameter-image-refresh-data') { refreshData(data); return true; }
      if (action === 'parameter-image-save') { save(data); return true; }
      if (action === 'parameter-editor-open') { openManualEditor(data); return true; }
      if (/^parameter-editor-/.test(action)) return handleEditorAction(action, target, data);
      return false;
    }

    function handleInput(event, data) {
      if (!event.target.classList.contains('pfh-parameter-field')) return false;
      const key = event.target.getAttribute('data-field');
      const session = ensureSession(data);
      session.fields[key] = event.target.value;
      session.editedFields.add(key);
      if (key === 'features') session.featuresDirty = true;
      return true;
    }

    function handleChange(event, data) {
      const session = ensureSession(data);
      if (event.target.classList.contains('pfh-parameter-file')) { const file = event.target.files && event.target.files[0]; if (file) processFile(file, data); event.target.value = ''; return true; }
      if (event.target.classList.contains('pfh-parameter-side')) { session.showSide = Boolean(event.target.checked); session.showSideOverride = true; if (session.file && !session.busy) regenerate(data); return true; }
      if (event.target.name === 'pfh-parameter-front') { session.frontIsLength = event.target.value === 'length'; session.frontAxisOverride = true; session.showSide = null; if (session.file && !session.busy) regenerate(data); return true; }
      if (event.target.classList.contains('pfh-parameter-field')) { if (session.file && !session.busy) regenerate(data); return true; }
      return false;
    }

    function handleDrop(files, data, options) {
      const candidates = Array.from(files || []).filter(Boolean);
      const file = candidates.find(isParameterPngFile);
      if (!file) {
        if (candidates.length) rejectParameterImage(data);
        return;
      }
      if (candidates.some((item) => /^image\//i.test(item.type || '') && !isParameterPngFile(item)) && context.showToast) {
        context.showToast('已读取图片；不支持的格式已忽略，请使用 JPG、PNG 或 WebP。');
      }
      processFile(file, data, options);
    }

    async function generateBridgeAssets(data, imageDataUrl) {
      const sku = String(data && data.sku || '');
      if (!sku) throw new Error('参数图任务缺少 SKU');
      if (!/^data:image\/png;base64,/i.test(String(imageDataUrl || ''))) throw new Error('本地透明.png 数据无效');
      const response = await fetch(imageDataUrl);
      const blob = await response.blob();
      if (!blob.size) throw new Error('本地透明.png 为空');
      if (sessions[sku]?.busy) throw new Error('当前 SKU 正在生成参数图，请稍后重试。');
      delete sessions[sku];
      const file = new File([blob], '透明.png', { type: 'image/png' });
      await processFile(file, data);
      const session = ensureSession(data);
      if (session.error && (!session.productResult || !session.englishResult)) throw new Error(session.error);
      if (!session.productResult || !session.englishResult) throw new Error('浮绒参数图生成失败');
      return {
        englishDataUrl: session.englishResult,
        sizeDataUrl: session.productResult,
      };
    }

    return { viewHtml, handleAction, handleInput, handleChange, handleDrop, loadRules, openEntryIntro, generateBridgeAssets };
  }
