  const COPYWRITING_PARSER_RULE_CACHE_KEY = 'plm-floating-helper:copywriting-parser-rules:v1';
  const COPYWRITING_PARSER_RULE_CHECK_MS = 5 * 60 * 1000;
  const COPYWRITING_PARSER_CODE_VERSION = 21;
  const builtinCopywritingParserRules = compileCopywritingParserRules(BUILTIN_COPYWRITING_PARSER_RULES);
  const cachedCopywritingParserRules = loadCopywritingParserRules();
  let copywritingParserRules = cachedCopywritingParserRules?.rules || builtinCopywritingParserRules;
  let copywritingParserRulesCheckedAt = cachedCopywritingParserRules?.checkedAt || 0;
  let copywritingParserRulesRequest = null;

  function compileCopywritingParserRules(payload) {
    if (payload?.schemaVersion !== 1 || !Number.isSafeInteger(payload.version)
      || payload.version < BUILTIN_COPYWRITING_PARSER_RULES.version) throw new Error('不支持的文案解析规则版本');
    const compileGroup = (group) => Object.fromEntries(Object.keys(BUILTIN_COPYWRITING_PARSER_RULES[group]).map((key) => {
      const pattern = payload[group]?.[key];
      if (typeof pattern !== 'string' || !pattern.startsWith('^') || pattern.length > 256) throw new Error('文案解析规则无效：' + key);
      return [key, new RegExp(pattern, 'i')];
    }));
    return { version: String(payload.version), rowLabels: compileGroup('rowLabels'), headings: compileGroup('headings') };
  }

  function loadCopywritingParserRules() {
    try {
      const cached = typeof GM_getValue === 'function'
        ? GM_getValue(COPYWRITING_PARSER_RULE_CACHE_KEY, null)
        : JSON.parse(localStorage.getItem(COPYWRITING_PARSER_RULE_CACHE_KEY) || 'null');
      if (cached) return { rules: compileCopywritingParserRules(cached.payload), checkedAt: Math.min(Date.now(), Number(cached.checkedAt) || 0) };
    } catch (_) {}
    return null;
  }

  function getCopywritingParserVersion() {
    return String(Math.max(COPYWRITING_PARSER_CODE_VERSION, Number(copywritingParserRules.version) || 0));
  }

  async function refreshCopywritingParserRules() {
    const manifest = await cloudAssetRequest('/assets/manifest.json', 'json');
    const descriptor = manifest?.assets?.copywritingParserRules;
    const version = /^v1\/copywriting-parser-rules\/([1-9]\d*)\.json$/.exec(descriptor?.path || '')?.[1];
    if (!version || Number(version) < Number(copywritingParserRules.version) || !/^[a-f0-9]{64}$/i.test(descriptor.sha256 || '')) {
      throw new Error('云端文案解析规则清单无效');
    }
    const payload = JSON.parse(await fetchCloudAsset(descriptor, 'text'));
    if (String(payload?.version) !== version) throw new Error('云端文案解析规则版本不匹配');
    const rules = compileCopywritingParserRules(payload);
    return { payload, rules };
  }

  async function ensureCopywritingParserRules(force) {
    if (!force && (!hasCurrentPrivacyConsent() || Date.now() - copywritingParserRulesCheckedAt < COPYWRITING_PARSER_RULE_CHECK_MS)) return;
    if (!copywritingParserRulesRequest) {
      copywritingParserRulesRequest = withCopywritingTimeout(refreshCopywritingParserRules(), 4000, '文案解析规则读取')
        .then(({ payload, rules }) => {
          copywritingParserRules = rules;
          const saved = { payload, checkedAt: Date.now() };
          try {
            if (typeof GM_setValue === 'function') GM_setValue(COPYWRITING_PARSER_RULE_CACHE_KEY, saved);
            else localStorage.setItem(COPYWRITING_PARSER_RULE_CACHE_KEY, JSON.stringify(saved));
          } catch (_) {}
        })
        .finally(() => {
          copywritingParserRulesCheckedAt = Date.now();
          copywritingParserRulesRequest = null;
        });
    }
    try {
      await copywritingParserRulesRequest;
    } catch (error) {
      if (force) throw error;
    }
  }

  function isCopywritingDocxBuffer(arrayBuffer) {
    if (!arrayBuffer || arrayBuffer.byteLength < 4) return false;
    const bytes = new Uint8Array(arrayBuffer, 0, 4);
    return bytes[0] === 0x50 && bytes[1] === 0x4b;
  }

  async function parseCopywritingDocxRows(arrayBuffer) {
    const rules = copywritingParserRules;
    let xmlText = '';
    try {
      xmlText = await readDocxDocumentXmlNative(arrayBuffer);
      addLog('info', '产品文案：Word 原生解压成功', xmlText.length + ' 字符');
    } catch (nativeError) {
      addLog('warn', '产品文案：原生解压不可用，尝试 JSZip', formatErrorMessage(nativeError));
      const Zip = getLazyExternalRuntime('jszip') || await ensureLazyExternalScript('jszip').catch(() => null);
      if (!Zip) throw new Error('Word 解析组件未加载，且原生解压失败：' + formatErrorMessage(nativeError));
      const zip = await Zip.loadAsync(arrayBuffer, { checkCRC32: false, createFolders: false });
      const documentFile = zip.file('word/document.xml');
      if (!documentFile) throw new Error('Word 文件结构不完整');
      xmlText = await documentFile.async('string');
      addLog('info', '产品文案：JSZip 解压成功', xmlText.length + ' 字符');
    }
    const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('Word XML 解析失败');
    const rows = [];
    Array.from(xml.getElementsByTagNameNS('*', 'tr')).forEach((row) => {
      const cells = Array.from(row.children || []).filter((node) => node.localName === 'tc').map(copywritingCellLines);
      if (cells.length >= 2) rows.push(cells);
    });
    const fullText = rows
      .filter((cells) => !rules.rowLabels.contentNote.test(cleanCopywritingLine((cells[0] || []).join('')).replace(/\s+/g, '')))
      .map((cells) => [
        (cells[1] || []).map(cleanCopywritingLine).filter(Boolean).join('\n'),
        (cells[2] || []).map(cleanCopywritingLine).filter(Boolean).join('\n'),
      ].filter(Boolean).join('\n'))
      .filter(Boolean)
      .join('\n');
    return { rows, fullText: fullText.slice(0, 50000), rules };
  }

  async function readDocxDocumentXmlNative(arrayBuffer) {
    if (typeof DecompressionStream !== 'function') throw new Error('浏览器不支持原生 ZIP 解压');
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const readU16 = (offset) => view.getUint16(offset, true);
    const readU32 = (offset) => view.getUint32(offset, true);
    let eocd = -1;
    const start = Math.max(0, bytes.length - 65557);
    for (let offset = bytes.length - 22; offset >= start; offset -= 1) {
      if (readU32(offset) === 0x06054b50) {
        eocd = offset;
        break;
      }
    }
    if (eocd < 0) throw new Error('未找到 Word ZIP 目录');
    const entryCount = readU16(eocd + 10);
    let offset = readU32(eocd + 16);
    const decoder = new TextDecoder('utf-8');
    for (let index = 0; index < entryCount; index += 1) {
      if (offset + 46 > bytes.length || readU32(offset) !== 0x02014b50) throw new Error('Word ZIP 目录损坏');
      const compression = readU16(offset + 10);
      const compressedSize = readU32(offset + 20);
      const nameLength = readU16(offset + 28);
      const extraLength = readU16(offset + 30);
      const commentLength = readU16(offset + 32);
      const localOffset = readU32(offset + 42);
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
      offset += 46 + nameLength + extraLength + commentLength;
      if (name !== 'word/document.xml') continue;
      if (localOffset + 30 > bytes.length || readU32(localOffset) !== 0x04034b50) throw new Error('Word 正文位置无效');
      const localNameLength = readU16(localOffset + 26);
      const localExtraLength = readU16(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = bytes.slice(dataStart, dataStart + compressedSize);
      if (compression === 0) return decoder.decode(compressed);
      if (compression !== 8) throw new Error('Word 使用了不支持的压缩方式：' + compression);
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const inflated = await new Response(stream).arrayBuffer();
      return decoder.decode(new Uint8Array(inflated));
    }
    throw new Error('Word 中没有正文 XML');
  }

  function copywritingCellLines(cell) {
    const numbering = {};
    let previousNumberingKey = '';
    let previousWasNumbered = false;
    return Array.from(cell.getElementsByTagNameNS('*', 'p'))
      .map((paragraph) => {
        const text = Array.from(paragraph.querySelectorAll('*'))
          .filter((node) => ['t', 'noBreakHyphen', 'softHyphen', 'tab', 'br', 'cr'].includes(node.localName))
          .map((node) => {
            if (node.localName === 'noBreakHyphen' || node.localName === 'softHyphen') return '-';
            if (node.localName === 'tab') return '\t';
            if (node.localName === 'br' || node.localName === 'cr') return '\n';
            return node.textContent || '';
          })
          .join('');
        const numPr = Array.from(paragraph.children || []).find((node) => node.localName === 'pPr')
          && Array.from(Array.from(paragraph.children || []).find((node) => node.localName === 'pPr').children || [])
            .find((node) => node.localName === 'numPr');
        const numIdNode = numPr && Array.from(numPr.children || []).find((node) => node.localName === 'numId');
        const ilvlNode = numPr && Array.from(numPr.children || []).find((node) => node.localName === 'ilvl');
        const numId = numIdNode && numIdNode.getAttribute('w:val') || numIdNode && numIdNode.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'val') || '';
        const ilvl = ilvlNode && ilvlNode.getAttribute('w:val') || ilvlNode && ilvlNode.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'val') || '0';
        const numberingKey = numId && numId !== '0' ? numId + ':' + ilvl : '';
        let marker = '';
        if (numberingKey) {
          if (numberingKey !== previousNumberingKey || !previousWasNumbered) numbering[numberingKey] = 0;
          numbering[numberingKey] = (numbering[numberingKey] || 0) + 1;
          marker = /^\s*\d+[.)、]\s*/.test(text) ? '' : numbering[numberingKey] + '. ';
        }
        previousNumberingKey = numberingKey;
        previousWasNumbered = Boolean(numberingKey);
        return marker + text;
      })
      .map(cleanCopywritingLine)
      .filter(Boolean);
  }

  function normalizeCopywritingCompatibilityCharacters(value) {
    return String(value || '').replace(/[\u2010\u2011]/g, '-');
  }

  function cleanCopywritingLine(value) {
    return normalizeCopywritingCompatibilityCharacters(value).replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }

  function normalizeIngredientLocantHyphens(value) {
    return String(value || '').replace(/\b(\d+(?:\s*[,、]\s*\d+)+)\s*(?=[A-Za-z])/g, (_match, locants) => locants.replace(/\s*[,、]\s*/g, ',') + '-');
  }

  function splitCopywritingIngredientItems(value) {
    const text = String(value || '');
    const items = [];
    let current = '';
    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      let separator = /[\n、，;；]/.test(character);
      if (character === ',') {
        let before = index - 1;
        let after = index + 1;
        while (before >= 0 && /\s/.test(text[before])) before -= 1;
        while (after < text.length && /\s/.test(text[after])) after += 1;
        const isNumericLocant = before >= 0 && after < text.length
          && /\d/.test(text[before]) && /\d/.test(text[after]);
        separator = !isNumericLocant;
      }
      if (separator) {
        items.push(current);
        current = '';
      } else {
        current += character;
      }
    }
    items.push(current);
    return items;
  }

  function cleanCopywritingIngredientValue(lines, language) {
    let text = (lines || []).map(cleanCopywritingLine).filter(Boolean).join('\n').trim();
    if (!text) return '';
    if (language === 'chinese') {
      text = text.replace(/(?:非活性成分|活性成分|(?:中文)?成[分份]表|(?:中文)?成[分份])\s*[:：]?/gi, '、');
    } else {
      text = text.replace(/\b(?:(?:INACTIVE|ACTIVE)\s+)?INGREDIENTS?\s*[:：]?/gi, '、');
    }
    return splitCopywritingIngredientItems(text)
      .map((item) => normalizeIngredientLocantHyphens(cleanCopywritingLine(item).replace(/^[\s:：.。]+|[\s:：.。]+$/g, '')))
      .filter(Boolean)
      .join(language === 'english' ? ', ' : '、')
      .slice(0, 8000);
  }

  function normalizeCopywritingEnglishPunctuation(value) {
    return String(value || '').replace(/[，、。；：！？（）［］【】｛｝“”‘’｜／]/g, (character) => ({
      '，': ',', '、': ',', '。': '.', '；': ';', '：': ':', '！': '!', '？': '?',
      '（': '(', '）': ')', '［': '[', '］': ']', '【': '[', '】': ']',
      '｛': '{', '｝': '}', '“': '"', '”': '"', '‘': "'", '’': "'", '｜': '|', '／': '/',
    })[character] || character);
  }

  function hasSplitCopywritingIngredients(englishLines, chineseLines) {
    const english = (englishLines || []).map(cleanCopywritingLine).join('\n');
    const chinese = (chineseLines || []).map(cleanCopywritingLine).join('\n');
    return (/\bACTIVE\s+INGREDIENTS?\s*[:：]?/i.test(english) && /\bINACTIVE\s+INGREDIENTS?\s*[:：]?/i.test(english))
      || (/(?:^|\n)\s*活性成分\s*[:：]?/.test(chinese) && /(?:^|\n)\s*非活性成分\s*[:：]?/.test(chinese));
  }

  function isNonChemicalCompositionProduct(data) {
    const source = data && typeof data === 'object' ? data : {};
    const typeText = [source.productType, source.productTypeCn, source.manualCategory, source.plmCategory,
      source.category, source.departmentName, source.aiProductType, source.aiCategory].filter(Boolean).join(' ');
    const productText = [source.name, source.englishName, source.productName].filter(Boolean).join(' ');
    const allText = typeText + ' ' + productText;
    if (/\bnon[- ]?(?:chemical|cosmetic|consumable)\b|非化学|非化學|非成分|非化妆品|非化妝品/i.test(allText)) return true;
    if (/\b(?:cream|serum|shampoo|conditioner|lotion|cleanser|toner|essence|balm|perfume|fragrance|foundation|supplement|capsule|gummy|essential\s+oil|face\s+mask)\b|面霜|精华|精華|洗发|洗髮|护发素|護髮素|乳液|洁面|潔面|香水|粉底|胶囊|膠囊|软糖|軟糖|精油/i.test(productText)) return false;
    return /\b(?:hair\s*brush(?:es)?|brush(?:es)?|comb(?:s)?|beauty\s*tools?|hair\s*tools?|accessor(?:y|ies)|toys?|devices?|gadgets?|homeware|houseware|electronics?|phone\s*cases?)\b|发梳|髮梳|梳子|刷子|美妆工具|美妝工具|美容工具|工具|配件|玩具|电子产品|電子產品|日用品|家居/i.test(allText);
  }

  function buildMainstreamCopywriting(parsedDocument, data) {
    const { version, rowLabels, headings } = parsedDocument?.rules || copywritingParserRules;
    const rows = Array.isArray(parsedDocument) ? parsedDocument : (parsedDocument && parsedDocument.rows || []);
    const wordFullText = Array.isArray(parsedDocument) ? '' : String(parsedDocument && parsedDocument.fullText || '').trim();
    const rowMap = {};
    (rows || []).forEach((cells) => {
      const label = cleanCopywritingLine((cells[0] || []).join('')).replace(/\s+/g, '');
      if (label && !rowMap[label]) rowMap[label] = { english: cells[1] || [], chinese: cells[2] || [] };
    });
    const find = (field, language) => {
      const key = Object.keys(rowMap).find((label) => rowLabels[field].test(label)
        || (field === 'ingredients' && /^(?:\u6210\u5206|\u6210\u4efd)$/i.test(label)));
      const entry = key ? rowMap[key] : null;
      return entry ? (entry[language === 'chinese' ? 'chinese' : 'english'] || []).slice() : [];
    };
    const sections = [];
    const missingSections = [];
    const requiresChemicalComposition = !isNonChemicalCompositionProduct(data);
    const add = (key, label, text, required) => {
      const rawValue = String(text || '').trim();
      const value = key === 'directionsChinese' ? rawValue : normalizeCopywritingEnglishPunctuation(rawValue);
      if (value) sections.push({ key, label, text: value.slice(0, 12000) });
      else if (required !== false) missingSections.push(label);
    };
    const productSection = preserveCopywritingHeading(find('productName'), headings.productName, 'PRODUCT NAME:');
    add('productName', '产品名称', joinCopywritingSection(productSection.heading, productSection.lines));
    const functionsHeading = find('functionsHeading').join('').trim();
    add('functionsHeading', '24国语言功效标题', functionsHeading, false);
    const functionLines = find('functions').map((line) => line.replace(/;\s*$/, '').trim()).filter(Boolean);
    add('functions', '24国语言功效内容', functionLines.join(';  '), false);
    const has24CountryTranslations = functionLines.length > 0;
    const embeddedEnglishMaterials = splitEmbeddedCopywritingMaterials(find('ingredients'), 'english', { rowLabels, headings });
    const embeddedChineseMaterials = splitEmbeddedCopywritingMaterials(find('ingredients', 'chinese'), 'chinese', { rowLabels, headings });
    const ingredientLines = embeddedEnglishMaterials.remainingLines;
    const ingredientChineseLines = embeddedChineseMaterials.remainingLines;
    const ingredientEnglish = cleanCopywritingIngredientValue(ingredientLines, 'english');
    const ingredientChinese = cleanCopywritingIngredientValue(ingredientChineseLines, 'chinese');
    const ingredientSplit = hasSplitCopywritingIngredients(ingredientLines, ingredientChineseLines);
    const activeIngredients = extractLabeledCopywritingSection(ingredientLines, /\bACTIVE\s+INGREDIENTS?\s*[:：]?/i, /\bINACTIVE\s+INGREDIENTS?\s*[:：]?/i, 'ACTIVE INGREDIENTS:');
    const inactiveIngredients = extractLabeledCopywritingSection(ingredientLines, /\bINACTIVE\s+INGREDIENTS?\s*[:：]?/i, null, 'INACTIVE INGREDIENTS:');
    if (activeIngredients.lines.length || inactiveIngredients.lines.length) {
      add('activeIngredients', 'ACTIVE INGREDIENTS', joinCopywritingSection(activeIngredients.heading, activeIngredients.lines), requiresChemicalComposition);
      add('inactiveIngredients', 'INACTIVE INGREDIENTS', joinCopywritingSection(inactiveIngredients.heading, inactiveIngredients.lines), requiresChemicalComposition);
    } else {
      const ingredientSection = preserveCopywritingHeading(ingredientLines, headings.ingredients, 'INGREDIENTS:');
      add('ingredients', '成分表', joinCopywritingSection(ingredientSection.heading, ingredientSection.lines), requiresChemicalComposition);
    }
    const materialRowLines = find('material');
    const materialEnglish = materialRowLines.length ? materialRowLines : embeddedEnglishMaterials.sectionLines;
    // The file view is used for the English artwork copy.  Do not append the
    // Chinese material cell here; it remains available in the raw full-text view.
    add('material', '材质', materialEnglish.join('\n'), false);
    const directionSection = preserveCopywritingHeading(find('directions'), headings.directions, 'DIRECTIONS:');
    add('directions', '建议使用方法', joinCopywritingSection(directionSection.heading, directionSection.lines));
    add('directionsChinese', '中文使用方法', find('directions', 'chinese').join('\n'));
    const warningSection = preserveCopywritingHeading(find('warning'), headings.warning, 'WARNINGS:');
    add('warning', '警告语', joinCopywritingSection(warningSection.heading, warningSection.lines));
    const emailLines = find('email');
    const emailSection = preserveCopywritingHeading(emailLines, headings.email, 'e-mail:');
    add('email', '联系邮箱', joinCopywritingSection(emailSection.heading, emailSection.lines), false);
    // Some Word templates place the actual package contents in a separate
    // “包含 / INCLUDING” row instead of the product net-content field.  Keep
    // that complete English statement in the net-content card and do not
    // reduce it to the first numeric quantity (the foaming net is an accessory).
    const includingLines = find('including');
    const includingSection = preserveCopywritingHeading(includingLines, headings.including, 'INCLUDING:');
    const includingText = joinCopywritingSection(includingSection.heading, includingSection.lines);
    const net = formatCopywritingNetContent(data && data.netContent);
    if (!includingText && net.warning && net.text) missingSections.push(net.warning);
    add('netContent', '净含量', includingText || net.text);
    const originLines = find('origin');
    add('origin', '原产国', originLines.join('\n'));
    const shelfLines = find('shelfLife');
    add('shelfLife', '保质期', shelfLines.join('\n'), requiresChemicalComposition);
    formatBrandComplianceSections(data, has24CountryTranslations).forEach((section) => add(section.key, section.label, section.text));
    return {
      parserVersion: getCopywritingParserVersion(),
      sections,
      fullText: (wordFullText || sections.map((section) => section.text).join('\n')).slice(0, 50000),
      missingSections,
      ingredientEnglish,
      ingredientChinese,
      ingredientSplit,
    };
  }

  function findBrandCompliance(data) {
    const brand = String(data && data.brand || '').replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!brand) return null;
    return BRAND_COMPLIANCE_DATA.find((item) => {
      const names = [item && item.brand].concat(Array.isArray(item && item.aliases) ? item.aliases : []);
      return names.some((name) => String(name || '').replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase() === brand);
    }) || null;
  }

  function cleanComplianceValue(value) {
    return String(value || '').replace(/\u00a0/g, ' ').replace(/\r/g, '').split('\n').map((line) => line.trim()).filter(Boolean).join('\n').trim();
  }

  function formatBrandComplianceSections(data, has24CountryTranslations) {
    const info = findBrandCompliance(data);
    if (!info) return [];
    const distributedBy = cleanComplianceValue(info.distributed_by);
    const address = cleanComplianceValue(info.address);
    if (!distributedBy && !address) return [];
    const sections = [];
    if (distributedBy) sections.push({ key: 'distributedBy', label: 'DISTRIBUTED BY', text: 'DISTRIBUTED BY: ' + distributedBy });
    if (address) sections.push({ key: 'address', label: 'ADDRESS', text: 'ADDRESS: ' + address });
    [['EU REP', 'euRep', info.eu_rep], ['UK REP', 'ukRep', info.uk_rep], ['US REP', 'usRep', info.us_rep]].forEach(([label, key, rep]) => {
      if (!has24CountryTranslations) return;
      if (!rep || !cleanComplianceValue(rep.company)) return;
      const lines = [cleanComplianceValue(rep.company), cleanComplianceValue(rep.address), cleanComplianceValue(rep.contact), cleanComplianceValue(rep.phone), cleanComplianceValue(rep.postal_code)].filter(Boolean);
      if (lines.length) sections.push({ key, label, text: label + '\n' + lines.join('\n') });
    });
    return sections;
  }


  function extractLabeledCopywritingSection(lines, headingPattern, nextHeadingPattern, fallbackHeading) {
    const text = (lines || []).map(cleanCopywritingLine).filter(Boolean).join('\n');
    const match = text.match(headingPattern);
    if (!match) return { heading: fallbackHeading, lines: [] };
    const start = Number(match.index) || 0;
    const heading = String(match[0] || '').trim() || fallbackHeading;
    let value = text.slice(start + match[0].length).replace(/^\s*[:：]\s*/, '');
    if (nextHeadingPattern) {
      const next = value.search(nextHeadingPattern);
      if (next >= 0) value = value.slice(0, next);
    }
    return { heading, lines: value.split(/\r?\n/).map(cleanCopywritingLine).filter(Boolean) };
  }

  function isCopywritingSectionHeadingLine(line, rules) {
    const value = cleanCopywritingLine(line);
    if (!value) return false;
    const headingPatterns = [
      ...Object.values(rules.headings || {}),
      ...Object.values(rules.rowLabels || {}),
      /^ACTIVE\s+INGREDIENTS?\s*[:：]?$/i,
      /^INACTIVE\s+INGREDIENTS?\s*[:：]?$/i,
    ];
    if (headingPatterns.some((pattern) => pattern.test(value))) return true;
    const prefix = value.match(/^([A-Z][A-Z0-9 /().&-]*?)\s*[:：]/i);
    return Boolean(prefix && headingPatterns.some((pattern) => pattern.test(prefix[1].trim() + ':')));
  }

  function splitEmbeddedCopywritingMaterials(lines, language, rules) {
    const source = (lines || []).map(cleanCopywritingLine).filter(Boolean);
    const materialMarker = language === 'chinese'
      ? /(材质|材料)\s*(?:[:：]\s*|$)/
      : /\b(MATERIALS?)\s*(?:[:：]\s*|$)/i;
    let startIndex = -1;
    let markerMatch = null;
    for (let index = 0; index < source.length; index += 1) {
      const match = source[index].match(materialMarker);
      if (match) {
        startIndex = index;
        markerMatch = match;
        break;
      }
    }
    if (startIndex < 0 || !markerMatch) return { remainingLines: source, sectionLines: [] };
    const line = source[startIndex];
    const prefix = line.slice(0, markerMatch.index).replace(/[\s、，,;；]+$/g, '');
    const inlineValue = line.slice(markerMatch.index + markerMatch[0].length).trim();
    const heading = String(markerMatch[1] || (language === 'chinese' ? '材质' : 'MATERIALS')).toUpperCase() + ':';
    const sectionLines = [heading];
    if (inlineValue) sectionLines.push(inlineValue);
    let endIndex = source.length;
    for (let index = startIndex + 1; index < source.length; index += 1) {
      if (isCopywritingSectionHeadingLine(source[index], rules)) {
        endIndex = index;
        break;
      }
    }
    return {
      remainingLines: source.slice(0, startIndex).concat(prefix ? [prefix] : [], source.slice(endIndex)),
      sectionLines: sectionLines.concat(source.slice(startIndex + 1, endIndex)),
    };
  }

  function preserveCopywritingHeading(lines, headingPattern, fallbackHeading) {
    const result = (lines || []).map(cleanCopywritingLine).filter(Boolean);
    if (!result.length) return { heading: fallbackHeading, lines: [] };
    const first = result[0];
    const colonIndex = first.search(/[:：]/);
    const prefix = colonIndex >= 0 ? first.slice(0, colonIndex + 1).trim() : first.trim();
    const hasExpectedHeading = headingPattern.test(first) || (colonIndex >= 0 && headingPattern.test(prefix));
    const hasSourceHeading = colonIndex >= 0 && /^[A-Z][A-Z0-9 /().&-]*[:：]$/.test(prefix);
    if (!hasExpectedHeading && !hasSourceHeading) {
      return { heading: fallbackHeading, lines: result };
    }
    const body = colonIndex >= 0 ? first.slice(colonIndex + 1).trim() : '';
    result.shift();
    if (body) result.unshift(body);
    return { heading: prefix || fallbackHeading, lines: result };
  }

  function joinCopywritingSection(heading, lines) {
    const body = (lines || []).map(cleanCopywritingLine).filter(Boolean);
    return body.length ? [heading].concat(body).join('\n') : '';
  }

  function formatCopywritingNetContent(value) {
    const text = cleanCopywritingLine(value);
    if (!text || text === '--' || text === L.unknown) return { text: '', warning: '净含量' };
    if (/^\d+(?:\.\d+)?(?:CAPSULES|SOFTGELS|GUMMIES|TABLETS|PAIR|PAIRS|PCS?|PC)$/i.test(text)) return { text: text.toUpperCase(), warning: '' };
    const match = text.match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
    if (!match) return { text, warning: '净含量单位无法换算' };
    const amount = Number(match[1]);
    const unit = match[2].toUpperCase();
    if (!Number.isFinite(amount)) return { text, warning: '净含量单位无法换算' };
    if (unit === 'ML' && amount === 30) return { text: trimNumber(amount) + 'ML/ 1 FL.OZ', warning: '' };
    const imperial = unit === 'G' ? amount / 28.349523125 : amount / 29.5735295625;
    return { text: trimNumber(amount) + unit + '/ ' + imperial.toFixed(2) + (unit === 'G' ? ' OZ' : ' FL.OZ'), warning: '' };
  }
