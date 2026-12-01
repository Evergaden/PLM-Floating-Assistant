  function productDevelopmentCopywritingIntroHtml() {
    return featureIntroHtml({
      titleId: 'pfh-development-copywriting-intro-title',
      title: '从商品资料，生成双语文案',
      description: '选好开发 SKU，补齐商品和成分资料，就能生成可编辑的文案 DOCX。',
      icon: 'edit',
      chip: '开发功能 · 内测中',
      steps: [
        ['选择开发 SKU', '从左侧选中商品，确认当前 SKU 和产品类型。'],
        ['补齐资料并生成', '核对商品资料，按产品类型填写成分，或读取 PLM 已有的成分表后生成文案。'],
        ['核对后下载', '检查生成的中英文、成分和用量，再下载 DOCX。'],
      ],
      detailHtml: '<aside class="pfh-effect-intro-cache"><span class="pfh-effect-intro-cache-icon" aria-hidden="true">' + iconHtml('warning') +
        '</span><div><span class="pfh-effect-intro-cache-title">内测提醒</span><p>功能极不稳定，请谨慎使用。遇到生成失败或文案异常，可通过「提交反馈」告诉我们。</p></div></aside>',
      statusHtml: '<span class="pfh-effect-intro-status"><i aria-hidden="true"></i><span>生成文案需授权 AI 处理</span></span>',
      actionsHtml: '<button type="button" class="pfh-effect-intro-secondary" data-copywriting-intro-feedback>提交反馈</button>' +
        '<button type="button" class="pfh-effect-intro-primary" data-copywriting-intro-continue>进入编辑文案</button>',
    });
  }

  function productDevelopmentCopywritingIntroCountKey(name) {
    const userName = String(name || '').trim().toLowerCase() || 'anonymous';
    return 'plm-floating-helper:development-copywriting-intro-count:v1:' + userName;
  }

  function openProductDevelopmentCopywritingIntro(onContinue) {
    if (document.querySelector('[data-development-copywriting-intro][open]')) return true;
    const userName = findCurrentPlmUserName();
    const key = productDevelopmentCopywritingIntroCountKey(userName);
    let count = 0;
    try {
      count = Math.max(0, Number(typeof GM_getValue === 'function' ? GM_getValue(key, 0) : localStorage.getItem(key)) || 0);
    } catch (_) {}
    if (count >= 3) return false;

    ensureCloudUiModuleStyle(PANEL_ID + '-feature-intro-style', ['modules/parameter-image-layout.css']);
    const dialog = document.createElement('dialog');
    dialog.className = 'pfh-parameter-effect-intro';
    dialog.dataset.developmentCopywritingIntro = '';
    dialog.setAttribute('aria-labelledby', 'pfh-development-copywriting-intro-title');
    dialog.innerHTML = productDevelopmentCopywritingIntroHtml();
    dialog.addEventListener('click', (event) => {
      const continueButton = event.target.closest('[data-copywriting-intro-continue]');
      const feedbackButton = event.target.closest('[data-copywriting-intro-feedback]');
      if (event.target !== dialog && !continueButton && !feedbackButton && !event.target.closest('[data-effect-intro-close]')) return;
      dialog.close();
      if (isPrivacyConsentRequired() || findCurrentPlmUserName() !== userName) return;
      if (continueButton) onContinue();
      if (feedbackButton) openFeedbackView();
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    applyThemeToPortal(dialog);
    document.body.appendChild(dialog);
    dialog.showModal();
    try {
      if (typeof GM_setValue === 'function') GM_setValue(key, count + 1);
      else localStorage.setItem(key, String(count + 1));
    } catch (_) {}
    return true;
  }
