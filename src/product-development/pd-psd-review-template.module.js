  // Packaging copy differs between artworks, but its building blocks repeat: a heading line
  // ("PRODUCT NAME:"), the copy beneath it, and standalone facts ("MADE IN CHINA",
  // "SHELF LIFE: 3 Years", "100G/3.53 OZ"). The review reads the visible text layers as those
  // sections, so artwork no longer has to match one registered layout before it is recognized.
  //
  // The optional third item of a field lists the artwork types and template ids on which a copy
  // block missing from the artwork is reported. Labels and prints often carry only the product
  // name and net content, so a missing ingredients block is not a defect there. An empty list
  // keeps a block that the artwork does carry, but never asks for it.
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE = ['carton', 'amz-herbal-body-cream-batch-label'];
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_FIELDS = [
    ['name', '英文品名'], ['translations', '多语言品名', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE], ['net', '净含量'],
    ['ingredients', '成分表', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['directions', '使用方法', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['warnings', '警示语', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['safeUse', '安全使用提示', []], ['material', '材质', []],
    ['shelfLife', '保质期', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['email', '联系邮箱', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['mfg', '生产日期'], ['exp', '到期日期'], ['batchNumber', '批次号'],
    ['origin', '产地', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['distributor', '经销商', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['address', '经销商地址', PRODUCT_DEVELOPMENT_PSD_REVIEW_INFO_SCOPE],
    ['eu', '欧代 EU REP', []], ['uk', '英代 UK REP', []], ['us', '美代 US REP', []],
    ['other', '其他标题'], ['placeholder', '占位文字'],
  ];

  // A heading is reviewed as a row of its own, so a retyped or mistyped title is reported even
  // when the copy beneath it is correct.
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_TITLE_LABELS = {
    name: '品名标题', translations: '多语言标题', ingredients: '成分表标题', activeIngredients: '活性成分标题',
    inactiveIngredients: '非活性成分标题', directions: '使用方法标题', warnings: '警示语标题', email: '邮箱标题',
    shelfLife: '保质期标题', distributor: '经销商标题', address: '地址标题', material: '材质标题',
    eu: '欧代标题', uk: '英代标题', us: '美代标题',
  };
  // Ingredients are compared under these titles when the PLM copy has none of its own.
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_FALLBACK_TITLES = {
    ingredients: 'INGREDIENTS', activeIngredients: 'ACTIVE INGREDIENTS', inactiveIngredients: 'INACTIVE INGREDIENTS',
  };

  // Headings seen on artwork, as plain phrases grouped by language. "[…]" marks an optional
  // part whose "|"-separated alternatives each stand for themselves ("WARNING[S]" covers
  // WARNING and WARNINGS); a "*" prefix marks a heading whose value follows without a colon
  // ("MADE IN CHINA"). The English phrases also seed the match for mistyped headings.
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_HEADING_WORDS = [
    ['en', 'mfg', 'MFG[ DATE]', 'MFGD', 'MANUFACTUR[ED|ING][ DATE| ON]', 'MANUFACTURE DATE', 'PRODUCTION DATE', 'DATE OF [MANUFACTURE|PRODUCTION]'],
    ['en', 'name', 'PRODUCT NAME'],
    ['en', 'activeIngredients', 'ACTIVE INGREDIENT[S]'],
    ['en', 'inactiveIngredients', 'INACTIVE INGREDIENT[S]'],
    ['en', 'ingredients', '[FULL|TOTAL ]INGREDIENT[S][ LIST]'],
    ['en', 'directions', 'DIRECTION[S][ OF USE| FOR USE| OF SAFE USE| FOR SAFE USE]', 'HOW TO [USE|APPLY]', 'USE[S]', 'USAGE',
      'INSTRUCTION[S][ FOR USE| OF USE]', 'APPLICATION[ METHOD]', 'MODE OF USE', 'USE INSTRUCTIONS'],
    ['en', 'warnings', 'WARNING[S][ STATEMENT]', 'CAUTION', 'PRECAUTION[S]'],
    ['en', 'email', 'E[-| |]MAIL[ ADDRESS]', 'CONTACT EMAIL'],
    ['en', 'shelfLife', 'SHELF LIFE', 'DURABILITY'],
    ['en', 'exp', 'EXP[IRY|IRATION][ DATE]', 'EXPIRE[S]', 'BEST BEFORE', 'USE BY'],
    ['en', 'batchNumber', 'BATCH[ NO.| NUMBER| NUM| CODE| #]', 'LOT[ NO.| NUMBER| NUM| CODE]'],
    ['en', 'distributor', 'DISTRIBUTED BY', 'DISTRIBUTOR', 'IMPORTED BY', 'MARKETED BY', 'SOLD BY', 'SUPPLIER'],
    ['en', 'address', 'ADDRESS'],
    ['en', 'material', 'MATERIAL[S]', 'COMPOSITION'],
    ['en', 'origin', '*MADE IN', 'ORIGIN', 'COUNTRY OF ORIGIN', '*PRODUCED IN', '*MANUFACTURED IN'],
    ['en', 'other', 'PRODUCT TYPE', '[PRODUCT ]DESCRIPTION', 'KEY INGREDIENT[S]', 'EFFECTIVENESS', 'FUNCTION[S]', 'FEATURE[S]', 'BENEFIT[S]',
      'STORAGE', 'INCLUDING', 'INCLUDE[S]', 'CONTAINS', 'SIZE', 'QUANTITY'],
    ['es', 'mfg', 'FECHA DE FABRICACI[Ó|O]N', 'FABRICACI[Ó|O]N'],
    ['es', 'exp', 'FECHA DE CADUCIDAD', 'CADUCIDAD', 'CADUCA[N]'],
    ['es', 'batchNumber', 'N DE LOTE', 'Nº DE LOTE', 'LOTE'],
    ['es', 'name', 'NOMBRE DEL PRODUCTO', 'NOMBRE DEL ART[Í|I]CULO'],
    ['es', 'ingredients', 'INGREDIENTES'],
    ['es', 'directions', 'INSTRUCCIONES[ DE USO[ SEGURO]]', 'MODO DE EMPLEO', 'MODO DE USO', 'INDICACIONES', 'USO'],
    ['es', 'warnings', 'ADVERTENCIA[S]', 'PRECAUCIONES', 'ATENCI[Ó|O]N'],
    ['es', 'email', 'CORREO ELECTR[Ó|O]NICO', 'E[-| |]MAIL'],
    ['es', 'shelfLife', 'VIDA [Ú|U]TIL', 'DURACI[Ó|O]N', 'CONSERVACI[Ó|O]N'],
    ['es', 'distributor', 'DISTRIBUID[O|A] POR', 'DISTRIBUIDOR'],
    ['es', 'address', 'DIRECCI[Ó|O]N'],
    ['es', 'material', 'MATERIA[LES]', 'COMPOSICI[Ó|O]N'],
    ['es', 'origin', '*HECHO EN'],
    ['es', 'other', 'TIPO DE PRODUCTO', 'DESCRIPCI[Ó|O]N[ DEL PRODUCTO]'],
    ['fr', 'mfg', 'DATE DE FABRICATION', 'FABRIQU[É|E] LE'],
    ['fr', 'exp', 'DATE DE P[É|E]REMPTION', 'P[É|E]REMPTION', '[À|A] CONSOMMER AVANT'],
    ['fr', 'batchNumber', 'N DE LOT', 'N° DE LOT', 'LOT'],
    ['fr', 'name', 'NOM DU PRODUIT', 'NOM DES PRODUIT[S]'],
    ['fr', 'ingredients', 'INGR[É|E]DIENTS'],
    ['fr', 'directions', "MODE D['|’| |]EMPLOI", "CONSEILS D['|’| |]UTILISATION", "INSTRUCTION[S][ D'UTILISATION| D’UTILISATION| D UTILISATION]", 'UTILISATION', 'MODE OP[É|E]RATOIRE'],
    ['fr', 'warnings', 'AVERTISSEMENT[S]', 'MISE[S] EN GARDE', 'PR[É|E]CAUTION[S]', 'ATTENTION'],
    ['fr', 'email', 'E[-| |]MAIL', 'COURRIEL'],
    ['fr', 'shelfLife', 'DUR[É|E]E DE CONSERVATION', 'DUR[É|E]E DE VIE'],
    ['fr', 'distributor', 'DISTRIBU[É|E] PAR', 'DISTRIBUTEUR'],
    ['fr', 'address', 'ADRESSE'],
    ['fr', 'material', 'MATI[È|E]RE[S]', 'COMPOSITION'],
    ['fr', 'origin', '*FABRIQU[É|E] EN'],
    ['fr', 'other', 'DESCRIPTION DU PRODUIT'],
    ['it', 'mfg', 'DATA DI PRODUZIONE'],
    ['it', 'exp', 'SCADENZA', 'DA CONSUMARSI ENTRO'],
    ['it', 'batchNumber', 'NUMERO DI LOTTO', 'LOTTO'],
    ['it', 'name', 'NOME[ DEL] PRODOTTO'],
    ['it', 'ingredients', 'INGREDIENTI'],
    ['it', 'directions', "MODO D['|’| |]USO", "ISTRUZIONI[ PER L'USO| PER L’USO| D'USO| D’USO]", "MODALIT[À|A] D['|’| |]USO", "ODO D['|’| |]USO", 'APPLICAZIONE'],
    ['it', 'warnings', 'AVVERTENZE', 'AVVERTIMENTO', 'ATTENZIONE'],
    ['it', 'email', 'E[-| |]MAIL'],
    ['it', 'shelfLife', '[D|U]RATA DI CONSERVAZIONE'],
    ['it', 'distributor', 'DISTRIBUITO DA', 'DISTRIBUTORE'],
    ['it', 'address', 'INDIRIZZO'],
    ['it', 'material', 'MATERIALE', 'COMPOSIZIONE'],
    ['it', 'origin', '*FABBRICATO IN', '*PRODOTTO IN'],
    ['it', 'other', 'DESCRIZIONE DEL PRODOTTO', 'TIPO DI PRODOTTO'],
    ['de', 'mfg', 'HERGESTELLT AM', 'HERSTELLUNGSDATUM', 'PRODUKTIONSDATUM'],
    ['de', 'exp', 'VERFALLSDATUM', 'HALTBAR BIS'],
    ['de', 'batchNumber', 'CHARGENNUMMER', 'CHARGE', 'LOT'],
    ['de', 'name', 'PRODUKTNAME', 'PRODUKTBEZEICHNUNG'],
    ['de', 'ingredients', 'INHALTSSTOFFE', 'ZUTATEN', 'INHALT'],
    ['de', 'directions', 'ANWENDUNG', 'GEBRAUCHSANWEISUNG', 'ANWENDUNGSWEISE', 'ANLEITUNG'],
    ['de', 'warnings', 'WARNUNG[EN]', 'WARNHINWEIS[E]', 'ACHTUNG'],
    ['de', 'email', 'E[-| |]MAIL'],
    ['de', 'shelfLife', 'HALTBARKEIT'],
    ['de', 'distributor', 'VERTRIEBEN VON', 'VERTRIEBSPARTNER'],
    ['de', 'address', 'ANSCHRIFT'],
    ['de', 'material', 'MATERIAL[IEN]', 'ZUSAMMENSETZUNG'],
    ['de', 'origin', '*HERGESTELLT IN'],
  ];
  function productDevelopmentPsdReviewExpand(phrase) {
    const group = /\[([^\]]*)\]/.exec(phrase);
    if (!group) return [phrase];
    return [...new Set([''].concat(group[1].split('|')).flatMap((option) => productDevelopmentPsdReviewExpand(phrase.replace(group[0], option))))];
  }
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_HEADINGS = [];
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_FUZZY_HEADINGS = [];
  for (const [lang, field, ...phrases] of PRODUCT_DEVELOPMENT_PSD_REVIEW_HEADING_WORDS) {
    for (const phrase of phrases) {
      const free = phrase[0] === '*';
      for (const text of productDevelopmentPsdReviewExpand(free ? phrase.slice(1) : phrase)) {
        const key = text.replace(/[^A-Z0-9]/g, '');
        PRODUCT_DEVELOPMENT_PSD_REVIEW_HEADINGS.push({ lang, field, expression: new RegExp('^(?:' + text.replace(/\./g, '\\.').replace(/ /g, '\\s*') + ')\\s*(?:[:\\uFF1A]\\s*(.*))?' + (free ? '(?:\\s+(.*))?' : '') + '\\s*$', 'i') });
        if (lang === 'en' && key.length >= 3) PRODUCT_DEVELOPMENT_PSD_REVIEW_FUZZY_HEADINGS.push({ field, word: text, key });
      }
    }
  }

  const PRODUCT_DEVELOPMENT_PSD_REVIEW_LANGUAGES = { es: '西班牙语', fr: '法语', it: '意大利语', de: '德语' };

  // Net content is any standalone quantity, with or without a "NET"/"NET WT" label:
  // "100G/3.53 OZ", "Net 100g / 3.53 oz", "NET WT. 10 g / 0.35 oz", "300 ml/ 10.1 fl. OZ".
  // The unit is read as a short word so mistyped ones ("0.17FL.0Z", "1fI.oz") are still found;
  // productDevelopmentPsdReviewNetUnits tells a real unit from a misspelled one.
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_QUANTITY = String.raw`(\d+(?:[.,]\d+)?)\s*([A-Za-z](?:[A-Za-z0-9 .]{0,6}[A-Za-z0-9])?)`;
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_NET_RE = new RegExp(String.raw`^[（(]?\s*(?:(?:NET\s*(?:WT\.?|WEIGHT|CONTENTS?|VOLUME|FILL|QUANTITY)?|VOLUME|CONTENTS?|PESO\s+NETTO|POIDS\s+NET|PESO\s+L[ÍI]QUIDO|CONTENUTO\s+NETTO|NETTOGEWICHT|NETTOINHALT)\s*[:\uFF1A]?\s*)?`
    + PRODUCT_DEVELOPMENT_PSD_REVIEW_QUANTITY + String.raw`(?:\s*[/|,，x×+()（）]\s*` + PRODUCT_DEVELOPMENT_PSD_REVIEW_QUANTITY + ')*[\\s.,;]*[)）]?$', 'i');
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_UNITS_RE = new RegExp(PRODUCT_DEVELOPMENT_PSD_REVIEW_QUANTITY, 'gi');
  // Units of a quantity: the first word of a group is the unit, the others spell it out.
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_UNIT_GROUPS = ['floz', 'oz', 'ml', 'l liter liters litre litres', 'g gram grams', 'kg', 'mg', 'cc',
    'pack packs', 'pc pcs piece pieces', 'ct count', 'pad pads', 'patch patches', 'sheet sheets', 'pair pairs', 'capsule capsules caps',
    'tablet tablets', 'wipe wipes', 'bag bags', 'teabag teabags', 'sachet sachets', 'stick sticks', 'unit units'];
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_UNIT_NAMES = new Map(PRODUCT_DEVELOPMENT_PSD_REVIEW_UNIT_GROUPS
    .flatMap((group) => group.split(' ').map((word) => [word, group.split(' ')[0]])));
  const PRODUCT_DEVELOPMENT_PSD_REVIEW_UNIT_WORDS = [...PRODUCT_DEVELOPMENT_PSD_REVIEW_UNIT_NAMES.keys()];

  // Reviewed layouts that should keep their own name in the report. Recognition does not depend
  // on them; add an entry once a layout has been reviewed under a specific label.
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

  // Amount and unit of every quantity in a net line. A mistyped unit ("FL.0Z", "1fI.oz") still
  // resolves to its unit so the amounts can be compared, but `spelled` is false.
  function productDevelopmentPsdReviewNetUnits(value) {
    const names = PRODUCT_DEVELOPMENT_PSD_REVIEW_UNIT_NAMES;
    return Array.from(String(value || '').matchAll(PRODUCT_DEVELOPMENT_PSD_REVIEW_UNITS_RE), ([, amount, token]) => {
      // A comma is a decimal separator ("2,12 OZ") unless it groups thousands ("1,000 ml").
      const number = /,\d{3}$/.test(amount) ? amount.replace(',', '') : amount.replace(',', '.');
      const raw = token.toLowerCase().replace(/[.\s]/g, '');
      const key = names.has(raw) ? raw : raw.replace(/0/g, 'o').replace(/[1i|!]/g, 'l');
      return { amount: Number(number), raw, unit: names.get(key) || key, spelled: names.has(raw) };
    });
  }

  // A standalone quantity counts as net content when every unit is a real one, or one letter
  // away from one. "24M" (shelf life) and "4 KIT" are left alone.
  function productDevelopmentPsdReviewNetLine(line) {
    if (!PRODUCT_DEVELOPMENT_PSD_REVIEW_NET_RE.test(line)) return false;
    return productDevelopmentPsdReviewNetUnits(line).every(({ raw, unit, spelled }) => spelled
      || (raw.length >= 3 && PRODUCT_DEVELOPMENT_PSD_REVIEW_UNIT_WORDS.some((word) => Math.abs(word.length - unit.length) <= 1
        && productDevelopmentPsdReviewDistance(unit, word) <= 1)));
  }

  // Edit distance with adjacent transpositions, for spotting mistyped headings.
  function productDevelopmentPsdReviewDistance(left, right) {
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    let older = null;
    for (let i = 1; i <= left.length; i++) {
      const row = [i];
      for (let j = 1; j <= right.length; j++) {
        row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
      }
      older = previous;
      previous = row;
    }
    return previous[right.length];
  }

  // Tidy the copy of a text box for display: keep its lines, drop the padding around them.
  function productDevelopmentPsdReviewTidy(text) {
    return String(text || '').normalize('NFC').split('\n').map((line) => line.replace(/[^\S\n]+/g, ' ').trim()).filter(Boolean).join('\n');
  }

  // `isUsed` tells whether a field has already been read from the artwork.
  function productDevelopmentPsdReviewHeading(line, isUsed) {
    for (const entry of PRODUCT_DEVELOPMENT_PSD_REVIEW_HEADINGS) {
      const match = entry.expression.exec(line);
      if (!match) continue;
      const rest = match[1] ?? match[2] ?? '';
      const title = rest ? line.slice(0, line.length - rest.length) : line;
      return { field: entry.field, lang: entry.lang, title: productDevelopmentPsdReviewNormalize(title.replace(/\s*[:\uFF1A]\s*$/, '')), inline: rest.trim() };
    }
    // A short colon-terminated line one or two edits away from a known heading is a mistyped
    // heading: keep reading the copy under it and let the title row report the difference.
    const match = /^([^\s:：][^:：]{0,47})\s*[:：]\s*(.*)$/.exec(line);
    if (!match || (match[1].match(/\s/g) || []).length > 5) return null;
    const key = match[1].normalize('NFC').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (key.length < 3) return null;
    const limit = key.length <= 12 ? 1 : 2;
    const candidates = [];
    for (const candidate of PRODUCT_DEVELOPMENT_PSD_REVIEW_FUZZY_HEADINGS) {
      if (Math.abs(candidate.key.length - key.length) > limit) continue;
      const distance = productDevelopmentPsdReviewDistance(key, candidate.key);
      if (distance <= limit) candidates.push({ ...candidate, distance, droppedFirst: candidate.key.length === key.length + 1 && candidate.key.endsWith(key) });
    }
    if (!candidates.length) return null;
    const distance = Math.min(...candidates.map((candidate) => candidate.distance));
    const closest = candidates.filter((candidate) => candidate.distance === distance);
    // "NACTIVE INGREDIENTS" is one letter from both ACTIVE and INACTIVE INGREDIENTS: a heading
    // that lost its first letter wins, then one whose copy has not been read yet.
    const best = closest.find((candidate) => candidate.droppedFirst)
      || (isUsed && closest.find((candidate) => !isUsed(candidate.field))) || closest[0];
    return { field: best.field, lang: 'en', title: productDevelopmentPsdReviewNormalize(match[1]), inline: match[2].trim(), misspelled: best.word };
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
    const sections = new Map((record?.sections || []).map((section) => [section.key, section]));
    // The approved heading is whatever the PLM copy writes before a colon. The section reader
    // removes an uppercase heading; a mixed-case one ("Directions of Safe Use:") is removed here.
    const headingOf = (key) => {
      const match = /^([A-Za-z][A-Za-z0-9 &(\/).'_-]*?)\s*[:\uFF1A](?:\s|$)/.exec(String(sections.get(key)?.text || '').split(/\r?\n/, 1)[0].trim());
      return match ? productDevelopmentPsdReviewNormalize(match[1]) : '';
    };
    const value = (key) => {
      const text = copywritingSectionCopyValue(sections.get(key));
      const heading = headingOf(key);
      return heading && text.normalize('NFC').toLowerCase().startsWith(heading.toLowerCase()) ? text.slice(heading.length).replace(/^\s*[:：]\s*/, '') : text;
    };
    const headingIn = (pattern) => {
      for (const section of record?.sections || []) {
        const match = new RegExp('(?:^|\\n)(' + pattern + ')\\s*[:\\uFF1A]', 'im').exec(String(section.text || ''));
        if (match) return productDevelopmentPsdReviewNormalize(match[1]);
      }
      return '';
    };
    const name = value('productName').split('\n')[0];
    const names = (sections.get('functions')?.text || '').replace(/\n+/g, ';').split(/[;；]/).map((entry) => entry.trim()).filter(Boolean);
    if (name && productDevelopmentPsdReviewMatches(names[0] || '', name, 'name')) names.shift();
    // One cell can hold both lists with their headings, misspelled ones included.
    const ingredients = [value('ingredients'), value('activeIngredients'), value('inactiveIngredients')]
      .filter(Boolean).join('\n').replace(/^[A-Z ]*INGREDIENTS?\s*[:：][^\S\n]*/gim, '');
    const reference = {
      name,
      translations: names.join('\n'),
      net: sections.get('netContent')?.text || '',
      ingredients: productDevelopmentPsdReviewIngredients(ingredients).join('\n'),
      directions: value('directions'),
      warnings: value('warning'),
      safeUse: value('safeUse'),
      material: value('material'),
      shelfLife: value('shelfLife'),
      email: value('email'),
      origin: value('origin'),
      distributor: value('distributedBy'),
      address: value('address'),
      eu: value('euRep'),
      uk: value('ukRep'),
      us: value('usRep'),
      titles: {
        name: headingOf('productName'),
        translations: String(sections.get('functionsHeading')?.text || '').replace(/\s*[:\uFF1A]\s*$/, '').trim(),
        ingredients: headingOf('ingredients'),
        activeIngredients: headingOf('activeIngredients') || headingIn(String.raw`ACTIVE\s+INGREDIENTS?`),
        inactiveIngredients: headingOf('inactiveIngredients') || headingIn(String.raw`[A-Z]{1,8}\s?ACTIVE\s+INGREDIENTS?`),
        directions: headingOf('directions'),
        warnings: headingOf('warning'),
        email: headingOf('email'),
        shelfLife: headingOf('shelfLife'),
        distributor: headingOf('distributedBy'),
        address: headingOf('address'),
        material: headingOf('material'),
        eu: sections.has('euRep') ? 'EU REP' : '',
        uk: sections.has('ukRep') ? 'UK REP' : '',
        us: sections.has('usRep') ? 'US REP' : '',
      },
    };
    if (reference.origin && !/^MADE\s+IN\b/i.test(reference.origin)) reference.origin = 'MADE IN ' + reference.origin;
    return reference;
  }

  function productDevelopmentPsdReviewLayoutLabel(fileName, values, language) {
    const material = /内卡/.test(fileName) ? '内卡' : /纸盒|carton|box/i.test(fileName) ? '纸盒'
      : /印刷袋|袋/.test(fileName) ? '印刷袋' : /印刷管|软管/.test(fileName) ? '软管' : /印刷/.test(fileName) ? '印刷'
        : /标签|label|sticker/i.test(fileName) ? '标签' : '';
    const complete = Boolean(values.ingredients && values.directions && values.warnings);
    const family = values.translations && complete ? '24 语言完整版'
      : values.translations && (values.ingredients || values.directions || values.warnings) ? '24 语言版'
        : values.translations ? '多语言名称条' : complete ? '完整信息版'
          : values.ingredients || values.directions || values.warnings ? '信息版'
            : values.net ? (values.name ? '品名与净含量' : '正面净含量') : values.name ? '正面品名' : '';
    return [material, family, language ? language + '版' : ''].filter(Boolean).join(' · ');
  }

  function productDevelopmentPsdReviewExtract(layers, fileName, reference) {
    const sections = Object.create(null);
    // Field -> the heading a mistyped one was read as.
    const misspelled = new Map();
    const nets = [];
    const strayNames = [];
    const others = [];
    let placeholder = '';
    const open = (field, lang, title, inline) => {
      const section = { field, lang, title, lines: inline ? [inline] : [] };
      (sections[field] || (sections[field] = [])).push(section);
      return section;
    };
    for (const layer of layers) {
      // A section never continues into the next text layer.
      let current = null;
      let pipe = '';
      const queue = [];
      const isUsed = (field) => Boolean(sections[field]);
      // "Functions|Funktionen|…" headings wrap over several lines and end at their colon.
      const finishPipe = (title, rest) => {
        const field = /^functions?\s*\|/i.test(title) ? 'translations' : /^safe\s*use\s*\|/i.test(title) ? 'safeUse'
          : productDevelopmentPsdReviewHeading(title.split('|')[0].trim() + ':')?.field;
        if (rest.trim()) queue.unshift(rest.trim());
        current = field ? open(field, 'multi', title.trim(), '') : null;
      };
      for (const raw of String(layer.text || '').split('\n')) {
        const line = raw.trim();
        if (line) queue.push(line);
      }
      if (queue.length === 1 && /^lorem\s+ipsum$/i.test(queue[0])) { placeholder = queue[0]; continue; }
      while (queue.length) {
        const line = queue.shift();
        if (pipe) {
          const joined = pipe + '\n' + line;
          const colon = joined.search(/[:\uFF1A]/);
          if (colon >= 0) { pipe = ''; finishPipe(joined.slice(0, colon), joined.slice(colon + 1)); continue; }
          if (line.includes('|')) { pipe = joined; continue; }
          finishPipe(pipe, '');
          pipe = '';
        }
        if ((line.match(/\|/g) || []).length >= 2 && !productDevelopmentPsdReviewHeading(line, isUsed)) {
          const colon = line.search(/[:\uFF1A]/);
          if (colon >= 0) finishPipe(line.slice(0, colon), line.slice(colon + 1));
          else pipe = line;
          continue;
        }
        const heading = productDevelopmentPsdReviewHeading(line, isUsed);
        if (heading) {
          // Several facts can share a line: "100ML/ 3.38 FL.OZ\tMADE IN CHINA".
          const tail = heading.inline.split(/\s{2,}|\t+/).map((part) => part.trim()).filter(Boolean);
          heading.inline = tail.shift() || '';
          queue.unshift(...tail);
          if (heading.field === 'other') { others.push(heading.title); current = null; }
          else {
            current = open(heading.field, heading.lang, heading.title, heading.inline);
            if (heading.misspelled) misspelled.set(heading.field, heading.misspelled);
          }
          continue;
        }
        if (productDevelopmentPsdReviewNetLine(line)) {
          nets.push(line);
          if (productDevelopmentPsdReviewNetUnits(line).some((part) => !part.spelled)) misspelled.set('net', 'NET');
          current = null;
          continue;
        }
        const parts = line.split(/\s{2,}|\t+/).map((part) => part.trim()).filter(Boolean);
        if (parts.length > 1 && parts.slice(1).some((part) => productDevelopmentPsdReviewNetLine(part) || productDevelopmentPsdReviewHeading(part, isUsed))) {
          queue.unshift(...parts);
          continue;
        }
        if (current) current.lines.push(line);
        else if ((line.match(/[;；]/g) || []).length >= 3) strayNames.push(line);
      }
    }

    const english = (field) => (sections[field] || []).filter((section) => section.lang === 'en');
    const values = {};
    const titles = {};
    const notes = {};
    const conflicts = new Set();
    // Every occurrence is collected so two panels that disagree are reported.
    const scalar = (field, transform) => {
      const found = (english(field).length ? english(field) : sections[field] || [])
        .map((section) => ({ section, value: productDevelopmentPsdReviewTidy((transform || ((item) => item.lines.join('\n')))(section)) }))
        .filter((item) => item.value);
      if (!found.length) return;
      const distinct = [];
      for (const item of found) {
        if (!distinct.some((other) => productDevelopmentPsdReviewComparable(other.value, field) === productDevelopmentPsdReviewComparable(item.value, field))) distinct.push(item);
      }
      values[field] = distinct.map((item) => item.value).join('\n\n');
      if (distinct.length > 1) conflicts.add(field);
      titles[field] = distinct[0].section.title;
      if (!['en', 'multi'].includes(distinct[0].section.lang)) notes[field] = distinct[0].section.lang;
    };

    scalar('name', (section) => section.lines[0] || '');
    const names = [];
    const addNames = (text, preserveDuplicates) => String(text).split(/[;；\n]/).map((piece) => productDevelopmentPsdReviewNormalize(piece)).filter(Boolean)
      .forEach((piece) => { if (preserveDuplicates || !names.includes(piece)) names.push(piece); });
    if (values.name) values.name.split(/[;；]/).slice(1).map((piece) => piece.trim()).filter(Boolean).forEach((piece) => addNames(piece));
    strayNames.forEach((line) => addNames(line, true));
    for (const section of sections.translations || []) {
      section.lines.forEach((line) => addNames(line, true));
      titles.translations = titles.translations || section.title;
    }
    if (values.name) values.name = values.name.split(/[;；]/)[0].trim();
    // The name strip on a label starts with the English name, which the PLM name list leaves out.
    if (!values.name && names.length && productDevelopmentPsdReviewMatches(names[0], reference?.name, 'name')) values.name = names.shift();
    // A front label often carries nothing but the product name, set as a line of its own.
    if (!values.name && reference?.name) {
      const isName = (text) => productDevelopmentPsdReviewComparable(text, 'name') === productDevelopmentPsdReviewComparable(reference.name, 'name');
      const lines = layers.map((layer) => productDevelopmentPsdReviewTidy(layer.text).split('\n'))
        .find((candidate) => candidate.some(isName) || isName(candidate.join(' ')));
      values.name = lines ? (lines.find(isName) || lines.join(' ')) : '';
    }
    if (values.name && names.length && productDevelopmentPsdReviewMatches(names[0], values.name, 'name')) names.shift();
    if (names.length) values.translations = names.join('\n');

    for (const field of ['directions', 'warnings', 'safeUse', 'material']) scalar(field);
    for (const field of ['shelfLife', 'email', 'mfg', 'exp', 'batchNumber']) scalar(field, (section) => section.lines[0] || '');
    for (const field of ['distributor', 'address']) scalar(field);
    scalar('origin', (section) => [section.title.replace(/^(?:ORIGIN|COUNTRY\s+OF\s+ORIGIN)$/i, ''), section.lines.join(' ')].filter(Boolean).join(' '));
    const ingredientParts = [];
    for (const field of ['activeIngredients', 'inactiveIngredients', 'ingredients']) {
      const list = english(field).length ? english(field) : sections[field] || [];
      const section = list[0];
      if (!section) continue;
      titles[field] = section.title;
      if (!['en', 'multi'].includes(section.lang)) notes[field] = notes.ingredients = section.lang;
      const text = section.lines.join('\n');
      if (text.trim()) ingredientParts.push(productDevelopmentPsdReviewIngredients(text).join('\n'));
    }
    if (ingredientParts.length) values.ingredients = ingredientParts.join('\n\n');
    if (nets.length) values.net = Array.from(new Set(nets.map((net) => productDevelopmentPsdReviewNormalize(net)))).join('\n');
    if (others.length) values.other = Array.from(new Set(others)).join('\n');
    if (placeholder) values.placeholder = placeholder;
    for (const role of ['eu', 'uk', 'us']) {
      values[role] = productDevelopmentPsdReviewRepresentative(layers, role, reference?.[role]?.split('\n')[0]);
      const marker = layers.find((layer) => layer.text.trim().toUpperCase() === role.toUpperCase());
      // "EU" and "REP" are usually two small layers beside the address.
      if (values[role] && (layers.some((layer) => /^rep$/i.test(layer.text.trim())) || (marker && /\bREP\b/i.test(marker.text)))) titles[role] = role.toUpperCase() + ' REP';
    }
    if (!Object.values(values).some(Boolean)) return null;

    const info = Boolean(values.ingredients || values.directions || values.warnings);
    const type = /纸盒|内卡|carton|box/i.test(fileName) ? 'carton'
      : /标签|印刷|贴|袋|软管|label|print|sticker|bag|tube/i.test(fileName) ? 'label' : info ? 'carton' : 'label';
    const registered = PRODUCT_DEVELOPMENT_PSD_REVIEW_TEMPLATES.find((template) => (!template.fileName || template.fileName.test(fileName))
      && template.markers.every((marker) => marker.test(layers.map((layer) => layer.text).join('\n'))));
    const language = PRODUCT_DEVELOPMENT_PSD_REVIEW_LANGUAGES[notes.name || notes.ingredients || ''] || '';
    return {
      type: registered ? registered.type : type,
      template: registered ? registered.label : productDevelopmentPsdReviewLayoutLabel(fileName, values, language),
      templateId: registered ? registered.id : '',
      values,
      titles,
      notes,
      conflicts,
      misspelled,
    };
  }

  // Whole-word case styles ("PRODUCT NAME:" and "Product Name:") are the same title; a word
  // that changes case midway ("INGREDIENTs", "WarningS") is reported as a difference.
  function productDevelopmentPsdReviewTitleKey(text) {
    return String(text || '').normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019`]/g, "'")
      .replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, '').replace(/:+$/, '').toLowerCase();
  }

  function productDevelopmentPsdReviewTitleMixedCase(text) {
    // Only English headings are compared, so ASCII case is all that matters here.
    return String(text || '').normalize('NFC').split(/[^A-Za-z]+/).some((word) => {
      if (word.length < 2) return false;
      const upper = /[A-Z]/;
      const lower = /[a-z]/;
      return lower.test(word[0]) ? upper.test(word.slice(1)) : upper.test(word.slice(1)) && lower.test(word.slice(1));
    });
  }

  function productDevelopmentPsdReviewTitleStatus(actual, expected) {
    if (productDevelopmentPsdReviewTitleKey(actual) !== productDevelopmentPsdReviewTitleKey(expected)) return 'difference';
    return productDevelopmentPsdReviewTitleMixedCase(actual) ? 'difference' : 'match';
  }

  function productDevelopmentPsdReviewComparable(value, field) {
    const normalize = (text) => productDevelopmentPsdReviewNormalize(text).replace(/[‐‑‒–—−]/g, '-').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').toLowerCase();
    if (field === 'email') {
      const addresses = String(value || '').match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi) || [];
      return addresses.map(normalize).sort().join('\n');
    }
    if (field === 'ingredients') return String(value || '').split('\n').map((line) => normalize(line).replace(/\s+/g, '')).filter(Boolean).join('\n');
    if (field === 'origin') return 'made in ' + normalize(value).replace(/^(?:made|produced|manufactured)\s+in\s+/, '');
    // Prose is compared without line wraps and list numbering, which differ per text box.
    if (field === 'directions' || field === 'warnings') {
      return String(value || '').split(/\n\s*\n/).map((block) => block.split('\n')
        .map((line) => normalize(line).replace(/(^|\s)\d{1,2}\s*[.)、．](?=\s|$)/g, ' ').replace(/^[\s•·▪◦*-]+/, ''))
        .join('').replace(/\s+/g, '')).join('\n\n');
    }
    if (field === 'translations') return String(value || '').split('\n').map(normalize).filter(Boolean).join('\n');
    return normalize(value).replace(/\s*[,，、]\s*/g, ',');
  }

  function productDevelopmentPsdReviewMatches(actual, expected, field) {
    // Net content is compared amount by amount, so "100G/3.53 OZ" and "Net 100g / 3.53 oz" agree.
    if (field === 'net') {
      const target = productDevelopmentPsdReviewNetUnits(expected);
      if (target.length) {
        const measured = productDevelopmentPsdReviewNetUnits(actual);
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
    const rows = [];
    for (const [key, label, scope] of PRODUCT_DEVELOPMENT_PSD_REVIEW_FIELDS) {
      const actualValue = extracted.values[key] || '';
      const expected = reference[key] || '';
      // A copy block that the artwork does not carry at all is only a finding on the artwork
      // types named for the field; anything the artwork does carry is always compared.
      const outsideScope = Array.isArray(scope) && (!scope.length || (!scope.includes(extracted.type) && !scope.includes(extracted.templateId)));
      if (!actualValue && (!expected || outsideScope)) continue;
      for (const titleField of key === 'ingredients' ? ['ingredients', 'activeIngredients', 'inactiveIngredients'] : [key]) {
        const titleLabel = PRODUCT_DEVELOPMENT_PSD_REVIEW_TITLE_LABELS[titleField];
        const title = extracted.titles[titleField];
        const misspelled = extracted.misspelled.get(titleField);
        const expectedTitle = reference.titles?.[titleField] || PRODUCT_DEVELOPMENT_PSD_REVIEW_FALLBACK_TITLES[titleField] || misspelled || '';
        // A heading is compared where the PLM copy has the block under it, or when it is
        // misspelled; never when the artwork heading is in another language.
        if (!titleLabel || !title || !expectedTitle || extracted.notes[titleField] || (!misspelled && !expected)) continue;
        const same = productDevelopmentPsdReviewTitleKey(title) === productDevelopmentPsdReviewTitleKey(expectedTitle);
        rows.push(misspelled
          ? { key: 'title:' + titleField, label: titleLabel, actual: title, expected: expectedTitle, status: 'difference',
            note: !expected ? 'PSD 标题疑似拼写错误。' : same ? 'PSD 与 PLM 文案里的标题都有拼写错误，需一并更正。' : 'PSD 标题疑似拼写错误。' }
          : { key: 'title:' + titleField, label: titleLabel, actual: title, expected: expectedTitle,
            status: productDevelopmentPsdReviewTitleStatus(title, expectedTitle) });
      }
      const note = extracted.notes[key] ? 'PSD 是' + (PRODUCT_DEVELOPMENT_PSD_REVIEW_LANGUAGES[extracted.notes[key]] || extracted.notes[key]) + '文案，PLM 文案里没有该语言，请人工核对。' : '';
      let shown = key === 'placeholder' && !expected ? '（不应出现占位文字）' : expected;
      const actual = key === 'origin' && actualValue && !/^MADE\s+IN\b/i.test(actualValue) ? 'MADE IN ' + actualValue : actualValue;
      let status;
      if (key === 'placeholder') status = 'difference';
      else if (extracted.conflicts.has(key)) status = 'difference';
      else if (key === 'net' && extracted.misspelled.has('net')) status = 'difference';
      else if (key === 'name' && note && actual) {
        // A localized product name is approved when it is one of the translated names; any other
        // is left for a person to read, since the PLM copy has no translation to disagree with.
        shown = (reference.translations || '').split('\n').find((entry) => productDevelopmentPsdReviewComparable(entry, 'name') === productDevelopmentPsdReviewComparable(actual, 'name')) || expected;
        status = shown !== expected ? 'match' : 'unread';
      } else if (!actual) status = 'unread';
      else if (!expected) status = 'reference';
      else if (note) status = 'unread';
      else status = productDevelopmentPsdReviewMatches(actual, expected, key) ? 'match' : 'difference';
      const rowNote = extracted.conflicts.has(key) ? '图中有 ' + String(actual).split(/\n\s*\n/).length + ' 处内容不一致的' + label + '。'
        : key === 'net' && extracted.misspelled.has('net') ? '净含量的单位写法疑似有误（如 0Z 应为 OZ）。' : note;
      rows.push(rowNote ? { key, label, actual, expected: shown, status, note: rowNote } : { key, label, actual, expected: shown, status });
    }
    return { ...report, type: extracted.type, template: extracted.template, templateId: extracted.templateId, rows };
  }
