  // SKU00064102 established this template. Add new layouts as separate rules
  // once a matching carton and/or label has been reviewed.
  const PRODUCT_DEVELOPMENT_ROLL_ON_PSD_FIELDS = [
    ['name', '英文品名'], ['translations', '多语言品名'], ['net', '净含量'],
    ['ingredients', '成分表', ['carton', 'amz-herbal-body-cream-batch-label']],
    ['directions', '使用方法', ['carton', 'amz-herbal-body-cream-batch-label']],
    ['warnings', '警示语', ['carton', 'amz-herbal-body-cream-batch-label']],
    ['safeUse', '安全使用提示', 'carton'],
    ['shelfLife', '保质期', ['carton', 'amz-herbal-body-cream-batch-label']],
    ['email', '联系邮箱', ['carton', 'amz-herbal-body-cream-batch-label']],
    ['mfg', '生产日期'], ['exp', '到期日期'], ['batchNumber', '批次号'],
    ['origin', '产地'], ['distributor', '经销商'], ['address', '经销商地址'],
    ['eu', '欧代 EU REP'], ['uk', '英代 UK REP'], ['us', '美代 US REP'],
  ];

  // This carton keeps its product name and copy in separate visible text layers.
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_TEMPLATES = [
    {
      id: 'amz-eye-serum-carton-inner-card',
      label: 'AMZ 日夜双效眼部精华纸盒（内卡）',
      type: 'carton',
      fileName: /纸盒.*内卡/i,
      markers: [
        /PRODUCT\s+NAME\s*:/i,
        /ACTIVE\s+INGREDIENTS?\s*:/i,
        /INACTIVE\s+INGREDIENTS?\s*:/i,
        /DIRECTIONS\s*:/i,
        /WARNINGS?\s*:/i,
        /DISTRIBUTED\s+BY\s*:/i,
        /ADDRESS\s*:/i,
        /MADE\s+IN\s+CHINA/i,
        /SHELF\s+LIFE\s*:/i,
      ],
    },
    {
      id: 'amz-herbal-body-cream-batch-label',
      label: 'AMZ 身体护理霜批次标签（20.5×2.6cm）',
      type: 'label',
      markers: [
        /PRODUCT\s+NAME\s*:/i,
        /FUNCTIONS\s*\|\s*FUNKTIONEN\s*\|\s*FONCTIONS/i,
        /INGREDIENTS?\s*:/i,
        /DIRECTIONS\s+OF\s+SAFE\s+USE\s*:/i,
        /WARNINGS?\s*:/i,
        /MFG\s*:/i,
        /EXP\s*:/i,
        /BATCH\s+NUMBER\s*[：:]?/i,
      ],
    },
  ];

  function productDevelopmentPsdReviewNormalize(text) {
    return String(text || '').normalize('NFC').replace(/\s+/gu, ' ').trim();
  }

  function productDevelopmentPsdReviewNameList(value) {
    return String(value || '').split(/[;；]/).map((name) => name.trim()).filter(Boolean);
  }

  function productDevelopmentPsdReviewIngredients(value) {
    // Preserve INCI locants such as 1,2-HEXANEDIOL and commas inside parentheses.
    const items = [];
    let start = 0;
    let depth = 0;
    for (let index = 0; index < value.length; index++) {
      const char = value[index];
      if (char === '(') depth++;
      if (char === ')') depth = Math.max(0, depth - 1);
      if (depth || !/[,，、;；\n]/.test(char)) continue;
      if (char === ',' && /\d/.test(value[index - 1] || '') && /\d/.test(value[index + 1] || '')) continue;
      items.push(value.slice(start, index).trim());
      start = index + 1;
    }
    return items.concat(value.slice(start).trim()).filter(Boolean);
  }

  function productDevelopmentPsdReviewBlocks(text) {
    const blocks = Object.create(null);
    let key = '';
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      const heading = /^(PRODUCT\s+NAME|ACTIVE\s+INGREDIENTS?|INACTIVE\s+INGREDIENTS?|INGREDIENTS?|DIRECTIONS(?:\s+OF\s+SAFE\s+USE)?|WARNINGS?|SHELF\s+LIFE|E[ -]?MAIL|DISTRIBUTED\s+BY|ADDRESS|MFG|EXP|BATCH\s+NUMBER)\s*[:：]\s*(.*)$/i.exec(line);
      if (heading) {
        key = heading[1].toUpperCase().replace(/\s+/g, ' ');
        blocks[key] = heading[2] || '';
        continue;
      }
      const net = line.match(/^(?:NET\s+(?:CONTENT|WT\.?)\s*[:：]?\s*)?(\d+(?:[.,]\d+)?\s*(?:ML|G|L|MG)\b.*?)(?=\s+MADE\s+IN\b|$)/i);
      const origin = line.match(/(?:^|\s)(MADE\s+IN\s+.+?)(?=\s+SHELF\s+LIFE\s*[:：]|$)/i);
      const shelfLife = line.match(/(?:^|\s)(SHELF\s+LIFE\s*[:：]\s*.+)$/i);
      if (net || origin || shelfLife) {
        if (net) blocks.net = net[1];
        if (origin) blocks.origin = origin[1];
        if (shelfLife) blocks['SHELF LIFE'] = shelfLife[1].replace(/^SHELF\s+LIFE\s*[:：]\s*/i, '').trim();
        key = '';
      } else if (key && line) {
        blocks[key] += (blocks[key] ? '\n' : '') + line;
      }
    }
    return blocks;
  }

  function productDevelopmentPsdReviewRepresentative(layers, role, company) {
    const marker = layers.find((layer) => layer.text.trim().toUpperCase() === role.toUpperCase());
    if (marker && marker.bounds) {
      const tag = marker.bounds;
      const height = Math.max(tag.bottom - tag.top, 1);
      const candidates = layers.filter((layer) => {
        const box = layer.bounds;
        return box && layer.text.split('\n').length >= 3 &&
          Math.abs(box.left - tag.left) <= height * 2 && box.top >= tag.bottom && box.top - tag.bottom <= height * 5;
      });
      if (candidates.length === 1) return candidates[0].text;
    }
    const expected = productDevelopmentPsdReviewNormalize(company).toLowerCase();
    return expected && layers.find((layer) => layer.text.includes('\n') &&
      productDevelopmentPsdReviewNormalize(layer.text.split('\n')[0]).toLowerCase() === expected)?.text || '';
  }

  function productDevelopmentPsdReviewReference(record) {
    const sections = new Map(record.sections.map((section) => [section.key, section]));
    const value = (key, heading) => {
      const text = copywritingSectionCopyValue(sections.get(key));
      return heading ? text.replace(heading, '').trim() : text;
    };
    const name = value('productName', /^PRODUCT\s+NAME\s*[:：]\s*/i).split('\n')[0];
    const names = productDevelopmentPsdReviewNameList((sections.get('functions')?.text || '').replace(/\n+/g, ';'));
    if (name && productDevelopmentPsdReviewMatches(names[0] || '', name, 'name')) names.shift();
    const ingredients = value('ingredients', /^INGREDIENTS?\s*[:：]\s*/i) ||
      [value('activeIngredients', /^ACTIVE\s+INGREDIENTS?\s*[:：]\s*/i),
        value('inactiveIngredients', /^INACTIVE\s+INGREDIENTS?\s*[:：]\s*/i)].filter(Boolean).join('\n');
    const reference = {
      name,
      translations: names.join('\n'),
      net: sections.get('netContent')?.text || '',
      ingredients: productDevelopmentPsdReviewIngredients(ingredients).join('\n'),
      directions: value('directions', /^DIRECTIONS(?:\s+OF\s+SAFE\s+USE)?\s*[:：]\s*/i),
      warnings: value('warning', /^WARNINGS?\s*[:：]\s*/i),
      safeUse: value('safeUse'),
      shelfLife: value('shelfLife', /^SHELF\s+LIFE\s*[:：]\s*/i),
      email: value('email', /^E[ -]?MAIL\s*[:：]\s*/i),
      origin: value('origin'),
      distributor: value('distributedBy', /^DISTRIBUTED\s+BY\s*[:：]\s*/i),
      address: value('address', /^ADDRESS\s*[:：]\s*/i),
      eu: value('euRep'),
      uk: value('ukRep'),
      us: value('usRep'),
    };
    if (reference.origin && !/^MADE\s+IN\b/i.test(reference.origin)) reference.origin = 'MADE IN ' + reference.origin;
    return reference;
  }

  function productDevelopmentPsdReviewExtract(layers, fileName, reference) {
    const candidates = layers.map((layer) => {
      const blocks = productDevelopmentPsdReviewBlocks(layer.text);
      const names = productDevelopmentPsdReviewNameList(layer.text.split('\n').find((line) => line.split(/[;；]/).length >= 5) || '');
      const cartonName = blocks['PRODUCT NAME']?.split('\n')[0] || '';
      const cartonEvidence = Boolean(blocks.INGREDIENTS || blocks['ACTIVE INGREDIENTS'] || blocks['INACTIVE INGREDIENTS']
        || blocks['DIRECTIONS OF SAFE USE'] || blocks.DIRECTIONS);
      const distributorBlock = /^(?:DISTRIBUTED\s+BY|ADDRESS)\s*[:：]/i.test(layer.text.trim());
      return { blocks, names, cartonName, cartonEvidence, distributorBlock };
    });
    const cartons = candidates.filter((item) => item.cartonName && item.cartonEvidence);
    const labels = candidates.filter((item) => item.names.length >= 5 && item.blocks.net &&
      (item.blocks['DISTRIBUTED BY'] || item.blocks.ADDRESS) && !item.cartonName && !item.cartonEvidence);
    const matchingTemplate = PRODUCT_DEVELOPMENT_PSD_REVIEW_TEMPLATES.find((template) => (!template.fileName || template.fileName.test(fileName))
      && template.markers.every((marker) => marker.test(layers.map((layer) => layer.text).join('\n'))));
    const templateProductNames = matchingTemplate && candidates.filter((item) => item.cartonName);
    const templateCopyEvidence = matchingTemplate && candidates.some((item) => item.cartonEvidence);
    const registeredTemplate = templateProductNames && templateProductNames.length === 1 && templateCopyEvidence && labels.length === 0
      ? {
        ...templateProductNames[0],
        blocks: candidates.reduce((merged, item) => {
          Object.entries(item.blocks).forEach(([key, value]) => {
            if (!value) return;
            if (!merged[key]) merged[key] = value;
            else if (/^(?:ACTIVE|INACTIVE) INGREDIENTS?$/.test(key)
              && productDevelopmentPsdReviewNormalize(merged[key]) !== productDevelopmentPsdReviewNormalize(value)) {
              merged[key] += '\n' + value;
            }
          });
          return merged;
        }, Object.create(null)),
      }
      : null;
    if (!registeredTemplate && cartons.length + labels.length !== 1) return null;
    const carton = registeredTemplate || cartons[0];
    const [label] = labels;
    const type = registeredTemplate ? matchingTemplate.type : carton ? 'carton' : 'label';
    if (!registeredTemplate && (type === 'label' && /纸盒|carton/i.test(fileName) || type === 'carton' && /标签|(?:^|\b)label\b/i.test(fileName))) return null;
    const { blocks, names } = carton || label;
    const activeIngredients = blocks['ACTIVE INGREDIENTS'] || blocks['ACTIVE INGREDIENT'] || '';
    const inactiveIngredients = blocks['INACTIVE INGREDIENTS'] || blocks['INACTIVE INGREDIENT'] || '';
    const ingredients = blocks.INGREDIENTS || blocks.INGREDIENT || [activeIngredients, inactiveIngredients].filter(Boolean).join('\n');
    // Some cartons keep the distributor panel in its own editable text layer.
    const distributorBlocks = carton ? candidates.filter((item) => item.distributorBlock) : [];
    const distributorValue = (key) => {
      if (blocks[key]) return blocks[key];
      const values = [...new Set(distributorBlocks.map((item) => item.blocks[key]).filter(Boolean))];
      return values.length === 1 ? values[0] : '';
    };
    const values = {
      name: carton ? carton.cartonName : names[0],
      translations: names.slice(1).join('\n'),
      net: blocks.net,
      origin: blocks.origin,
      distributor: distributorValue('DISTRIBUTED BY'),
      address: distributorValue('ADDRESS'),
      ingredients: ingredients && productDevelopmentPsdReviewIngredients(ingredients).join('\n'),
      directions: blocks['DIRECTIONS OF SAFE USE'] || blocks.DIRECTIONS,
      warnings: blocks.WARNING || blocks.WARNINGS,
      shelfLife: blocks['SHELF LIFE'],
      email: blocks['E-MAIL'] || blocks.EMAIL || blocks['E MAIL'],
      mfg: blocks.MFG,
      exp: blocks.EXP,
      batchNumber: blocks['BATCH NUMBER'],
      safeUse: layers.find((layer) => /^safe\s+use\s*\|/i.test(layer.text))?.text.match(/[:：]\s*([\s\S]+)/)?.[1]?.trim(),
    };
    for (const role of ['eu', 'uk', 'us']) {
      values[role] = productDevelopmentPsdReviewRepresentative(layers, role, reference[role]?.split('\n')[0]);
    }
    return { type, template: registeredTemplate ? matchingTemplate.label : '', templateId: registeredTemplate ? matchingTemplate.id : '', values };
  }

  function productDevelopmentPsdReviewComparable(value, field) {
    const normalize = (text) => productDevelopmentPsdReviewNormalize(text).replace(/[‐‑‒–—−]/g, '-').toLowerCase();
    if (field === 'email') {
      const addresses = String(value || '').match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi) || [];
      return addresses.map(normalize).sort().join('\n');
    }
    if (field === 'ingredients' || field === 'translations') return String(value || '').split('\n').map(normalize).filter(Boolean).join('\n');
    if (field === 'directions') {
      return String(value || '').split('\n').map((line) => normalize(line).replace(/^\s*\d+\s*[.)、]\s*/, '')).join('\n');
    }
    return normalize(value).replace(/\s*([,，])\s*/g, ',');
  }

  function productDevelopmentPsdReviewMatches(actual, expected, field) {
    if (field === 'net') {
      const units = (value) => Array.from(value.toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(fl\.?\s*oz\.?|ml|g|l|mg|oz\.?)\b/g),
        ([, amount, unit]) => ({ amount: Number(amount.replace(',', '.')), unit: unit.replace(/[.\s]/g, '') }));
      const target = units(expected);
      if (target.length) {
        const measured = units(actual);
        return target.every(({ unit, amount }) => {
          const sameUnit = measured.filter((item) => item.unit === unit);
          return sameUnit.length && sameUnit.every((item) => item.amount === amount);
        });
      }
    }
    return productDevelopmentPsdReviewComparable(actual, field) === productDevelopmentPsdReviewComparable(expected, field);
  }

  function productDevelopmentPsdReviewAssess(report, fileName, reference) {
    const extracted = productDevelopmentPsdReviewExtract(report.layers, fileName, reference);
    if (!extracted) return { ...report, type: '', rows: [] };
    const rows = PRODUCT_DEVELOPMENT_ROLL_ON_PSD_FIELDS.flatMap(([key, label, scope]) => {
      const scopes = scope ? Array.isArray(scope) ? scope : [scope] : [];
      if (scopes.length && !scopes.includes(extracted.type) && !scopes.includes(extracted.templateId)) return [];
      const actual = extracted.values[key] || '';
      const expected = reference[key] || '';
      if (!actual && !expected) return [];
      const status = !actual ? 'unread' : !expected ? 'reference' :
        productDevelopmentPsdReviewMatches(actual, expected, key) ? 'match' : 'difference';
      return [{ key, label, actual, expected, status }];
    });
    return { ...report, type: extracted.type, template: extracted.template, rows };
  }
